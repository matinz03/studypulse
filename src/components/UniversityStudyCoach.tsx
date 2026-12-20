import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BookmarkPlus, CalendarDays, Check, Copy, Send } from 'lucide-react';
import { ExamPhotoImport } from './ExamPhotoImport';
import { ExamCallWorkspace } from './ExamCallWorkspace';
import { MarkdownContent } from './MarkdownContent';
import type { ExamDateRow } from './examCalls';
import type { StudyBlock as Block } from './examCallPlanner';
import { vaultUrl, type LectureContext, type VaultFetch } from './UniversityExamWorkspace';

type Message = { role: 'user' | 'assistant'; content: string; sources?: Source[] };
type Source = { id: number; title: string; url: string };
type Agenda = { blocks: Block[]; goals: { title: string; subject: string; date: string }[]; topics: { title: string; missed: number }[] };
const university = 'https://university.matinz03.tech';
const dateText = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const inputTime = (time: number) => {
  const date = new Date(time);
  return new Date(time - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

async function ask(apiFetch: VaultFetch, messages: Message[], signal: AbortSignal, onText?: (text: string) => void, lecture?: LectureContext) {
  const transcript = messages.map(({ role, content }) => ({ role, content }));
  if (lecture) {
    const last = transcript[transcript.length - 1];
    last.content = 'Current public University lecture: ' + lecture.course + ' / ' + lecture.title + '.\n\n' + last.content;
  }
  const response: Response = await apiFetch(vaultUrl + '/chat', {
    method: 'POST', signal, body: JSON.stringify({ messages: transcript }),
  }, true);
  const reader = response.body?.getReader();
  if (!reader) throw new Error('The University assistant could not respond.');
  const decoder = new TextDecoder();
  let buffer = '', text = '', done = false;
  let sources: Source[] = [];
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      buffer += decoder.decode(part.value, { stream: true });
      const chunks = buffer.split('\n\n');
      buffer = chunks.pop() ?? '';
      for (const chunk of chunks) {
        if (!chunk.startsWith('data: ')) continue;
        let event: { type?: string; error?: string; sources?: Source[]; text?: string };
        try { event = JSON.parse(chunk.slice(6)); } catch { continue; }
        if (event.type === 'error') throw new Error(event.error);
        if (event.type === 'sources' && Array.isArray(event.sources)) sources = event.sources.filter((s: Source) =>
          typeof s.url === 'string' && s.url.startsWith('/') && !s.url.startsWith('//') && !s.url.includes('\\'));
        if (event.type === 'token') {
          text += event.text;
          onText?.(text);
        }
        if (event.type === 'done') done = true;
      }
    }
  } finally { reader.releaseLock(); }
  if (!done || !text.trim()) throw new Error('The assistant response was interrupted. Try again.');
  return { text, sources };
}

function buildSlots(agenda: Agenda, first: string, time: string, minutes: number, days: number, weekdays: boolean, subject: string, lecture?: LectureContext, examDate?: string) {
  const blocks: Block[] = [];
  const topics = [...new Set([lecture?.title, ...agenda.topics.map(topic => topic.title)].filter(Boolean))];
  const goal = agenda.goals.find(item => (!examDate || item.date === examDate) &&
    (!subject || item.subject.toLowerCase().includes(subject.toLowerCase())));
  const deadline = examDate || goal?.date;
  const initial = new Date(first + 'T' + time);
  if (!Number.isFinite(initial.valueOf())) return blocks;
  for (let i = 0; i < days; i++) {
    const date = new Date(initial);
    date.setDate(initial.getDate() + i);
    if (weekdays && (date.getDay() === 0 || date.getDay() === 6)) continue;
    if (deadline && dateText(date) >= deadline) continue;
    const start = date.valueOf(), end = start + minutes * 60_000;
    if (start < Date.now() || agenda.blocks.some(block => block.start < end && block.end > start)) continue;
    const focus = topics.length ? topics[blocks.length % topics.length] : '';
    blocks.push({
      title: subject || goal?.subject || focus || 'Study review',
      focus: focus
        ? 'Recall the main ideas without notes, then retry missed questions on ' + focus + '.'
        : 'Start with closed-book recall, practice questions, then review missed answers.',
      start, end,
    });
  }
  return blocks;
}

export function UniversityStudyCoach({ apiFetch, active, lecture, onClearLecture, onOpenVault, onExamDatesImported, onSaveNote, planSubject, onPlanSubjectConsumed }: {
  apiFetch: VaultFetch;
  active: boolean;
  lecture?: LectureContext;
  onClearLecture: () => void;
  onOpenVault: () => void;
  onExamDatesImported: () => Promise<void>;
  onSaveNote?: (payload: { subjectName: string; title: string; contentMd: string }) => Promise<void>;
  planSubject?: string;
  onPlanSubjectConsumed?: () => void;
}) {
  const [agenda, setAgenda] = useState<Agenda>();
  const [view, setView] = useState<'chat' | 'plan' | 'calls'>('chat');
  const [calls, setCalls] = useState<ExamDateRow[]>([]);
  const [history, setHistory] = useState<Message[]>([]);
  const [partial, setPartial] = useState('');
  const [prompt, setPrompt] = useState('');
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [savedIdx, setSavedIdx] = useState<number | null>(null);
  const lastDraftRef = useRef<string | undefined>(undefined);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [first, setFirst] = useState(() => { const date = new Date(); date.setDate(date.getDate() + 1); return dateText(date); });
  const [time, setTime] = useState('18:00');
  const [days, setDays] = useState(7);
  const [minutes, setMinutes] = useState(45);
  const [weekdays, setWeekdays] = useState(false);
  const [subject, setSubject] = useState('');
  const [deadline, setDeadline] = useState('');
  const [draft, setDraft] = useState<Block[]>([]);
  const request = useRef<AbortController | null>(null);
  const draftHeading = useRef<HTMLHeadingElement>(null);
  const focusDraft = useRef(false);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const refresh = async () => setAgenda(await apiFetch(vaultUrl + '/agenda'));
  const showError = (reason: unknown) => setError(reason instanceof Error ? reason.message : 'Something went wrong.');

  useEffect(() => {
    if (!active) return;
    let current = true;
    apiFetch(vaultUrl + '/agenda').then(data => { if (current) setAgenda(data); })
      .catch(reason => { if (current) showError(reason); });
    return () => { current = false; };
  }, [apiFetch, active]);
  useEffect(() => {
    if (!active) return;
    let current = true;
    apiFetch(vaultUrl + '/exam-calls').then(data => { if (current) setCalls(data.calls); })
      .catch(reason => { if (current) showError(reason); });
    return () => { current = false; };
  }, [apiFetch, active]);
  useEffect(() => {
    if (view === 'plan' && draft.length && focusDraft.current) {
      focusDraft.current = false;
      draftHeading.current?.focus();
    }
  }, [view, draft]);
  useEffect(() => {
    if (lecture?.promptDraft && lecture.promptDraft !== lastDraftRef.current) {
      lastDraftRef.current = lecture.promptDraft;
      setView('chat');
      setPrompt(lecture.promptDraft);
    }
  }, [lecture?.promptDraft]);
  useEffect(() => {
    if (planSubject) {
      setView('plan');
      setSubject(planSubject);
      onPlanSubjectConsumed?.();
    }
  }, [planSubject, onPlanSubjectConsumed]);
  useEffect(() => () => request.current?.abort(), []);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy || !prompt.trim()) return;
    const next: Message[] = [...history, { role: 'user', content: prompt.trim() }];
    setBusy(true); setError(''); setPartial(''); setPrompt(''); setHistory(next);
    const controller = new AbortController();
    request.current = controller;
    try {
      const result = await ask(apiFetch, next.slice(-9), controller.signal, setPartial, lecture);
      setHistory([...next, { role: 'assistant', content: result.text, sources: result.sources }]);
    } catch (reason) {
      setHistory(history);
      setPrompt(prompt);
      if (!controller.signal.aborted) showError(reason);
    } finally { setPartial(''); setBusy(false); request.current = null; }
  }

  async function draftPlan(available: Agenda, target: string, endDate: string) {
    setError(''); setNotice('');
    const slots = buildSlots(available, first, time, minutes, days, weekdays, target, lecture, endDate);
    setDraft(slots);
    if (!slots.length) {
      setError('No available dates in this window. Try a different start date, time, or subject.');
      setBusy(false);
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    const context = {
      lectureTopics: [...new Set([lecture?.title, ...available.topics.map(topic => topic.title)].filter(Boolean))].slice(0, 5),
      sessions: slots.map((_, index) => ({ index, minutes })),
    };
    try {
      const result = await ask(apiFetch, [{ role: 'user', content:
        'Coach me through these study sessions. Suggest one concrete title and short activity per provided slot, using spaced retrieval, practice, and correction of weak topics. Preserve the slot indexes. Do not invent dates, subjects, or course details. Return only a JSON array with objects shaped {"index":0,"title":"30-minute review","focus":"Recall key terms and answer five questions"}. Study context: ' + JSON.stringify(context) }], controller.signal);
      const content = result.text.trim().replace(/^\x60{3}(?:json)?\s*/i, '').replace(/\s*\x60{3}$/, '');
      const items = JSON.parse(content);
      if (!Array.isArray(items)) throw new Error('Invalid plan format.');
      setDraft(slots.map((slot, index) => {
        const match = items.find(item => item && item.index === index);
        if (typeof match?.title !== 'string' || typeof match?.focus !== 'string' || !match.title.trim() || !match.focus.trim()) return slot;
        return { ...slot, title: match.title.trim().slice(0, 100), focus: match.focus.trim().slice(0, 280) };
      }));
      setNotice('Coach suggestions are ready to review.');
    } catch {
      if (!controller.signal.aborted) setNotice('The assistant couldn’t personalize this draft. The review blocks are ready to edit.');
    } finally { setBusy(false); request.current = null; }
  }

  async function plan(event: FormEvent) {
    event.preventDefault();
    if (agenda && !busy) await draftPlan(agenda, subject.trim() || lecture?.course || '', deadline);
  }

  async function addExamDates(rows: ExamDateRow[]) {
    if (!agenda || busy) return;
    if (rows.some(row => row.date < dateText(new Date()))) throw new Error('Review any exam dates in the past before saving.');
    setBusy(true);
    try {
      await apiFetch(vaultUrl + '/exam-dates', { method: 'POST', body: JSON.stringify({ dates: rows }) });
      void onExamDatesImported();
      const updated: Agenda = await apiFetch(vaultUrl + '/agenda');
      setAgenda(updated);
      const exam = [...rows].sort((a, b) => a.date.localeCompare(b.date))[0];
      setSubject(exam.title.trim()); setDeadline(exam.date);
      setNotice('Exam dates saved. Drafting a plan for the earliest exam.');
      void draftPlan(updated, exam.title.trim(), exam.date);
    } catch (reason) {
      setBusy(false);
      try { await refresh(); } catch { /* The same dates can be retried after reconnecting. */ }
      throw reason;
    }
  }

  async function saveExamCalls(rows: ExamDateRow[], open = false) {
    setBusy(true); setError('');
    try {
      const result = await apiFetch(vaultUrl + '/exam-calls', { method: 'POST', body: JSON.stringify({ calls: rows }) });
      setCalls(result.calls);
      if (open) setView('calls');
    } finally { setBusy(false); }
  }

  async function save() {
    setBusy(true); setError(''); setNotice('');
    try {
      await apiFetch(vaultUrl + '/agenda', { method: 'POST', body: JSON.stringify({ blocks: draft }) });
      setDraft([]);
      await refresh();
      setNotice('Study blocks added to your agenda.');
    } catch (reason) { showError(reason); }
    finally { setBusy(false); }
  }

  function edit(index: number, patch: Partial<Block>) {
    setDraft(blocks => blocks.map((block, i) => i === index ? {...block, ...patch} : block));
  }

  return <section className="vault-section" aria-label="Study Coach">
    <header className="vault-heading"><p>Ask the University tutor or draft study blocks for your StudyPulse agenda. Chat goes to the University assistant and OpenRouter. Keep private information out of your questions.</p></header>
    {lecture && <div className="vault-notice study-context"><span>Current lecture <strong>{lecture.title}</strong></span>
      <div className="vault-actions"><button type="button" onClick={onOpenVault}>Open lecture</button><button type="button" onClick={onClearLecture}>Clear context</button></div></div>}
    <div className="vault-actions">
      <button type="button" aria-pressed={view === 'chat'} disabled={busy} onClick={() => { setError(''); setView('chat'); }}>Ask University</button>
      <button type="button" aria-pressed={view === 'plan'} disabled={busy} onClick={() => { setError(''); setView('plan'); }}><CalendarDays size={16}/> Study plan</button>
      <button type="button" aria-pressed={view === 'calls'} disabled={busy} onClick={() => { setError(''); setView('calls'); }}>Exam calls</button>
      {busy && request.current && <button type="button" onClick={() => request.current?.abort()}>Stop assistant</button>}
    </div>
    {error && <p role="alert" className="vault-notice">{error}</p>}
    {agenda && <div hidden={view !== 'calls'}>
      <ExamCallWorkspace calls={calls} existing={agenda.blocks} disabled={busy}
        onUpdate={row => saveExamCalls([row])}
        onUse={path => {
          setDraft(path.blocks);
          setNotice(path.unconfirmed ? 'Review these study blocks. Some target calls still need booking confirmation.' : 'Review your study blocks before adding them to the agenda.');
          focusDraft.current = true;
          setView('plan');
        }} />
      {!calls.length && <div className="vault-actions">
        <button type="button" onClick={() => setView('plan')}>Import an exam photo</button>
      </div>}
    </div>}
    {view === 'chat' && <>
      {history.length === 0 && !busy && !partial && (
        <div className="vault-actions" role="group" aria-label="Starter prompts">
          {[
            lecture ? `Summarize the core concepts of ${lecture.title}` : 'Explain how OSPF and BGP differ',
            lecture ? `Quiz me with 3 exam-style questions on ${lecture.title}` : 'Quiz me with 3 exam-style IPv4 questions',
            'List the most common exam traps and how to avoid them',
          ].map((starter) => (
            <button key={starter} type="button" onClick={() => setPrompt(starter)}>
              {starter}
            </button>
          ))}
        </div>
      )}
      {history.map((item, index) => <div key={index} className="vault-message" data-role={item.role}>
        <div className="vault-msg-head">
          <strong>
            {item.role === 'user' ? 'You' : 'University assistant'}
            {item.role === 'assistant' && (
              <span className="vault-muted" style={{ fontWeight: 500, fontSize: '.75rem', marginLeft: 8 }}>
                {item.content.trim() ? item.content.trim().split(/\s+/).length : 0}w
              </span>
            )}
          </strong>
          {item.role === 'assistant' && (
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              {onSaveNote && (
                <button type="button" aria-label="Save response to notes" onClick={async () => {
                  try {
                    await onSaveNote({
                      subjectName: (lecture?.course || subject || 'Study Coach').slice(0, 60),
                      title: (lecture?.title ? `Coach: ${lecture.title}` : 'Study Coach Note').slice(0, 120),
                      contentMd: item.content.slice(0, 4000),
                    });
                    setSavedIdx(index);
                    window.setTimeout(() => setSavedIdx(current => (current === index ? null : current)), 1800);
                  } catch (reason) { showError(reason); }
                }}>
                  {savedIdx === index ? <Check size={13} aria-hidden="true" /> : <BookmarkPlus size={13} aria-hidden="true" />}
                  <span>{savedIdx === index ? 'Saved' : 'Save'}</span>
                </button>
              )}
              <button type="button" aria-label="Copy assistant response" onClick={async () => {
                try {
                  await navigator.clipboard.writeText(item.content);
                  setCopiedIdx(index);
                  window.setTimeout(() => setCopiedIdx(current => (current === index ? null : current)), 1600);
                } catch { /* ignore clipboard errors */ }
              }}>
                {copiedIdx === index ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                <span>{copiedIdx === index ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          )}
        </div>
        {item.role === 'assistant' ? <MarkdownContent text={item.content} baseUrl={university} /> : <p>{item.content}</p>}
        {!!item.sources?.length && <ul className="vault-md-sources">{item.sources.map(source => <li key={source.id}>
          <a href={university + source.url} target="_blank" rel="noopener noreferrer">[{source.id}] {source.title}</a></li>)}</ul>}
      </div>)}
      {history.length > 0 && history.at(-1)?.role === 'assistant' && !busy && !partial && (
        <div className="vault-actions" role="group" aria-label="Follow-up prompts">
          {['Give a concrete example', 'Explain it even simpler', 'Quiz me with 2 questions on this'].map((chip) => (
            <button key={chip} type="button" onClick={() => setPrompt(chip)}>{chip}</button>
          ))}
        </div>
      )}
      {partial ? <div className="vault-message"><strong>University assistant</strong><MarkdownContent text={partial} baseUrl={university} /></div> : busy && <p role="status">Thinking…</p>}
      <form className="vault-stack" onSubmit={send}>
        <label>Question<textarea value={prompt} maxLength={4000} rows={3} onChange={event => setPrompt(event.target.value)} onKeyDown={event => {
          if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) {
            event.preventDefault();
            if (!busy && prompt.trim()) void send(event as unknown as FormEvent);
          }
        }} placeholder="Explain how OSPF and BGP differ (Ctrl+Enter to send)" /></label>
        <div className="vault-actions"><button type="submit" className="vault-primary" disabled={busy || !prompt.trim()}><Send size={16}/> Send</button>
          {prompt.length > 0 && !busy && <button type="button" onClick={() => setPrompt('')}>Clear</button>}
          <span className="vault-muted" style={{ fontSize: '.78rem', marginLeft: 'auto', alignSelf: 'center', fontVariantNumeric: 'tabular-nums' }}>
            {prompt.trim() ? prompt.trim().split(/\s+/).length : 0} words · {prompt.length}/4000
          </span>
          {history.length > 0 && <button type="button" onClick={() => {
            const md = [
              `# Study Coach Conversation${lecture ? ' — ' + lecture.title : ''}`,
              '',
              ...history.map(m => `## ${m.role === 'user' ? 'You' : 'Study Coach'}\n\n${m.content}\n`),
            ].join('\n');
            const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `study-coach-${new Date().toISOString().slice(0, 10)}.md`;
            a.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}>Export (.md)</button>}
          {history.length > 0 && <button type="button" disabled={busy} onClick={() => setHistory([])}>Clear chat</button>}</div>
      </form>
    </>}
    <div className="vault-stack" hidden={view !== 'plan'}>
      {notice && <p role="status" className="vault-notice">{notice}</p>}
      {agenda ? <form className="vault-stack" onSubmit={plan}>
        <p className="vault-muted">Times use {zone}. The coach skips overlaps in your StudyPulse agenda. Dates, availability, and exam goals stay in StudyPulse.</p>
        <div className="vault-fields">
          <label>Subject or goal<input value={subject} maxLength={100} onChange={e => { setSubject(e.target.value); setDeadline(''); }}
            placeholder={lecture?.course || agenda.goals[0]?.subject || 'e.g. Internet Architecture'} /></label>
          {agenda.goals.length > 0 && <label>Plan toward an exam<select value={deadline ? subject + '|' + deadline : ''}
            onChange={e => {
              const chosen = agenda.goals.find(goal => goal.subject + '|' + goal.date === e.target.value);
              if (chosen) { setSubject(chosen.subject); setDeadline(chosen.date); }
              else { setSubject(''); setDeadline(''); }
            }}>
            <option value="">Choose exam</option>
            {agenda.goals.map((goal, index) => <option key={index} value={goal.subject + '|' + goal.date}>{goal.title} · {goal.date}</option>)}
          </select></label>}
          <label>Start date<input type="date" min={dateText(new Date())} required value={first} onChange={e => setFirst(e.target.value)} /></label>
          <label>Available from<input type="time" required value={time} onChange={e => setTime(e.target.value)} /></label>
          <label>Minutes per block<input type="number" min={5} max={240} required value={minutes} onChange={e => { if (Number.isFinite(e.target.valueAsNumber)) setMinutes(e.target.valueAsNumber); }} /></label>
          <label>Days to plan<input type="number" min={1} max={14} required value={days} onChange={e => { if (Number.isFinite(e.target.valueAsNumber)) setDays(e.target.valueAsNumber); }} /></label>
        </div>
        <label className="vault-check"><input type="checkbox" checked={weekdays} onChange={e => setWeekdays(e.target.checked)} /> Weekdays only</label>
        <div className="vault-actions"><button type="submit" className="vault-primary" disabled={busy}>Draft study plan</button></div>
        {busy && draft.length > 0 && <p role="status">Adding coach suggestions…</p>}
      </form> : <p>Loading your agenda…</p>}
      {draft.length > 0 && <div className="vault-stack"><h4 tabIndex={-1} ref={draftHeading}>Review draft</h4>
        {draft.map((block, i) => <div key={i} className="vault-question">
          <div className="vault-fields">
            <label>Title<input maxLength={100} value={block.title} disabled={busy} onChange={e => edit(i, {title: e.target.value})} /></label>
            <label>Starts<input type="datetime-local" value={inputTime(block.start)} disabled={busy} onChange={e => {
              const start = new Date(e.target.value).valueOf();
              if (Number.isFinite(start)) edit(i, {start, end: start + (block.end - block.start)});
            }} /></label>
            <label>Minutes<input type="number" min={5} max={240} value={Math.round((block.end - block.start) / 60000)} disabled={busy}
              onChange={e => { if (e.target.valueAsNumber >= 5 && e.target.valueAsNumber <= 240) edit(i, {end: block.start + e.target.valueAsNumber * 60000}); }} /></label>
          </div>
          <label>Focus<textarea maxLength={280} value={block.focus} disabled={busy} onChange={e => edit(i, {focus: e.target.value})} /></label>
          <button type="button" disabled={busy} onClick={() => setDraft(blocks => blocks.filter((_, n) => n !== i))}>Remove draft block</button>
        </div>)}
        <div className="vault-actions"><button type="button" className="vault-primary" disabled={busy} onClick={() => void save()}>Save to agenda</button></div>
      </div>}
      {agenda && <ExamPhotoImport disabled={busy} onUseDates={addExamDates} onCompare={rows => saveExamCalls(rows, true)} />}
      <div className="vault-stack"><h4>Your agenda</h4>
        {agenda && !agenda.blocks.length && <p>No study blocks scheduled yet.</p>}
        {agenda?.blocks.map(block => <div className="vault-question" key={block.id}>
          <strong>{block.title}</strong><p>{new Date(block.start).toLocaleString()} · {Math.round((block.end - block.start) / 60000)} min</p><p>{block.focus}</p>
          <button type="button" disabled={busy} onClick={async () => {
            setBusy(true); setError('');
            try { await apiFetch(vaultUrl + '/agenda/' + block.id, { method: 'DELETE' }); await refresh(); }
            catch (reason) { showError(reason); } finally { setBusy(false); }
          }}>Remove block</button>
        </div>)}
      </div>
    </div>
  </section>;
}
