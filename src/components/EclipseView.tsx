import { useEffect, useRef, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Compass, Feather, Flame, Gem, Shield, Swords, TowerControl } from 'lucide-react';
import { EclipseWalk, type Waypoint } from './EclipseWalk';
import './eclipse.css';

interface Scout {
  seconds: number;
  required: number;
  report: string | null;
  destination: 'observatory' | 'islands';
}

type ShadowId = 'wick' | 'keeper' | 'heron' | 'diver' | 'hound';
type Move = 'strike' | 'brace' | ShadowId;

interface Battle {
  turn: number;
  hp: number;
  maxHp: number;
  foeHp: number;
  maxFoeHp: number;
  phase: 'grounded' | 'reflection';
  pinned: boolean;
  exposed?: boolean;
  revealed: boolean;
  used: ShadowId[];
}

interface Run {
  destination: 'observatory' | 'islands';
  surge: boolean;
  stage: 'explore' | 'battle' | 'recovery' | 'extract';
  location: string;
  clue: boolean;
  report: string | null;
  battle: Battle | null;
  region: { name: string; guardian: string; clue: string };
}

interface EclipseState {
  revision: number;
  supplies: number;
  nextSupplyMinutes: number;
  attempts: number;
  escapes: number;
  lenses: number;
  tower: number;
  islandEscapes: number;
  tideglass: number;
  buildings: { id: string; name: string; level: number; current?: string; next: { cost: number; effect: string } | null }[];
  scoutMinutes: number;
  scout: Scout | null;
  run: Run | null;
  nextRegion: string;
  roster: { id: ShadowId; name: string; role: string; action: string; detail: string; hint?: string; recruited: boolean; assigned: boolean }[];
  memories: { id: string; name: string; detail: string; unlocked: boolean; equipped: boolean }[];
  message: string;
}

interface Props {
  apiFetch: (url: string, init?: RequestInit) => Promise<{ state: EclipseState; conflict?: boolean }>;
  onStudy: () => void;
}

const citadel: Waypoint[] = [
  { id: 'yard', name: 'Courtyard', x: 48, y: 64 },
  { id: 'tower', name: 'Watchtower', x: 20, y: 51 },
  { id: 'scout', name: 'Scout post', x: 65, y: 34 },
  { id: 'gate', name: 'East gate', x: 85, y: 62 },
  { id: 'islands', name: 'Outer islands', x: 39, y: 24 },
];
const observatory: Waypoint[] = [
  { id: 'landing', name: 'Return arch', x: 16, y: 72 },
  { id: 'archive', name: 'Archive', x: 20, y: 33 },
  { id: 'steps', name: 'Dry crossing', x: 52, y: 46 },
  { id: 'water', name: 'Flooded shortcut', x: 51, y: 73 },
  { id: 'ring', name: 'Mirror court', x: 78, y: 64 },
  { id: 'lens', name: 'Lens chamber', x: 85, y: 38 },
];

const outerIslands: Waypoint[] = [
  { id: 'landing', name: 'Skiff landing', x: 16, y: 80 },
  { id: 'archive', name: 'Harbor chart', x: 22, y: 37 },
  { id: 'steps', name: 'Bell stair', x: 55, y: 40 },
  { id: 'water', name: 'Reef crossing', x: 51, y: 76 },
  { id: 'ring', name: 'Beacon court', x: 74, y: 57 },
  { id: 'lens', name: 'Tideglass vault', x: 86, y: 35 },
];

export function EclipseView({ apiFetch, onStudy }: Props) {
  const [state, setState] = useState<EclipseState>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [landmark, setLandmark] = useState<string>();
  const [animation, setAnimation] = useState<{ move: Move; turn: number }>();
  const inFlight = useRef(false);
  const retreatDialog = useRef<HTMLDialogElement>(null);
  const retreatRevision = useRef<number>(null);

  function accept(next: EclipseState) {
    setState(current => current && current.revision > next.revision ? current : next);
  }

  useEffect(() => {
    let mounted = true;
    const sync = async () => {
      try {
        const { state: next } = await apiFetch('/api/eclipse');
        if (mounted) {
          accept(next);
          setError('');
        }
      } catch (reason) {
        if (mounted) setError(reason instanceof Error ? reason.message : 'Could not load Eclipse.');
      }
    };
    void sync();
    const interval = window.setInterval(() => {
      if (!document.hidden && !inFlight.current) void sync();
    }, 20_000);
    window.addEventListener('focus', sync);
    return () => {
      mounted = false;
      window.removeEventListener('focus', sync);
      window.clearInterval(interval);
    };
  }, [apiFetch]);

  async function act(type: string, target?: string) {
    if (!state || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await apiFetch('/api/eclipse', {
        method: 'POST', body: JSON.stringify({ type, target, revision: state.revision }),
      });
      if (result.conflict) {
        setError('Your save changed on another device. Your latest progress is ready.');
        setLandmark(undefined);
      } else {
        if (result.state.run?.stage !== state.run?.stage) setLandmark(undefined);
        if (type === 'combat') setAnimation({ move: target as Move, turn: result.state.revision });
      }
      accept(result.state);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Eclipse action failed.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (!state) return <section className="eclipse eclipse-loading">
    <h2>Eclipse</h2>
    <p role="status">{error || 'Opening the Citadel…'}</p>
    {error && <button className="eclipse-primary" disabled={busy} onClick={() => {
      setError('');
      setBusy(true);
      void apiFetch('/api/eclipse')
        .then(result => accept(result.state))
        .catch((reason: Error) => setError(reason.message))
        .finally(() => setBusy(false));
    }}>Try again</button>}
  </section>;

  const run = state.run;
  const battle = run?.battle;
  const islands = run?.destination === 'islands';
  const map = islands ? outerIslands : observatory;
  const points = run
    ? map.filter(point => {
      if (run.stage === 'recovery') return ['landing', 'lens'].includes(point.id);
      if (run.stage === 'extract') return ['landing', 'lens'].includes(point.id);
      return ['landing', 'archive', 'steps', 'water'].includes(point.id);
    }).map(point => run.region.name === 'Spring tide' && point.id === 'steps' ? { ...point, x: 65, y: 55 } : point)
    : citadel.filter(point => point.id !== 'islands' || state.tower);
  const start = (run ? map : citadel).find(point => point.id === (run?.location ?? 'yard'))!;
  const selected = points.find(point => point.id === landmark) ?? start;
  const reflecting = battle?.phase === 'reflection';
  const displayName = islands ? 'The Outer Islands' : run ? 'The Drowned Observatory' : 'The Citadel';
  const loot = islands ? 'Tideglass' : 'the lens';

  return <section className="eclipse">
    <header className="eclipse-header">
      <div>
        <div className="eclipse-kicker"><Compass size={14} /> The Nightmare Realm</div>
        <h2>Eclipse</h2>
      </div>
      <button className="eclipse-supplies" onClick={onStudy} title="One supply per 25 minutes logged">
        <Gem size={18} /><span><b>{state.supplies} {state.supplies === 1 ? 'supply' : 'supplies'}</b><small>{state.nextSupplyMinutes}m to next supply</small></span><ArrowUpRight size={14}/>
      </button>
    </header>
    <div className="eclipse-scene">
      <div className="eclipse-location">
        <h3>{displayName}</h3>
        <span>{run?.region.name ?? (state.tower ? 'Watchtower lit' : 'Watchtower dark')}</span>
      </div>
      <div className="eclipse-layout">
        {run && battle ? <div className={'eclipse-arena' + (reflecting ? ' reflection' : '') + (islands ? ' eclipse-island-arena' : '') + (run.surge ? ' eclipse-surging' : '')}>
          <div className="eclipse-arena-ground" aria-hidden="true"/>
          <img className="eclipse-fighter explorer" key={'explorer-' + animation?.turn} data-move={animation?.move} src="/eclipse/explorer.webp" alt="" />
          <img className="eclipse-fighter guardian" key={'guardian-' + animation?.turn} data-hit={animation?.move !== 'brace' && Boolean(animation)} src={islands ? "/eclipse/warden.webp" : "/eclipse/guardian-figure.webp"} alt="" />
          {animation && state.roster.some(shadow => shadow.id === animation.move) && <img key={animation.turn} className="eclipse-cast"
            src={'/eclipse/' + (animation.move === 'keeper' ? 'guardian-figure' : animation.move) + '.webp'} alt="" />}
          <span className="eclipse-turn">Turn {battle.turn}</span>
        </div> : <div className="eclipse-walk">
          <EclipseWalk key={run ? run.destination + '-' + state.attempts : 'citadel'} scene={islands ? 'islands' : run ? 'observatory' : 'citadel'}
            title={displayName} points={points} start={start} restored={Boolean(!run && state.tower)} onArrive={setLandmark} />
        </div>}
        <div className="eclipse-command">
          {battle && run ? <>
            <h4>{run.region.guardian}</h4>
            <div className="eclipse-meter"><span>Guardian</span><strong>{battle.foeHp}/{battle.maxFoeHp}</strong></div>
            <progress aria-label="Guardian health" value={battle.foeHp} max={battle.maxFoeHp} />
            <div className="eclipse-meter"><span>Your health</span><strong>{battle.hp}/{battle.maxHp}</strong></div>
            <progress className="eclipse-player-hp" aria-label="Your health" value={battle.hp} max={battle.maxHp} />
            <div className={'eclipse-intent' + (run.surge ? ' eclipse-surge-intent' : '')}>
              <strong>{run.surge ? 'Undertow surge' : reflecting ? (battle.pinned ? 'Pinned reflection' : 'Mirror form') : 'Grounded form'}</strong>
              <p>{run.surge
                ? 'A seven-damage wave is coming. Brace, Anchor, or Sounding Bell to break it.'
                : reflecting
                  ? battle.pinned ? 'Strike while Wick holds it. Your hit deals 2 extra damage.' : 'The blade barely catches glass. Wick can pin the reflection.'
                  : 'A heavy blow is coming. Brace to block it or strike while it is solid.'}</p>
              {battle.exposed && <p><b>Guard broken.</b> Your next strike deals 4 extra damage.</p>}
            </div>
            <div className="eclipse-actions">
              <button className="eclipse-primary" disabled={busy} onClick={() => void act('combat','strike')}><Swords size={16}/> Strike</button>
              <button disabled={busy} onClick={() => void act('combat','brace')}><Shield size={16}/> Brace</button>
              {state.roster.filter(shadow => shadow.assigned).map(shadow => <button key={shadow.id} disabled={busy || battle.used.includes(shadow.id)}
                title={shadow.detail} onClick={() => void act('combat',shadow.id)}><Feather size={16}/>{shadow.action}</button>)}
            </div>
          </> : <>
            <h4>{selected.name}</h4>
            {!run && selected.id === 'yard' && <p>Beyond the east gate, an observatory that sank years ago still appears in the water.</p>}
            {!run && selected.id === 'gate' && <>
              <p>{state.scout?.destination === 'observatory' && state.scout.report ? 'Scout route ready' : state.nextRegion}. {state.escapes ? 'An expedition costs one supply.' : 'Your first successful expedition is free.'}</p>
              <button className="eclipse-primary" disabled={busy || (state.escapes > 0 && state.supplies < 1)} onClick={() => void act('enter')}>Enter the Observatory <ArrowDownRight size={16}/></button>
            </>}
            {!run && selected.id === 'scout' && <>
              <p>{state.scout?.report || (state.scout
                ? `Wick is scouting the ${state.scout.destination === 'islands' ? 'Outer Islands' : 'Observatory'}.`
                : `Send Wick ahead for one supply. A report arrives after ${state.scoutMinutes} more minutes of logged study.`)}</p>
              {state.scout && !state.scout.report && <progress aria-label="Scout progress" max={state.scout.required} value={state.scout.seconds} />}
              <div className="eclipse-actions">
                <button disabled={busy || Boolean(state.scout) || state.supplies < 1} onClick={() => void act('scout')}><Feather size={16}/> Scout the Observatory</button>
                {state.tower > 0 && <button disabled={busy || Boolean(state.scout) || state.supplies < 1} onClick={() => void act('scout','islands')}><Feather size={16}/> Scout the islands</button>}
              </div>
            </>}
            {!run && selected.id === 'islands' && <>
              <p>A pale fire burns at the Drowned Beacon. Bring back Tideglass to improve the Citadel.</p>
              {state.scout?.destination === 'islands' && state.scout.report && <p>Your scout report is ready.</p>}
              <p>{state.islandEscapes ? 'A return voyage costs one supply.' : 'Your first successful voyage is free.'}</p>
              <button className="eclipse-primary" disabled={busy || (state.islandEscapes > 0 && !state.supplies)} onClick={() => void act('enter','islands')}>
                Sail to the Outer Islands <ArrowDownRight size={16}/>
              </button>
            </>}
            {!run && selected.id === 'tower' && <>
              <p>{state.tower === 2 ? 'The stronger lens marks a safe line across the reef.' : state.tower ? 'Add another Observatory lens and one study supply to widen the light.' : 'Recover a lens from the Observatory to relight the tower.'}</p>
              {state.tower < 2 && <button disabled={busy || !state.lenses || (state.tower === 1 && !state.supplies)}
                className="eclipse-primary" onClick={() => void act('build')}><TowerControl size={17}/>{state.tower ? 'Refine the lens' : 'Restore the watchtower'}</button>}
            </>}
            {run?.stage === 'explore' && selected.id === 'archive' && <>
              <p>{run.clue ? run.region.clue : islands ? 'The harbor chart is weighted down with a broken sounding bell.' : 'A journal lies open under a bell rope.'}</p>
              <button disabled={busy || run.clue} onClick={() => void act('clue')}>{islands ? 'Read the harbor chart' : 'Read the journal'}</button>
            </>}
            {run?.stage === 'explore' && ['steps', 'water'].includes(selected.id) && <>
              <p>{islands
                ? selected.id === 'steps'
                  ? 'Start on dry ground and look for the Bell Diver. Read the harbor chart to find the stair.'
                  : state.tower >= 2 ? 'The watchtower lights a safe passage. The Warden starts in Mirror Form.'
                    : 'Look for the Breakwater Hound. The Warden starts in Mirror Form, but the reef costs 3 health.'
                : selected.id === 'steps' ? (run.clue ? 'You traced a path above the tide.' : 'Find the safe crossing in the archive.')
                  : 'Save a detour, but start the fight with three fewer health.'}</p>
              <button className="eclipse-primary" disabled={busy || (selected.id === 'steps' && !run.clue)} onClick={() => void act('route', selected.id)}>
                {islands ? 'Approach the Warden' : 'Cross to the Mirror Court'}
              </button>
            </>}
            {run?.stage === 'explore' && selected.id === 'landing' && <p>{run.report || (islands ? 'Read the harbor chart above the pier, then choose the stair or the reef.' : 'Follow the upper path to the archive, or cross the flooded courtyard.')}</p>}
            {run?.stage === 'recovery' && <p>{islands ? 'The vault seal gives way, revealing a seam of Tideglass.' : 'With the guardian gone, the lens chamber is open.'}</p>}
            {run?.stage === 'recovery' && selected.id === 'lens' && <button className="eclipse-primary" disabled={busy} onClick={() => void act('lens')}><Gem size={16}/> Recover {loot}</button>}
            {run?.stage === 'extract' && <p>{islands ? 'Bring the Tideglass to the skiff to add it to the Citadel’s stores.' : 'The recovered lens will light the tower when you bring it home.'}</p>}
            {run?.stage === 'extract' && selected.id === 'landing' && <button className="eclipse-primary" disabled={busy} onClick={() => void act('extract')}>Bring {loot} home <ArrowUpRight size={16}/></button>}

          </>}
          {run && <>
            <button type="button" className="eclipse-text eclipse-retreat" disabled={busy} onClick={() => {
              retreatRevision.current = state.revision;
              retreatDialog.current?.showModal();
            }}>Retreat</button>
            <dialog ref={retreatDialog} className="eclipse-retreat-dialog" aria-labelledby="eclipse-retreat-title"
              aria-describedby="eclipse-retreat-detail">
              <h4 id="eclipse-retreat-title">Return to the Citadel?</h4>
              <p id="eclipse-retreat-detail">You’ll leave {loot} behind. Any Shadows you recruited will come with you.</p>
              <div className="eclipse-actions">
                <button type="button" onClick={() => retreatDialog.current?.close()}>Stay</button>
                <button type="button" className="eclipse-primary" disabled={busy} onClick={() => {
                  retreatDialog.current?.close();
                  if (state.revision !== retreatRevision.current) {
                    setError('Your expedition changed. Check your progress before retreating.');
                    return;
                  }
                  void act('leave');
                }}>Confirm retreat</button>
              </div>
            </dialog>
          </>}
        </div>
      </div>
      <p className="eclipse-log" role="status">{state.message}</p>
      {error && <p className="eclipse-error" role="alert">{error}</p>}
    </div>

    {!run && <>
      {state.tower > 0 && <aside className="eclipse-tower">
        <img src="/eclipse/tower.webp" alt="The restored watchtower lit above a sea of fog" />
        <div><Flame size={18}/><h3>{state.tower === 2 ? 'The long light' : 'The watchtower burns'}</h3>
          <p>{state.tower === 2 ? 'You can see the outline of the outer islands.' : 'The lens cuts through the fog. Prism Edge is ready to equip.'}</p></div>
      </aside>}
      {state.tower > 0 && <section className="eclipse-workshop" aria-label="Citadel workshop">
        <header><h3>Citadel workshop</h3><span><img src="/eclipse/tideglass.webp" alt="" /> {state.tideglass} Tideglass</span></header>
        <div className="eclipse-buildings">
          {state.buildings.map(building => <article key={building.id}>
            <img src={'/eclipse/' + (building.id === 'forge' ? 'tideforge' : 'harbor') + '.webp'} alt="" loading="lazy" />
            <div>
              <h4>{building.name}</h4>
              <p>{building.level ? `Level ${building.level} · ${building.current}` : building.next?.effect}</p>
              {building.next && building.level > 0 && <p>{building.next.effect}</p>}
              {building.next && <button className="eclipse-primary" disabled={busy || state.tideglass < building.next.cost}
                onClick={() => void act('upgrade', building.id)}>{building.level ? 'Upgrade' : 'Build'} {building.name} · {building.next.cost} Tideglass</button>}
            </div>
          </article>)}
        </div>
      </section>}
      <section className="eclipse-prep" aria-label="Expedition preparation">
        <div>
          <h3>Shadows</h3>
          {state.roster.map(shadow => <article key={shadow.id} className="eclipse-loadout">
            {shadow.recruited && <img src={'/eclipse/' + (shadow.id === 'keeper' ? 'guardian-figure' : shadow.id) + '.webp'} alt="" />}
            <div><h4>{shadow.recruited ? shadow.name : 'Undiscovered Shadow'}</h4>
              <p>{shadow.recruited ? shadow.detail : (shadow.hint || 'Read the journal and use Wick in Mirror Form to uncover this Shadow.')}</p></div>
            {shadow.recruited && <button disabled={busy} aria-pressed={shadow.assigned} aria-label={'Take ' + shadow.name} onClick={() => void act('assign', shadow.id)}>{shadow.assigned ? 'In squad' : 'Add'}</button>}
          </article>)}
        </div>
        <div>
          <h3>Memories</h3>
          {state.memories.map(memory => <article className="eclipse-loadout" key={memory.id}>
            <div><h4>{memory.name}</h4><p>{memory.unlocked ? memory.detail : memory.id === 'pike' ? 'Build the Tideforge to unlock it.' : 'Restore the watchtower to unlock it.'}</p></div>
            <button disabled={busy || !memory.unlocked || memory.equipped} onClick={() => void act('equip', memory.id)}>{memory.equipped ? 'Equipped' : memory.unlocked ? 'Equip' : 'Locked'}</button>
          </article>)}
        </div>
      </section>
    </>}
  </section>;
}
