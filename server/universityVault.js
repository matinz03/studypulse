import { createHash, randomUUID } from 'node:crypto';

const origin = 'https://university.matinz03.tech';
const courses = [
  'internet-architecture-and-technologies',
  'cloud-computing-technologies',
  'computer-architectures',
  'data-science-and-database-technologies',
];
const cached = new Map();
function cacheSet(key, data) {
  const now = Date.now();
  if (cached.size > 100) {
    for (const [k, v] of cached) {
      if (v.until <= now) cached.delete(k);
    }
  }
  while (cached.size >= 200) {
    const oldest = cached.keys().next().value;
    if (oldest === undefined) break;
    cached.delete(oldest);
  }
  cached.set(key, { data, until: now + 300_000 });
}

async function universityJson(path) {
  const saved = cached.get(path);
  if (saved?.until > Date.now()) return saved.data;
  try {
    const response = await fetch(origin + path, { signal: AbortSignal.timeout(8000), redirect: 'error' });
    if (!response.ok) throw new Error('University materials are temporarily unavailable.');
    const data = await response.json();
    cacheSet(path, data);
    return data;
  } catch (err) {
    if (saved?.data !== undefined) return saved.data;
    throw err;
  }
}

async function universityText(path) {
  const saved = cached.get(path);
  if (saved?.until > Date.now()) return saved.data;
  try {
    const response = await fetch(origin + path, { signal: AbortSignal.timeout(8000), redirect: 'error' });
    if (!response.ok) throw new Error('University materials are temporarily unavailable.');
    const data = await response.text();
    cacheSet(path, data);
    return data;
  } catch (err) {
    if (saved?.data !== undefined) return saved.data;
    throw err;
  }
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
      lectureTitle: q._lectureTitle || undefined,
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
    CREATE TABLE IF NOT EXISTS university_mistake_queue (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      course TEXT NOT NULL,
      lecture TEXT NOT NULL,
      lecture_title TEXT NOT NULL,
      question_id TEXT NOT NULL,
      question_json TEXT NOT NULL,
      miss_count INTEGER NOT NULL DEFAULT 1,
      correct_streak INTEGER NOT NULL DEFAULT 0,
      last_missed_at INTEGER NOT NULL,
      last_reviewed_at INTEGER,
      next_review_at INTEGER,
      dismissed INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, course, lecture, question_id)
    );
    CREATE INDEX IF NOT EXISTS university_mistake_active ON university_mistake_queue(user_id, dismissed, last_missed_at);
  `);

  const mistakeCols = db.prepare('PRAGMA table_info(university_mistake_queue)').all().map(c => c.name);
  if (!mistakeCols.includes('next_review_at')) {
    db.exec('ALTER TABLE university_mistake_queue ADD COLUMN next_review_at INTEGER');
  }
  db.exec('CREATE INDEX IF NOT EXISTS university_mistake_due ON university_mistake_queue(user_id, dismissed, next_review_at)');

  const DAY_MS = 86_400_000;
  const upsertMiss = db.prepare(`
    INSERT INTO university_mistake_queue (user_id, course, lecture, lecture_title, question_id, question_json, miss_count, correct_streak, last_missed_at, last_reviewed_at, next_review_at, dismissed)
    VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, ?, ?, 0)
    ON CONFLICT(user_id, course, lecture, question_id) DO UPDATE SET
      lecture_title = excluded.lecture_title,
      question_json = excluded.question_json,
      miss_count = university_mistake_queue.miss_count + 1,
      correct_streak = 0,
      last_missed_at = excluded.last_missed_at,
      last_reviewed_at = excluded.last_reviewed_at,
      next_review_at = excluded.next_review_at,
      dismissed = 0
  `);
  const getMistake = db.prepare('SELECT * FROM university_mistake_queue WHERE user_id = ? AND course = ? AND lecture = ? AND question_id = ?');
  const markMistakeCorrect = db.prepare(`
    UPDATE university_mistake_queue
    SET correct_streak = ?, last_reviewed_at = ?, next_review_at = ?, dismissed = ?
    WHERE user_id = ? AND course = ? AND lecture = ? AND question_id = ?
  `);

  function recordOutcome(userId, courseSlug, lectureId, lectureTitle, q, isCorrect, now = Date.now()) {
    if (!q || !q.id) return { correctStreak: isCorrect ? 1 : 0, graduated: false, nextReviewAt: null };
    const cleanQ = { ...q };
    delete cleanQ._course;
    delete cleanQ._lecture;
    delete cleanQ._lectureTitle;
    if (!isCorrect) {
      upsertMiss.run(userId, courseSlug, lectureId, lectureTitle || lectureId, String(cleanQ.id), JSON.stringify(cleanQ), now, now, now);
      return { correctStreak: 0, graduated: false, nextReviewAt: now };
    }
    const existing = getMistake.get(userId, courseSlug, lectureId, String(cleanQ.id));
    if (!existing || existing.dismissed) return { correctStreak: 3, graduated: false, nextReviewAt: null };
    const nextStreak = (existing.correct_streak || 0) + 1;
    const graduated = nextStreak >= 3;
    const intervalDays = nextStreak === 1 ? 1 : nextStreak === 2 ? 3 : 0;
    const nextReviewAt = graduated ? null : now + intervalDays * DAY_MS;
    markMistakeCorrect.run(nextStreak, now, nextReviewAt, graduated ? 1 : 0, userId, courseSlug, lectureId, String(cleanQ.id));
    return { correctStreak: nextStreak, graduated, nextReviewAt };
  }

  const base = '/api/university/vault';
  const route = handler => (req, res) => Promise.resolve(handler(req, res)).catch(() => {
    if (!res.headersSent) res.status(502).json({ error: 'University materials are temporarily unavailable.' });
  });
  const get = db.prepare('SELECT * FROM university_exam_attempts WHERE user_id = ? AND id = ?');
  const active = db.prepare('SELECT * FROM university_exam_attempts WHERE user_id = ? AND course = ? AND lecture = ? AND mode = ? AND finished_at IS NULL');
  app.get(base + '/catalog', auth, route(async (_req, res) => {
    const settled = await Promise.allSettled(courses.map(c => universityJson('/exams/' + c + '/manifest.json')));
    const available = settled
      .filter(result => result.status === 'fulfilled' && Array.isArray(result.value?.lectures))
      .map(result => result.value);
    if (!available.length) throw new Error('No course manifests available.');
    res.json({ courses: available });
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
    const now = Date.now();
    db.prepare('UPDATE university_exam_attempts SET answers=?, revision=revision+1, finished_at=?, score=? WHERE id=?')
      .run(JSON.stringify(answers), submit ? now : null, submit ? scoreAttempt(questions, answers, row.mode) : null, row.id);
    if (submit) {
      for (const q of questions) {
        if (!Object.hasOwn(answers, q.id)) continue;
        recordOutcome(
          req.user.id,
          q._course || row.course,
          q._lecture || row.lecture,
          q._lectureTitle || row.title,
          q,
          answers[q.id] === q.correctIndex,
          now
        );
      }
    } else if (row.mode === 'practice' && req.body.option !== null) {
      const q = questions.find(item => item.id === req.body.questionId);
      if (q) recordOutcome(req.user.id, q._course || row.course, q._lecture || row.lecture, q._lectureTitle || row.title, q, req.body.option === q.correctIndex, now);
    }
    res.json({ attempt: getAttempt(get.get(req.user.id, row.id), true) });
  });

  app.post(base + '/courses/:course/mock', auth, route(async (req, res) => {
    const course = req.params.course;
    if (!courses.includes(course)) return res.status(404).json({ error: 'Course not found.' });
    const rawCount = Number(req.body?.count);
    const count = Number.isFinite(rawCount) ? Math.min(45, Math.max(5, Math.round(rawCount))) : 20;
    const weakWeighted = req.body?.weakWeighted !== false;
    const replace = Boolean(req.body?.replace);

    const existing = active.get(req.user.id, course, '__mock__', 'exam');
    if (existing && !replace) return res.json({ attempt: getAttempt(existing, true), resumed: true });
    if (existing && replace) {
      db.prepare('DELETE FROM university_exam_attempts WHERE id = ? AND user_id = ?').run(existing.id, req.user.id);
    }

    const manifest = await universityJson('/exams/' + course + '/manifest.json');
    if (!Array.isArray(manifest?.lectures) || !manifest.lectures.length) {
      return res.status(404).json({ error: 'No lectures available for this course.' });
    }
    const settled = await Promise.allSettled(
      manifest.lectures.map(async entry => {
        const data = await universityJson('/exams/' + course + '/' + entry.id + '.json');
        return { entry, questions: Array.isArray(data?.questions) ? data.questions : [] };
      })
    );
    const weakKeys = new Set(
      db.prepare('SELECT lecture, question_id FROM university_mistake_queue WHERE user_id = ? AND course = ? AND dismissed = 0')
        .all(req.user.id, course)
        .map(r => `${r.lecture}/${r.question_id}`)
    );
    const weakPool = [];
    const regularPool = [];
    const seen = new Set();
    for (const result of settled) {
      if (result.status !== 'fulfilled') continue;
      const { entry, questions } = result.value;
      for (const q of questions) {
        if (!q?.id || !Array.isArray(q.options) || q.options.length < 2) continue;
        const compositeId = `${entry.id}:${q.id}`;
        if (seen.has(compositeId)) continue;
        seen.add(compositeId);
        const wrapped = {
          ...q,
          id: compositeId,
          _course: course,
          _lecture: entry.id,
          _lectureTitle: entry.title,
        };
        if (weakWeighted && weakKeys.has(`${entry.id}/${q.id}`)) weakPool.push(wrapped);
        else regularPool.push(wrapped);
      }
    }
    const shuffle = arr => {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    };
    const maxWeak = Math.min(weakPool.length, Math.ceil(count * 0.6));
    const chosen = shuffle([
      ...shuffle(weakPool).slice(0, maxWeak),
      ...shuffle(regularPool).slice(0, Math.max(0, count - maxWeak)),
    ]);
    if (!chosen.length) return res.status(404).json({ error: 'No questions available for a mock exam.' });

    const id = randomUUID();
    const title = `${manifest.course} — Mock Exam (${chosen.length}q)`;
    db.prepare(`INSERT OR IGNORE INTO university_exam_attempts(id,user_id,course,lecture,title,mode,questions,started_at)
      VALUES(?,?,?,?,?,?,?,?)`).run(id, req.user.id, course, '__mock__', title, 'exam', JSON.stringify(chosen), Date.now());
    const saved = active.get(req.user.id, course, '__mock__', 'exam');
    res.json({ attempt: getAttempt(saved, true), resumed: false });
  }));

  function backfillMistakesIfEmpty(userId) {
    const count = db.prepare('SELECT COUNT(*) AS c FROM university_mistake_queue WHERE user_id = ?').get(userId).c;
    if (count > 0) return;
    const finished = db.prepare(`
      SELECT course, lecture, title, questions, answers, finished_at
      FROM university_exam_attempts
      WHERE user_id = ? AND finished_at IS NOT NULL
      ORDER BY finished_at ASC LIMIT 80
    `).all(userId);
    for (const row of finished) {
      const qs = safeJsonParse(row.questions, []);
      const ans = safeJsonParse(row.answers, {});
      for (const q of qs) {
        if (!Object.hasOwn(ans, q.id)) continue;
        recordOutcome(userId, row.course, row.lecture, row.title, q, ans[q.id] === q.correctIndex, row.finished_at);
      }
    }
  }

  app.get(base + '/mastery', auth, (req, res) => {
    backfillMistakesIfEmpty(req.user.id);
    const now = Date.now();
    const finished = db.prepare(`
      SELECT course, lecture, title, questions, answers, score, finished_at
      FROM university_exam_attempts
      WHERE user_id = ? AND finished_at IS NOT NULL AND lecture != '__mock__'
      ORDER BY finished_at DESC LIMIT 200
    `).all(req.user.id);
    const weakRows = db.prepare(`
      SELECT course, lecture, COUNT(*) AS weak_count,
             SUM(CASE WHEN next_review_at IS NULL OR next_review_at <= ? THEN 1 ELSE 0 END) AS due_count
      FROM university_mistake_queue
      WHERE user_id = ? AND dismissed = 0
      GROUP BY course, lecture
    `).all(now, req.user.id);
    const weakMap = new Map(weakRows.map(r => [`${r.course}/${r.lecture}`, r.weak_count]));
    const dueMap = new Map(weakRows.map(r => [`${r.course}/${r.lecture}`, Number(r.due_count || 0)]));
    const summary = new Map();
    for (const row of finished) {
      const key = `${row.course}/${row.lecture}`;
      const qs = safeJsonParse(row.questions, []);
      const ans = safeJsonParse(row.answers, {});
      const correct = qs.filter(q => Object.hasOwn(ans, q.id) && ans[q.id] === q.correctIndex).length;
      const accuracy = qs.length > 0 ? Math.round((correct / qs.length) * 100) : 0;
      const existing = summary.get(key);
      if (!existing) {
        summary.set(key, {
          course: row.course,
          lecture: row.lecture,
          title: row.title,
          attempts: 1,
          bestAccuracy: accuracy,
          lastAccuracy: accuracy,
          bestScore: row.score ?? 0,
          weakCount: weakMap.get(key) || 0,
          dueCount: dueMap.get(key) || 0,
        });
      } else {
        existing.attempts += 1;
        existing.bestAccuracy = Math.max(existing.bestAccuracy, accuracy);
        existing.bestScore = Math.max(existing.bestScore, row.score ?? 0);
      }
    }
    const items = [...summary.values()].map(item => ({
      ...item,
      status: item.weakCount === 0 && item.bestAccuracy >= 80
        ? 'mastered'
        : item.weakCount > 0 && item.lastAccuracy < 60
          ? 'weak'
          : 'practiced',
    }));
    const mockHistory = db.prepare(`
      SELECT id, course, title, score, finished_at AS finishedAt, questions
      FROM university_exam_attempts
      WHERE user_id = ? AND lecture = '__mock__' AND finished_at IS NOT NULL
      ORDER BY finished_at DESC LIMIT 20
    `).all(req.user.id).map(r => ({
      id: r.id, course: r.course, title: r.title, score: r.score, finishedAt: r.finishedAt,
      total: safeJsonParse(r.questions, []).length,
    }));
    const totalWeak = weakRows.reduce((sum, r) => sum + r.weak_count, 0);
    const totalDue = weakRows.reduce((sum, r) => sum + Number(r.due_count || 0), 0);
    res.json({ mastery: items, totalWeak, totalDue, mockHistory });
  });

  app.get(base + '/mistakes', auth, (req, res) => {
    backfillMistakesIfEmpty(req.user.id);
    const now = Date.now();
    const courseFilter = typeof req.query?.course === 'string' && courses.includes(req.query.course) ? req.query.course : null;
    const dueOnly = req.query?.dueOnly === '1' || req.query?.dueOnly === 'true';
    const clauses = ['user_id = ?', 'dismissed = 0'];
    const params = [req.user.id];
    if (courseFilter) { clauses.push('course = ?'); params.push(courseFilter); }
    if (dueOnly) { clauses.push('(next_review_at IS NULL OR next_review_at <= ?)'); params.push(now); }
    const rows = db.prepare(`
      SELECT * FROM university_mistake_queue
      WHERE ${clauses.join(' AND ')}
      ORDER BY CASE WHEN next_review_at IS NULL OR next_review_at <= ? THEN 0 ELSE 1 END,
               COALESCE(next_review_at, 0) ASC,
               last_missed_at DESC
      LIMIT 120
    `).all(...params, now);
    const allDueCount = db.prepare(`
      SELECT COUNT(*) AS c FROM university_mistake_queue
      WHERE user_id = ? AND dismissed = 0 AND (next_review_at IS NULL OR next_review_at <= ?)
      ${courseFilter ? 'AND course = ?' : ''}
    `).get(...(courseFilter ? [req.user.id, now, courseFilter] : [req.user.id, now])).c;
    const mistakes = rows.map(row => {
      const q = safeJsonParse(row.question_json, null);
      if (!q || !Array.isArray(q.options)) return null;
      const isDue = row.next_review_at == null || row.next_review_at <= now;
      return {
        course: row.course,
        lecture: row.lecture,
        lectureTitle: row.lecture_title,
        questionId: row.question_id,
        prompt: q.prompt,
        options: q.options,
        verified: Boolean(q.verified),
        moodleRef: q.moodleRef || null,
        missCount: row.miss_count,
        correctStreak: row.correct_streak,
        lastMissedAt: row.last_missed_at,
        nextReviewAt: row.next_review_at ?? null,
        isDue,
      };
    }).filter(Boolean);
    res.json({ mistakes, total: mistakes.length, dueCount: Number(allDueCount || 0) });
  });

  app.post(base + '/mistakes/answer', auth, (req, res) => {
    const courseSlug = typeof req.body?.course === 'string' ? req.body.course : '';
    const lectureId = typeof req.body?.lecture === 'string' ? req.body.lecture : '';
    const questionId = typeof req.body?.questionId === 'string' ? req.body.questionId : '';
    const option = req.body?.option;
    const row = getMistake.get(req.user.id, courseSlug, lectureId, questionId);
    if (!row) return res.status(404).json({ error: 'Question not found in weak spots.' });
    const q = safeJsonParse(row.question_json, null);
    if (!q || !Number.isInteger(option) || option < 0 || option >= (q.options?.length || 0)) {
      return res.status(400).json({ error: 'Invalid answer option.' });
    }
    const isCorrect = option === q.correctIndex;
    const outcome = recordOutcome(req.user.id, courseSlug, lectureId, row.lecture_title, q, isCorrect, Date.now());
    res.json({
      isCorrect,
      correctIndex: q.correctIndex,
      explanation: q.explanation || '',
      correctStreak: outcome.correctStreak,
      graduated: outcome.graduated,
      nextReviewAt: outcome.nextReviewAt,
    });
  });

  app.get(base + '/search', auth, route(async (req, res) => {
    const rawQ = typeof req.query?.q === 'string' ? req.query.q.trim() : '';
    if (rawQ.length < 2) return res.json({ query: rawQ, lectures: [], questions: [], notes: [] });
    const q = rawQ.toLowerCase();

    const settled = await Promise.allSettled(courses.map(c => universityJson('/exams/' + c + '/manifest.json')));
    const matchedLectures = [];
    for (const r of settled) {
      if (r.status !== 'fulfilled' || !Array.isArray(r.value?.lectures)) continue;
      for (const lec of r.value.lectures) {
        if (lec.title.toLowerCase().includes(q) || r.value.course.toLowerCase().includes(q)) {
          matchedLectures.push({
            courseSlug: r.value.courseSlug,
            course: r.value.course,
            lectureId: lec.id,
            title: lec.title,
            questionCount: lec.questionCount,
          });
        }
      }
    }

    const escapeLike = s => s.replace(/[\\%_]/g, '\\$&');
    const likeTerm = `%${escapeLike(q)}%`;
    const matchedNotes = db.prepare(`
      SELECT id, subject_name AS subjectName, title, content_md AS contentMd, updated_at AS updatedAt
      FROM study_notes
      WHERE user_id = ? AND (LOWER(title) LIKE ? ESCAPE '\\' OR LOWER(content_md) LIKE ? ESCAPE '\\' OR LOWER(subject_name) LIKE ? ESCAPE '\\')
      ORDER BY updated_at DESC LIMIT 15
    `).all(req.user.id, likeTerm, likeTerm, likeTerm).map(n => ({
      id: n.id,
      subjectName: n.subjectName,
      title: n.title,
      snippet: n.contentMd.replace(/\s+/g, ' ').slice(0, 140),
      updatedAt: n.updatedAt,
    }));

    const matchedQuestions = [];
    const seenQ = new Set();
    const mistakeRows = db.prepare(`
      SELECT course, lecture, lecture_title, question_id, question_json
      FROM university_mistake_queue
      WHERE user_id = ? AND LOWER(question_json) LIKE ? ESCAPE '\\'
      ORDER BY last_missed_at DESC LIMIT 20
    `).all(req.user.id, likeTerm);
    for (const row of mistakeRows) {
      const parsed = safeJsonParse(row.question_json, null);
      if (!parsed?.prompt) continue;
      const key = `${row.course}/${row.lecture}/${row.question_id}`;
      if (seenQ.has(key)) continue;
      seenQ.add(key);
      matchedQuestions.push({
        courseSlug: row.course,
        lectureId: row.lecture,
        lectureTitle: row.lecture_title,
        prompt: String(parsed.prompt).slice(0, 180),
        source: 'weak-spot',
      });
    }
    const now = Date.now();
    for (const [cacheKey, entry] of cached) {
      if (matchedQuestions.length >= 15) break;
      if (entry.until <= now || !cacheKey.startsWith('/exams/') || cacheKey.endsWith('/manifest.json')) continue;
      const parts = cacheKey.split('/'); // ['', 'exams', course, 'lecture.json']
      if (parts.length !== 4 || !courses.includes(parts[2])) continue;
      const lectureId = parts[3].replace(/\.json$/, '');
      const qs = Array.isArray(entry.data?.questions) ? entry.data.questions : [];
      for (const item of qs) {
        if (matchedQuestions.length >= 15) break;
        const hay = `${item?.prompt || ''} ${item?.explanation || ''}`.toLowerCase();
        if (!hay.includes(q)) continue;
        const key = `${parts[2]}/${lectureId}/${item.id}`;
        if (seenQ.has(key)) continue;
        seenQ.add(key);
        matchedQuestions.push({
          courseSlug: parts[2],
          lectureId,
          lectureTitle: entry.data?.title || lectureId,
          prompt: String(item.prompt).slice(0, 180),
          source: 'cached-bank',
        });
      }
    }

    res.json({
      query: rawQ,
      lectures: matchedLectures.slice(0, 15),
      questions: matchedQuestions.slice(0, 15),
      notes: matchedNotes,
    });
  }));

  app.post(base + '/mistakes/dismiss', auth, (req, res) => {
    const courseSlug = typeof req.body?.course === 'string' ? req.body.course : '';
    const lectureId = typeof req.body?.lecture === 'string' ? req.body.lecture : '';
    const questionId = typeof req.body?.questionId === 'string' ? req.body.questionId : '';
    db.prepare('UPDATE university_mistake_queue SET dismissed = 1, last_reviewed_at = ? WHERE user_id = ? AND course = ? AND lecture = ? AND question_id = ?')
      .run(Date.now(), req.user.id, courseSlug, lectureId, questionId);
    res.json({ ok: true });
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
