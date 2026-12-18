import React, { useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { SubjectStat, UniversityData } from '../types';
import { UniversityExamWorkspace, type LectureContext, type VaultFetch } from './UniversityExamWorkspace';
import './universityVault.css';

interface UniversityVaultPanelProps {
  university: UniversityData;
  apiFetch: VaultFetch;
  onLectureContext: (lecture: LectureContext) => void;
  onOpenCoach: () => void;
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
        subjectName: noteSubject,
        title: noteTitle.trim(),
        contentMd: noteContent.trim(),
      });
      setNoteTitle('');
      setNoteContent('');
    } finally {
      setSavingNote(false);
    }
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
    URL.revokeObjectURL(url);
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
    <div className="glass-card rounded-3xl p-4 space-y-3">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex items-center gap-2 text-left cursor-pointer"
        >
          <span className="w-7 h-7 rounded-xl sp-inset flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4 text-white" />
          </span>
          <span className="text-xs font-extrabold text-white">Course resources</span>
          {expanded ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleSync}
            disabled={syncingCourses}
            className="px-2.5 py-1.5 rounded-xl sp-badge text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:opacity-90"
            title="Sync all 4 Politecnico di Torino courses into your Subjects"
          >
            <RefreshCw className={`w-3 h-3 ${syncingCourses ? 'animate-spin' : ''}`} />
            <span>{syncMsg || 'Sync Courses'}</span>
          </button>
          <a
            href={university.portalUrl}
            target="_blank"
            rel="noreferrer"
            className="px-2.5 py-1.5 rounded-xl sp-badge text-[11px] font-bold flex items-center gap-1 hover:opacity-90"
            title="Open Obsidian University Vault"
          >
            <span>Vault</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {expanded && (
        <div className="space-y-3 pt-1">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl sp-inset">
            {(
              [
                ['university-exams', 'University Exams', BookOpen],
                ['notes', 'Notes & Goals', FileText],
              ] as const
            ).map(([k, label, Icon]) => (
              <button
                key={k}
                type="button"
                aria-pressed={subTab === k}
                onClick={() => setSubTab(k)}
                className={`min-h-11 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition min-w-0 ${
                  subTab === k ? 'sp-tab-active' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
          {subTab === 'university-exams' && <UniversityExamWorkspace apiFetch={apiFetch}
            onLectureContext={onLectureContext} onOpenCoach={onOpenCoach} />}

          {subTab === 'notes' && (
            <div className="space-y-3">
              {/* Exam Countdown Cards */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-300">
                  <span className="flex items-center gap-1">
                    <CalendarClock className="w-3.5 h-3.5" /> Exam Countdown &amp; Pacing
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAddExam((v) => !v)}
                    className="px-2 py-0.5 rounded-full sp-badge text-[10px] cursor-pointer"
                  >
                    + Goal
                  </button>
                </div>
                {showAddExam && (
                  <form onSubmit={submitExam} className="p-2.5 rounded-2xl sp-inset grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      required
                      placeholder="Exam title"
                      value={examTitle}
                      onChange={(e) => setExamTitle(e.target.value)}
                      className="col-span-2 px-2.5 py-1.5 rounded-xl sp-input text-xs"
                    />
                    <input
                      type="date"
                      value={examDate}
                      onChange={(e) => setExamDate(e.target.value)}
                      className="px-2 py-1.5 rounded-xl sp-input text-xs"
                    />
                    <input
                      type="number"
                      min={5}
                      max={200}
                      value={examHours}
                      onChange={(e) => setExamHours(Number(e.target.value))}
                      className="px-2 py-1.5 rounded-xl sp-input text-xs"
                    />
                    <button
                      type="submit"
                      className="col-span-2 py-1.5 rounded-xl sp-btn-primary text-xs font-extrabold cursor-pointer"
                    >
                      Save Exam Countdown
                    </button>
                  </form>
                )}
                <div className="grid grid-cols-2 gap-2">
                  {university.examGoals.slice(0, 4).map((g) => {
                    const daysLeft = Math.max(1, Math.ceil((new Date(g.examDate).getTime() - Date.now()) / 86400_000));
                    const loggedMins = subjectBreakdown.find((s) => s.name === g.subjectName)?.minutes || 0;
                    const remMins = Math.max(0, g.targetHours * 60 - loggedMins);
                    const paceMinsPerDay = Math.ceil(remMins / daysLeft);
                    return (
                      <div key={g.id} className="p-2.5 rounded-2xl sp-inset border border-white/10">
                        <div className="text-[11px] font-bold text-white truncate">{g.examTitle}</div>
                        <div className="text-[10px] font-mono-num text-slate-400">
                          {daysLeft}d left · {(loggedMins / 60).toFixed(1)}h / {g.targetHours}h
                        </div>
                        <div className="text-[10px] font-bold text-emerald-300 mt-0.5">
                          Pace: {paceMinsPerDay}m/day
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Obsidian Scratchpad Composer */}
              <form onSubmit={submitNote} className="p-2.5 rounded-2xl sp-inset space-y-2 border border-white/10">
                <div className="text-[11px] font-bold text-white">📝 Obsidian 00 Inbox Session Note</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    placeholder="Note title (e.g. OSPF LSAs)"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl sp-input text-xs"
                  />
                  <select
                    value={noteSubject}
                    onChange={(e) => setNoteSubject(e.target.value)}
                    className="px-2 py-1.5 rounded-xl sp-input text-xs"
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
                  placeholder="Key formulas, recall questions, or takeaways in Markdown..."
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-xl sp-input text-xs"
                />
                <button
                  type="submit"
                  disabled={savingNote}
                  className="w-full py-1.5 rounded-xl sp-btn-primary text-xs font-extrabold cursor-pointer"
                >
                  {savingNote ? 'Saving...' : 'Save Note'}
                </button>
              </form>

              {university.notes.slice(0, 3).map((n) => (
                <div key={n.id} className="p-2.5 rounded-2xl sp-inset border border-white/10 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-white truncate">{n.title}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => downloadObsidianMd(n.title, n.subjectName, n.contentMd)}
                        className="px-2 py-0.5 rounded-lg sp-badge text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        title="Download Obsidian Markdown with YAML frontmatter"
                      >
                        <Download className="w-2.5 h-2.5" /> .md
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteNote(n.id)}
                        className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                        title="Delete note"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="text-[10px] text-slate-400 line-clamp-2 whitespace-pre-line">{n.contentMd}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
