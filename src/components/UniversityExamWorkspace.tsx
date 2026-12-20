import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BookmarkPlus, BookOpen, CalendarClock, Check, ClipboardCheck, Copy, Download, Flag, Play, Printer, Search, Sparkles, Timer, X } from 'lucide-react';
import { MarkdownContent } from './MarkdownContent';

export type VaultFetch = (url: string, init?: RequestInit, raw?: boolean) => Promise<any>;
export const vaultUrl = '/api/university/vault';
export type LectureContext = { course: string; title: string; promptDraft?: string };

type Mode = 'practice' | 'exam';
interface Lecture { id: string; title: string; questionCount: number; moodleVerifiedCount: number }
interface Course { course: string; courseSlug: string; lectures: Lecture[] }
interface Question { id: string; prompt: string; options: string[]; verified: boolean; moodleRef: string | null; lectureTitle?: string; correctIndex?: number; explanation?: string }
interface Attempt { id: string; course?: string; lecture?: string; title?: string; mode: Mode; revision: number; startedAt: number; finishedAt: number | null; total: number; score: number | null; answers: Record<string, number>; questions: Question[] }
interface LectureDetails { memo: string; memoUrl: string; attempts: Attempt[]; best: { mode: Mode; score: number }[] }
interface MasteryItem { course: string; lecture: string; title: string; attempts: number; bestAccuracy: number; lastAccuracy: number; bestScore: number; weakCount: number; dueCount?: number; status: 'mastered' | 'practiced' | 'weak' }
interface MockHistoryItem { id: string; course: string; title: string; score: number; total: number; finishedAt: number }
interface MistakeItem { course: string; lecture: string; lectureTitle: string; questionId: string; prompt: string; options: string[]; verified: boolean; moodleRef: string | null; missCount: number; correctStreak: number; lastMissedAt: number; nextReviewAt?: number | null; isDue?: boolean }
interface MistakeGrade { isCorrect: boolean; correctIndex: number; explanation: string; correctStreak: number; graduated: boolean; nextReviewAt?: number | null; picked: number }
interface SearchResults { query: string; lectures: { courseSlug: string; course: string; lectureId: string; title: string; questionCount: number }[]; questions: { courseSlug: string; lectureId: string; lectureTitle: string; prompt: string; source: string }[]; notes: { id: number; subjectName: string; title: string; snippet: string }[] }
interface ExamGoalLite { subjectName: string; examTitle: string; examDate: string }

const label = (mode: Mode) => mode === 'exam' ? 'Exam' : 'Practice';
const formatDue = (ts?: number | null) => {
  if (!ts || ts <= Date.now()) return 'Due now';
  const hours = Math.round((ts - Date.now()) / 3_600_000);
  return hours >= 24 ? `In ${Math.round(hours / 24)}d` : `In ${Math.max(1, hours)}h`;
};

export function UniversityExamWorkspace({ apiFetch, onLectureContext, onOpenCoach, onFocusLecture, onSaveNote, onPlanWeakSpots, onOpenNote, examGoals = [] }: {
  apiFetch: VaultFetch;
  onLectureContext: (lecture: LectureContext) => void;
  onOpenCoach: () => void;
  onFocusLecture?: (lecture: LectureContext) => void;
  onSaveNote?: (payload: { subjectName: string; title: string; contentMd: string }) => Promise<void>;
  onPlanWeakSpots?: (courseName: string) => void;
  onOpenNote?: (noteId: number) => void;
  examGoals?: ExamGoalLite[];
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
  const [mastery, setMastery] = useState<Map<string, MasteryItem>>(() => new Map());
  const [totalWeak, setTotalWeak] = useState(0);
  const [totalDue, setTotalDue] = useState(0);
  const [mockHistory, setMockHistory] = useState<MockHistoryItem[]>([]);
  const [mockCourse, setMockCourse] = useState<string | null>(null);
  const [mockCount, setMockCount] = useState(20);
  const [mockWeakWeighted, setMockWeakWeighted] = useState(true);
  const [drillOpen, setDrillOpen] = useState(false);
  const [drillDueOnly, setDrillDueOnly] = useState(true);
  const [mistakes, setMistakes] = useState<MistakeItem[]>([]);
  const [drillPos, setDrillPos] = useState(0);
  const [drillGrades, setDrillGrades] = useState<Record<string, MistakeGrade>>({});
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [savedNoteKey, setSavedNoteKey] = useState<string | null>(null);
  const path = selected ? vaultUrl + '/lectures/' + selected.course.courseSlug + '/' + selected.lecture.id : '';
  const message = (reason: unknown) => setError(reason instanceof Error ? reason.message : 'Something went wrong. Try again.');

  useEffect(() => {
    let current = true;
    apiFetch(vaultUrl + '/catalog').then(result => { if (current) setCourses(result.courses); })
      .catch(reason => { if (current) message(reason); });
    apiFetch(vaultUrl + '/mastery').then(result => {
      if (!current || !Array.isArray(result?.mastery)) return;
      const map = new Map<string, MasteryItem>();
      for (const item of result.mastery) map.set(`${item.course}/${item.lecture}`, item);
      setMastery(map);
      setTotalWeak(Number(result.totalWeak || 0));
      setTotalDue(Number(result.totalDue || 0));
      setMockHistory(Array.isArray(result.mockHistory) ? result.mockHistory : []);
    }).catch(() => { /* Mastery summary is additive */ });
    return () => { current = false; };
  }, [apiFetch, retry]);

  useEffect(() => {
    const q = lectureQuery.trim();
    if (q.length < 2 || selected || drillOpen || attempt) {
      setSearchResults(null);
      return;
    }
    let current = true;
    const id = window.setTimeout(() => {
      apiFetch(vaultUrl + '/search?q=' + encodeURIComponent(q))
        .then(res => { if (current) setSearchResults(res); })
        .catch(() => { if (current) setSearchResults(null); });
    }, 220);
    return () => { current = false; window.clearTimeout(id); };
  }, [lectureQuery, apiFetch, selected, drillOpen, attempt]);

  async function openWeakSpots(dueOnly = drillDueOnly) {
    setBusy(true);
    setError('');
    try {
      const result = await apiFetch(vaultUrl + '/mistakes' + (dueOnly ? '?dueOnly=1' : ''));
      setMistakes(result.mistakes || []);
      setTotalDue(Number(result.dueCount ?? totalDue));
      setDrillDueOnly(dueOnly);
      setDrillGrades({});
      setDrillPos(0);
      setDrillOpen(true);
    } catch (reason) { message(reason); }
    finally { setBusy(false); }
  }

  async function startMockExam(course: Course, replace = false) {
    setBusy(true);
    setError('');
    try {
      const res = await apiFetch(vaultUrl + '/courses/' + course.courseSlug + '/mock', {
        method: 'POST',
        body: JSON.stringify({ count: mockCount, weakWeighted: mockWeakWeighted, replace }),
      });
      setMockCourse(null);
      onLectureContext({ course: course.course, title: `${course.course} Mock Exam` });
      open(res.attempt);
    } catch (reason) { message(reason); }
    finally { setBusy(false); }
  }

  async function saveQuestionNote(key: string, subjectName: string, title: string, prompt: string, pickedText: string | null, correctText: string | null, explanation?: string) {
    if (!onSaveNote) return;
    const lines = [`**Question:** ${prompt}`];
    if (pickedText) lines.push(`- **My answer:** ${pickedText}`);
    if (correctText) lines.push(`- **Correct answer:** ${correctText}`);
    if (explanation) lines.push(`\n**Explanation:** ${explanation}`);
    try {
      await onSaveNote({
        subjectName: subjectName.slice(0, 60),
        title: title.slice(0, 120),
        contentMd: lines.join('\n').slice(0, 4000),
      });
      setSavedNoteKey(key);
      window.setTimeout(() => setSavedNoteKey(curr => (curr === key ? null : curr)), 2000);
    } catch (reason) { message(reason); }
  }

  function askCoachAboutQuestion(courseName: string, lectureTitle: string, prompt: string, pickedText: string | null, correctText: string | null, explanation?: string) {
    const parts = [
      `I missed this question in **${lectureTitle}**:`,
      `"${prompt}"`,
      pickedText ? `- My answer: ${pickedText}` : '',
      correctText ? `- Correct answer: ${correctText}` : '',
      explanation ? `- Existing explanation: ${explanation}` : '',
      '',
      'Explain clearly why the correct answer is right, why my pick was wrong, and give me a quick memory hook.',
    ].filter(Boolean);
    onLectureContext({ course: courseName, title: lectureTitle, promptDraft: parts.join('\n') });
    onOpenCoach();
  }

  async function answerMistake(item: MistakeItem, option: number) {
    if (busy) return;
    const key = `${item.course}/${item.lecture}/${item.questionId}`;
    if (drillGrades[key]) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiFetch(vaultUrl + '/mistakes/answer', {
        method: 'POST',
        body: JSON.stringify({ course: item.course, lecture: item.lecture, questionId: item.questionId, option }),
      });
      setDrillGrades(prev => ({ ...prev, [key]: { ...res, picked: option } }));
      if (res.graduated) {
        setTotalWeak(w => Math.max(0, w - 1));
        setTotalDue(d => Math.max(0, d - 1));
      } else if (res.isCorrect && item.isDue !== false) {
        setTotalDue(d => Math.max(0, d - 1));
      }
      setMistakes(curr => curr.map(m =>
        m.course === item.course && m.lecture === item.lecture && m.questionId === item.questionId
          ? { ...m, correctStreak: res.correctStreak, nextReviewAt: res.nextReviewAt, isDue: !res.isCorrect, missCount: res.isCorrect ? m.missCount : m.missCount + 1 }
          : m
      ));
    } catch (reason) { message(reason); }
    finally { setBusy(false); }
  }

  async function dismissMistake(item: MistakeItem) {
    if (busy) return;
    setBusy(true);
    try {
      await apiFetch(vaultUrl + '/mistakes/dismiss', {
        method: 'POST',
        body: JSON.stringify({ course: item.course, lecture: item.lecture, questionId: item.questionId }),
      });
      setMistakes(curr => curr.filter(m => !(m.course === item.course && m.lecture === item.lecture && m.questionId === item.questionId)));
      setTotalWeak(w => Math.max(0, w - 1));
      setDrillPos(p => Math.max(0, Math.min(p, mistakes.length - 2)));
    } catch (reason) { message(reason); }
    finally { setBusy(false); }
  }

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
    const id = window.setInterval(() => {
      if (!document.hidden) setQuizNow(Date.now());
    }, 1000);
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
  const isMock = attempt?.lecture === '__mock__';
  const mockLimitSec = isMock && attempt ? Math.max(300, attempt.total * 90) : 0;
  const mockRemainSec = isMock ? Math.max(0, mockLimitSec - elapsedQuizSec) : 0;
  const mockRemainText = `${String(Math.floor(mockRemainSec / 60)).padStart(2, '0')}:${String(mockRemainSec % 60).padStart(2, '0')}`;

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
  const nextUnansweredIdx = attempt && !attempt.finishedAt && !missedOnly && !flaggedOnly
    ? attempt.questions.findIndex((q, idx) => idx > safePos && !Object.hasOwn(attempt.answers, q.id))
    : -1;
  const fallbackUnansweredIdx = attempt && !attempt.finishedAt && !missedOnly && !flaggedOnly && nextUnansweredIdx === -1
    ? attempt.questions.findIndex(q => !Object.hasOwn(attempt.answers, q.id))
    : nextUnansweredIdx;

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
    if (!drillOpen || selected || attempt) return;
    const safeDrill = Math.min(drillPos, Math.max(0, mistakes.length - 1));
    const item = mistakes[safeDrill];
    const key = item ? `${item.course}/${item.lecture}/${item.questionId}` : '';
    const grade = key ? drillGrades[key] : undefined;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
      if (event.key === 'ArrowLeft' && mistakes.length > 1) setDrillPos(p => Math.max(0, p - 1));
      else if (event.key === 'ArrowRight' && mistakes.length > 1) setDrillPos(p => Math.min(mistakes.length - 1, p + 1));
      else if (item && !busy && !grade && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const lower = event.key.toLowerCase();
        const optIdx = ['a', 'b', 'c', 'd'].indexOf(lower) !== -1
          ? ['a', 'b', 'c', 'd'].indexOf(lower)
          : ['1', '2', '3', '4'].indexOf(lower);
        if (optIdx >= 0 && optIdx < item.options.length) {
          event.preventDefault();
          void answerMistake(item, optIdx);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drillOpen, selected, attempt, drillPos, mistakes, drillGrades, busy]);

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
    {!selected && drillOpen && (() => {
      const safeDrill = Math.min(drillPos, Math.max(0, mistakes.length - 1));
      const item = mistakes[safeDrill];
      const key = item ? `${item.course}/${item.lecture}/${item.questionId}` : '';
      const grade = key ? drillGrades[key] : undefined;
      return <>
        <button className="vault-back" type="button" disabled={busy} onClick={() => { setDrillOpen(false); setRetry(n => n + 1); }}><ArrowLeft size={16} /> Back to courses</button>
        <header className="vault-heading">
          <div className="vault-msg-head" style={{ flexWrap: 'wrap' }}>
            <h3><Sparkles size={16} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-2px', marginRight: 6 }} />Weak Spots Drill</h3>
            <div className="vault-actions" style={{ margin: 0 }}>
              <button type="button" aria-pressed={drillDueOnly} disabled={busy} onClick={() => void openWeakSpots(true)}>Due ({totalDue})</button>
              <button type="button" aria-pressed={!drillDueOnly} disabled={busy} onClick={() => void openWeakSpots(false)}>All ({totalWeak})</button>
            </div>
          </div>
          <p>{mistakes.length} {drillDueOnly ? 'due for review' : 'active'} · Spaced intervals: +1d → +3d → Graduated (streak 3/3).</p>
        </header>
        {!item ? (
          <div className="vault-notice">
            {drillDueOnly && totalWeak > 0
              ? <>Nothing due right now! <button type="button" onClick={() => void openWeakSpots(false)}>Review all {totalWeak} upcoming</button></>
              : 'All weak spots cleared! Keep practicing lectures to stay sharp.'}
          </div>
        ) : (
          <div className="vault-question">
            <div className="vault-msg-head">
              <p className="vault-muted">{safeDrill + 1} / {mistakes.length} · {item.lectureTitle} · Streak {item.correctStreak}/3 · {formatDue(item.nextReviewAt)}</p>
              <button type="button" disabled={busy} onClick={() => void dismissMistake(item)}>Dismiss</button>
            </div>
            <h4>{item.prompt}</h4>
            <div className="vault-stack">
              {item.options.map((option, index) => {
                const picked = grade?.picked === index;
                return (
                  <button
                    key={index}
                    type="button"
                    disabled={busy || Boolean(grade)}
                    data-grade={grade && index === grade.correctIndex ? 'correct' : grade && picked ? 'incorrect' : undefined}
                    onClick={() => void answerMistake(item, index)}
                  >
                    {String.fromCharCode(65 + index)}. {option}
                    {grade && index === grade.correctIndex ? ' · Correct' : grade && picked ? ' · Your answer' : ''}
                  </button>
                );
              })}
            </div>
            {grade && (
              <div className="vault-notice">
                <strong>
                  {grade.graduated
                    ? 'Mastered & graduated!'
                    : grade.isCorrect
                      ? `Correct! Streak ${grade.correctStreak}/3 · Next review ${formatDue(grade.nextReviewAt)}.`
                      : 'Reset streak to 0/3 — due again immediately.'}
                </strong>
                {grade.explanation && <p style={{ marginTop: 6 }}>{grade.explanation}</p>}
                <div className="vault-actions" style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    onClick={() => {
                      const courseName = courses?.find(c => c.courseSlug === item.course)?.course || item.course;
                      askCoachAboutQuestion(
                        courseName,
                        item.lectureTitle,
                        item.prompt,
                        item.options[grade.picked] ? `${String.fromCharCode(65 + grade.picked)}. ${item.options[grade.picked]}` : null,
                        item.options[grade.correctIndex] ? `${String.fromCharCode(65 + grade.correctIndex)}. ${item.options[grade.correctIndex]}` : null,
                        grade.explanation
                      );
                    }}
                  >
                    Ask Coach why
                  </button>
                  {onSaveNote && (
                    <button
                      type="button"
                      onClick={() => {
                        const courseName = courses?.find(c => c.courseSlug === item.course)?.course || item.course;
                        void saveQuestionNote(
                          key,
                          courseName,
                          `Review: ${item.lectureTitle}`,
                          item.prompt,
                          item.options[grade.picked] ? `${String.fromCharCode(65 + grade.picked)}. ${item.options[grade.picked]}` : null,
                          item.options[grade.correctIndex] ? `${String.fromCharCode(65 + grade.correctIndex)}. ${item.options[grade.correctIndex]}` : null,
                          grade.explanation
                        );
                      }}
                    >
                      {savedNoteKey === key ? <Check size={14} aria-hidden="true" /> : <BookmarkPlus size={14} aria-hidden="true" />}
                      {savedNoteKey === key ? 'Saved' : 'Save to Notes'}
                    </button>
                  )}
                </div>
              </div>
            )}
            <div className="vault-actions">
              <button type="button" disabled={safeDrill === 0} onClick={() => setDrillPos(p => Math.max(0, p - 1))}><ArrowLeft size={15} /> Previous</button>
              <button type="button" disabled={safeDrill + 1 >= mistakes.length} onClick={() => setDrillPos(p => Math.min(mistakes.length - 1, p + 1))}>Next <ArrowRight size={15} /></button>
              <button type="button" onClick={() => void openWeakSpots(drillDueOnly)}>Refresh queue</button>
            </div>
          </div>
        )}
      </>;
    })()}
    {!selected && !drillOpen && !attempt && <>
      <header className="vault-heading">
        <div className="vault-msg-head" style={{ flexWrap: 'wrap' }}>
          <h3>University Exams</h3>
          {totalWeak > 0 && (
            <button type="button" className="vault-primary" disabled={busy} onClick={() => void openWeakSpots(totalDue > 0)}>
              <Sparkles size={14} aria-hidden="true" /> Weak Spots ({totalDue > 0 ? `${totalDue} due / ${totalWeak}` : totalWeak})
            </button>
          )}
        </div>
        <p>Review lecture memos, run cross-lecture mock exams, or drill due weak spots.</p>
      </header>
      {courses && (
        <div className="vault-search-bar" role="search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search lectures, questions, or saved notes..."
            aria-label="Search Vault"
            value={lectureQuery}
            onChange={e => setLectureQuery(e.target.value)}
          />
          {lectureQuery && (
            <button type="button" className="vault-search-clear" aria-label="Clear search" onClick={() => { setLectureQuery(''); setSearchResults(null); }}>
              <X size={14} />
            </button>
          )}
        </div>
      )}
      {searchResults && (searchResults.questions.length > 0 || searchResults.notes.length > 0) && (
        <div className="vault-search-results" aria-label="Unified Vault search results">
          {searchResults.questions.length > 0 && (
            <>
              <strong style={{ fontSize: '.78rem' }}>Matching Questions ({searchResults.questions.length})</strong>
              {searchResults.questions.slice(0, 6).map((hit, idx) => (
                <button
                  key={`${hit.courseSlug}-${hit.lectureId}-${idx}`}
                  type="button"
                  className="vault-search-hit"
                  onClick={() => {
                    const c = courses?.find(x => x.courseSlug === hit.courseSlug);
                    const l = c?.lectures.find(x => x.id === hit.lectureId);
                    if (c && l) {
                      setError(''); setDetails(undefined); setMemoOpen(false); setSelected({ course: c, lecture: l });
                      onLectureContext({ course: c.course, title: l.title });
                    }
                  }}
                >
                  <span>{hit.prompt}</span>
                  <small>{hit.lectureTitle} · {hit.source === 'weak-spot' ? 'Weak spot' : 'Cached quiz bank'}</small>
                </button>
              ))}
            </>
          )}
          {searchResults.notes.length > 0 && (
            <>
              <strong style={{ fontSize: '.78rem', marginTop: searchResults.questions.length ? 4 : 0 }}>Matching Notes ({searchResults.notes.length})</strong>
              {searchResults.notes.slice(0, 5).map(note => (
                <button
                  key={note.id}
                  type="button"
                  className="vault-search-hit"
                  onClick={() => onOpenNote?.(note.id)}
                >
                  <span>{note.title}</span>
                  <small>{note.subjectName} · {note.snippet}</small>
                </button>
              ))}
            </>
          )}
        </div>
      )}
      {!courses && !error && <p role="status">Loading University courses…</p>}
      {courses && filteredCourses?.length === 0 && !searchResults?.questions.length && !searchResults?.notes.length && (
        <div className="vault-notice">
          No matches for &ldquo;{lectureQuery.trim()}&rdquo;.{' '}
          <button type="button" onClick={() => { setLectureQuery(''); setSearchResults(null); }}>Clear search</button>
        </div>
      )}
      {filteredCourses?.map(course => {
        const courseMastery = course.lectures.map(l => mastery.get(`${course.courseSlug}/${l.id}`)).filter(Boolean) as MasteryItem[];
        const practicedCount = courseMastery.length;
        const avgBest = practicedCount > 0 ? Math.round(courseMastery.reduce((s, m) => s + m.bestAccuracy, 0) / practicedCount) : null;
        const courseWeak = courseMastery.reduce((s, m) => s + m.weakCount, 0);
        const courseDue = courseMastery.reduce((s, m) => s + (m.dueCount || 0), 0);
        const goal = examGoals.find(g => g.subjectName.toLowerCase() === course.course.toLowerCase() && g.examDate >= new Date().toISOString().slice(0, 10));
        const daysLeft = goal ? Math.max(0, Math.ceil((new Date(goal.examDate + 'T00:00:00').getTime() - Date.now()) / 86_400_000)) : null;
        const courseMocks = mockHistory.filter(m => m.course === course.courseSlug).slice(0, 2);
        return (
          <div key={course.courseSlug} className="vault-stack">
            <div className="vault-readiness">
              <div>
                <h4 style={{ margin: 0 }}>{course.course}</h4>
                <div className="vault-readiness-stats">
                  <span>Coverage: <strong>{practicedCount}/{course.lectures.length}</strong></span>
                  {avgBest !== null && <span>Avg best: <strong>{avgBest}%</strong></span>}
                  {courseWeak > 0 && <span>Weak: <strong>{courseDue > 0 ? `${courseDue} due / ${courseWeak}` : courseWeak}</strong></span>}
                  {daysLeft !== null && <span><CalendarClock size={12} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 3 }} aria-hidden="true" /><strong>{daysLeft}d</strong> left</span>}
                </div>
              </div>
              <div className="vault-actions" style={{ margin: 0 }}>
                <button type="button" disabled={busy} onClick={() => setMockCourse(curr => curr === course.courseSlug ? null : course.courseSlug)}>
                  <Timer size={13} aria-hidden="true" /> Mock Exam
                </button>
                {onPlanWeakSpots && courseWeak > 0 && (
                  <button type="button" disabled={busy} onClick={() => onPlanWeakSpots(course.course)}>
                    Plan Weak Spots
                  </button>
                )}
              </div>
            </div>
            {mockCourse === course.courseSlug && (
              <div className="vault-mock-panel" role="group" aria-label="Configure mock exam">
                <label className="flex items-center gap-1.5 text-xs">
                  Questions
                  <select value={mockCount} onChange={e => setMockCount(Number(e.target.value))}>
                    {[10, 20, 30, 45].map(n => <option key={n} value={n}>{n}q (~{Math.round(n * 1.5)}m)</option>)}
                  </select>
                </label>
                <label className="vault-check" style={{ fontSize: '.78rem' }}>
                  <input type="checkbox" checked={mockWeakWeighted} onChange={e => setMockWeakWeighted(e.target.checked)} />
                  Prioritize weak spots
                </label>
                <button type="button" className="vault-primary" disabled={busy} onClick={() => void startMockExam(course)}>Start / Resume Mock</button>
                <button type="button" disabled={busy} onClick={() => void startMockExam(course, true)}>New fresh set</button>
              </div>
            )}
            {courseMocks.length > 0 && (
              <p className="vault-muted" style={{ fontSize: '.75rem', margin: 0 }}>
                Recent mocks: {courseMocks.map(m => `${m.score}/${m.total} (${new Date(m.finishedAt).toLocaleDateString()})`).join(' · ')}
              </p>
            )}
            {course.lectures.map(lecture => {
              const m = mastery.get(`${course.courseSlug}/${lecture.id}`);
              return (
                <button key={lecture.id} type="button" className="vault-list-button"
                  onClick={() => {
                    setError(''); setDetails(undefined); setMemoOpen(false); setSelected({ course, lecture });
                    onLectureContext({ course: course.course, title: lecture.title });
                  }}>
                  <BookOpen size={17} aria-hidden="true" />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <strong style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span>{lecture.title}</span>
                      {m && (
                        <em className="vault-mastery-pill" data-status={m.status}>
                          {m.status === 'mastered' ? 'Mastered' : m.status === 'weak' ? `${m.weakCount} weak` : `${m.bestAccuracy}%`}
                        </em>
                      )}
                    </strong>
                    <small>{lecture.questionCount} questions · {lecture.moodleVerifiedCount} Moodle references{m ? ` · ${m.attempts} ${m.attempts === 1 ? 'attempt' : 'attempts'}` : ''}</small>
                    {m && (
                      <span className="vault-mastery-track" aria-hidden="true">
                        <i data-status={m.status} style={{ width: `${m.bestAccuracy}%` }} />
                      </span>
                    )}
                  </span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              );
            })}
          </div>
        );
      })}
    </>}
    {selected && !attempt && <>
      <button className="vault-back" type="button" disabled={busy} onClick={() => { setSelected(undefined); setError(''); }}><ArrowLeft size={16} /> Lectures</button>
      <header className="vault-heading">
        <div className="vault-msg-head" style={{ flexWrap: 'wrap' }}>
          <h3>{selected.lecture.title}</h3>
          {onFocusLecture && (
            <button type="button" onClick={() => onFocusLecture({ course: selected.course.course, title: selected.lecture.title })}>
              <Play size={13} aria-hidden="true" /> Focus 25m
            </button>
          )}
        </div>
        <p>{selected.lecture.questionCount} questions</p>
      </header>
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
        <h3>{isMock ? (attempt.title || 'Course Mock Exam') : label(attempt.mode)}{attempt.finishedAt ? ' results' : ''}</h3>
        <p>{answeredCount} of {attempt.total} answered ({answeredPct}%) · {elapsedQuizText}{avgSecPerQ !== null ? ` (~${avgSecPerQ}s/q)` : ''}
          {isMock && !attempt.finishedAt && (
            <> · <span className={mockRemainSec <= 120 ? 'vault-timer-warn' : ''}>{mockRemainSec === 0 ? 'Time up' : `${mockRemainText} left`}</span>
              {answeredCount > 0 && mockRemainSec > 0 && attempt.total - answeredCount > 0 && (
                <> · {mockRemainSec / (attempt.total - answeredCount) >= 90 ? 'Ahead' : mockRemainSec / (attempt.total - answeredCount) >= 45 ? 'On pace' : 'Hurry'}</>
              )}
            </>
          )}
          {attempt.finishedAt ? ' · ' + attempt.score + ' / ' + attempt.total : busy ? ' · Saving…' : ' · Saved'}</p>
        {isMock && !attempt.finishedAt && mockRemainSec === 0 && (
          <div className="vault-notice">
            Time is up! Ready to submit your mock exam?{' '}
            <button type="button" className="vault-primary" disabled={busy} onClick={() => setConfirmSubmit(true)}>Submit now</button>
          </div>
        )}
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
        {!attempt.finishedAt && !flaggedOnly && !missedOnly && flagged.size > 0 && (
          <button type="button" onClick={() => {
            const idx = attempt.questions.findIndex(q => flagged.has(q.id));
            if (idx >= 0) setPosition(idx);
          }}>First flagged</button>
        )}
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
        {question.correctIndex !== undefined && (
          <div className="vault-actions" style={{ marginTop: 4 }}>
            <button
              type="button"
              onClick={() => {
                const courseName = selected?.course.course || courses?.find(c => c.courseSlug === attempt.course)?.course || attempt.course || 'University';
                const lecTitle = question.lectureTitle || selected?.lecture.title || attempt.title || 'Quiz';
                const picked = selectedAnswer !== undefined && question.options[selectedAnswer]
                  ? `${String.fromCharCode(65 + selectedAnswer)}. ${question.options[selectedAnswer]}` : null;
                const correct = question.options[question.correctIndex!]
                  ? `${String.fromCharCode(65 + question.correctIndex!)}. ${question.options[question.correctIndex!]}` : null;
                askCoachAboutQuestion(courseName, lecTitle, question.prompt, picked, correct, question.explanation);
              }}
            >
              Ask Coach
            </button>
            {onSaveNote && (
              <button
                type="button"
                onClick={() => {
                  const courseName = selected?.course.course || courses?.find(c => c.courseSlug === attempt.course)?.course || attempt.course || 'University';
                  const lecTitle = question.lectureTitle || selected?.lecture.title || attempt.title || 'Quiz';
                  const picked = selectedAnswer !== undefined && question.options[selectedAnswer]
                    ? `${String.fromCharCode(65 + selectedAnswer)}. ${question.options[selectedAnswer]}` : null;
                  const correct = question.options[question.correctIndex!]
                    ? `${String.fromCharCode(65 + question.correctIndex!)}. ${question.options[question.correctIndex!]}` : null;
                  void saveQuestionNote(question.id, courseName, `Q: ${lecTitle}`, question.prompt, picked, correct, question.explanation);
                }}
              >
                {savedNoteKey === question.id ? <Check size={14} aria-hidden="true" /> : <BookmarkPlus size={14} aria-hidden="true" />}
                {savedNoteKey === question.id ? 'Saved' : 'Save to Notes'}
              </button>
            )}
          </div>
        )}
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
