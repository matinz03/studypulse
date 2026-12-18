import { useState, type ClipboardEvent } from 'react';
import { ImagePlus } from 'lucide-react';

export interface ExamDateRow { title: string; date: string; time: string }

const monthNames = [
  'january jan januar gennaio', 'february feb februar febbraio', 'march mar märz maerz marzo',
  'april apr aprile', 'may mai maggio', 'june jun juni giugno', 'july jul juli luglio',
  'august aug agosto', 'september sep sept settembre', 'october oct oktober okt ottobre',
  'november nov novembre', 'december dec dezember dez dicembre',
];
const months = new Map(monthNames.flatMap((words, index) => words.split(' ').map(word => [word, index + 1] as const)));
const monthPattern = Array.from(months.keys()).join('|');
const dates = new RegExp(
  '\\b(\\d{4})-(\\d{1,2})-(\\d{1,2})\\b|\\b(\\d{1,2})([/.-])(\\d{1,2})(?:\\5(\\d{2,4}))?(?![:\\d])\\b|' +
  '\\b(\\d{1,2})\\.?\\s+(?:di\\s+)?(' + monthPattern + ')\\.?(?:\\s+(\\d{4}))?\\b|' +
  '\\b(' + monthPattern + ')\\.?\\s+(\\d{1,2})(?:,?\\s+(\\d{4}))?\\b', 'gi',
);
const timePattern = /\b([01]?\d|2[0-3]):([0-5]\d)\s*(am|pm)?\b/i;

function dateValue(year: number, month: number, day: number): string {
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day
    ? d.toISOString().slice(0, 10) : '';
}

export function readExamDates(text: string, monthFirst: boolean, now = new Date()): ExamDateRow[] {
  const rows: ExamDateRow[] = [];
  let previousTitle = '';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const matches = [...line.matchAll(dates)];
    if (!matches.length) {
      if (/[\p{L}]{3}/u.test(line) && !/^(?:exams?|date|time|course|subject|calendar|schedule|appelli)\s*$/i.test(line)) previousTitle = line;
      continue;
    }
    const clock = line.match(timePattern);
    const hours = clock ? (clock[3] ? Number(clock[1]) % 12 + (clock[3].toLowerCase() === 'pm' ? 12 : 0) : Number(clock[1])) : 0;
    const time = clock ? String(hours).padStart(2, '0') + ':' + clock[2] : '';
    const title = line.replace(dates, '').replace(timePattern, '').replace(/^[\s|:–—,;/-]+|[\s|:–—,;/-]+$/g, '').trim();
    for (const match of matches) {
      const [, isoYear, isoMonth, isoDay, first, , second, numericYear, dayFirst, monthName, namedYear, monthNameFirst, dayLast, lastYear] = match;
      const day = Number(isoDay || (first ? (monthFirst ? second : first) : dayFirst || dayLast));
      const month = isoMonth ? Number(isoMonth) : first ? Number(monthFirst ? first : second) : months.get((monthName || monthNameFirst).toLowerCase()) ?? 0;
      const yearText = isoYear || numericYear || namedYear || lastYear;
      const year = yearText ? Number(yearText) + (yearText.length === 2 ? 2000 : 0) : now.getFullYear();
      let date = dateValue(year, month, day);
      if (!yearText && date && new Date(date + 'T23:59:59') < now) date = dateValue(year + 1, month, day);
      const name = (/[\p{L}]{3}/u.test(title) ? title : previousTitle).slice(0, 60);
      if (date && !rows.some(row => row.date === date && row.title === name && row.time === time)) rows.push({ title: name, date, time });
      if (rows.length >= 12) return rows;
    }
    previousTitle = '';
  }
  return rows;
}

export function ExamPhotoImport({ disabled, onUseDates }: { disabled: boolean; onUseDates: (rows: ExamDateRow[]) => Promise<void> }) {
  const [rows, setRows] = useState<ExamDateRow[]>([]);
  const [monthFirst, setMonthFirst] = useState(false);
  const [working, setWorking] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  async function recognize(file?: File) {
    if (!file || working || disabled) return;
    if (!file.type.startsWith('image/') || file.size > 18_000_000) {
      setError('Choose an image under 18 MB.');
      return;
    }
    setWorking(true); setError(''); setStatus('Loading the on-device text reader…');
    try {
      const [{ createWorker }, { default: workerPath }] = await Promise.all([
        import('tesseract.js'), import('tesseract.js/dist/worker.min.js?url'),
      ]);
      const worker = await createWorker('eng', 1, { workerPath });
      try {
        setStatus('Reading dates from this image…');
        const result = await worker.recognize(file);
        const found = readExamDates(result.data.text, monthFirst);
        setRows(found.length ? found : [{ title: '', date: '', time: '' }]);
        setStatus(found.length ? 'Review the course names, dates, and times before saving.' : 'No dates could be read confidently. Try a clearer crop or enter a date below.');
      } finally { await worker.terminate(); }
    } catch { setError('Couldn’t read this image. Try a clear PNG or JPEG screenshot, or enter dates manually.'); }
    finally { setWorking(false); }
  }
  function paste(event: ClipboardEvent<HTMLElement>) {
    const item = Array.from(event.clipboardData.items).find(item => item.kind === 'file' && item.type.startsWith('image/'));
    if (!item) return;
    event.preventDefault();
    void recognize(item.getAsFile() ?? undefined);
  }
  function patch(index: number, value: Partial<ExamDateRow>) {
    setRows(current => current.map((row, i) => i === index ? { ...row, ...value } : row));
  }
  return <section className="vault-question" aria-labelledby="exam-photo-title" onPaste={paste}>
    <h4 id="exam-photo-title"><ImagePlus size={17} aria-hidden="true" /> Import exam dates</h4>
    <p>Paste a screenshot here or choose a photo. Text recognition runs on this device.</p>
    <div className="vault-fields">
      <label>Date order in the image<select value={monthFirst ? 'mdy' : 'dmy'} disabled={working || disabled}
        onChange={event => setMonthFirst(event.target.value === 'mdy')}>
        <option value="dmy">Day / Month / Year</option><option value="mdy">Month / Day / Year</option>
      </select></label>
      <label>Choose exam image<input type="file" accept="image/*" disabled={working || disabled}
        onChange={event => { void recognize(event.target.files?.[0]); event.target.value = ''; }} /></label>
    </div>
    <textarea aria-label="Paste an exam screenshot" placeholder="Tap here and paste a screenshot" rows={2}
      disabled={working || disabled} value="" onChange={event => {
        const found = readExamDates(event.target.value, monthFirst);
        if (found.length) { setRows(found); setStatus('Review the extracted exam dates before saving.'); }
      }} />
    {status && <p role="status">{status}</p>}
    {error && <p role="alert">{error}</p>}
    {rows.length > 0 && <p>For dates without a year, the next matching date was suggested. Check each date against the original.</p>}
    {rows.map((row, i) => <fieldset className="vault-fields" key={i} disabled={disabled || working}>
      <legend>Exam {i + 1}</legend>
      <label>Course<input maxLength={60} value={row.title} onChange={event => patch(i, { title: event.target.value })} /></label>
      <label>Exam date<input type="date" value={row.date} onChange={event => patch(i, { date: event.target.value })} /></label>
      <label>Time (optional)<input type="time" value={row.time} onChange={event => patch(i, { time: event.target.value })} /></label>
      <button type="button" onClick={() => setRows(current => current.filter((_, n) => n !== i))}>Remove exam</button>
    </fieldset>)}
    <div className="vault-actions">
      <button type="button" disabled={disabled || working || rows.length >= 12}
        onClick={() => setRows(current => [...current, { title: '', date: '', time: '' }])}>Add a date manually</button>
      {rows.length > 0 && <button className="vault-primary" type="button" disabled={disabled || working || rows.some(row => !row.title.trim() || !row.date)}
        onClick={async () => {
          setError('');
          try { await onUseDates(rows); setRows([]); setStatus('Exam dates saved to your StudyPulse account.'); }
          catch (reason) { setError(reason instanceof Error ? reason.message : 'Couldn’t save the exam dates.'); }
        }}>Save dates and draft plan</button>}
    </div>
  </section>;
}
