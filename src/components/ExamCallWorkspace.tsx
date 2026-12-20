
import { useMemo, useState, type FormEvent } from 'react';
import { callStatuses, courseMatches, type CallStatus, type ExamDateRow } from './examCalls';
import { compareExamCalls, groupExamCalls, localDay, type CourseTarget, type ExamPath, type StudyBlock } from './examCallPlanner';

type Settings = { included: boolean; choice: number; blocks: number };
const defaultSettings = { included: true, choice: 0, blocks: 4 };
const displayDate = (date: string) => new Date(date + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const plural = (count: number, word: string) => count + ' ' + word + (count === 1 ? '' : 's');

export function ExamCallWorkspace({ calls, existing, disabled, onUse, onUpdate }: {
  calls: ExamDateRow[];
  existing: StudyBlock[];
  disabled: boolean;
  onUse: (path: ExamPath) => void;
  onUpdate: (row: ExamDateRow) => Promise<void>;
}) {
  const groups = useMemo(() => groupExamCalls(calls), [calls]);
  const [settings, setSettings] = useState<Record<string, Settings>>({});
  const [query, setQuery] = useState('');
  const [first, setFirst] = useState(() => localDay(new Date()));
  const [time, setTime] = useState('18:00');
  const [minutes, setMinutes] = useState(45);
  const [perDay, setPerDay] = useState(1);
  const [weekdays, setWeekdays] = useState(false);
  const [includeUnconfirmed, setIncludeUnconfirmed] = useState(true);
  const [paths, setPaths] = useState<ExamPath[]>([]);
  const [error, setError] = useState('');
  const today = localDay(new Date());
  const editable = calls.filter(call => call.inSession || call.date >= today);
  const choices = [...groups].map(([title, dates]) => ({
    title, calls: dates, ...(settings[title] ?? defaultSettings),
  }));
  const selected = choices.filter(course => course.included);

  function patch(title: string, value: Partial<Settings>) {
    setSettings(previous => ({ ...previous, [title]: { ...(previous[title] ?? defaultSettings), ...value } }));
    setPaths([]);
  }

  function applyQuery() {
    const terms = query.split(/[,;\n]+/).map(term => term.trim()).filter(Boolean);
    const unmatched = terms.filter(term => !choices.some(course => courseMatches(course.title, term)));
    setPaths([]);
    if (unmatched.length) { setError('No matching current-session courses for ' + unmatched.join(', ') + '.'); return; }
    setError('');
    if (!terms.length) return;
    setSettings(previous => Object.fromEntries(choices.map(course => [
      course.title,
      { ...(previous[course.title] ?? defaultSettings), included: terms.some(term => courseMatches(course.title, term)) },
    ])));
  }

  function compare(event: FormEvent) {
    event.preventDefault();
    setError(''); setPaths([]);
    const targets: CourseTarget[] = selected;
    if (targets.length < 1 || targets.length > 8) { setError('Choose between one and eight courses.'); return; }
    if (targets.some(target => !Number.isInteger(target.blocks) || target.blocks < 1 || target.blocks > 12) ||
        targets.reduce((sum, target) => sum + target.blocks, 0) > 40) {
      setError('Choose 1–12 prep blocks per course and up to 40 overall.'); return;
    }
    const result = compareExamCalls(targets, { first, time, minutes, perDay, weekdays, includeUnconfirmed, existing });
    if (result.unavailable.length) { setError('No eligible call for ' + result.unavailable.join(', ') + '. Try automatic selection or allow tentative dates.'); return; }
    setPaths(result.paths);
  }

  async function change(row: ExamDateRow) {
    setPaths([]); setError('');
    try { await onUpdate(row); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Couldn’t update the exam call.'); }
  }

  return <div className="vault-stack">
    <section className="vault-question" aria-labelledby="compare-calls-title">
      <h4 id="compare-calls-title">Compare exam calls</h4>
      <p className="vault-muted">Choose your courses and estimate the prep blocks you still need. The planner checks your agenda, booking status, and spacing between exams. Automatic compares the next two eligible calls per course.</p>
      {choices.length > 0 ? <>
        <div className="vault-fields vault-call-search">
          <label>Courses to plan<input value={query} onChange={event => setQuery(event.target.value)} placeholder="Internet, cloud, arc, database" /></label>
          <button type="button" disabled={disabled || !query.trim()} onClick={applyQuery}>Select courses</button>
        </div>
        <form className="vault-stack" onSubmit={compare} onChange={() => setPaths([])}>
          <div className="vault-call-grid">
            {choices.map(course => <fieldset key={course.title} className="vault-call-card" disabled={disabled}>
              <label className="vault-check"><input type="checkbox" checked={course.included}
                onChange={event => patch(course.title, { included: event.target.checked })} /><strong>{course.title}</strong></label>
              <p className="vault-muted">{course.calls.filter(call => call.date >= today).map(call => displayDate(call.date) + ' · ' + call.status).join(' / ')}</p>
              {course.included && <div className="vault-fields">
                <label>Call<select value={course.choice} aria-label={course.title + ' call'} onChange={event => patch(course.title, { choice: Number(event.target.value) })}>
                  <option value={0}>Automatic</option>
                  {course.calls.filter(call => call.date >= today).map(call => <option key={`${call.number}|${call.date}|${call.time}`} value={call.number}>
                    Call {call.number} · {displayDate(call.date)}
                  </option>)}
                </select></label>
                <label>Prep blocks needed<input required type="number" min={1} max={12} value={Number.isNaN(course.blocks) ? '' : course.blocks}
                  onChange={event => patch(course.title, { blocks: event.target.valueAsNumber })} /></label>
              </div>}
            </fieldset>)}
          </div>
          <fieldset className="vault-fields" disabled={disabled}>
            <legend>Study availability</legend>
            <label>Start date<input type="date" min={today} required value={first} onChange={event => setFirst(event.target.value)} /></label>
            <label>Available from<input type="time" required value={time} onChange={event => setTime(event.target.value)} /></label>
            <label>Minutes per block<input type="number" min={5} max={240} required value={Number.isNaN(minutes) ? '' : minutes} onChange={event => setMinutes(event.target.valueAsNumber)} /></label>
            <label>Blocks per day<select value={perDay} onChange={event => setPerDay(Number(event.target.value))}>
              {[1, 2, 3].map(count => <option key={count}>{count}</option>)}
            </select></label>
          </fieldset>
          <label className="vault-check"><input type="checkbox" checked={weekdays} onChange={event => setWeekdays(event.target.checked)} /> Weekdays only</label>
          <label className="vault-check"><input type="checkbox" checked={includeUnconfirmed} onChange={event => setIncludeUnconfirmed(event.target.checked)} /> Include tentative calls marked Unavailable or Unknown</label>
          <div className="vault-actions"><button type="submit" className="vault-primary" disabled={disabled || !selected.length}>Compare paths</button></div>
        </form>
      </> : <p>Add exam calls from a photo or move saved calls into the current plan.</p>}
      {error && <p role="alert" className="vault-notice">{error}</p>}
      {paths.length > 0 && <div className="vault-call-grid" aria-live="polite">
        {paths.map(path => <article className="vault-call-card vault-stack" key={path.label}>
          <div>
            <h4>{path.label}</h4>
            <p className="vault-muted">{path.label === 'Recommended' ? 'Prioritizes prep coverage and booking status.' : 'Looks for more space between exams.'}</p>
          </div>
          <ul className="vault-call-choices">
            {path.calls.map(({ call, requested, placed }) => {
              const fallback = call.number === 1 ? groups.get(call.title)?.find(candidate => candidate.number === 2) : undefined;
              return <li key={call.title}>
                <strong>{call.title}</strong>
                <span>Call {call.number} · {displayDate(call.date)}{call.time && ' at ' + call.time} · {call.status}</span>
                <small>{placed} of {plural(requested, 'prep block')} scheduled</small>
                {fallback && <small>Backup · {displayDate(fallback.date)} · {fallback.status}</small>}
              </li>;
            })}
          </ul>
          {!!path.unconfirmed && <p className="vault-notice">{plural(path.unconfirmed, 'tentative call')}. Check booking before changing your current reservations.</p>}
          {!!path.sameDay && <p className="vault-notice">Some exams share a date. Verify that their times allow you to sit both.</p>}
          {!!path.closeCalls && <p className="vault-muted">{plural(path.closeCalls, 'short gap')} of fewer than 3 days between exams.</p>}
          {!!path.missing && <p className="vault-notice">{plural(path.missing, 'prep block')} could not fit. Try adding availability or choosing a later call.</p>}
          <button type="button" disabled={disabled || path.blocks.length === 0} onClick={() => onUse(path)}>Review {plural(path.blocks.length, 'study block')}</button>
        </article>)}
      </div>}
    </section>
    {editable.length > 0 && <details className="vault-question">
      <summary>Manage saved calls</summary>
      <div className="vault-stack">
        {editable.map(call => <div className="vault-call-card vault-fields" key={`${call.title}|${call.date}|${call.time}|${call.status}`}>
          <div><strong>{call.title}</strong><p className="vault-muted">{displayDate(call.date)}{call.time && ' · ' + call.time}</p></div>
          <label>Booking status<select disabled={disabled} value={call.status}
            onChange={event => void change({ ...call, status: event.target.value as CallStatus })}>
            {callStatuses.map(status => <option key={status}>{status}</option>)}
          </select></label>
          <label>Exam session<select disabled={disabled} value={call.inSession ? 'current' : 'later'}
            onChange={event => void change({ ...call, inSession: event.target.value === 'current' })}>
            <option value="current">Current plan</option><option value="later">Later session</option>
          </select></label>
        </div>)}
      </div>
    </details>}
  </div>;
}
