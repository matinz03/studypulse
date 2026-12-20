import { db } from './db.js';

const SUPPLY_SECONDS = 25 * 60;
const SCOUT_MINUTES = [10, 7, 5];
const OBSERVATORY_REGIONS = 2;
const ISLAND_REGION = 2;
const BUILDINGS = {
  forge: { name: 'Tideforge', levels: [
    { cost: 2, effect: 'Unlocks the Tideglass Pike, which deals 6 damage on land or 4 in a reflection.' },
  ] },
  infirmary: { name: 'Harbor Infirmary', levels: [
    { cost: 2, effect: 'Begin every expedition with 3 extra maximum health.' },
    { cost: 3, effect: 'Begin every expedition with 6 extra maximum health.' },
  ] },
  roost: { name: 'Shadow Roost', levels: [
    { cost: 2, effect: 'Scouting takes 7 minutes of logged study.' },
    { cost: 3, effect: 'Scouting takes 5 minutes of logged study.' },
  ] },
};

const shadows = {
  wick: { name: 'Wick', action: 'Wick’s lantern', role: 'Scout', detail: 'Lantern pins a reflection in place and exposes the guardian.' },
  keeper: { name: 'Glass Keeper', action: 'Anchor', role: 'Vanguard', detail: 'Anchor strikes either form and absorbs the next blow.' },
  heron: { name: 'Salt Heron', action: 'Wingbeat', role: 'Sentinel', detail: 'Wingbeat strikes from outside the mirror and restores 2 health.' },
  diver: { name: 'Bell Diver', action: 'Sounding bell', role: 'Warden',
    detail: 'Rings through either form for 4 damage and blocks the next counter. Can interrupt a surge.',
    hint: 'Read the harbor chart, take the bell stair, and interrupt a surge.' },
  hound: { name: 'Breakwater Hound', action: 'Reef pounce', role: 'Striker',
    detail: 'Deals 7 damage to a grounded foe or 2 to its reflection.',
    hint: 'Read the harbor chart, take the reef crossing, and interrupt a surge.' },
};
const memories = {
  iron: { name: 'Weathered blade', detail: 'Deals 5 damage to a grounded foe.' },
  lens: { name: 'Prism edge', detail: 'Deals 4 damage to either form.' },
  pike: { name: 'Tideglass pike', detail: 'Deals 6 damage on land or 4 in a reflection.' },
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
  {
    name: 'Drowned Beacon',
    guardian: 'Undertow Warden',
    clue: 'A chart marks a bell stair above the water and a reef trail below it. When the third wave climbs the beacon, brace and let the Warden spend its strength. Something follows each trail.',
    scout: 'Wick mapped the two approaches. A diver waits beneath the bell stair and a hound stalks the reef. Stand your ground against the Warden’s surge to earn their trust.',
  },
];

const getSave = db.prepare('SELECT revision, state_json FROM eclipse_saves WHERE user_id = ?');
const writeSave = db.prepare(`
  INSERT INTO eclipse_saves (user_id, revision, state_json) VALUES (?, ?, ?)
  ON CONFLICT(user_id) DO UPDATE SET revision = excluded.revision, state_json = excluded.state_json
`);
const studyTotal = db.prepare("SELECT COALESCE(SUM(duration_sec), 0) AS seconds FROM study_sessions WHERE user_id = ? AND mode <> 'break'");

function parseState(raw) {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function load(userId) {
  const saved = getSave.get(userId);
  const parsed = saved ? parseState(saved.state_json) : null;
  const progress = parsed || {
    spent: 0, attempts: 0, escapes: 0, lenses: 0, tower: 0, scout: null,
    run: null, recruited: ['wick'], squad: ['wick'], memory: 'iron',
    message: 'Your watchtower has gone dark. Inspect it, or take the east gate to the Observatory.',
  };
  return {
    revision: saved?.revision ?? 0,
    save: { islandEscapes: 0, tideglass: 0, buildings: {}, ...progress },
    studySeconds: studyTotal.get(userId).seconds,
  };
}

function supplyCount(save, seconds) {
  return Math.max(0, Math.floor(seconds / SUPPLY_SECONDS) - save.spent);
}

function scoutProgress(save, studySeconds) {
  if (!save.scout) return null;
  const required = SCOUT_MINUTES[save.buildings.roost ?? 0] * 60;
  const seconds = Math.min(required, Math.max(0, studySeconds - save.scout.startedAtSeconds));
  const destination = save.scout.region === ISLAND_REGION ? 'islands' : 'observatory';
  return { seconds, required, destination, report: seconds >= required ? regions[save.scout.region].scout : null };
}

function memoryUnlocked(save, id) {
  return id === 'iron' || (id === 'lens' && save.tower >= 1) || (id === 'pike' && save.buildings.forge >= 1);
}

function view({ revision, save, studySeconds }) {
  const supplies = supplyCount(save, studySeconds);
  const scout = scoutProgress(save, studySeconds);
  const run = save.run;
  const islands = run?.region === ISLAND_REGION;
  return {
    revision,
    supplies,
    nextSupplyMinutes: Math.ceil(((save.spent + supplies + 1) * SUPPLY_SECONDS - studySeconds) / 60),
    attempts: save.attempts,
    escapes: save.escapes,
    lenses: save.lenses,
    tower: save.tower,
    islandEscapes: save.islandEscapes,
    tideglass: save.tideglass,
    buildings: Object.entries(BUILDINGS).map(([id, building]) => {
      const level = save.buildings[id] ?? 0;
      return { id, name: building.name, level, current: building.levels[level - 1]?.effect, next: building.levels[level] ?? null };
    }),
    run: run ? { ...run, region: regions[run.region], destination: islands ? 'islands' : 'observatory',
      surge: islands && run.battle?.turn % 3 === 0 } : null,
    nextRegion: regions[save.attempts % OBSERVATORY_REGIONS].name,
    scout,
    scoutMinutes: SCOUT_MINUTES[save.buildings.roost ?? 0],
    roster: Object.entries(shadows).map(([id, shadow]) => ({
      id, ...shadow, recruited: save.recruited.includes(id), assigned: save.squad.includes(id),
    })),
    memories: Object.entries(memories).map(([id, memory]) => ({
      id, ...memory, unlocked: memoryUnlocked(save, id), equipped: id === save.memory,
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

function beginBattle(run, save) {
  const maxHp = 16 + (save.buildings.infirmary ?? 0) * 3;
  const islands = run.region === ISLAND_REGION;
  const rough = run.path === 'water';
  const foeHp = islands ? 28 : run.region === 1 ? 22 : 19;
  run.stage = 'battle';
  run.location = 'ring';
  run.battle = {
    turn: 1, hp: maxHp - (rough && !(islands && save.tower >= 2) ? 3 : 0), maxHp,
    foeHp, maxFoeHp: foeHp,
    phase: run.region === 1 || (islands && rough) ? 'reflection' : 'grounded',
    pinned: false, exposed: false, revealed: false, used: [],
  };
}

function combatTurn(save, move) {
  const run = save.run;
  const battle = run.battle;
  const reflecting = battle.phase === 'reflection';
  const islands = run.region === ISLAND_REGION;
  const surge = islands && battle.turn % 3 === 0;
  const recruit = islands ? (run.path === 'steps' ? 'diver' : 'hound') : regions[run.region].recruit;
  const shadowMove = Object.hasOwn(shadows, move);
  requireGame(['strike', 'brace'].includes(move) || (shadowMove && save.squad.includes(move) && !battle.used.includes(move)), 'That action is unavailable.');
  let damage = 0;
  let protectedTurn = false;

  if (shadowMove) battle.used.push(move);
  if (move === 'wick') {
    damage = 3;
    protectedTurn = reflecting;
    battle.pinned = reflecting;
    if (!islands && reflecting && run.clue) battle.revealed = true;
  } else if (move === 'keeper' || move === 'diver') {
    damage = 4;
    protectedTurn = true;
  } else if (move === 'heron') {
    damage = 3;
    battle.hp = Math.min(battle.maxHp, battle.hp + 2);
  } else if (move === 'hound') {
    damage = reflecting && !battle.pinned ? 2 : 7;
  } else if (move === 'strike') {
    if (save.memory === 'pike') damage = reflecting && !battle.pinned ? 4 : 6;
    else if (save.memory === 'lens') damage = 4;
    else damage = reflecting && !battle.pinned && !battle.exposed ? 1 : 5;
    if (battle.pinned) damage += 2;
    if (battle.exposed) damage += 4;
    battle.pinned = false;
    battle.exposed = false;
  } else {
    protectedTurn = true;
  }

  const brokeSurge = surge && (move === 'brace' || move === 'diver' || move === 'keeper');
  if (brokeSurge) {
    battle.exposed = true;
    if (run.clue) battle.revealed = true;
  }
  battle.foeHp = Math.max(0, battle.foeHp - damage);
  if (!battle.foeHp) {
    const recruited = battle.revealed && !save.recruited.includes(recruit);
    if (recruited) {
      save.recruited.push(recruit);
      if (save.squad.length < 3) save.squad.push(recruit);
    }
    run.stage = 'recovery';
    run.battle = null;
    const loot = islands ? 'Tideglass' : 'the lens';
    save.message = recruited
      ? `${shadows[recruit].name} joined your Shadows. Recover ${loot} before you leave.`
      : `The guardian falls. Recover ${loot} before you leave.`;
    return;
  }

  const retaliation = surge ? (brokeSurge ? 0 : 7) : protectedTurn ? 0 : reflecting ? 2 : 4;
  battle.hp = Math.max(0, battle.hp - retaliation);
  if (!battle.hp) {
    save.run = null;
    save.message = 'The return tether dragged you to the Citadel. The salvage stayed behind.';
    return;
  }
  battle.turn += 1;
  battle.phase = reflecting && !battle.pinned ? 'grounded' : 'reflection';
  save.message = [
    damage ? `You dealt ${damage} damage.` : 'You held your ground.',
    retaliation ? `The guardian dealt ${retaliation} in return.` : 'You turned aside its attack.',
    brokeSurge ? 'The surge breaks. Strike next to deal 4 extra damage.' : battle.revealed && !islands ? 'Its shadow is exposed.' : '',
  ].filter(Boolean).join(' ');
}

function performAction(save, seconds, { type, target }) {
  const run = save.run;
  if (type === 'leave') {
    requireGame(run, 'You are already at the Citadel.');
    save.run = null;
    save.message = 'You returned without salvage. Any Shadows you recruited came with you.';
    return;
  }
  if (run) {
    const region = regions[run.region];
    const islands = run.region === ISLAND_REGION;
    if (type === 'clue' && run.stage === 'explore' && !run.clue) {
      run.clue = true;
      run.location = 'archive';
      save.message = region.clue;
    } else if (type === 'route' && run.stage === 'explore' && ['steps', 'water'].includes(target)) {
      requireGame(target !== 'steps' || run.clue, 'Read the archive to find the crossing.');
      run.path = target;
      beginBattle(run, save);
      save.message = run.battle.hp === run.battle.maxHp
        ? 'You cross safely. The guardian waits ahead.'
        : 'The current bruises you as you cross.';
    } else if (type === 'combat' && run.stage === 'battle') {
      combatTurn(save, target);
    } else if (type === 'lens' && run.stage === 'recovery') {
      run.stage = 'extract';
      run.location = 'lens';
      save.message = islands
        ? 'You filled a satchel with Tideglass. Follow the pier back to the skiff.'
        : 'You lifted the lens from its mount. Return to the arch before the sea claims the courtyard.';
    } else if (type === 'extract' && run.stage === 'extract') {
      save.run = null;
      if (islands) {
        save.islandEscapes += 1;
        save.tideglass += 2;
        save.message = 'You brought home 2 Tideglass. The Citadel workshop can turn it into an upgrade.';
      } else {
        save.escapes += 1;
        save.lenses += 1;
        save.message = save.tower ? 'You brought a second light home. A stronger lens could extend the watchtower’s reach.' : 'You brought the lens home. Fit it into the watchtower to see beyond the coast.';
      }
    } else {
      throw new RangeError('That action is unavailable here.');
    }
    return;
  }

  if (type === 'enter') {
    const islands = target === 'islands';
    requireGame(!islands || save.tower >= 1, 'Restore the watchtower to chart the Outer Islands.');
    if (islands ? save.islandEscapes : save.escapes) spend(save, seconds);
    const scout = scoutProgress(save, seconds);
    const supplied = scout?.destination === (islands ? 'islands' : 'observatory') ? scout.report : null;
    const region = supplied ? save.scout.region : islands ? ISLAND_REGION : save.attempts % OBSERVATORY_REGIONS;
    if (supplied) save.scout = null;
    if (!islands) save.attempts += 1;
    save.run = { region, stage: 'explore', location: 'landing', clue: Boolean(supplied), path: null, battle: null, report: supplied };
    save.message = supplied || (islands
      ? 'The beacon has gone dark. Read the harbor chart before taking the bell stair or the reef crossing.'
      : 'Read the archive for a safe approach, or wade through to the guardian.');
  } else if (type === 'scout') {
    requireGame(!save.scout, 'Wick is already scouting.');
    const islands = target === 'islands';
    requireGame(!islands || save.tower >= 1, 'Restore the watchtower to scout the Outer Islands.');
    spend(save, seconds);
    save.scout = { startedAtSeconds: seconds, region: islands ? ISLAND_REGION : save.attempts % OBSERVATORY_REGIONS };
    save.message = `Wick has left the Citadel. Log ${SCOUT_MINUTES[save.buildings.roost ?? 0]} more minutes of study for its report.`;
  } else if (type === 'upgrade') {
    requireGame(save.tower >= 1 && Object.hasOwn(BUILDINGS, target), 'Restore the watchtower to open the workshop.');
    const building = BUILDINGS[target];
    const level = save.buildings[target] ?? 0;
    const next = building.levels[level];
    requireGame(next && save.tideglass >= next.cost, 'This upgrade needs more Tideglass from the islands.');
    save.tideglass -= next.cost;
    save.buildings[target] = level + 1;
    save.message = `${building.name} reached level ${level + 1}. ${next.effect}`;
  } else if (type === 'build') {
    requireGame(save.tower < 2 && save.lenses >= 1, 'Bring back a lens from the Observatory.');
    if (save.tower === 1) spend(save, seconds);
    save.lenses -= 1;
    save.tower += 1;
    save.message = save.tower === 1
      ? 'The watchtower lights up. The new lens reveals an island beyond the fog. Its light can now power your blade.'
      : 'The tower burns through the fog. You can cross the reef without taking damage.';
  } else if (type === 'equip') {
    requireGame(memoryUnlocked(save, target), 'That Memory is still locked.');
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
