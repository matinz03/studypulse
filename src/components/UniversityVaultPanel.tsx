import React, { useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Pencil,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { SubjectStat, UniversityData } from '../types';
import { MarkdownContent } from './MarkdownContent';
import { UniversityExamWorkspace, type LectureContext, type VaultFetch } from './UniversityExamWorkspace';
import './universityVault.css';

interface UniversityVaultPanelProps {
  university: UniversityData;
  apiFetch: VaultFetch;
  onLectureContext: (lecture: LectureContext) => void;
  onOpenCoach: () => void;
  onFocusLecture?: (lecture: LectureContext) => void;
  onPlanWeakSpots?: (courseName: string) => void;
  subjectBreakdown: SubjectStat[];
  onSyncSubjects: () => Promise<void>;
  onSaveNote: (payload: {
    id?: number;
    subjectName: string;
    title: string;
    contentMd: string;
  }) => Promise<void>;
  onDeleteNote: (id: number) => Promise<void>;
  onSaveExamGoal: (payload: {
    courseKey: string;
    subjectName: string;
    examTitle: string;
    examDate: string;
    targetHours: number;
  }) => Promise<void>;
}

export function UniversityVaultPanel({
  university,
  apiFetch,
  onLectureContext,
  onOpenCoach,
  onFocusLecture,
  onPlanWeakSpots,
  subjectBreakdown,
  onSyncSubjects,
  onSaveNote,
  onDeleteNote,
  onSaveExamGoal,
}: UniversityVaultPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [subTab, setSubTab] = useState<'notes' | 'university-exams'>('university-exams');
  const [syncingCourses, setSyncingCourses] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  // Obsidian Scratchpad & Exam Planner
  const [noteTitle, setNoteTitle] = useState('');
  const [noteSubject, setNoteSubject] = useState('Computer Architectures');
  const [noteContent, setNoteContent] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [showAddExam, setShowAddExam] = useState(false);
  const [examTitle, setExamTitle] = useState('');
  const [examSubject, setExamSubject] = useState('Computer Architectures');
  const [examDate, setExamDate] = useState('2027-01-25');
  const [examHours, setExamHours] = useState(40);
  const [noteQuery, setNoteQuery] = useState('');
  const [noteSort, setNoteSort] = useState<'newest' | 'title' | 'course'>('newest');
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [expandedNoteId, setExpandedNoteId] = useState<number | null>(null);

  async function handleSync() {
    if (syncingCourses) return;
    setSyncingCourses(true);
    try {
      await onSyncSubjects();
      setSyncMsg('4 Courses Synced');
      setTimeout(() => setSyncMsg(null), 2200);
    } finally {
      setSyncingCourses(false);
    }
  }

  async function submitNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim() || savingNote) return;
    setSavingNote(true);
    try {
      await onSaveNote({
        id: editingNoteId ?? undefined,
        subjectName: noteSubject,
        title: noteTitle.trim(),
        contentMd: noteContent.trim(),
      });
      setEditingNoteId(null);
      setNoteTitle('');
      setNoteContent('');
    } finally {
      setSavingNote(false);
    }
  }

  function exportAllNotesMd() {
    if (!university.notes.length) return;
    const today = new Date().toISOString().slice(0, 10);
    const md = [
      `---`,
      `type: studypulse-notes-export`,
      `date: ${today}`,
      `count: ${university.notes.length}`,
      `---`,
      '',
      `# StudyPulse Notes Export (${today})`,
      '',
      ...university.notes.map((n) => `## ${n.title}\n\n*Course:* ${n.subjectName}\n\n${n.contentMd}\n\n---\n`),
    ].join('\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `studypulse_all_notes_${today}.md`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadObsidianMd(title: string, subject: string, content: string) {
    const today = new Date().toISOString().slice(0, 10);
    const slug = subject.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const md = `---\ntype: learning-progress\ncourse: ${subject}\ndate: ${today}\ntags: [learning-progress, ${slug}]\n---\n\n# ${title}\n\n${content}\n`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/[^a-zA-Z0-9_-]+/g, '_')}_${today}.md`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function submitExam(e: React.FormEvent) {
    e.preventDefault();
    if (!examTitle.trim()) return;
    const matchCourse = university.courses.find((c) => c.name === examSubject);
    await onSaveExamGoal({
      courseKey: matchCourse?.key || 'custom',
      subjectName: examSubject,
      examTitle: examTitle.trim(),
      examDate,
      targetHours: examHours,
    });
    setExamTitle('');
    setShowAddExam(false);
  }

  return (
    <div className="studio-panel p-5 space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex items-center gap-2.5 min-h-[40px] text-left cursor-pointer"
        >
          <span className="w-8 h-8 rounded-xl sp-inset flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4 text-[var(--studio-accent)]" aria-hidden="true" />
          </span>
          <span className="text-sm font-extrabold text-[var(--sp-fg)]">Course resources</span>
          {expanded ? <ChevronDown className="w-4 h-4 text-[var(--sp-fg-muted)]" aria-hidden="true" /> : <ChevronRight className="w-4 h-4 text-[var(--sp-fg-muted)]" aria-hidden="true" />}
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSync}
            disabled={syncingCourses}
            className="px-3 py-2 min-h-[40px] rounded-xl sp-badge text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:opacity-90"
            title="Sync all 4 Politecnico di Torino courses into your Subjects"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingCourses ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{syncMsg || 'Sync Courses'}</span>
          </button>
          <a
            href={university.portalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-2 min-h-[40px] rounded-xl sp-badge text-xs font-bold flex items-center gap-1.5 hover:opacity-90"
            title="Open Obsidian University Vault"
          >
            <span>Vault</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>

      {expanded && (
        <div className="space-y-4 pt-1">
          <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl sp-inset">
            {(
              [
                ['university-exams', 'University Exams', BookOpen],
                ['notes', university.notes.length > 0 ? `Notes & Goals (${university.notes.length})` : 'Notes & Goals', FileText],
              ] as const
            ).map(([k, label, Icon]) => (
              <button
                key={k}
                type="button"
                aria-pressed={subTab === k}
                onClick={() => setSubTab(k)}
                className={`min-h-11 px-2.5 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition min-w-0 text-center leading-tight ${
                  subTab === k ? 'sp-tab-active text-[var(--sp-fg)]' : 'text-[var(--sp-fg-soft)] hover:text-[var(--sp-fg)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
          {subTab === 'university-exams' && (
            <UniversityExamWorkspace
              apiFetch={apiFetch}
              onLectureContext={onLectureContext}
              onOpenCoach={onOpenCoach}
              onFocusLecture={onFocusLecture}
              onSaveNote={onSaveNote}
              onPlanWeakSpots={onPlanWeakSpots}
              onOpenNote={(noteId) => {
                setSubTab('notes');
                setExpandedNoteId(noteId);
              }}
              examGoals={university.examGoals}
            />
          )}

          {subTab === 'notes' && (
            <div className="space-y-4">
              {/* Exam Countdown Cards */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-[var(--sp-fg-soft)]">
                  <span className="flex items-center gap-1.5">
                    <CalendarClock className="w-4 h-4" aria-hidden="true" /> Exam Countdown &amp; Pacing
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAddExam((v) => !v)}
                    className="px-3 py-1 rounded-full sp-badge text-xs cursor-pointer"
                  >
                    + Goal
                  </button>
                </div>
                {showAddExam && (
                  <form onSubmit={submitExam} className="p-3 rounded-2xl sp-inset grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      placeholder="Exam title"
                      value={examTitle}
                      onChange={(e) => setExamTitle(e.target.value)}
                      className="col-span-2 px-3 py-2 rounded-xl sp-input text-sm"
                    />
                    <input
                      type="date"
                      value={examDate}
                      onChange={(e) => setExamDate(e.target.value)}
                      className="px-3 py-2 rounded-xl sp-input text-xs"
                    />
                    <input
                      type="number"
                      min={5}
                      max={200}
                      value={examHours}
                      onChange={(e) => setExamHours(Number(e.target.value))}
                      className="px-3 py-2 rounded-xl sp-input text-xs"
                    />
                    <button
                      type="submit"
                      className="col-span-2 py-2.5 rounded-xl sp-btn-primary text-xs font-extrabold cursor-pointer"
                    >
                      Save Exam Countdown
                    </button>
                  </form>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {university.examGoals.length === 0 && (
                    <div className="sm:col-span-2 p-3 rounded-2xl sp-inset border border-[var(--studio-border)] text-xs text-[var(--sp-fg-muted)] flex items-center justify-between gap-2">
                      <span>No exam countdowns yet. Add one to track daily study pace.</span>
                      <button type="button" onClick={() => setShowAddExam(true)} className="px-2.5 py-1 rounded-lg sp-badge font-bold cursor-pointer shrink-0">
                        + Add
                      </button>
                    </div>
                  )}
                  {university.examGoals.slice(0, 4).map((g) => {
                    const daysLeft = Math.max(1, Math.ceil((new Date(g.examDate).getTime() - Date.now()) / 86400_000));
                    const loggedMins = subjectBreakdown.find((s) => s.name === g.subjectName)?.minutes || 0;
                    const remMins = Math.max(0, g.targetHours * 60 - loggedMins);
                    const paceMinsPerDay = Math.ceil(remMins / daysLeft);
                    return (
                      <div key={g.id} className="p-3 rounded-2xl sp-inset border border-[var(--studio-border)] space-y-1">
                        <div className="text-xs font-bold text-[var(--sp-fg)] truncate">{g.examTitle}</div>
                        <div className="text-xs font-mono-num text-[var(--sp-fg-muted)]">
                          {daysLeft}d left · {(loggedMins / 60).toFixed(1)}h / {g.targetHours}h
                        </div>
                        <div className="text-xs font-bold text-[var(--studio-accent)]">
                          Pace: {paceMinsPerDay}m/day
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Obsidian Scratchpad Composer */}
              <form onSubmit={submitNote} className="p-3.5 rounded-2xl sp-inset space-y-3 border border-[var(--studio-border)]">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[var(--sp-fg)]">
                    {editingNoteId ? 'Edit Session Note' : 'Obsidian 00 Inbox Session Note'}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {editingNoteId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(null);
                          setNoteTitle('');
                          setNoteContent('');
                        }}
                        className="px-2 py-1 rounded-lg sp-badge text-[11px] font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                    {university.notes.length > 0 && (
                      <button
                        type="button"
                        onClick={exportAllNotesMd}
                        className="px-2.5 py-1 rounded-lg sp-badge text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3 h-3" aria-hidden="true" /> Export all (.md)
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Note title (e.g. OSPF LSAs)"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    className="px-3 py-2 rounded-xl sp-input text-sm"
                  />
                  <select
                    value={noteSubject}
                    onChange={(e) => setNoteSubject(e.target.value)}
                    className="px-3 py-2 rounded-xl sp-input text-sm"
                  >
                    {university.courses.map((c) => (
                      <option key={c.key} value={c.name}>
                        {c.shortName}
                      </option>
                    ))}
                  </select>
                </div>
                <textarea
                  rows={2}
                  maxLength={4000}
                  placeholder="Key formulas, recall questions, or takeaways in Markdown..."
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl sp-input text-sm"
                />
                {noteContent.length > 0 && (
                  <div className="flex items-center justify-between text-[11px] font-mono-num text-[var(--sp-fg-muted)]">
                    <button
                      type="button"
                      onClick={() => { setNoteTitle(''); setNoteContent(''); setEditingNoteId(null); }}
                      className="underline cursor-pointer hover:text-[var(--sp-fg)]"
                    >
                      Clear draft
                    </button>
                    <span>{noteContent.length}/4000</span>
                  </div>
                )}
                <button
                  type="submit"
                  disabled={savingNote}
                  className="w-full py-2.5 rounded-xl sp-btn-primary text-xs font-extrabold cursor-pointer"
                >
                  {savingNote ? 'Saving...' : editingNoteId ? 'Update Note' : 'Save Note'}
                </button>
              </form>

              {university.notes.length > 1 && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[180px]">
                    <input
                      type="search"
                      value={noteQuery}
                      onChange={(e) => setNoteQuery(e.target.value)}
                      placeholder="Search saved notes by title, course, or content..."
                      aria-label="Search saved notes"
                      className="w-full px-3 pr-8 py-2 rounded-xl sp-input text-xs"
                    />
                    {noteQuery && (
                      <button
                        type="button"
                        aria-label="Clear note search"
                        onClick={() => setNoteQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md sp-badge text-xs font-bold grid place-items-center cursor-pointer"
                      >
                        ×
                      </button>
                    )}
                  </div>
                  <select
                    aria-label="Sort notes"
                    value={noteSort}
                    onChange={(e) => setNoteSort(e.target.value as 'newest' | 'title' | 'course')}
                    className="px-2.5 py-2 rounded-xl sp-input text-xs font-bold"
                  >
                    <option value="newest">Newest</option>
                    <option value="title">A–Z</option>
                    <option value="course">Course</option>
                  </select>
                </div>
              )}
              {[...university.notes]
                .sort((a, b) =>
                  noteSort === 'title'
                    ? a.title.localeCompare(b.title)
                    : noteSort === 'course'
                      ? a.subjectName.localeCompare(b.subjectName) || a.title.localeCompare(b.title)
                      : b.updatedAt - a.updatedAt
                )
                .filter((n) => {
                  const q = noteQuery.trim().toLowerCase();
                  return (
                    !q ||
                    n.title.toLowerCase().includes(q) ||
                    n.subjectName.toLowerCase().includes(q) ||
                    n.contentMd.toLowerCase().includes(q)
                  );
                })
                .slice(0, noteQuery.trim() ? 20 : 6)
                .map((n) => (
                <div key={n.id} className="p-3.5 rounded-2xl sp-inset border border-[var(--studio-border)] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--sp-fg)] truncate">{n.title}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(n.id);
                          setNoteTitle(n.title);
                          setNoteSubject(n.subjectName);
                          setNoteContent(n.contentMd);
                        }}
                        className="px-2 py-1 rounded-lg sp-badge text-xs font-bold flex items-center gap-1 cursor-pointer"
                        title="Edit note"
                        aria-label={`Edit ${n.title}`}
                      >
                        <Pencil className="w-3 h-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadObsidianMd(n.title, n.subjectName, n.contentMd)}
                        className="px-2.5 py-1 rounded-lg sp-badge text-xs font-bold flex items-center gap-1 cursor-pointer"
                        title="Download Obsidian Markdown with YAML frontmatter"
                      >
                        <Download className="w-3 h-3" aria-hidden="true" /> .md
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteNote(n.id)}
                        className="p-1.5 text-[var(--sp-fg-muted)] hover:text-rose-400 cursor-pointer"
                        title="Delete note"
                        aria-label="Delete note"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  {expandedNoteId === n.id ? (
                    <div className="pt-1.5 border-t border-[var(--studio-border)]">
                      <MarkdownContent text={n.contentMd} />
                    </div>
                  ) : (
                    <div className="text-xs text-[var(--sp-fg-muted)] line-clamp-2 whitespace-pre-line">{n.contentMd}</div>
                  )}
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num text-[var(--sp-fg-muted)] opacity-85">
                    <span>{n.subjectName} · {n.contentMd.length} chars</span>
                    <button
                      type="button"
                      onClick={() => setExpandedNoteId(curr => (curr === n.id ? null : n.id))}
                      className="font-sans font-bold text-[var(--studio-accent)] cursor-pointer"
                    >
                      {expandedNoteId === n.id ? 'Collapse' : 'Preview Markdown'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
