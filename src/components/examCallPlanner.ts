
import type { ExamDateRow } from './examCalls';

export type StudyBlock = { id?: string; title: string; focus: string; start: number; end: number };
export type NumberedCall = ExamDateRow & { number: number };
export type CourseTarget = { title: string; calls: NumberedCall[]; blocks: number; choice: number };
export type PlanOptions = {
  first: string; time: string; minutes: number; perDay: number; weekdays: boolean;
  includeUnconfirmed: boolean; existing: StudyBlock[];
};

export type ExamPath = {
  label: string;
  calls: { call: NumberedCall; requested: number; placed: number }[];
  blocks: StudyBlock[];
  missing: number;
  unconfirmed: number;
  closeCalls: number;
  sameDay: number;
};
type Window = { start: number; end: number; day: string };

export const localDay = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const unconfirmed = (call: NumberedCall) => call.status === 'Unavailable' || call.status === 'Unknown';
const statusCost = { Booked: 0, Available: 1, Requestable: 2, Unknown: 4, Unavailable: 5 };
const calendarDistance = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400_000);

export function groupExamCalls(calls: ExamDateRow[]) {
  const groups = new Map<string, NumberedCall[]>();
  const horizon = Date.now() - 90 * 86400_000;
  for (const call of [...calls].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))) {
    const parsedDate = Date.parse(call.date);
    if (!call.inSession || !Number.isFinite(parsedDate) || parsedDate < horizon) continue;
    const group = groups.get(call.title) ?? [];
    group.push({ ...call, number: group.length + 1 });
    groups.set(call.title, group);
  }
  const today = localDay(new Date());
  return new Map([...groups].filter(([, group]) => group.some(call => call.date >= today)));
}

function availableWindows(options: PlanOptions, until: string, now: number): Window[] {
  const first = new Date(options.first + 'T' + options.time);
  if (!Number.isFinite(first.valueOf()) || !Number.isInteger(options.minutes) || options.minutes < 5 ||
      options.minutes > 240 || !Number.isInteger(options.perDay) || options.perDay < 1 || options.perDay > 3) return [];
  const windows: Window[] = [];
  for (let dayOffset = 0; dayOffset < 120; dayOffset++) {
    const date = new Date(first);
    date.setDate(first.getDate() + dayOffset);
    const day = localDay(date);
    if (day >= until) break;
    if (options.weekdays && (date.getDay() === 0 || date.getDay() === 6)) continue;
    for (let i = 0; i < options.perDay; i++) {
      const start = date.valueOf() + i * (options.minutes + 10) * 60_000;
      const end = start + options.minutes * 60_000;
      if (start < now || localDay(new Date(end)) !== day ||
          options.existing.some(block => block.start < end && block.end > start)) continue;
      windows.push({ start, end, day });
    }
  }
  return windows;
}

function prepare(calls: NumberedCall[], required: Map<string, number>, windows: Window[], spreadDays = 0): ExamPath {
  const examDates = new Set(calls.map(call => call.date));
  const free = windows.filter(slot => !examDates.has(slot.day));
  const blocks: StudyBlock[] = [];
  const sorted = [...calls].sort((a, b) => b.date.localeCompare(a.date));
  const exams = sorted.map(call => ({ call, requested: required.get(call.title) ?? 0, placed: 0 }));
  // Work backward from each deadline, reserving earlier windows for earlier exams.
  free.reverse();
  for (const exam of exams) {
    const usedDays = new Set<string>();
    const selected: Window[] = [];
    for (const spread of spreadDays ? [true, false] : [false]) {
      for (let i = 0; i < free.length && selected.length < exam.requested; i++) {
        const slot = free[i];
        if (slot.day >= exam.call.date || (spread && [...usedDays].some(day => Math.abs(calendarDistance(day, slot.day)) < spreadDays))) continue;
        selected.push(slot);
        usedDays.add(slot.day);
        free.splice(i, 1);
        i--;
      }
    }
    selected.sort((a, b) => a.start - b.start);
    exam.placed = selected.length;
    const activities = [
      ['Recall', 'Write what you remember without notes, then use lecture notes to check gaps.'],
      ['Practice', 'Answer exam-style questions under a time limit and keep an error log.'],
      ['Review', 'Retry missed problems without notes and explain the corrections aloud.'],
    ];
    selected.forEach((slot, index) => {
      const [activity, focus] = activities[Math.min(2, Math.floor(index * 3 / selected.length))];
      blocks.push({ title: exam.call.title + ' · ' + activity, focus, start: slot.start, end: slot.end });
    });
  }
  blocks.sort((a, b) => a.start - b.start);
  exams.reverse();
  const closeCalls = exams.filter(({ call }, index) => index > 0 && calendarDistance(exams[index - 1].call.date, call.date) < 3).length;
  const sameDay = calls.length - examDates.size;
  return { label: '', calls: exams, blocks, missing: exams.reduce((sum, exam) => sum + exam.requested - exam.placed, 0),
    unconfirmed: calls.filter(unconfirmed).length, closeCalls, sameDay };
}

export function compareExamCalls(targets: CourseTarget[], options: PlanOptions, now = Date.now()) {
  const today = localDay(new Date(now));
  const choices = targets.map(target => target.calls.filter(call => call.date >= today &&
    (!target.choice || target.choice === call.number) && (options.includeUnconfirmed || !unconfirmed(call))).slice(0, 2));
  const unavailable = targets.filter((_, index) => choices[index].length === 0).map(target => target.title);
  if (!targets.length || unavailable.length) return { paths: [], unavailable };
  const last = choices.flat().map(call => call.date).sort().at(-1)!;
  const windows = availableWindows(options, last, now);
  const required = new Map(targets.map(target => [target.title, target.blocks]));
  const paths = choices.reduce<NumberedCall[][]>((plans, calls) => plans.flatMap(plan => calls.map(call => [...plan, call])), [[]])
    .map(calls => prepare(calls, required, windows));

  const cost = (path: ExamPath) => path.calls.reduce((sum, { call }) => sum + statusCost[call.status], 0);
  const later = (path: ExamPath) => path.calls.reduce((sum, { call }) => sum + call.number - 1, 0);
  const gap = (path: ExamPath) => path.calls.reduce((sum, { call }, index) =>
    sum + (index ? Math.min(7, calendarDistance(path.calls[index - 1].call.date, call.date)) : 0), 0);
  const booking = (a: ExamPath, b: ExamPath) => cost(a) - cost(b) || a.closeCalls - b.closeCalls || later(a) - later(b);
  const positions = (path: ExamPath) => path.calls.map(({ call }) => call.title + '|' + call.date + '|' + call.time).join('/');
  const feasible = (a: ExamPath, b: ExamPath) => a.sameDay - b.sameDay || a.missing - b.missing;
  const display = (path: ExamPath, label: string) => {
    const spaced = prepare(path.calls.map(exam => exam.call), required, windows, 2);
    return { ...(spaced.missing === path.missing ? spaced : path), label };
  };
  paths.sort((a, b) => feasible(a, b) || booking(a, b));
  const recommended = display(paths[0], 'Recommended');
  const spaced = paths.filter(path => positions(path) !== positions(recommended))
    .sort((a, b) => feasible(a, b) || a.closeCalls - b.closeCalls || gap(b) - gap(a) || booking(a, b))[0];
  return { paths: spaced ? [recommended, display(spaced, 'Alternative')] : [recommended], unavailable };
}
