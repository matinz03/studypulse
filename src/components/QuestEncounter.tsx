import { ArrowUpRight, Compass, Feather, Flame, Shield, Swords, Tent, Waypoints } from 'lucide-react';
import type { ShadowActionPayload, ShadowSlaveState } from '../types';
import { ShadowSlave3DCanvas } from '../game/ShadowSlave3DCanvas';
import './questEncounter.css';

const tells: Record<string, string> = {
  HEAVY_CRUSH: 'It draws back for a heavy blow. Deflect to break its guard.',
  SHADOW_POUNCE: 'Its shadow coils low. A pounce is coming.',
  CLAW_SWIPE: 'One claw trails in the dirt. A sweeping strike is coming.',
  PINCER_SNAP: 'Its pincers spread wide before they snap shut.',
  ABYSS_LUNGE: 'The creature goes still before lunging.',
  SHIELD_BASH: 'Its shield drops to the shoulder. Brace for impact.',
};
const wraps = { weapon: 'Strengthen your next strike', body: 'Soften blows and steady your deflect', echo: 'Amplify a bound Echo’s strike' };

interface Props {
  ss: ShadowSlaveState;
  mode: 'dream_realm' | 'soul_sea';
  events: number;
  busy: boolean;
  act: (action: ShadowActionPayload) => void;
}

export function QuestEncounter({ ss, mode, events, busy, act }: Props) {
  const node = ss.currentNode;
  const combat = ss.activeCombat;
  const keeper = node.id === 'buried_bell';
  const complete = node.isBoss && !combat && ss.clearedNodeIds.includes(node.id);
  const next = ss.allActs.find(a => a.act === ss.arcAct + 1 && a.unlocked);
  const ending = ss.bellRoute === 'scout'
    ? 'You open the bell. The stolen shadow pours over the rim and runs uphill to its owner. At sunrise, three sets of footprints leave the ash road.'
    : 'Two survivors lift the lamp together. A third figure steps out of the brass, blinking. On the way home, each traveller casts a shadow of their own.';
  const label = combat?.intent === 'HEAVY_CRUSH' ? 'Deflect the descending shadow.' : 'Slash as the shadow springs.';
  return <section className="quest-encounter" aria-label="Current encounter">
    <div className="quest-stage">
      <ShadowSlave3DCanvas shadowSlave={ss} viewMode={mode} eventSeq={events} onSelectNode={id => {
        if (!busy && id !== node.id) act({ type: 'move_node', nodeId: id });
      }} />
    </div>
    <div className="quest-command">
      <div className="quest-eyebrow"><Compass size={14} />{ss.currentAct.title.split(':')[0]} · {node.name}</div>
      <h3>{complete ? (keeper ? 'The last toll' : 'The way is open') : combat?.name || node.name}</h3>
      {combat ? <>
        <div className="quest-vitals"><span>{combat.rank} {combat.enemyClass}</span><b>{combat.hp} / {combat.maxHp}</b></div>
        <progress aria-label="Enemy health" value={combat.hp} max={combat.maxHp} />
        <p className="quest-tell">{keeper ? (combat.lastIntent ? 'Its hands repeat the last blow. ' : 'The Keeper raises empty hands. ') + label : tells[combat.intent] || 'Watch its stance before you strike.'}
          {combat.staggered && <strong> Guard broken · your next strike deals extra damage.</strong>}</p>
        <div className="quest-strikes">
          {([{move:'slash', name:'Slash', cost:'6 essence', Icon:Swords}, {move:'deflect', name:'Deflect', cost:'+12 net', Icon:Shield}, {move:'aspect_art', name:'Aspect art', cost:'18 essence', Icon:Flame}] as const).map(({move,name,cost,Icon}) =>
            <button type="button" key={move} disabled={busy || ss.soulEssence < (move === 'deflect' ? 5 : move === 'slash' ? 6 : 18)} onClick={() => act({type:'combat_move',move})}><Icon size={17}/><span>{name}<small title={move === 'deflect' ? 'Requires 5 essence and returns 17' : undefined}>{cost}</small></span></button>)}
        </div>
      </> : <>
        <p className="quest-story">{complete && keeper ? ending : complete ? 'The guardian falls. For a moment even the Spell is quiet.' : node.desc}</p>
        {node.id === 'ash_road' && !ss.bellRoute && <div className="quest-choices">
          <button type="button" disabled={busy} onClick={() => act({type:'choose_bell_route',route:'scout'})}><Feather/> Send your shadow <small>Lose its guard on the steps. Learn to hold the Keeper’s weak spot open longer.</small></button>
          <button type="button" disabled={busy} onClick={() => act({type:'choose_bell_route',route:'escort'})}><Shield/> Escort the travellers <small>Keep your guard. Their lamp can absorb one missed defense at the belfry.</small></button>
        </div>}
        {complete && !keeper && <button type="button" className="quest-rematch" disabled={busy} onClick={() => act({type:'replay_guardian'})}>Challenge again</button>}
        {complete && next && <button type="button" className="quest-continue" disabled={busy} onClick={() => act({type:'select_act',act:next.act})}>Enter {next.title} <ArrowUpRight size={16}/></button>}
        {ss.arcAct === 5 && !keeper && ss.bellRoute && <button type="button" className="quest-continue" disabled={busy} onClick={() => {
          const path = ss.currentAct.nodes.find(n => n.route === ss.bellRoute);
          if (!path) return;
          act({type:'move_node',nodeId:ss.clearedNodeIds.includes(path.id) ? 'buried_bell' : path.id});
        }}>Follow the bell <ArrowUpRight size={16}/></button>}
      </>}
      <div className="quest-resources"><span>Health <b>{ss.heroHp}/{ss.heroMaxHp}</b></span><span>Essence <b>{ss.soulEssence}/{ss.maxSoulEssence}</b></span><button type="button" disabled={busy} onClick={() => act({type:'camp_statue'})}><Tent size={15}/> Camp</button></div>
    </div>
    <div className="quest-loadout">
      <h4>Shadow wrap</h4>
      <div role="group" aria-label="Shadow wrap">{(Object.keys(wraps) as Array<keyof typeof wraps>).map(target => <button type="button" key={target} disabled={busy} aria-pressed={ss.shadowWrap === target} onClick={() => act({type:'wrap_shadow',target})}>{target}</button>)}</div>
      <p>{node.route === 'scout' ? 'Your shadow is scouting. Body guard returns when you leave the steps.' : wraps[ss.shadowWrap]}</p>
    </div>
    <div className="quest-route"><h4><Waypoints size={16}/> Expedition route</h4>
      <div className="quest-waypoints">{ss.currentAct.nodes.map(n => <button type="button" key={n.id} aria-current={node.id === n.id ? 'location' : undefined} disabled={busy || !!n.lockedReason || node.id === n.id} title={n.lockedReason || n.desc} onClick={() => act({type:'move_node',nodeId:n.id})}>
        <small>{ss.clearedNodeIds.includes(n.id) ? 'Cleared' : n.lockedReason ? 'Locked' : n.isBoss ? 'Boss' : n.altitude === 'low' && ss.sunProgress >= 75 ? 'Flooded' : n.altitude + ' ground'}</small>{n.name}</button>)}</div>
    </div>
  </section>;
}
