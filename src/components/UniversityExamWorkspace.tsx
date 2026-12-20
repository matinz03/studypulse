import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, ClipboardCheck, Copy, Download, Flag, Printer, Search, X } from 'lucide-react';
import { MarkdownContent } from './MarkdownContent';

export type VaultFetch = (url: string, init?: RequestInit, raw?: boolean) => Promise<any>;
export const vaultUrl = '/api/university/vault';
export type LectureContext = { course: string; title: string };

type Mode = 'practice' | 'exam';
interface Lecture { id: string; title: string; questionCount: number; moodleVerifiedCount: number }
interface Course { course: string; courseSlug: string; lectures: Lecture[] }
interface Question { id: string; prompt: string; options: string[]; verified: boolean; moodleRef: string | null; correctIndex?: number; explanation?: string }
interface Attempt { id: string; mode: Mode; revision: number; startedAt: number; finishedAt: number | null; total: number; score: number | null; answers: Record<string, number>; questions: Question[] }
interface LectureDetails { memo: string; memoUrl: string; attempts: Attempt[]; best: { mode: Mode; score: number }[] }

const label = (mode: Mode) => mode === 'exam' ? 'Exam' : 'Practice';

export function UniversityExamWorkspace({ apiFetch, onLectureContext, onOpenCoach }: {
  apiFetch: VaultFetch;
  onLectureContext: (lecture: LectureContext) => void;
  onOpenCoach: () => void;
}) {
  const [courses, setCourses] = useState<Course[]>();
  const [selected, setSelected] = useState<{ course: Course; lecture: Lecture }>();
  const [details, setDetails] = useState<LectureDetails>();
  const [attempt, setAttempt] = useState<Attempt>();
  const [position, setPosition] = useState(0);
  const [missedOnly, setMissedOnly] = useState(false);
  const [memoOpen, setMemoOpen] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [lectureQuery, setLectureQuery] = useState('');
  const [flagged, setFlagged] = useState<Set<string>>(() => new Set());
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [memoScale, setMemoScale] = useState<'normal' | 'large' | 'xl'>(() => {
    try {
      const saved = localStorage.getItem('studypulse_memo_scale');
      return saved === 'large' || saved === 'xl' ? saved : 'normal';
    } catch { return 'normal'; }
  });
  const [quizNow, setQuizNow] = useState(() => Date.now());
  const [copiedMemo, setCopiedMemo] = useState(false);
  const path = selected ? vaultUrl + '/lectures/' + selected.course.courseSlug + '/' + selected.lecture.id : '';
  const message = (reason: unknown) => setError(reason instanceof Error ? reason.message : 'Something went wrong. Try again.');

  useEffect(() => {
    let current = true;
    apiFetch(vaultUrl + '/catalog').then(result => { if (current) setCourses(result.courses); })
      .catch(reason => { if (current) message(reason); });
    return () => { current = false; };
  }, [apiFetch, retry]);

  useEffect(() => {
    if (!path) return;
    let current = true;
    apiFetch(path).then(result => { if (current) setDetails(result); })
      .catch(reason => { if (current) message(reason); });
    return () => { current = false; };
  }, [path, apiFetch, retry]);

  function open(next: Attempt) {
    setAttempt(next);
    const unanswered = next.finishedAt ? 0 : next.questions.findIndex(question => !Object.hasOwn(next.answers, question.id));
    setPosition(Math.max(0, unanswered));
    setMissedOnly(false);
    setFlagged(new Set());
    setFlaggedOnly(false);
  }

  async function loadAttempt(mode: Mode, id?: string) {
    setBusy(true);
    setError('');
    try {
      const result = id
        ? await apiFetch(vaultUrl + '/attempts/' + id)
        : await apiFetch(path + '/attempts', { method: 'POST', body: JSON.stringify({ mode }) });
      open(result.attempt);
    } catch (reason) { message(reason); }
    finally { setBusy(false); }
  }

  async function update(action: 'answer' | 'submit', questionId?: string, option?: number | null) {
    if (!attempt || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await apiFetch(vaultUrl + '/attempts/' + attempt.id, {
        method: 'PATCH', body: JSON.stringify({ action, questionId, option, revision: attempt.revision }),
      });
      setAttempt(result.attempt);
      setConfirmSubmit(false);
      if (result.conflict) {
        setError('This attempt was updated on another device. The latest answers are now shown.');
      } else if (action === 'answer' && attempt.mode === 'exam' && option !== null && !result.attempt.finishedAt) {
        setPosition(current => (current + 1 < result.attempt.questions.length ? current + 1 : current));
      }
    } catch (reason) { message(reason); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    if (!attempt || attempt.finishedAt) return;
    const id = window.setInterval(() => setQuizNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [attempt]);

  function cycleMemoScale() {
    setMemoScale(curr => {
      const next = curr === 'normal' ? 'large' : curr === 'large' ? 'xl' : 'normal';
      try { localStorage.setItem('studypulse_memo_scale', next); } catch { /* ignore */ }
      return next;
    });
  }

  const missed = attempt?.questions.filter(q => q.correctIndex !== undefined &&
    Object.hasOwn(attempt.answers, q.id) && attempt.answers[q.id] !== q.correctIndex) ?? [];
  const correctTotal = attempt?.finishedAt
    ? attempt.questions.filter(q => q.correctIndex !== undefined && attempt.answers[q.id] === q.correctIndex).length
    : 0;
  const skippedTotal = attempt?.finishedAt
    ? Math.max(0, attempt.total - Object.keys(attempt.answers).length)
    : 0;
  const accuracyPct = attempt?.finishedAt && attempt.total > 0
    ? Math.round((correctTotal / attempt.total) * 100)
    : 0;
  const elapsedQuizSec = attempt
    ? Math.max(0, Math.floor(((attempt.finishedAt ?? quizNow) - attempt.startedAt) / 1000))
    : 0;
  const elapsedQuizText = `${String(Math.floor(elapsedQuizSec / 60)).padStart(2, '0')}:${String(elapsedQuizSec % 60).padStart(2, '0')}`;
  const nextUnansweredIdx = attempt && !attempt.finishedAt && !missedOnly && !flaggedOnly
    ? attempt.questions.findIndex((q, idx) => idx > safePos && !Object.hasOwn(attempt.answers, q.id))
    : -1;
  const fallbackUnansweredIdx = attempt && !attempt.finishedAt && !missedOnly && !flaggedOnly && nextUnansweredIdx === -1
    ? attempt.questions.findIndex(q => !Object.hasOwn(attempt.answers, q.id))
    : nextUnansweredIdx;

  async function copyMemo() {
    if (!details?.memo) return;
    try {
      await navigator.clipboard.writeText(details.memo);
      setCopiedMemo(true);
      window.setTimeout(() => setCopiedMemo(false), 1800);
    } catch { /* ignore */ }
  }
  const flaggedQuestions = attempt?.questions.filter(q => flagged.has(q.id)) ?? [];
  const questions = missedOnly ? missed : flaggedOnly ? flaggedQuestions : attempt?.questions ?? [];
  const safePos = Math.min(position, Math.max(0, questions.length - 1));
  const question = questions[safePos];
  const selectedAnswer = question && attempt?.answers[question.id];
  const isFlagged = Boolean(question && flagged.has(question.id));

  function toggleFlag(questionId: string) {
    setFlagged(current => {
      const next = new Set(current);
      if (next.has(questionId)) next.delete(questionId);
      else next.add(questionId);
      return next;
    });
  }

  function exportMissedMarkdown() {
    if (!attempt || !missed.length) return;
    const title = selected?.lecture.title || 'Quiz Review';
    const lines = [
      `# Missed Questions — ${title}`,
      '',
      `> Score: ${attempt.score} / ${attempt.total} · ${missed.length} missed · Exported ${new Date().toISOString().slice(0, 10)}`,
      '',
    ];
    missed.forEach((q, idx) => {
      const picked = attempt.answers[q.id];
      lines.push(`## ${idx + 1}. ${q.prompt}`);
      lines.push('');
      if (picked !== undefined && q.options[picked] !== undefined) {
        lines.push(`- **Your answer:** ${String.fromCharCode(65 + picked)}. ${q.options[picked]}`);
      }
      if (q.correctIndex !== undefined && q.options[q.correctIndex] !== undefined) {
        lines.push(`- **Correct answer:** ${String.fromCharCode(65 + q.correctIndex)}. ${q.options[q.correctIndex]}`);
      }
      if (q.explanation) lines.push(`- **Explanation:** ${q.explanation}`);
      lines.push('');
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/[^a-zA-Z0-9_-]+/g, '_')}_missed.md`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const answeredCount = attempt ? Object.keys(attempt.answers).length : 0;
  const avgSecPerQ = attempt && answeredCount > 0 ? Math.round(elapsedQuizSec / answeredCount) : null;
  const answeredPct = attempt && attempt.total > 0 ? Math.round((answeredCount / attempt.total) * 100) : 0;
  const normalizedQuery = lectureQuery.trim().toLowerCase();
  const filteredCourses = courses?.map(course => ({
    ...course,
    lectures: normalizedQuery
      ? course.lectures.filter(l => l.title.toLowerCase().includes(normalizedQuery) || course.course.toLowerCase().includes(normalizedQuery))
      : course.lectures,
  })).filter(course => course.lectures.length > 0);

  useEffect(() => {
    if (!attempt) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
      if (event.key === 'ArrowLeft' && questions.length > 1) setPosition(n => Math.max(0, n - 1));
      else if (event.key === 'ArrowRight' && questions.length > 1) setPosition(n => Math.min(questions.length - 1, n + 1));
      else if (event.key.toLowerCase() === 'f' && !event.ctrlKey && !event.metaKey && !event.altKey && question) {
        event.preventDefault();
        toggleFlag(question.id);
      } else if (question && !busy && !attempt.finishedAt && question.correctIndex === undefined && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const lower = event.key.toLowerCase();
        const optIdx = ['a', 'b', 'c', 'd'].indexOf(lower) !== -1
          ? ['a', 'b', 'c', 'd'].indexOf(lower)
          : ['1', '2', '3', '4'].indexOf(lower);
        if (optIdx >= 0 && optIdx < question.options.length) {
          event.preventDefault();
          const picked = attempt.answers[question.id] === optIdx;
          void update('answer', question.id, picked ? null : optIdx);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [attempt, questions.length, question, busy]);

  return <section className="vault-section" aria-label="University Exams">
    {error && <div role="alert" className="vault-notice">{error} {!attempt
      ? <button type="button" onClick={() => { setError(''); setRetry(n => n + 1); }}>Retry</button>
      : <button type="button" onClick={() => setError('')}>Dismiss</button>}</div>}
    {!selected && <>
      <header className="vault-heading"><h3>University Exams</h3><p>Review lecture memos, practice questions, or take an exam. Your progress follows your account.</p></header>
      {courses && courses.some(c => c.lectures.length > 3) && (
        <div className="vault-search-bar" role="search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            placeholder="Filter lectures by title..."
            aria-label="Filter lectures"
            value={lectureQuery}
            onChange={e => setLectureQuery(e.target.value)}
          />
          {lectureQuery && (
            <button type="button" className="vault-search-clear" aria-label="Clear lecture filter" onClick={() => setLectureQuery('')}>
              <X size={14} />
            </button>
          )}
        </div>
      )}
      {!courses && !error && <p role="status">Loading University courses…</p>}
      {courses && filteredCourses?.length === 0 && (
        <div className="vault-notice">
          No lectures match &ldquo;{lectureQuery.trim()}&rdquo;.{' '}
          <button type="button" onClick={() => setLectureQuery('')}>Clear filter</button>
        </div>
      )}
      {filteredCourses?.map(course => <div key={course.courseSlug} className="vault-stack">
        <h4>{course.course}</h4>
        {course.lectures.map(lecture => <button key={lecture.id} type="button" className="vault-list-button"
          onClick={() => {
            setError(''); setDetails(undefined); setMemoOpen(false); setSelected({ course, lecture });
            onLectureContext({ course: course.course, title: lecture.title });
          }}>
          <BookOpen size={17} aria-hidden="true" /><span><strong>{lecture.title}</strong>
            <small>{lecture.questionCount} questions · {lecture.moodleVerifiedCount} Moodle references</small></span><ArrowRight size={16} aria-hidden="true" />
        </button>)}
      </div>)}
    </>}
    {selected && !attempt && <>
      <button className="vault-back" type="button" disabled={busy} onClick={() => { setSelected(undefined); setError(''); }}><ArrowLeft size={16} /> Lectures</button>
      <header className="vault-heading"><h3>{selected.lecture.title}</h3><p>{selected.lecture.questionCount} questions</p></header>
      {!details && !error && <p role="status">Loading lecture…</p>}
      {details && <>
        <div className="vault-actions">
          <button type="button" aria-expanded={memoOpen} onClick={() => setMemoOpen(open => !open)}>{memoOpen ? 'Hide memo' : 'Read lecture memo'}</button>
          {memoOpen && <button type="button" onClick={cycleMemoScale} title="Cycle memo text size">Text: {memoScale === 'normal' ? 'A' : memoScale === 'large' ? 'A+' : 'A++'}</button>}
          {memoOpen && details.memo && <button type="button" onClick={() => void copyMemo()}>{copiedMemo ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {copiedMemo ? 'Copied' : 'Copy memo'}</button>}
          {memoOpen && <button type="button" onClick={() => window.print()}><Printer size={14} aria-hidden="true" /> Print</button>}
        </div>
        {memoOpen && <div className="vault-memo" data-scale={memoScale}>
          <MarkdownContent text={details.memo || 'The lecture memo is available on University.'} baseUrl="https://university.matinz03.tech" />
          <a href={details.memoUrl} target="_blank" rel="noopener noreferrer">Open University source</a></div>}
        <div className="vault-actions">
          {(['practice', 'exam'] as const).map(mode => {
            const saved = details.attempts.find(a => !a.finishedAt && a.mode === mode);
            return <button type="button" className={mode === 'practice' ? 'vault-primary' : ''} disabled={busy} key={mode}
              onClick={() => void loadAttempt(mode, saved?.id)}>{saved ? 'Resume' : 'Start'} {label(mode)}</button>;
          })}
          <button type="button" disabled={busy} onClick={onOpenCoach}>Study this lecture with Coach</button>
        </div>
        {details.best.length > 0 && <p>{details.best.map(best => 'Best ' + label(best.mode) + ' · ' + best.score).join(' / ')}</p>}
        {details.attempts.some(a => a.finishedAt) && <div className="vault-stack"><h4>Past attempts</h4>
          {details.attempts.filter(a => a.finishedAt).slice(0, 8).map(a => <button key={a.id} type="button" disabled={busy}
            onClick={() => void loadAttempt(a.mode, a.id)}>{label(a.mode)} · {a.score} / {a.total} · {new Date(a.startedAt).toLocaleDateString()}</button>)}</div>}
      </>}
    </>}
    {attempt && <>
      <button className="vault-back" type="button" disabled={busy} onClick={() => {
        setAttempt(undefined); setConfirmSubmit(false); setError(''); setDetails(undefined); setRetry(n => n + 1);
      }}><ArrowLeft size={16} /> Lecture</button>
      <header className="vault-heading">
        <h3>{label(attempt.mode)}{attempt.finishedAt ? ' results' : ''}</h3>
        <p>{answeredCount} of {attempt.total} answered ({answeredPct}%) · {elapsedQuizText}{avgSecPerQ !== null ? ` (~${avgSecPerQ}s/q)` : ''}
          {attempt.finishedAt ? ' · ' + attempt.score + ' / ' + attempt.total : busy ? ' · Saving…' : ' · Saved'}</p>
        {attempt.finishedAt && (
          <div className="vault-score-strip" role="group" aria-label="Results breakdown">
            <div data-tone="good"><strong>{correctTotal}</strong><small>Correct</small></div>
            <div data-tone="bad"><strong>{missed.length}</strong><small>Incorrect</small></div>
            <div><strong>{skippedTotal}</strong><small>Skipped</small></div>
            <div data-tone="accent"><strong>{accuracyPct}%</strong><small>Accuracy</small></div>
          </div>
        )}
        <div
          className="vault-progress"
          role="progressbar"
          aria-valuenow={answeredPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Questions answered"
        >
          <span style={{ width: `${answeredPct}%` }} />
        </div>
        {attempt.mode === 'exam' && <p>+1 correct · −0.33 incorrect · 0 skipped</p>}
      </header>
      <div className="vault-actions">
        {(attempt.mode === 'practice' || attempt.finishedAt) && missed.length > 0 && <button type="button" aria-pressed={missedOnly}
          onClick={() => { setMissedOnly(value => !value); setFlaggedOnly(false); setPosition(0); }}>{missedOnly ? 'Show all questions' : 'Review missed (' + missed.length + ')'}</button>}
        {flaggedQuestions.length > 0 && <button type="button" aria-pressed={flaggedOnly}
          onClick={() => { setFlaggedOnly(value => !value); setMissedOnly(false); setPosition(0); }}>{flaggedOnly ? 'Show all' : 'Flagged (' + flaggedQuestions.length + ')'}</button>}
        {attempt.finishedAt && missed.length > 0 && <button type="button" onClick={exportMissedMarkdown}><Download size={15} /> Export missed (.md)</button>}
        {attempt.finishedAt && <button type="button" onClick={() => window.print()}><Printer size={15} /> Print</button>}
        {attempt.finishedAt && <button type="button" onClick={onOpenCoach}>Plan a review with Coach</button>}
      </div>
      {question && <div className="vault-question">
        <div className="vault-msg-head">
          <p className="vault-muted">{safePos + 1} / {questions.length} · {question.moodleRef || (question.verified ? 'Verified' : 'Unverified')}</p>
          <div className="flex items-center gap-2">
            {attempt.mode === 'exam' && !attempt.finishedAt && selectedAnswer !== undefined && (
              <button type="button" disabled={busy} onClick={() => void update('answer', question.id, null)}>Clear</button>
            )}
            <button type="button" aria-pressed={isFlagged} data-flagged={isFlagged} onClick={() => toggleFlag(question.id)} title="Flag for review (F)">
              <Flag size={13} aria-hidden="true" /> {isFlagged ? 'Flagged' : 'Flag'}
            </button>
          </div>
        </div>
        <h4>{question.prompt}</h4>
        <div className="vault-stack">
          {question.options.map((option, index) => {
            const graded = question.correctIndex !== undefined;
            const picked = selectedAnswer === index;
            return <button key={index} type="button" disabled={busy || graded || Boolean(attempt.finishedAt)} aria-pressed={picked}
              data-grade={graded && index === question.correctIndex ? 'correct' : graded && picked ? 'incorrect' : undefined}
              onClick={() => void update('answer', question.id, picked ? null : index)}>
              {String.fromCharCode(65 + index)}. {option}{graded && index === question.correctIndex ? ' · Correct answer' : graded && picked ? ' · Your answer' : ''}
            </button>;
          })}
        </div>
        {question.explanation && <p className="vault-notice">{question.explanation}</p>}
        {!attempt.finishedAt && (
          <p className="vault-muted hidden sm:block" style={{ fontSize: '.76rem' }}>
            Keys: ←/→ navigate · A–D or 1–4 answer · F flag
          </p>
        )}
      </div>}
      {questions.length > 1 && (
        <div className="flex flex-wrap gap-2 text-xs text-[var(--sp-fg-muted)]" aria-label="Question status counts">
          <span>Answered: <strong>{answeredCount}</strong></span>
          <span>Unanswered: <strong>{Math.max(0, attempt.total - answeredCount)}</strong></span>
          {flaggedQuestions.length > 0 && <span>Flagged: <strong>{flaggedQuestions.length}</strong></span>}
        </div>
      )}
      {questions.length > 1 && <nav className="vault-q-jump" aria-label="Jump to question">
        {questions.map((q, idx) => (
          <button
            key={q.id}
            type="button"
            className="vault-q-pill"
            data-answered={Object.hasOwn(attempt.answers, q.id)}
            data-flagged={flagged.has(q.id)}
            aria-current={idx === safePos ? 'step' : undefined}
            aria-label={`Question ${idx + 1}${Object.hasOwn(attempt.answers, q.id) ? ', answered' : ''}${flagged.has(q.id) ? ', flagged' : ''}`}
            onClick={() => setPosition(idx)}
          >
            {idx + 1}
          </button>
        ))}
      </nav>}
      <div className="vault-actions">
        <button type="button" disabled={safePos === 0 || busy} onClick={() => setPosition(Math.max(0, safePos - 1))}><ArrowLeft size={15} /> Previous</button>
        <button type="button" disabled={safePos + 1 >= questions.length || busy} onClick={() => setPosition(Math.min(questions.length - 1, safePos + 1))}>Next <ArrowRight size={15} /></button>
        {!attempt.finishedAt && fallbackUnansweredIdx >= 0 && fallbackUnansweredIdx !== safePos && (
          <button type="button" disabled={busy} onClick={() => setPosition(fallbackUnansweredIdx)}>
            Next unanswered (#{fallbackUnansweredIdx + 1})
          </button>
        )}
        {!attempt.finishedAt && <button type="button" className="vault-primary" disabled={busy}
          onClick={() => setConfirmSubmit(true)}><ClipboardCheck size={16} /> Submit {label(attempt.mode)}</button>}
      </div>
      {confirmSubmit && <div className="vault-notice" role="group" aria-label="Confirm submission">
        <p>{attempt.total - Object.keys(attempt.answers).length} unanswered. Submit this attempt?</p>
        <div className="vault-actions"><button type="button" disabled={busy} onClick={() => setConfirmSubmit(false)}>Keep working</button>
          <button type="button" className="vault-primary" disabled={busy} onClick={() => void update('submit')}>Confirm submission</button></div>
      </div>}
    </>}
  </section>;
}
