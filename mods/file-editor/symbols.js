// Local addition: definitions found by text, no language server. symbolsIn() lists a file's
// functions, classes, tables and headings (the Space s list); defPattern() is the ripgrep
// pattern `gd` looks for across the project. No Herdr imports.

const ci = w => w.replace(/[a-z]/gi, c => `[${c.toLowerCase()}${c.toUpperCase()}]`);
const SQL_KINDS = `(${ci("materialized")}\\s+)?(${ci("table")}|${ci("view")}|${ci("function")}|${ci("macro")}|${ci("procedure")}|${ci("index")}|${ci("type")})`;
const SQL = `^\\s*${ci("create")}\\s+(${ci("or")}\\s+${ci("replace")}\\s+)?((${ci("temp")}|${ci("temporary")})\\s+)?${SQL_KINDS}\\s+(${ci("if")}\\s+${ci("not")}\\s+${ci("exists")}\\s+)?`;

const RULES = {
  py: [[/^\s*(?:async\s+)?(def|class)\s+(\w+)/, m => [m[2], m[1]]]],
  js: [
    [/^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\*?\s+(\w+)/, m => [m[1], "function"]],
    [/^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+(\w+)/, m => [m[1], "class"]],
    [/^\s*(?:export\s+)?(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?(?:function\b|(?:\([^)]*\)|\w+)\s*=>)/, m => [m[1], "function"]],
    [/^\s*(?:export\s+)?(?:interface|type|enum)\s+(\w+)/, m => [m[1], "type"]],
  ],
  sql: [[new RegExp(`${SQL}((?:\\w+\\.)*)(\\w+)`), m => [m[m.length - 1], (m[6] || "").toLowerCase() || "table"]]],
  go: [[/^func\s+(?:\([^)]*\)\s*)?(\w+)/, m => [m[1], "func"]], [/^type\s+(\w+)/, m => [m[1], "type"]]],
  rs: [[/^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(fn|struct|enum|trait|impl)\s+(\w+)/, m => [m[2], m[1]]]],
  md: [[/^(#{1,6})\s+(.+?)\s*#*\s*$/, m => [m[2], `h${m[1].length}`]]],
};
const ALIAS = { ts: "js", tsx: "js", jsx: "js", mjs: "js", cjs: "js", pyi: "py", markdown: "md" };

export function symbolsIn(text, ext) {
  const rules = RULES[ALIAS[ext] ?? ext] ?? [...RULES.py, ...RULES.js];
  const out = [];
  text.split("\n").forEach((line, i) => {
    for (const [re, take] of rules) {
      const m = re.exec(line);
      if (m) { const [name, kind] = take(m); out.push({ name, kind, line: i + 1 }); break; }
    }
  });
  return out;
}

const WORD = /[A-Za-z0-9_]/;
export function wordAt(s, i) {
  if (!WORD.test(s[i] ?? "")) return null;
  let a = i, b = i;
  while (a > 0 && WORD.test(s[a - 1])) a--;
  while (b < s.length && WORD.test(s[b])) b++;
  const w = s.slice(a, b);
  return /^[0-9]/.test(w) ? null : w;
}

// A line that defines `name` in any of the languages above (ripgrep and JS both read it).
export function defPattern(name) {
  return `^\\s*(export\\s+)?(default\\s+)?(pub(\\([^)]*\\))?\\s+)?(async\\s+)?`
    + `((def|class|function\\*?|fn|interface|type|struct|enum|trait)\\s+${name}\\b|func\\s+(\\([^)]*\\)\\s*)?${name}\\b|(const|let|var)\\s+${name}\\s*[=:])`
    + `|${SQL}(\\w+\\.)*${name}\\b`;
}

// ripgrep's "path:line:text" lines.
export function parseHits(out) {
  return out.split("\n").map(l => /^(.*?):(\d+):(.*)$/.exec(l)).filter(Boolean)
    .map(m => ({ path: m[1], line: Number(m[2]), text: m[3].trim() }));
}

// The file being read first, then files of its language, then the rest; nearer paths first.
export function rankHits(hits, from) {
  const ext = p => p.split(".").pop();
  const score = h => (h.path === from ? 0 : ext(h.path) === ext(from) ? 1 : 2);
  return [...hits].sort((a, b) => score(a) - score(b) || a.path.split("/").length - b.path.split("/").length || a.path.localeCompare(b.path));
}
