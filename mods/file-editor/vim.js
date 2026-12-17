// Vim keys for the file tabs. Pure (no Herdr imports): press() takes the text, the cursor and one
// key, and says what changed. main.js owns the editor, the file and the screen.
// Keys are single characters, or "esc", "enter", "backspace", "up", "down", "left", "right", "C-d".

export const newVim = () => ({ mode: "normal", keys: [], anchor: null, goal: null, reg: { text: "", line: false }, undo: [], redo: [],
  find: null, search: "", last: null, insert: null, line: "", prompt: null });

const isWord = c => /[\p{L}\p{N}_]/u.test(c ?? "");
const kind = c => c === undefined || /\s/.test(c) ? 0 : isWord(c) ? 1 : 2;
export const bol = (s, i) => s.lastIndexOf("\n", i - 1) + 1;
export const eol = (s, i) => { const e = s.indexOf("\n", i); return e < 0 ? s.length : e; };
const indentEnd = (s, i) => { let p = bol(s, i); while (s[p] === " " || s[p] === "\t") p++; return p; };
export const clamp = (s, i) => { const b = bol(s, Math.max(0, Math.min(i, s.length))), e = eol(s, b); return Math.max(b, Math.min(i, e > b ? e - 1 : b)); };
const lineStart = (s, n) => { let p = 0; for (let i = 1; i < n; i++) { const e = s.indexOf("\n", p); if (e < 0 || e + 1 >= s.length) break; p = e + 1; } return p; };
export const lineOf = (s, i) => { let n = 1; for (let p = s.indexOf("\n"); p >= 0 && p < i; p = s.indexOf("\n", p + 1)) n++; return n; };

function vertical(s, i, n, goal) {
  let b = bol(s, i);
  for (let k = 0; k < Math.abs(n); k++) {
    if (n > 0) { const e = eol(s, b); if (e >= s.length || e + 1 >= s.length) break; b = e + 1; } else { if (b === 0) break; b = bol(s, b - 1); }
  }
  return clamp(s, Math.min(b + goal, eol(s, b)));
}
function wordNext(s, i, big) {
  const k = c => big ? Math.min(1, kind(c)) : kind(c), start = k(s[i]);
  let p = i;
  if (start) while (p < s.length && k(s[p]) === start) p++;
  while (p < s.length && !k(s[p])) { if (s[p] === "\n" && s[p + 1] === "\n") return p + 1; p++; }
  return p;
}
function wordBack(s, i, big) {
  const k = c => big ? Math.min(1, kind(c)) : kind(c);
  let p = i - 1;
  while (p > 0 && !k(s[p])) p--;
  while (p > 0 && k(s[p - 1]) === k(s[p])) p--;
  return Math.max(0, p);
}
function wordEnd(s, i, big) {
  const k = c => big ? Math.min(1, kind(c)) : kind(c);
  let p = i + 1;
  while (p < s.length && !k(s[p])) p++;
  while (p + 1 < s.length && k(s[p + 1]) === k(s[p])) p++;
  return Math.min(p, Math.max(0, s.length - 1));
}
function findChar(s, i, { cmd, ch }, n) {
  const fwd = cmd === "f" || cmd === "t", b = bol(s, i), e = eol(s, i);
  let p = i;
  for (let k = 0; k < n; k++) { p = fwd ? s.indexOf(ch, p + 1) : p > b ? s.lastIndexOf(ch, p - 1) : -1; if (p < 0 || p >= e || p < b) return null; }
  return cmd === "t" ? p - 1 : cmd === "T" ? p + 1 : p;
}
const PAIRS = { "(": ")", "[": "]", "{": "}" };
function match(s, i) {
  const e = eol(s, i); let p = i;
  while (p < e && !"()[]{}".includes(s[p])) p++;
  if (p >= e) return null;
  const c = s[p], open = c in PAIRS, other = open ? PAIRS[c] : Object.keys(PAIRS).find(k => PAIRS[k] === c), d = open ? 1 : -1;
  for (let depth = 0; p >= 0 && p < s.length; p += d) { if (s[p] === c) depth++; else if (s[p] === other && --depth === 0) return p; }
  return null;
}
export function searchFrom(s, i, query, dir) {
  if (!query) return null;
  const fold = query === query.toLowerCase(), t = fold ? s.toLowerCase() : s; // smartcase
  if (t.length !== s.length) return null;
  const p = dir > 0 ? t.indexOf(query, i + 1) : i > 0 ? t.lastIndexOf(query, i - 1) : -1;
  if (p >= 0) return p;
  const wrap = dir > 0 ? t.indexOf(query) : t.lastIndexOf(query);
  return wrap >= 0 ? wrap : null;
}

// Text objects: [start, end) or null.
function object(s, i, around, o) {
  if (o === "w" || o === "W") {
    const k = c => c === "\n" ? -1 : o === "W" ? Math.min(1, kind(c)) : kind(c), me = k(s[i]);
    if (i >= s.length || me === -1) return null;
    let a = i, b = i + 1;
    while (a > 0 && k(s[a - 1]) === me) a--;
    while (b < s.length && k(s[b]) === me) b++;
    if (around) { const b0 = b; while (s[b] === " " || s[b] === "\t") b++; if (b === b0) while (a > 0 && (s[a - 1] === " " || s[a - 1] === "\t")) a--; }
    return [a, b];
  }
  if (o === "p") {
    const blank = p => eol(s, p) === p;
    let a = bol(s, i), b = eol(s, i);
    const me = blank(a);
    while (a > 0 && blank(bol(s, a - 1)) === me) a = bol(s, a - 1);
    while (b + 1 < s.length && blank(b + 1) === me) b = eol(s, b + 1);
    if (around && !me) while (b + 1 < s.length && blank(b + 1)) b = eol(s, b + 1);
    return [a, Math.min(s.length, b + 1), true];
  }
  if ("\"'`".includes(o)) {
    const b = bol(s, i), e = eol(s, i), at = [];
    for (let p = b; p < e; p++) if (s[p] === "\\") p++; else if (s[p] === o) at.push(p);
    for (let k = 0; k + 1 < at.length; k += 2) if (i <= at[k + 1]) return around ? [at[k], at[k + 1] + 1] : [at[k] + 1, at[k + 1]];
    return null;
  }
  const open = { b: "(", B: "{", ")": "(", "]": "[", "}": "{" }[o] ?? o, close = PAIRS[open];
  if (!close) return null;
  let a = i, depth = 0;
  if (s[i] === close) a--;
  for (; a >= 0; a--) { if (s[a] === close) depth++; else if (s[a] === open && depth-- === 0) break; }
  if (a < 0) return null;
  let b = a; depth = 0;
  for (; b < s.length; b++) { if (s[b] === open) depth++; else if (s[b] === close && --depth === 0) break; }
  return b >= s.length ? null : around ? [a, b + 1] : [a + 1, b];
}

// Reads the keys typed so far: null = unknown command, "more" = wait for the next key.
function parse(keys, visual) {
  let i = 0;
  const num = () => { let n = ""; while (/^[0-9]$/.test(keys[i] ?? "") && (n || keys[i] !== "0")) n += keys[i++]; return n ? Number(n) : null; };
  let count = num(), op = null;
  if (i >= keys.length) return "more";
  if (!visual && ["d", "c", "y", ">", "<"].includes(keys[i])) {
    op = keys[i++]; const n2 = num(); if (n2) count = (count ?? 1) * n2;
    if (i >= keys.length) return "more";
    if (keys[i] === op) return { op, count, linewise: true };
  }
  const k = keys[i++];
  if ((op || visual) && (k === "i" || k === "a")) return i >= keys.length ? "more" : { op, count, object: keys[i], around: k === "a" };
  if ("g[]".includes(k) || "fFtTr".includes(k)) {
    if (i >= keys.length) return "more";
    return { op, count, cmd: "g[]".includes(k) ? k + keys[i] : k, ch: keys[i] };
  }
  return { op, count, cmd: k };
}

// A motion: { to, inclusive?, line? } or null when `c` is not one.
function motion(v, s, i, c) {
  const n = c.count ?? 1, rep = f => { let p = i; for (let k = 0; k < n; k++) p = f(p); return p; };
  const col = i - bol(s, i), goal = v.goal ?? col;
  switch (c.cmd) {
    case "h": case "left": case "backspace": return { to: Math.max(bol(s, i), i - n) };
    case "l": case "right": case " ": return { to: Math.min(eol(s, i), i + n) };
    case "j": case "down": return { to: vertical(s, i, n, goal), line: true, goal };
    case "k": case "up": return { to: vertical(s, i, -n, goal), line: true, goal };
    case "enter": case "+": { const p = vertical(s, i, n, 0); return { to: indentEnd(s, p), line: true }; }
    case "-": { const p = vertical(s, i, -n, 0); return { to: indentEnd(s, p), line: true }; }
    case "C-d": return { to: vertical(s, i, 15 * n, goal), line: true, goal };
    case "C-u": return { to: vertical(s, i, -15 * n, goal), line: true, goal };
    case "C-f": return { to: vertical(s, i, 30 * n, goal), line: true, goal };
    case "C-b": return { to: vertical(s, i, -30 * n, goal), line: true, goal };
    case "w": case "W": return { to: rep(p => wordNext(s, p, c.cmd === "W")), word: true };
    case "b": case "B": return { to: rep(p => wordBack(s, p, c.cmd === "B")) };
    case "e": case "E": return { to: rep(p => wordEnd(s, p, c.cmd === "E")), inclusive: true };
    case "0": case "home": return { to: bol(s, i) };
    case "^": return { to: indentEnd(s, i) };
    case "$": case "end": { const p = n > 1 ? vertical(s, i, n - 1, 0) : i; return { to: Math.max(bol(s, p), eol(s, p) - 1), inclusive: eol(s, p) > bol(s, p), goal: Infinity }; }
    case "gg": return { to: indentEnd(s, lineStart(s, n)), line: true };
    case "G": return { to: indentEnd(s, lineStart(s, c.count ?? Infinity)), line: true };
    case "}": return { to: rep(p => { let q = eol(s, p); while (q + 1 < s.length && s[q + 1] !== "\n") q = eol(s, q + 1); return Math.min(q + 1, s.length); }) };
    case "{": return { to: rep(p => { let q = bol(s, p); while (q > 0) { q = bol(s, q - 1); if (s[q] === "\n") return q; } return 0; }) };
    case "%": { const p = match(s, i); return p === null ? { fail: true } : { to: p, inclusive: true }; }
    case "f": case "F": case "t": case "T": {
      v.find = { cmd: c.cmd, ch: c.ch };
      const p = findChar(s, i, v.find, n); return p === null ? { fail: true } : { to: p, inclusive: "ft".includes(c.cmd) };
    }
    case ";": case ",": {
      if (!v.find) return { fail: true };
      const flip = { f: "F", F: "f", t: "T", T: "t" }, f = c.cmd === ";" ? v.find : { ...v.find, cmd: flip[v.find.cmd] };
      const p = findChar(s, i, f, n); return p === null ? { fail: true } : { to: p, inclusive: "ft".includes(f.cmd) };
    }
    case "n": case "N": { let p = i; for (let k = 0; k < n && p !== null; k++) p = searchFrom(s, p, v.search, c.cmd === "n" ? 1 : -1); return p === null ? { fail: true } : { to: p }; }
    case "*": case "#": { const o = object(s, i, false, "w"); if (!o || !isWord(s[i])) return { fail: true }; v.search = s.slice(o[0], o[1]); const p = searchFrom(s, c.cmd === "*" ? i : o[0], v.search, c.cmd === "*" ? 1 : -1); return { to: p ?? i }; }
    default: return null;
  }
}

const lines = (s, a, b) => [bol(s, a), Math.min(s.length, eol(s, b) + 1)];
const snap = (v, s, i) => { v.undo.push({ text: s, cur: i }); if (v.undo.length > 200) v.undo.shift(); v.redo = []; };
const splice = (s, a, b, x) => s.slice(0, a) + x + s.slice(b);

function yank(v, s, a, b, line) {
  let text = s.slice(a, b);
  if (line && !text.endsWith("\n")) text += "\n";
  v.reg = { text, line: Boolean(line) };
  return text;
}
function startInsert(v, s, i) { v.mode = "insert"; v.anchor = null; v.insert = { text: s, at: i }; return { text: s, cur: i }; }

// Runs d, c, y, > or < over [a, b).
function operate(v, s, cur, op, a, b, line) {
  if (op === ">" || op === "<") {
    const [x, y] = lines(s, a, Math.max(a, b - 1)), body = s.slice(x, y);
    snap(v, s, cur);
    const next = body.split("\n").map(l => op === ">" ? (l ? "  " + l : l) : l.replace(/^(\t| {1,2})/, "")).join("\n"), text = splice(s, x, y, next);
    return { text, cur: indentEnd(text, x) };
  }
  const copied = yank(v, s, a, b, line);
  if (op === "y") return { text: s, cur: line ? (cur < a ? cur : clamp(s, Math.min(cur, a + cur - bol(s, cur)))) : a, copied };
  snap(v, s, cur);
  if (op === "c") {
    if (line) { const from = indentEnd(s, a), to = s[b - 1] === "\n" ? b - 1 : b; return { ...startInsert(v, splice(s, Math.min(from, to), to, ""), Math.min(from, to)), copied }; }
    return { ...startInsert(v, splice(s, a, b, ""), a), copied };
  }
  // Deleting the last line also takes the line break before it.
  const from = line && b >= s.length && s[b - 1] !== "\n" && a > 0 ? a - 1 : a, text = splice(s, from, b, "");
  return { text, cur: line ? indentEnd(text, Math.min(from === a ? a : bol(text, from), bol(text, text.endsWith("\n") && a >= text.length ? text.length - 1 : text.length))) : clamp(text, a), copied };
}

// One normal or visual command.
function command(v, s, i, c, keys) {
  const visual = v.mode !== "normal", n = c.count ?? 1, stay = { text: s, cur: i };
  const changed = r => { if (!v.replaying) v.last = { keys, insert: "" }; return r; };
  if (visual) {
    const a0 = Math.min(v.anchor, i), b0 = Math.max(v.anchor, i), line = v.mode === "vline";
    const [a, b] = line ? lines(s, a0, b0) : [a0, Math.min(s.length, b0 + 1)];
    const leave = () => { v.mode = "normal"; v.anchor = null; };
    if (c.object) { const o = object(s, i, c.around, c.object); if (!o) return stay; v.anchor = o[0]; if (o[2]) v.mode = "vline"; return { text: s, cur: Math.max(o[0], o[1] - 1) }; }
    const op = { d: "d", x: "d", c: "c", s: "c", y: "y", ">": ">", "<": "<" }[c.cmd];
    if (op) { leave(); return operate(v, s, op === "y" ? a : i, op, a, b, line); }
    switch (c.cmd) {
      case "v": case "V": { const m = c.cmd === "v" ? "visual" : "vline"; if (v.mode === m) leave(); else v.mode = m; return stay; }
      case "o": { const x = v.anchor; v.anchor = i; return { text: s, cur: x }; }
      case "p": { const r = v.reg; leave(); snap(v, s, i); const put = line && !r.line ? r.text + "\n" : !line && r.line ? "\n" + r.text : r.text; v.reg = { text: s.slice(a, b), line }; const text = splice(s, a, b, put); return { text, cur: clamp(text, a) }; }
      case "~": case "u": case "U": { leave(); snap(v, s, i); const x = s.slice(a, b), y = c.cmd === "u" ? x.toLowerCase() : c.cmd === "U" ? x.toUpperCase() : [...x].map(q => q === q.toLowerCase() ? q.toUpperCase() : q.toLowerCase()).join(""); return { text: splice(s, a, b, y), cur: a }; }
      case "J": { leave(); return join(v, s, a, Math.max(1, lineOf(s, b0) - lineOf(s, a0))); }
    }
    const m = motion(v, s, i, c);
    if (!m || m.fail) return stay;
    v.goal = m.goal ?? null;
    return { text: s, cur: clamp(s, m.to) };
  }
  if (c.op) {
    const done = r => c.op === "y" ? r : changed(r);
    if (c.linewise) { const [a, b] = lines(s, i, vertical(s, i, n - 1, 0)); return done(operate(v, s, i, c.op, a, b, true)); }
    if (c.object) { const o = object(s, i, c.around, c.object); return o ? done(operate(v, s, i, c.op, o[0], o[1], o[2])) : stay; }
    // cw changes to the end of the word, not up to the next one.
    const cw = c.op === "c" && (c.cmd === "w" || c.cmd === "W") && kind(s[i]);
    let m = cw ? { to: i, inclusive: true } : motion(v, s, i, c);
    if (!m || m.fail) return stay;
    if (cw) { const big = c.cmd === "W", k = q => big ? Math.min(1, kind(q)) : kind(q); let p = i; while (p + 1 < s.length && k(s[p + 1]) === k(s[i])) p++; for (let q = 1; q < n; q++) p = wordEnd(s, p, big); m.to = p; }
    if (m.line) { if (m.to === i && "jk".includes(c.cmd)) return stay; const [a, b] = lines(s, Math.min(i, m.to), Math.max(i, m.to)); return done(operate(v, s, i, c.op, a, b, true)); }
    let a = Math.min(i, m.to), b = Math.max(i, m.to) + (m.inclusive ? 1 : 0);
    if (m.word && b > eol(s, i) && n === 1) b = eol(s, i); // dw on the last word keeps the line break
    if (a === b && c.op !== "c") return stay;
    return done(operate(v, s, i, c.op, a, Math.min(b, s.length), false));
  }
  const e = eol(s, i);
  switch (c.cmd) {
    case "i": snap(v, s, i); return changed(startInsert(v, s, i));
    case "a": snap(v, s, i); return changed(startInsert(v, s, Math.min(e, i + 1)));
    case "I": snap(v, s, i); return changed(startInsert(v, s, indentEnd(s, i)));
    case "A": snap(v, s, i); return changed(startInsert(v, s, e));
    case "o": case "O": {
      snap(v, s, i);
      const pad = s.slice(bol(s, i), indentEnd(s, i)), at = c.cmd === "o" ? e : bol(s, i), put = c.cmd === "o" ? "\n" + pad : pad + "\n";
      return changed(startInsert(v, splice(s, at, at, put), at + (c.cmd === "o" ? put.length : pad.length)));
    }
    case "x": case "delete": return e === i ? stay : changed(operate(v, s, i, "d", i, Math.min(e, i + n), false));
    case "X": { const a = Math.max(bol(s, i), i - n); return a === i ? stay : changed(operate(v, s, i, "d", a, i, false)); }
    case "D": return e === i ? stay : changed(operate(v, s, i, "d", i, e, false));
    case "C": return changed(operate(v, s, i, "c", i, e, false));
    case "s": return changed(operate(v, s, i, "c", i, Math.min(e, i + n), false));
    case "S": { const [a, b] = lines(s, i, i); return changed(operate(v, s, i, "c", a, b, true)); }
    case "Y": return operate(v, s, i, "y", i, e, false);
    case "r": if (i + n > e || c.ch.length !== 1) return stay; snap(v, s, i); return changed({ text: splice(s, i, i + n, c.ch.repeat(n)), cur: i + n - 1 });
    case "~": { if (e === i) return stay; snap(v, s, i); const b = Math.min(e, i + n), x = s.slice(i, b), y = [...x].map(q => q === q.toLowerCase() ? q.toUpperCase() : q.toLowerCase()).join(""), text = splice(s, i, b, y); return changed({ text, cur: clamp(text, b) }); }
    case "J": return changed(join(v, s, i, Math.max(1, n - 1)));
    case "p": case "P": {
      const r = v.reg; if (!r.text) return stay;
      snap(v, s, i);
      const body = r.text.repeat(n);
      if (r.line) {
        if (c.cmd === "P") { const a = bol(s, i), text = splice(s, a, a, body); return changed({ text, cur: indentEnd(text, a) }); }
        const last = e >= s.length, text = last ? s + "\n" + body.replace(/\n$/, "") : splice(s, e + 1, e + 1, body);
        return changed({ text, cur: indentEnd(text, e + 1) });
      }
      const at = c.cmd === "p" ? Math.min(e, i + 1) : i;
      return changed({ text: splice(s, at, at, body), cur: at + body.length - 1 });
    }
    case "u": { let r = stay; for (let k = 0; k < n; k++) { const p = v.undo.pop(); if (!p) { if (!k) return { ...stay, note: "Already at oldest change" }; break; } v.redo.push({ text: r.text, cur: r.cur }); r = { text: p.text, cur: clamp(p.text, p.cur) }; } return r; }
    case "C-r": { let r = stay; for (let k = 0; k < n; k++) { const p = v.redo.pop(); if (!p) { if (!k) return { ...stay, note: "Already at newest change" }; break; } v.undo.push({ text: r.text, cur: r.cur }); r = { text: p.text, cur: clamp(p.text, p.cur) }; } return r; }
    case "]b": return { ...stay, ex: "bn" };
    case "[b": return { ...stay, ex: "bp" };
    case "v": v.mode = "visual"; v.anchor = i; return stay;
    case "V": v.mode = "vline"; v.anchor = i; return stay;
    case ".": return repeat(v, s, i);
  }
  const m = motion(v, s, i, c);
  if (!m) return stay;
  if (m.fail) return { ...stay, note: "nN".includes(c.cmd) && v.search ? `Not found: ${v.search}` : undefined };
  v.goal = m.goal ?? null;
  return { text: s, cur: clamp(s, m.to) };
}

function join(v, s, i, n) {
  let text = s, cur = i;
  for (let k = 0; k < n; k++) {
    const e = eol(text, cur); if (e >= text.length - 1) break;
    if (k === 0) snap(v, s, i);
    let b = e + 1; while (text[b] === " " || text[b] === "\t") b++;
    text = splice(text, e, b, text[b] === "\n" || text[b] === ")" || e === bol(text, e) ? "" : " "); cur = e;
  }
  return { text, cur: clamp(text, cur) };
}

function repeat(v, s, i) {
  const last = v.last; if (!last) return { text: s, cur: i };
  v.replaying = true;
  const r = command(v, s, i, parse(last.keys, false), last.keys);
  v.replaying = false;
  if (v.mode !== "insert") return r;
  const text = splice(r.text, r.cur, r.cur, last.insert), end = r.cur + last.insert.length;
  v.mode = "normal"; v.insert = null;
  return { text, cur: end > bol(text, end) ? end - 1 : end };
}

// Leaves Insert mode: `s` and `i` are what the editor holds now.
export function leaveInsert(v, s, i) {
  const from = v.insert;
  if (from) {
    // What was typed at the starting point, for "."
    const grown = s.length - from.text.length, typed = grown > 0 ? s.slice(from.at, from.at + grown) : "";
    if (v.last) v.last.insert = splice(from.text, from.at, from.at, typed) === s ? typed : "";
    const before = v.undo[v.undo.length - 1];
    if (before && before.text === s) v.undo.pop(); // nothing changed: no undo step
  }
  v.mode = "normal"; v.insert = null; v.goal = null;
  return { text: s, cur: i > bol(s, i) ? i - 1 : i };
}

// One key outside Insert mode. Returns { text, cur, note?, copied?, ex?, leader? }.
export function press(v, s, i, key) {
  const stay = { text: s, cur: i };
  if (v.prompt) { // typing after : or /
    if (key === "esc" || (key === "backspace" && !v.line)) { v.prompt = null; v.line = ""; return stay; }
    if (key === "backspace") { v.line = v.line.slice(0, -1); return stay; }
    if (key !== "enter") { if (key.length === 1) v.line += key; return stay; }
    const line = v.line, prompt = v.prompt;
    v.prompt = null; v.line = "";
    if (prompt === ":") {
      if (/^\d+$/.test(line.trim())) return { text: s, cur: indentEnd(s, lineStart(s, Math.max(1, Number(line)))) };
      const sub = /^(%)?s\/((?:\\.|[^/\\])*)\/((?:\\.|[^/\\])*)(?:\/([gi]*))?$/.exec(line.trim());
      return sub ? substitute(v, s, i, sub) : { ...stay, ex: line.trim() };
    }
    if (line) v.search = line;
    const p = searchFrom(s, i, v.search, prompt === "/" ? 1 : -1);
    return p === null ? { ...stay, note: `Not found: ${v.search}` } : { text: s, cur: p };
  }
  if (key === "esc" || key === "C-c") { v.keys = []; v.mode = "normal"; v.anchor = null; return stay; }
  if (!v.keys.length) {
    if (key === ":" || key === "/" || key === "?") { v.prompt = key; v.line = ""; if (v.mode !== "normal") { v.mode = "normal"; v.anchor = null; } return stay; }
    if (key === " " && v.mode === "normal") return { ...stay, leader: true };
  }
  v.keys.push(key);
  const c = parse(v.keys, v.mode !== "normal");
  if (c === "more") return stay;
  const keys = v.keys; v.keys = [];
  return command(v, s, i, c, keys);
}

function substitute(v, s, i, [, all, from, to, flags = ""]) {
  let re; try { re = new RegExp(from, `${flags.includes("g") ? "g" : ""}${flags.includes("i") ? "i" : ""}`); } catch { return { text: s, cur: i, note: "Invalid pattern" }; }
  const [a, b] = all ? [0, s.length] : [bol(s, i), eol(s, i)];
  let hits = 0;
  const put = to.replace(/\\\//g, "/").replace(/\$/g, "$$$$").replace(/\\(\d)/g, "$$$1").replace(/&/g, "$$&");
  const body = s.slice(a, b).split("\n").map(l => { const r = l.replace(re, put); if (r !== l) hits++; return r; }).join("\n");
  if (!hits) return { text: s, cur: i, note: `Pattern not found: ${from}` };
  snap(v, s, i);
  const text = splice(s, a, b, body);
  return { text, cur: clamp(text, i), note: `${hits} line${hits === 1 ? "" : "s"} changed` };
}

// What to highlight: the character under the cursor, or the visual selection.
export function selection(v, s, i) {
  if (v.mode === "insert") return { start: i, end: i };
  if (v.mode === "normal") return { start: i, end: s[i] === "\n" || i >= s.length ? i : i + 1 };
  const a = Math.min(v.anchor, i), b = Math.max(v.anchor, i);
  if (v.mode === "vline") return { start: bol(s, a), end: eol(s, b) };
  return { start: a, end: Math.min(s.length, b + 1) };
}
