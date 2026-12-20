import { createHash, randomUUID } from 'node:crypto';

const origin = 'https://university.matinz03.tech';
const courses = ['internet-architecture-and-technologies'];
const cached = new Map();
function cacheSet(key, data) {
  const now = Date.now();
  if (cached.size > 100) {
    for (const [k, v] of cached) {
      if (v.until <= now) cached.delete(k);
    }
  }
  cached.set(key, { data, until: now + 300_000 });
}

async function universityJson(path) {
  const saved = cached.get(path);
  if (saved?.until > Date.now()) return saved.data;
  const response = await fetch(origin + path, { signal: AbortSignal.timeout(8000), redirect: 'error' });
  if (!response.ok) throw new Error('University materials are temporarily unavailable.');
  const data = await response.json();
  cacheSet(path, data);
  return data;
}

async function universityText(path) {
  const saved = cached.get(path);
  if (saved?.until > Date.now()) return saved.data;
  const response = await fetch(origin + path, { signal: AbortSignal.timeout(8000), redirect: 'error' });
  if (!response.ok) throw new Error('University materials are temporarily unavailable.');
  const data = await response.text();
  cacheSet(path, data);
  return data;
}

function decodeHtmlEntities(input) {
  return input
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const cp = parseInt(hex, 16);
      return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = parseInt(dec, 10);
      return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    });
}

function inlineHtmlToMarkdown(html) {
  return decodeHtmlEntities(
    html
      .replace(/<a[^>]*role="anchor"[^>]*>[\s\S]*?<\/a>/gi, '')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, (_, code) => '`' + decodeHtmlEntities(code.replace(/<[^>]+>/g, '')) + '`')
      .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, inner) => `**${inner.trim()}**`)
      .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, inner) => `*${inner.trim()}*`)
      .replace(/<[^>]+>/g, '')
  ).replace(/[ \t]+/g, ' ').trim();
}

function extractMemoPaneHtml(pageHtml) {
  const marker = pageHtml.indexOf('data-exam-pane="memo"');
  if (marker === -1) return '';
  const openEnd = pageHtml.indexOf('>', marker);
  if (openEnd === -1) return '';
  let depth = 1;
  let pos = openEnd + 1;
  const tagPattern = /<\/?div\b[^>]*>/gi;
  tagPattern.lastIndex = pos;
  let match;
  while ((match = tagPattern.exec(pageHtml)) !== null) {
    if (match[0].startsWith('</')) depth--;
    else if (!match[0].endsWith('/>')) depth++;
    if (depth === 0) return pageHtml.slice(openEnd + 1, match.index);
  }
  return '';
}

function memoHtmlToMarkdown(paneHtml) {
  let out = paneHtml.replace(/<a[^>]*role="anchor"[^>]*>[\s\S]*?<\/a>/gi, '');

  // Pre/code blocks
  out = out.replace(/<pre[^>]*>\s*<code[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/gi, (_, code) => {
    return `\n\n\`\`\`\n${decodeHtmlEntities(code.replace(/<[^>]+>/g, '')).trimEnd()}\n\`\`\`\n\n`;
  });

  // GFM tables
  out = out.replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, (_, tableInner) => {
    const rows = [];
    const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
    let rm;
    while ((rm = rowRe.exec(tableInner)) !== null) {
      const cells = [];
      const cellRe = /<(th|td)[^>]*>([\s\S]*?)<\/\1>/gi;
      let cm;
      while ((cm = cellRe.exec(rm[1])) !== null) {
        cells.push(inlineHtmlToMarkdown(cm[2]).replace(/\|/g, '\\|'));
      }
      if (cells.length) rows.push(cells);
    }
    if (!rows.length) return '';
    const colCount = Math.max(...rows.map(r => r.length));
    const pad = r => Array.from({ length: colCount }, (_, idx) => r[idx] ?? '');
    const header = `| ${pad(rows[0]).join(' | ')} |`;
    const sep = `| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`;
    const body = rows.slice(1).map(r => `| ${pad(r).join(' | ')} |`).join('\n');
    return `\n\n${header}\n${sep}${body ? '\n' + body : ''}\n\n`;
  });

  // Headings
  out = out.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, level, inner) => {
    return `\n\n${'#'.repeat(Number(level))} ${inlineHtmlToMarkdown(inner)}\n\n`;
  });

  // Horizontal rules
  out = out.replace(/<hr\s*\/?>/gi, '\n\n---\n\n');

  // Lists (handle ordered and unordered cleanly)
  const convertLists = (html) => {
    let changed = true;
    let result = html;
    let guard = 0;
    while (changed && guard++ < 5) {
      changed = false;
      result = result.replace(/<(ul|ol)[^>]*>((?:(?!<(?:ul|ol)\b)[\s\S])*?)<\/\1>/gi, (_, tag, inner) => {
        changed = true;
        let idx = 1;
        const lines = [];
        const liRe = /<li[^>]*>([\s\S]*?)<\/li>/gi;
        let lm;
        while ((lm = liRe.exec(inner)) !== null) {
          const prefix = tag.toLowerCase() === 'ol' ? `${idx++}. ` : '- ';
          const text = inlineHtmlToMarkdown(lm[1]);
          if (text) lines.push(prefix + text);
        }
        return `\n\n${lines.join('\n')}\n\n`;
      });
    }
    return result;
  };
  out = convertLists(out);

  // Blockquotes & paragraphs
  out = out.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, inner) => {
    const lines = inlineHtmlToMarkdown(inner).split(/\n+/).filter(Boolean);
    return `\n\n${lines.map(l => '> ' + l).join('\n')}\n\n`;
  });
  out = out.replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, (_, inner) => `\n\n${inlineHtmlToMarkdown(inner)}\n\n`);

  // Strip any remaining wrappers/tags and normalize blank lines
  out = decodeHtmlEntities(out.replace(/<[^>]+>/g, ''))
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return out;
}

async function lecture(req) {
  const { course, lecture } = req.params;
  if (!courses.includes(course) || !/^[a-z0-9-]+$/.test(lecture)) return null;
  const manifest = await universityJson('/exams/' + course + '/manifest.json');
  const item = manifest.lectures.find(entry => entry.id === lecture);
  if (!item) return null;
  const data = await universityJson('/exams/' + course + '/' + lecture + '.json');
  return { manifest, item, data };
}

function safeJsonParse(raw, fallback) {
  try {
    return typeof raw === 'string' && raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function getAttempt(row, includeQuestions = false) {
  const questions = safeJsonParse(row.questions, []);
  const answers = safeJsonParse(row.answers, {});
  const submitted = row.finished_at != null;
  const show = q => submitted || (row.mode === 'practice' && Object.hasOwn(answers, q.id));
  return {
    id: row.id, course: row.course, lecture: row.lecture, title: row.title, mode: row.mode,
    revision: row.revision, startedAt: row.started_at, finishedAt: row.finished_at,
    answers, score: row.score, total: questions.length,
    ...(includeQuestions ? { questions: questions.map(q => ({
      id: q.id, prompt: q.prompt, options: q.options, verified: q.verified, moodleRef: q.moodleRef,
      ...(show(q) ? { correctIndex: q.correctIndex, explanation: q.explanation } : {}),
    })) } : {}),
  };
}

function scoreAttempt(questions, answers, mode) {
  let correct = 0, wrong = 0;
  for (const q of questions) {
    if (!Object.hasOwn(answers, q.id)) continue;
    if (answers[q.id] === q.correctIndex) correct++;
    else wrong++;
  }
  return mode === 'exam' ? (correct * 100 - wrong * 33) / 100 : correct;
}

function cleanBlock(block) {
  const title = typeof block?.title === 'string' ? block.title.trim() : '';
  const focus = typeof block?.focus === 'string' ? block.focus.trim().slice(0, 280) : '';
  const { start, end } = block ?? {};
  if (!title || title.length > 100 || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
      end - start < 300_000 || end - start > 240 * 60_000 || start < Date.now() - 86400_000 ||
      start > Date.now() + 366 * 86400_000) return null;
  return { title, focus, start, end };
}

async function universityAssistant(messages, mode, signal) {
  const response = await fetch(origin + '/api/chat', {
    method: 'POST', redirect: 'error', signal,
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, mode, scope: 'library' }),
  });
  if (!response.ok || !response.headers.get('content-type')?.includes('text/event-stream')) {
    const error = new Error(response.status === 429 ? 'The University assistant is busy. Try again shortly.' : 'The University assistant is temporarily unavailable.');
    error.status = response.status === 429 ? 429 : 502;
    throw error;
  }
  return response.body;
}

export function mountUniversityVault(app, auth, db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS university_exam_attempts (
      id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      course TEXT NOT NULL, lecture TEXT NOT NULL, title TEXT NOT NULL,
      mode TEXT NOT NULL CHECK(mode IN ('practice', 'exam')),
      questions TEXT NOT NULL, answers TEXT NOT NULL DEFAULT '{}', revision INTEGER NOT NULL DEFAULT 0,
      started_at INTEGER NOT NULL, finished_at INTEGER, score REAL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS university_exam_active ON university_exam_attempts(user_id, course, lecture, mode) WHERE finished_at IS NULL;
    CREATE INDEX IF NOT EXISTS university_exam_history ON university_exam_attempts(user_id, course, lecture, started_at);
    CREATE TABLE IF NOT EXISTS university_study_blocks (
      id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL, focus TEXT NOT NULL, start_ms INTEGER NOT NULL, end_ms INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS university_study_agenda ON university_study_blocks(user_id, start_ms);
    CREATE TABLE IF NOT EXISTS university_exam_calls (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL COLLATE NOCASE, date TEXT NOT NULL, time TEXT NOT NULL,
      status TEXT NOT NULL, in_session INTEGER NOT NULL,
      PRIMARY KEY (user_id, title, date, time)
    );
  `);

  const base = '/api/university/vault';
  const route = handler => (req, res) => Promise.resolve(handler(req, res)).catch(() => {
    if (!res.headersSent) res.status(502).json({ error: 'University materials are temporarily unavailable.' });
  });
  const get = db.prepare('SELECT * FROM university_exam_attempts WHERE user_id = ? AND id = ?');
  const active = db.prepare('SELECT * FROM university_exam_attempts WHERE user_id = ? AND course = ? AND lecture = ? AND mode = ? AND finished_at IS NULL');
  app.get(base + '/catalog', auth, route(async (req, res) => {
    res.json({ courses: await Promise.all(courses.map(c => universityJson('/exams/' + c + '/manifest.json'))) });
  }));

  app.get(base + '/lectures/:course/:lecture', auth, route(async (req, res) => {
    const found = await lecture(req);
    if (!found) return res.status(404).json({ error: 'Lecture not found.' });
    let memo = '', memoUrl = origin + '/Exams/';
    if (found.item.hasMemo) {
      try {
        const index = await universityJson('/static/contentIndex.json');
        const entry = Object.values(index).find(note => typeof note.filePath === 'string' &&
          note.filePath.startsWith('Exams/' + found.manifest.course + '/') && note.title === found.item.title);
        if (typeof entry?.slug === 'string' && entry.slug.startsWith('exams/')) {
          const slugPath = '/' + entry.slug.split('/').map(encodeURIComponent).join('/');
          memoUrl = origin + slugPath;
          try {
            const pageHtml = await universityText(slugPath);
            const paneHtml = extractMemoPaneHtml(pageHtml);
            if (paneHtml) memo = memoHtmlToMarkdown(paneHtml);
          } catch { /* Fall back to plain contentIndex text below. */ }
        }
        if (!memo && typeof entry?.content === 'string') {
          memo = entry.content.split('Loading interactive quiz')[0].replace(/^.*Exam Hub.*\n+/, '').trim()
            .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
        }
      } catch { /* Still serve quizzes if the reference index is unavailable. */ }
    }
    const rows = db.prepare(`SELECT * FROM university_exam_attempts
      WHERE user_id = ? AND course = ? AND lecture = ? ORDER BY started_at DESC LIMIT 50`)
      .all(req.user.id, req.params.course, req.params.lecture);
    const best = db.prepare(`SELECT mode, MAX(score) AS score FROM university_exam_attempts
      WHERE user_id = ? AND course = ? AND lecture = ? AND finished_at IS NOT NULL GROUP BY mode`)
      .all(req.user.id, req.params.course, req.params.lecture);
    res.json({ memo, memoUrl, attempts: rows.map(row => getAttempt(row)), best });
  }));

  app.post(base + '/lectures/:course/:lecture/attempts', auth, route(async (req, res) => {
    const { course, lecture: lectureId } = req.params;
    const mode = req.body?.mode;
    if (!['practice', 'exam'].includes(mode)) return res.status(400).json({ error: 'Choose Practice or Exam.' });
    const saved = active.get(req.user.id, course, lectureId, mode);
    if (saved) return res.json({ attempt: getAttempt(saved, true) });
    const found = await lecture(req);
    if (!found?.data.questions?.length) return res.status(404).json({ error: 'Quiz not found.' });
    const id = randomUUID();
    const questions = found.data.questions.slice();
    if (mode === 'exam') {
      for (let i = questions.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [questions[i], questions[j]] = [questions[j], questions[i]];
      }
    }
    db.prepare(`INSERT OR IGNORE INTO university_exam_attempts(id,user_id,course,lecture,title,mode,questions,started_at)
      VALUES(?,?,?,?,?,?,?,?)`).run(id, req.user.id, course, lectureId, found.item.title, mode, JSON.stringify(questions), Date.now());
    res.json({ attempt: getAttempt(active.get(req.user.id, course, lectureId, mode), true) });
  }));

  app.get(base + '/attempts/:id', auth, (req, res) => {
    const row = get.get(req.user.id, req.params.id);
    if (!row) return res.status(404).json({ error: 'Attempt not found.' });
    res.json({ attempt: getAttempt(row, true) });
  });

  app.patch(base + '/attempts/:id', auth, (req, res) => {
    const row = get.get(req.user.id, req.params.id);
    if (!row) return res.status(404).json({ error: 'Attempt not found.' });
    if (row.finished_at != null || row.revision !== req.body?.revision) {
      return res.json({ attempt: getAttempt(row, true), conflict: true });
    }
    const questions = safeJsonParse(row.questions, []);
    const answers = safeJsonParse(row.answers, {});
    const submit = req.body.action === 'submit';
    if (!submit) {
      const q = questions.find(q => q.id === req.body.questionId);
      const option = req.body.option;
      if (req.body.action !== 'answer' || !q || !(option === null || (Number.isInteger(option) && option >= 0 && option < q.options.length))) {
        return res.status(400).json({ error: 'Invalid answer.' });
      }
      if (row.mode === 'practice' && Object.hasOwn(answers, q.id)) {
        return res.json({ attempt: getAttempt(row, true) });
      }
      if (option === null) delete answers[q.id];
      else answers[q.id] = option;
    }
    db.prepare('UPDATE university_exam_attempts SET answers=?, revision=revision+1, finished_at=?, score=? WHERE id=?')
      .run(JSON.stringify(answers), submit ? Date.now() : null, submit ? scoreAttempt(questions, answers, row.mode) : null, row.id);
    res.json({ attempt: getAttempt(get.get(req.user.id, row.id), true) });
  });

  const chatWindows = new Map();
  app.post(base + '/chat', auth, route(async (req, res) => {
    const { messages, mode } = req.body ?? {};
    if (!Array.isArray(messages) || messages.length > 10 || messages.length === 0 || messages.at(-1)?.role !== 'user' ||
        messages.some(m => !['user', 'assistant'].includes(m?.role) || typeof m.content !== 'string' || m.content.length > 4000) ||
        messages.reduce((total, m) => total + m.content.length, 0) > 24_000) {
      return res.status(400).json({ error: 'Please shorten the conversation.' });
    }
    const now = Date.now();
    for (const [id, window] of chatWindows) if (window.until <= now && !window.active) chatWindows.delete(id);
    const window = chatWindows.get(req.user.id) ?? { count: 0, until: now + 3600000, active: false };
    if (window.active || window.count >= 20) return res.status(429).json({ error: 'Please wait before asking again.' });
    window.count++;
    window.active = true;
    chatWindows.set(req.user.id, window);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 95_000);
    res.on('close', () => controller.abort());
    try {
      const body = await universityAssistant(messages.map(({role, content}) => ({role, content})), mode, controller.signal);
      res.set({ 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
      res.flushHeaders();
      for await (const chunk of body) {
        if (res.destroyed) break;
        res.write(Buffer.from(chunk));
      }
      res.end();
    } catch (error) {
      if (!res.headersSent && !res.destroyed) res.status(error.status ?? 502).json({ error: 'The University assistant could not respond. Try again shortly.' });
      else if (!res.destroyed) res.end();
    } finally {
      clearTimeout(timeout);
      window.active = false;
    }
  }));

  app.get(base + '/agenda', auth, (req, res) => {
    const rows = db.prepare(`SELECT id, title, focus, start_ms AS start, end_ms AS end FROM university_study_blocks
      WHERE user_id=? AND end_ms>=? ORDER BY start_ms LIMIT 150`).all(req.user.id, Date.now() - 86400_000);
    const goals = db.prepare(`SELECT exam_title AS title, subject_name AS subject, exam_date AS date FROM exam_goals
      WHERE user_id=? AND exam_date>=? ORDER BY exam_date LIMIT 10`).all(req.user.id, new Date().toISOString().slice(0, 10));
    const recent = db.prepare(`SELECT lecture, title, questions, answers FROM university_exam_attempts
      WHERE user_id=? AND finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 12`).all(req.user.id);
    const topics = new Map(), checked = new Set();
    for (const row of recent) {
      if (checked.has(row.lecture)) continue;
      checked.add(row.lecture);
      const answers = safeJsonParse(row.answers, {});
      const missed = safeJsonParse(row.questions, []).filter(q => Object.hasOwn(answers, q.id) && answers[q.id] !== q.correctIndex).length;
      if (missed) topics.set(row.title, missed);
    }
    res.json({ blocks: rows, goals, topics: [...topics].sort((a,b) => b[1] - a[1]).map(([title, missed]) => ({title, missed})) });
  });

  const examExists = db.prepare(`SELECT 1 FROM exam_goals
    WHERE user_id=? AND subject_name=? COLLATE NOCASE AND exam_title=? COLLATE NOCASE AND exam_date=?`);
  const addExam = db.prepare(`INSERT INTO exam_goals
    (user_id, course_key, subject_name, exam_title, exam_date, target_hours, created_at)
    VALUES (?, 'custom', ?, ?, ?, 2, ?)`);
  const importExams = db.transaction((userId, dates) => {
    for (const { subject, title, date } of dates) {
      if (!examExists.get(userId, subject, title, date)) addExam.run(userId, subject, title, date, Date.now());
    }
  });
  app.post(base + '/exam-dates', auth, (req, res) => {
    const rows = req.body?.dates;
    if (!Array.isArray(rows) || !rows.length || rows.length > 12) return res.status(400).json({ error: 'Review up to 12 dates before saving.' });
    const dates = rows.map(row => {
      const subject = typeof row?.title === 'string' ? row.title.trim() : '';
      const date = row?.date;
      const time = row?.time || '';
      if (!subject || subject.length > 60 || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
          typeof time !== 'string' || (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))) return null;
      const day = new Date(date + 'T00:00:00Z');
      if (!Number.isFinite(day.valueOf()) || day.toISOString().slice(0, 10) !== date) return null;
      return { subject, date, title: subject + ' exam' + (time ? ' · ' + time : '') };
    });
    if (dates.some(row => !row)) return res.status(400).json({ error: 'Check the title, date, and optional time for each exam.' });
    importExams.immediate(req.user.id, dates);
    res.json({ ok: true });
  });

  const examCalls = db.prepare(`SELECT title, date, time, status, in_session FROM university_exam_calls
    WHERE user_id = ? ORDER BY date DESC LIMIT 150`);
  const upsertCall = db.prepare(`INSERT INTO university_exam_calls (user_id, title, date, time, status, in_session)
    VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (user_id, title, date, time) DO UPDATE SET
    status=excluded.status, in_session=excluded.in_session`);
  const readCalls = userId => examCalls.all(userId).map(({ in_session, ...call }) => ({ ...call, inSession: Boolean(in_session) }));
  const saveCalls = db.transaction((userId, calls) => {
    for (const { title, date, time, status, inSession } of calls) upsertCall.run(userId, title, date, time, status, Number(inSession));
  });
  app.get(base + '/exam-calls', auth, (req, res) => res.json({ calls: readCalls(req.user.id) }));
  app.post(base + '/exam-calls', auth, (req, res) => {
    const calls = req.body?.calls;
    if (!Array.isArray(calls) || !calls.length || calls.length > 24) {
      return res.status(400).json({ error: 'Review up to 24 calls before saving.' });
    }
    const valid = calls.every(call => {
      if (typeof call?.title !== 'string' || !call.title.trim() || call.title.trim().length > 60 ||
          typeof call.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(call.date) ||
          typeof call.time !== 'string' || (call.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(call.time)) ||
          !['Unknown', 'Booked', 'Available', 'Requestable', 'Unavailable'].includes(call.status) ||
          typeof call.inSession !== 'boolean') return false;
      const day = new Date(call.date + 'T00:00:00Z');
      return Number.isFinite(day.valueOf()) && day.toISOString().slice(0, 10) === call.date;
    });
    if (!valid) return res.status(400).json({ error: 'Check the title, date, time, and booking status on each call.' });
    saveCalls.immediate(req.user.id, calls.map(call => ({ ...call, title: call.title.trim() })));
    res.json({ calls: readCalls(req.user.id) });
  });

  const save = db.transaction((userId, blocks) => {
    const has = db.prepare('SELECT 1 FROM university_study_blocks WHERE id=? AND user_id=?');
    const overlap = db.prepare('SELECT 1 FROM university_study_blocks WHERE user_id=? AND start_ms<? AND end_ms>?');
    const insert = db.prepare('INSERT INTO university_study_blocks(id,user_id,title,focus,start_ms,end_ms) VALUES(?,?,?,?,?,?)');
    for (const block of blocks) {
      const id = createHash('sha256').update(JSON.stringify([userId, block])).digest('hex');
      if (has.get(id, userId)) continue;
      if (overlap.get(userId, block.end, block.start)) throw new StudyBlockConflict();
      insert.run(id, userId, block.title, block.focus, block.start, block.end);
    }
  });
  class StudyBlockConflict extends Error {}
  app.post(base + '/agenda', auth, (req, res) => {
    const items = req.body?.blocks;
    if (!Array.isArray(items) || !items.length || items.length > 40) return res.status(400).json({ error: 'Choose up to 40 study blocks.' });
    const blocks = items.map(cleanBlock);
    if (blocks.some(block => !block)) return res.status(400).json({ error: 'Check the title, date, and length of each block.' });
    try { save.immediate(req.user.id, blocks); }
    catch (error) {
      if (error instanceof StudyBlockConflict) return res.status(409).json({ error: 'A block overlaps an existing study time.' });
      throw error;
    }
    res.json({ ok: true });
  });
  app.delete(base + '/agenda/:id', auth, (req, res) => {
    db.prepare('DELETE FROM university_study_blocks WHERE id=? AND user_id=?').run(req.params.id, req.user.id);
    res.json({ ok: true });
  });
}
