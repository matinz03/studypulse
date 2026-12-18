
export const callStatuses = ['Unknown', 'Booked', 'Available', 'Requestable', 'Unavailable'] as const;
export type CallStatus = typeof callStatuses[number];
export type ExamDateRow = { title: string; date: string; time: string; status: CallStatus; inSession: boolean };

const monthNames = [
  'january jan januar gennaio', 'february feb februar febbraio', 'march mar märz maerz marzo',
  'april apr aprile', 'may mai maggio', 'june jun juni giugno', 'july jul juli luglio',
  'august aug agosto', 'september sep sept settembre', 'october oct oktober ottobre',
  'november nov novembre', 'december dec dezember dez dicembre',
];
const months = new Map(monthNames.flatMap((words, index) => words.split(' ').map(word => [word, index + 1] as const)));
const monthPattern = Array.from(months.keys()).join('|');
const dates = new RegExp(
  '\\b(\\d{4})-(\\d{1,2})-(\\d{1,2})\\b|\\b(\\d{1,2})([/.-])(\\d{1,2})(?:\\5(\\d{2,4}))?(?![:\\d])\\b|' +
  '\\b(\\d{1,2})\\.?\\s+(?:di\\s+)?(' + monthPattern + ')\\.?(?:\\s+(20\\d{2}))?\\b|' +
  '\\b(' + monthPattern + ')\\.?\\s*(\\d{1,2})(?:,?\\s+(20\\d{2}))?\\b', 'gi',
);
const timePattern = /\b([01]?\d|2[0-3]):([0-5]\d)\s*(am|pm)?\b/i;
const statusPattern = /\b(Unavailable|Available|Booked|Requestab[li]e)\b/gi;
const letters = /[\p{L}]{3}/u;

export const knownCourses = [
  { title: 'Internet Architecture and Technologies', aliases: ['internet', 'networking'], pattern: /^internet architectur/i },
  { title: 'Cloud Computing Technologies', aliases: ['cloud'], pattern: /^cloud comput/i },
  { title: 'Computer Architectures', aliases: ['arc', 'arch', 'architecture'], pattern: /^computer architectur/i },
  { title: 'Data Science and Database Technologies', aliases: ['database', 'db', 'data science'], pattern: /^data science and databa/i },
];

export const emptyExam = (): ExamDateRow => ({ title: '', date: '', time: '', status: 'Unknown', inSession: true });
export const isCallList = (text: string) => /exam calls/i.test(text) || (/\bbooked\b/i.test(text) && /\bunavailable\b/i.test(text));

function cleanTitle(text: string) {
  const clean = text.replace(/^(?:[^\p{L}\p{N}]+|[O0B8]\s+|\d+\.\s+)+/iu, '')
    .replace(/[.…]{2,}.*$/, '').replace(/[\s()|:–—,;/-]+$/, '').trim();
  return knownCourses.find(course => course.pattern.test(clean))?.title ?? clean.slice(0, 60);
}

function dateValue(year: number, month: number, day: number): string {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? date.toISOString().slice(0, 10) : '';
}

export function readExamDates(text: string, monthFirst: boolean, now = new Date(), callList = isCallList(text)): ExamDateRow[] {
  const rows: ExamDateRow[] = [];
  let previousTitle = '';
  let previousStatus: CallStatus = 'Unknown';
  for (const raw of text.split(/\r?\n/)) {
    const statusText = raw.match(statusPattern)?.[0]?.toLowerCase();
    const status = callStatuses.find(label => label.toLowerCase() === statusText) ??
      (statusText?.startsWith('requestab') ? 'Requestable' : 'Unknown');
    const line = raw.replace(statusPattern, '').replace(
      new RegExp('\\b[8B]\\s*(?=(?:' + monthPattern + ')\\.?\\s*\\d)', 'gi'), '',
    ).trim();
    const matches = [...line.matchAll(dates)];
    if (!matches.length) {
      const title = cleanTitle(line);
      if (letters.test(title) && !/^(?:exams?(?: calls?)?|date|time|course|subject|calendar|schedule|appelli)\s*$/i.test(title) &&
          !(callList && new RegExp('^(?:' + monthPattern + ')\\b', 'i').test(title))) {
        previousTitle = title;
        previousStatus = status;
      } else if (status !== 'Unknown' && previousTitle) previousStatus = status;
      continue;
    }
    const clock = line.match(timePattern);
    const hours = clock ? (clock[3] ? Number(clock[1]) % 12 + (clock[3].toLowerCase() === 'pm' ? 12 : 0) : Number(clock[1])) : 0;
    const time = clock ? String(hours).padStart(2, '0') + ':' + clock[2] : '';
    const prefix = cleanTitle(line.slice(0, matches[0].index));
    const remainder = cleanTitle(line.replace(dates, '').replace(timePattern, ''));
    const title = letters.test(prefix) ? prefix : (callList ? previousTitle : (letters.test(remainder) ? remainder : previousTitle));
    if (!title && callList) continue;

    for (const match of matches) {
      const [, isoYear, isoMonth, isoDay, first, , second, numericYear, dayFirst, monthName, namedYear, monthNameFirst, dayLast, lastYear] = match;
      const day = Number(isoDay || (first ? (monthFirst ? second : first) : dayFirst || dayLast));
      const month = isoMonth ? Number(isoMonth) : first ? Number(monthFirst ? first : second) : months.get((monthName || monthNameFirst).toLowerCase()) ?? 0;
      const yearText = isoYear || numericYear || namedYear || lastYear;
      const year = yearText ? Number(yearText) + (yearText.length === 2 ? 2000 : 0) : now.getFullYear();
      let date = dateValue(year, month, day);
      if (!yearText && date && new Date(date + 'T23:59:59') < now) date = dateValue(year + 1, month, day);
      if (date && !rows.some(row => row.date === date && row.title === title && row.time === time)) {
        rows.push({ title, date, time, status: status === 'Unknown' ? previousStatus : status, inSession: true });
      }
      if (rows.length >= 24) return rows;
    }
    previousTitle = '';
    previousStatus = 'Unknown';
  }
  return rows;
}

export function suggestSession(rows: ExamDateRow[]) {
  const booked = new Set(rows.filter(row => row.status === 'Booked').map(row => row.title));
  return booked.size ? rows.map(row => ({ ...row, inSession: booked.has(row.title) })) : rows;
}

export function courseMatches(title: string, query: string) {
  const value = query.trim().toLowerCase();
  return title.toLowerCase().includes(value) ||
    (knownCourses.find(course => course.title === title)?.aliases.includes(value) ?? false);
}
