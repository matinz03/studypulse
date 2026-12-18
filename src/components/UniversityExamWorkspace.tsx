import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, ClipboardCheck } from 'lucide-react';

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
    if (!attempt) return;
    setBusy(true);
    setError('');
    try {
      const result = await apiFetch(vaultUrl + '/attempts/' + attempt.id, {
        method: 'PATCH', body: JSON.stringify({ action, questionId, option, revision: attempt.revision }),
      });
      setAttempt(result.attempt);
      setConfirmSubmit(false);
      if (result.conflict) setError('This attempt was updated on another device. The latest answers are now shown.');
    } catch (reason) { message(reason); }
    finally { setBusy(false); }
  }

  const missed = attempt?.questions.filter(q => q.correctIndex !== undefined &&
    Object.hasOwn(attempt.answers, q.id) && attempt.answers[q.id] !== q.correctIndex) ?? [];
  const questions = missedOnly ? missed : attempt?.questions ?? [];
  const question = questions[Math.min(position, questions.length - 1)];
  const selectedAnswer = question && attempt?.answers[question.id];

  return <section className="vault-section" aria-label="University Exams">
    {error && <div role="alert" className="vault-notice">{error} {!attempt &&
      <button type="button" onClick={() => { setError(''); setRetry(n => n + 1); }}>Retry</button>}</div>}
    {!selected && <>
      <header className="vault-heading"><h3>University Exams</h3><p>Review lecture memos, practice questions, or take an exam. Your progress follows your account.</p></header>
      {!courses && !error && <p role="status">Loading University courses…</p>}
      {courses?.map(course => <div key={course.courseSlug} className="vault-stack">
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
        <button type="button" aria-expanded={memoOpen} onClick={() => setMemoOpen(open => !open)}>{memoOpen ? 'Hide memo' : 'Read lecture memo'}</button>
        {memoOpen && <div className="vault-memo"><p>{details.memo || 'The lecture memo is available on University.'}</p>
          <a href={details.memoUrl} target="_blank" rel="noreferrer">Open University source</a></div>}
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
        <p>{Object.keys(attempt.answers).length} of {attempt.total} answered
          {attempt.finishedAt ? ' · ' + attempt.score + ' / ' + attempt.total : ' · Saved to your account'}</p>
        {attempt.mode === 'exam' && <p>+1 correct · −0.33 incorrect · 0 skipped</p>}
      </header>
      {(attempt.mode === 'practice' || attempt.finishedAt) && missed.length > 0 && <button type="button" aria-pressed={missedOnly}
        onClick={() => { setMissedOnly(value => !value); setPosition(0); }}>{missedOnly ? 'Show all questions' : 'Review missed (' + missed.length + ')'}</button>}
      {attempt.finishedAt && <button type="button" onClick={onOpenCoach}>Plan a review with Coach</button>}
      {question && <div className="vault-question">
        <p className="vault-muted">{Math.min(position + 1, questions.length)} / {questions.length} · {question.moodleRef || (question.verified ? 'Verified' : 'Unverified')}</p>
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
      </div>}
      <div className="vault-actions">
        <button type="button" disabled={position === 0 || busy} onClick={() => setPosition(n => n - 1)}><ArrowLeft size={15} /> Previous</button>
        <button type="button" disabled={position + 1 >= questions.length || busy} onClick={() => setPosition(n => n + 1)}>Next <ArrowRight size={15} /></button>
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
