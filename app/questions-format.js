'use strict';
// Quiz Showdown question bank format.
//
// CSV (recommended: works with Excel, Google Sheets, Numbers, any AI chatbot)
//   question,correct,wrong1,wrong2,wrong3,category
//   "Who burnt the Sunday roast in 2019?",Dad,Mum,Nan,The dog,Family
//   - The header row is required. Column order doesn't matter; names are case-insensitive.
//   - category is optional (falls back to the category chosen when uploading, or the file name).
//   - Wrap a value in "double quotes" if it contains a comma. Use "" for a quote inside quotes.
//
// JSON
//   { "category": "Family", "questions": [
//       { "question": "Who burnt the tea?", "correct": "Dad", "wrong": ["Mum", "Nan", "The dog"] }
//   ] }
//   A plain array of questions is fine too. The older built-in style
//   { "q": "...", "options": [4 answers], "answer": 0 } is also accepted.

function parseCSV(text) {
  text = String(text).replace(/^﻿/, '');
  const rows = [];
  let row = [], field = '', inQ = false, i = 0;
  // auto-detect ; or tab separated (Excel in some locales)
  const firstLine = text.split(/\r?\n/, 1)[0] || '';
  const count = ch => (firstLine.match(new RegExp(ch === '\t' ? '\t' : '\\' + ch, 'g')) || []).length;
  const sep = [',', ';', '\t'].sort((a, b) => count(b) - count(a))[0];
  while (i < text.length) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false;
      } else field += c;
    } else if (c === '"') inQ = true;
    else if (c === sep) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
    i++;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(v => v.trim() !== ''));
}

const HEADER_ALIASES = {
  question: ['question', 'q', 'questions'],
  correct: ['correct', 'answer', 'correct answer', 'right', 'right answer'],
  wrong1: ['wrong1', 'wrong 1', 'incorrect1', 'wrong answer 1', 'option2'],
  wrong2: ['wrong2', 'wrong 2', 'incorrect2', 'wrong answer 2', 'option3'],
  wrong3: ['wrong3', 'wrong 3', 'incorrect3', 'wrong answer 3', 'option4'],
  category: ['category', 'cat', 'topic', 'subject'],
  joke: ['joke', 'funny', 'comedy', 'joke answer', 'funny answer'],
};

function clean(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }

function check(item, where) {
  const q = clean(item.question), correct = clean(item.correct);
  const wrong = (item.wrong || []).map(clean).filter(Boolean);
  if (!q) return { error: `${where}: the question is empty` };
  if (q.length > 220) return { error: `${where}: the question is too long (220 characters max)` };
  if (!correct) return { error: `${where}: no correct answer` };
  if (wrong.length < 3) return { error: `${where}: needs 3 wrong answers (found ${wrong.length})` };
  const opts = [correct, ...wrong.slice(0, 3)];
  if (opts.some(o => o.length > 80)) return { error: `${where}: an answer is too long (80 characters max)` };
  if (new Set(opts.map(o => o.toLowerCase())).size < 4) return { error: `${where}: two answers are the same` };
  const ok = { q, options: opts, answer: 0, category: clean(item.category).slice(0, 30) };
  const joke = clean(item.joke).slice(0, 80); // optional comedy wrong answer for this question
  if (joke && !opts.some(o => o.toLowerCase() === joke.toLowerCase())) ok.joke = joke;
  return { ok };
}

function fromCSV(text) {
  const rows = parseCSV(text);
  if (!rows.length) return { questions: [], errors: ['The file is empty.'] };
  const head = rows[0].map(h => clean(h).toLowerCase());
  const idx = {};
  for (const [key, names] of Object.entries(HEADER_ALIASES)) idx[key] = head.findIndex(h => names.includes(h));
  if (idx.question < 0 || idx.correct < 0 || idx.wrong1 < 0) {
    return { questions: [], errors: ['The first row must be the headings: question,correct,wrong1,wrong2,wrong3,category'] };
  }
  const out = [], errors = [];
  rows.slice(1).forEach((r, n) => {
    const get = k => (idx[k] >= 0 ? r[idx[k]] : '');
    const res = check({ question: get('question'), correct: get('correct'), wrong: [get('wrong1'), get('wrong2'), get('wrong3')], category: get('category'), joke: get('joke') }, `Row ${n + 2}`);
    if (res.ok) out.push(res.ok); else errors.push(res.error);
  });
  return { questions: out, errors };
}

function fromJSON(text) {
  let data;
  try { data = JSON.parse(String(text).replace(/^﻿/, '')); } catch (e) { return { questions: [], errors: ['Not valid JSON: ' + e.message] }; }
  const list = Array.isArray(data) ? data : (data.questions || []);
  const fileCat = Array.isArray(data) ? '' : clean(data.category);
  const out = [], errors = [];
  list.forEach((it, n) => {
    let item;
    if (Array.isArray(it.options) && Number.isInteger(it.answer)) {
      item = { question: it.q || it.question, correct: it.options[it.answer], wrong: it.options.filter((_, i) => i !== it.answer), category: it.category || fileCat, joke: it.joke };
    } else {
      item = { question: it.question || it.q, correct: it.correct || it.answer, wrong: it.wrong || it.incorrect || [], category: it.category || fileCat, joke: it.joke };
    }
    const res = check(item, `Question ${n + 1}`);
    if (res.ok) out.push(res.ok); else errors.push(res.error);
  });
  return { questions: out, errors };
}

function parseBank(text, filename = '') {
  const t = String(text).trim();
  const isJSON = /\.json$/i.test(filename) || t.startsWith('{') || t.startsWith('[');
  return isJSON ? fromJSON(t) : fromCSV(t);
}

function categoryFromFilename(name) {
  const base = String(name || '').replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
  return base ? base.replace(/\b\w/g, c => c.toUpperCase()).slice(0, 30) : '';
}

module.exports = { parseBank, parseCSV, categoryFromFilename };
