import { db } from './db.js';

const SUPPLY_SECONDS = 25 * 60;
const SCOUT_SECONDS = 10 * 60;

const shadows = {
  wick: { name: 'Wick', role: 'Scout', detail: 'Lantern pins a reflection in place and exposes the guardian.' },
  keeper: { name: 'Glass Keeper', role: 'Vanguard', detail: 'Anchor strikes either form and absorbs the next blow.' },
  heron: { name: 'Salt Heron', role: 'Sentinel', detail: 'Wingbeat strikes from outside the mirror and restores 2 health.' },
};
const memories = {
  iron: { name: 'Weathered blade', detail: 'Deals 5 damage to a grounded foe.' },
  lens: { name: 'Prism edge', detail: 'Deals 4 damage to either form.' },
};
const regions = [
  {
    name: 'Low tide',
    clue: 'A tide mark runs across the glass. The keeper’s body casts a reflection, but only when the bell is still. Ring it while the reflection is loose.',
    scout: 'Wick found a dry culvert under the archive. Follow the bell rope upstream. You can reach the journal without crossing the tide pool.',
    guardian: 'The Glass Keeper',
    recruit: 'keeper',
  },
  {
    name: 'Spring tide',
    clue: 'The keeper’s journal describes a bird trapped in the mirror. It answers a light held under the surface. Look for its reflection when the guardian dissolves.',
    scout: 'Wick saw wings in the flooded courtyard. The tide has moved the crossing to the eastern steps.',
    guardian: 'The Drowned Reflection',
    recruit: 'heron',
  },
];

const getSave = db.prepare('SELECT revision, state_json FROM eclipse_saves WHERE user_id = ?');
const writeSave = db.prepare(`
  INSERT INTO eclipse_saves (user_id, revision, state_json) VALUES (?, ?, ?)
  ON CONFLICT(user_id) DO UPDATE SET revision = excluded.revision, state_json = excluded.state_json
`);
const studyTotal = db.prepare("SELECT COALESCE(SUM(duration_sec), 0) AS seconds FROM study_sessions WHERE user_id = ? AND mode <> 'break'");

function load(userId) {
  const saved = getSave.get(userId);
  return {
    revision: saved?.revision ?? 0,
    save: saved ? JSON.parse(saved.state_json) : {
      spent: 0, attempts: 0, escapes: 0, lenses: 0, tower: 0, scout: null,
      run: null, recruited: ['wick'], squad: ['wick'], memory: 'iron',
      message: 'Your watchtower has gone dark. Inspect it, or take the east gate to the Observatory.',
    },
    studySeconds: studyTotal.get(userId).seconds,
  };
}

function supplyCount(save, seconds) {
  return Math.max(0, Math.floor(seconds / SUPPLY_SECONDS) - save.spent);
}

function scoutProgress(save, studySeconds) {
  return save.scout ? Math.min(SCOUT_SECONDS, Math.max(0, studySeconds - save.scout.startedAtSeconds)) : 0;
}

function view({ revision, save, studySeconds }) {
  const supplies = supplyCount(save, studySeconds);
  const scoutSeconds = scoutProgress(save, studySeconds);
  return {
    revision,
    supplies,
    nextSupplyMinutes: Math.ceil(((save.spent + supplies + 1) * SUPPLY_SECONDS - studySeconds) / 60),
    attempts: save.attempts,
    escapes: save.escapes,
    lenses: save.lenses,
    tower: save.tower,
    run: save.run ? { ...save.run, region: regions[save.run.region] } : null,
    nextRegion: regions[save.attempts % regions.length].name,
    scout: save.scout ? {
      seconds: scoutSeconds,
      required: SCOUT_SECONDS,
      report: scoutSeconds >= SCOUT_SECONDS ? regions[save.scout.region].scout : null,
    } : null,
    roster: Object.entries(shadows).map(([id, shadow]) => ({
      id, ...shadow, recruited: save.recruited.includes(id), assigned: save.squad.includes(id),
    })),
    memories: Object.entries(memories).map(([id, memory]) => ({
      id, ...memory, unlocked: id === 'iron' || save.tower >= 1, equipped: id === save.memory,
    })),
    message: save.message,
  };
}

export function getEclipseState(userId) {
  return view(load(userId));
}

function requireGame(condition, message) {
  if (!condition) throw new RangeError(message);
}

function spend(save, seconds) {
  requireGame(supplyCount(save, seconds) >= 1, 'You need one study supply.');
  save.spent += 1;
}

function beginBattle(run) {
  run.stage = 'battle';
  run.location = 'ring';
  run.battle = {
    turn: 1, hp: run.path === 'water' ? 13 : 16, maxHp: 16,
    foeHp: run.region === 1 ? 22 : 19, maxFoeHp: run.region === 1 ? 22 : 19,
    phase: run.region === 1 ? 'reflection' : 'grounded',
    pinned: false, revealed: false, used: [],
  };
}

function combatTurn(save, move) {
  const run = save.run;
  const battle = run.battle;
  const reflecting = battle.phase === 'reflection';
  const region = regions[run.region];
  const shadowMove = ['wick', 'keeper', 'heron'].includes(move);
  requireGame(['strike', 'brace'].includes(move) || (shadowMove && save.squad.includes(move) && !battle.used.includes(move)), 'That action is unavailable.');
  let damage = 0;
  let protectedTurn = false;

  if (shadowMove) battle.used.push(move);
  if (move === 'wick') {
    damage = 3;
    protectedTurn = reflecting;
    battle.pinned = reflecting;
    if (reflecting && run.clue) battle.revealed = true;
  } else if (move === 'keeper') {
    damage = 4;
    protectedTurn = true;
  } else if (move === 'heron') {
    damage = 3;
    battle.hp = Math.min(battle.maxHp, battle.hp + 2);
  } else if (move === 'strike') {
    damage = save.memory === 'lens' ? 4 : reflecting && !battle.pinned ? 1 : 5;
    if (battle.pinned) damage += 2;
    battle.pinned = false;
  } else {
    protectedTurn = true;
  }

  battle.foeHp = Math.max(0, battle.foeHp - damage);
  if (!battle.foeHp) {
    const recruited = battle.revealed && !save.recruited.includes(region.recruit);
    if (recruited) {
      save.recruited.push(region.recruit);
      save.squad.push(region.recruit);
    }
    run.stage = 'recovery';
    run.battle = null;
    save.message = recruited
      ? `${shadows[region.recruit].name} joined your Shadows. Carry the lens back through the return arch.`
      : 'The guardian falls. Recover the lens and return through the arch.';
    return;
  }

  const retaliation = protectedTurn ? 0 : reflecting ? 2 : 4;
  battle.hp = Math.max(0, battle.hp - retaliation);
  if (!battle.hp) {
    save.run = null;
    save.message = 'The return tether dragged you to the Citadel. The lens stayed behind. You can muster another expedition at the gate.';
    return;
  }
  battle.turn += 1;
  battle.phase = reflecting && !battle.pinned ? 'grounded' : 'reflection';
  save.message = [
    damage ? `You dealt ${damage} damage.` : 'You held your ground.',
    retaliation ? `The guardian dealt ${retaliation} in return.` : 'You turned aside its attack.',
    battle.revealed ? 'Its shadow is exposed.' : '',
  ].filter(Boolean).join(' ');
}

function performAction(save, seconds, { type, target }) {
  const run = save.run;
  if (type === 'leave') {
    requireGame(run, 'You are already at the Citadel.');
    save.run = null;
    save.message = 'You returned without a lens. Any Shadows you recruited came with you.';
    return;
  }
  if (run) {
    const region = regions[run.region];
    if (type === 'clue' && run.stage === 'explore' && !run.clue) {
      run.clue = true;
      run.location = 'archive';
      save.message = region.clue;
    } else if (type === 'route' && run.stage === 'explore' && ['steps', 'water'].includes(target)) {
      requireGame(target !== 'steps' || run.clue, 'Read the archive to find the crossing.');
      run.path = target;
      beginBattle(run);
      save.message = target === 'steps' ? 'You cross safely. The guardian waits in the ring.' : 'The current bruises you as you cross the flooded shortcut.';
    } else if (type === 'combat' && run.stage === 'battle') {
      combatTurn(save, target);
    } else if (type === 'lens' && run.stage === 'recovery') {
      run.stage = 'extract';
      run.location = 'lens';
      save.message = 'You lifted the lens from its mount. Return to the arch before the sea claims the courtyard.';
    } else if (type === 'extract' && run.stage === 'extract') {
      save.escapes += 1;
      save.lenses += 1;
      save.run = null;
      save.message = save.tower ? 'You brought a second light home. A stronger lens could extend the watchtower’s reach.' : 'You brought the lens home. Fit it into the watchtower to see beyond the coast.';
    } else {
      throw new RangeError('That action is unavailable here.');
    }
    return;
  }

  if (type === 'enter') {
    if (save.escapes) spend(save, seconds);
    const scoutReady = scoutProgress(save, seconds) >= SCOUT_SECONDS;
    const region = scoutReady ? save.scout.region : save.attempts % regions.length;
    const supplied = scoutReady ? regions[region].scout : null;
    if (supplied) save.scout = null;
    save.attempts += 1;
    save.run = { region, stage: 'explore', location: 'landing', clue: Boolean(supplied), path: null, battle: null, report: supplied };
    save.message = supplied || 'Read the archive for a safe approach, or wade through to the guardian.';
  } else if (type === 'scout') {
    requireGame(!save.scout, 'Wick is already scouting.');
    spend(save, seconds);
    save.scout = { startedAtSeconds: seconds, region: save.attempts % regions.length };
    save.message = 'Wick has left the Citadel. Log another ten minutes of study to bring back its report.';
  } else if (type === 'build') {
    requireGame(save.tower < 2 && save.lenses >= 1, 'Bring back a lens from the Observatory.');
    if (save.tower === 1) spend(save, seconds);
    save.lenses -= 1;
    save.tower += 1;
    save.message = save.tower === 1
      ? 'The watchtower lights up. The new lens reveals an island beyond the fog. Its light can now power your blade.'
      : 'The tower burns through the fog. Its light reaches the outer islands.';
  } else if (type === 'equip') {
    requireGame(target === 'iron' || (target === 'lens' && save.tower >= 1), 'That Memory is still locked.');
    save.memory = target;
    save.message = `${memories[target].name} equipped.`;
  } else if (type === 'assign') {
    requireGame(save.recruited.includes(target), 'You have yet to recruit that Shadow.');
    requireGame(save.squad.includes(target) ? save.squad.length > 1 : save.squad.length < 3, 'Bring between one and three Shadows.');
    save.squad = save.squad.includes(target) ? save.squad.filter(id => id !== target) : [...save.squad, target];
    save.message = `${shadows[target].name} ${save.squad.includes(target) ? 'joined' : 'left'} the expedition squad.`;
  } else {
    throw new RangeError('Unknown Eclipse action.');
  }
}

export const applyEclipseAction = db.transaction((userId, payload) => {
  const state = load(userId);
  if (payload.revision !== state.revision) return { conflict: true, state: view(state) };
  performAction(state.save, state.studySeconds, payload);
  state.revision += 1;
  writeSave.run(userId, state.revision, JSON.stringify(state.save));
  return { state: view(state) };
});
