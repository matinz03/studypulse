import { useState, type ClipboardEvent } from 'react';
import { ImagePlus } from 'lucide-react';
import type { Block, Worker } from 'tesseract.js';

import { callStatuses, emptyExam, isCallList, readExamDates, suggestSession, type CallStatus, type ExamDateRow } from './examCalls';

async function repairCallDates(worker: Worker, image: ImageBitmap, blocks: Block[], text: string) {
  const { PSM } = await import('tesseract.js');
  const repairs = blocks.flatMap(block => block.paragraphs.flatMap(paragraph => paragraph.lines.flatMap(line => {
    const word = line.words.find(item => /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]?$/i.test(item.text));
    if (!word || readExamDates('Course ' + line.text, false, new Date(), false).length) return [];
    return [{ line, word }];
  }))).slice(0, 5);
  if (!repairs.length) return text;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return text;
  try {
    for (const { line, word } of repairs) {
      const month = word.text.slice(0, 3);
      const height = line.bbox.y1 - line.bbox.y0;
      const left = Math.max(0, word.bbox.x0 - Math.round(height * 0.3));
      const top = Math.max(0, line.bbox.y0 - Math.round(height * 0.17));
      const width = Math.min(image.width - left, Math.round(height * 3.4));
      const areaHeight = Math.min(image.height - top, Math.round(height * 1.33));
      if (width < 5 || areaHeight < 5) continue;
      canvas.width = width * 3;
      canvas.height = areaHeight * 3;
      context.drawImage(image, left, top, width, areaHeight, 0, 0, canvas.width, canvas.height);
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE,
        tessedit_char_whitelist: month.toLowerCase() + month.toUpperCase() + ' 0123456789' });
      const attempt = await worker.recognize(canvas);
      const recognized = attempt.data.text.trim();
      if (new RegExp('^' + month + '\\s*\\d{1,2}$', 'i').test(recognized)) {
        text = text.replace(line.text.trim(), recognized);
      }
    }
  } finally { await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, tessedit_char_whitelist: '' }); }
  return text;
}

export function ExamPhotoImport({ disabled, onUseDates, onCompare }: {
  disabled: boolean;
  onUseDates: (rows: ExamDateRow[]) => Promise<void>;
  onCompare: (rows: ExamDateRow[]) => Promise<void>;
}) {
  const [rows, setRows] = useState<ExamDateRow[]>([]);
  const [monthFirst, setMonthFirst] = useState(false);
  const [calls, setCalls] = useState(false);
  const [working, setWorking] = useState(false);
  const [saving, setSaving] = useState(false);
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
        const result = await worker.recognize(file, {}, { text: true, blocks: true });
        const text = result.data.text;
        const callList = isCallList(text);
        let found = readExamDates(text, monthFirst);
        if (callList) {
          const image = await createImageBitmap(file).catch(() => undefined);
          if (image) {
            try {
              const repaired = await repairCallDates(worker, image, result.data.blocks ?? [], text);
              found = readExamDates(repaired, monthFirst);
              const left = Math.round(image.width * 0.16);
              const width = Math.round(image.width * 0.57);
              const column = await worker.recognize(file, { rectangle: { left, top: 0, width, height: image.height } });
              const recognizedCourses = new Set(found.map(row => row.title));
              found.push(...readExamDates(column.data.text, monthFirst, new Date(), true)
                .filter(row => !recognizedCourses.has(row.title)));
            } catch {
              // Keep the full-image result if the second OCR pass cannot run.
            } finally { image.close(); }
          }
        }
        setCalls(callList);
        setRows(found.length ? suggestSession(found.slice(0, 24)) : [emptyExam()]);
        setStatus(found.length ? 'Check the extracted course names, dates, and booking status.' : 'No dates could be read confidently. Try a clearer crop or enter a date below.');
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
  const eligible = rows.filter(row => row.inSession);
  const review = async (compare: boolean) => {
    if (saving || working || disabled) return;
    setSaving(true);
    setError('');
    try {
      if (compare) await onCompare(rows);
      else {
        await onUseDates(eligible);
        setRows([]);
        setStatus('Exam dates saved to your StudyPulse account.');
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Couldn’t save the exam dates.'); }
    finally { setSaving(false); }
  };

  return <section
    className="vault-question"
    aria-labelledby="exam-photo-title"
    onPaste={paste}
    onDragOver={event => event.preventDefault()}
    onDrop={event => {
      event.preventDefault();
      const dropped = Array.from(event.dataTransfer.files).find(f => f.type.startsWith('image/'));
      if (dropped) void recognize(dropped);
    }}
  >
    <h4 id="exam-photo-title"><ImagePlus size={17} aria-hidden="true" /> Import exam dates</h4>
    <p>Paste, drop, or choose a screenshot. Text recognition runs on this device.</p>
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
        if (found.length) {
          setCalls(isCallList(event.target.value));
          setRows(suggestSession(found));
          setStatus('Review the extracted exam dates before saving.');
        }
      }} />
    {status && <p role="status">{status}</p>}
    {error && <p role="alert">{error}</p>}
    {rows.length > 0 && <p>For dates without a year, the next matching date was suggested. Check each date against the original.</p>}
    {calls && rows.some(row => row.status === 'Booked') && <p>Calls for booked courses start in the current plan. Change the session for any row before comparing.</p>}
    {rows.map((row, i) => <fieldset className="vault-fields exam-import-row" key={i} disabled={disabled || working}>
      <legend>Exam {i + 1}</legend>
      <label>Course<input maxLength={60} value={row.title} onChange={event => patch(i, { title: event.target.value })} /></label>
      <label>Exam date<input type="date" value={row.date} onChange={event => patch(i, { date: event.target.value })} /></label>
      <label>Time (optional)<input type="time" value={row.time} onChange={event => patch(i, { time: event.target.value })} /></label>
      <label>Booking status<select value={row.status} onChange={event => patch(i, { status: event.target.value as CallStatus })}>
        {callStatuses.map(status => <option key={status}>{status}</option>)}
      </select></label>
      <label>Exam session<select value={row.inSession ? 'current' : 'later'}
        onChange={event => patch(i, { inSession: event.target.value === 'current' })}>
        <option value="current">Current plan</option><option value="later">Later session</option>
      </select></label>
      <button type="button" onClick={() => setRows(current => current.filter((_, n) => n !== i))}>Remove exam</button>
    </fieldset>)}
    <div className="vault-actions">
      <button type="button" disabled={disabled || working || rows.length >= 24}
        onClick={() => setRows(current => [...current, emptyExam()])}>Add a date manually</button>
      {rows.length > 0 && <button className="vault-primary" type="button"
        disabled={disabled || working || saving || rows.some(row => !row.title.trim() || !row.date)}
        onClick={() => void review(true)}>Save and compare exam calls</button>}
      {rows.length > 0 && <button type="button" disabled={disabled || working || saving}
        onClick={() => { setRows([]); setStatus(''); setError(''); }}>Clear rows</button>}
      {eligible.length > 0 && eligible.length <= 12 && <button type="button"
        disabled={disabled || working || saving || eligible.some(row => !row.title.trim() || !row.date)}
        onClick={() => void review(false)}>Save dates and draft single-exam plan</button>}
    </div>
  </section>;
}
