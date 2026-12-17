import assert from "node:assert/strict";
import { test } from "node:test";
import { newVim, press, leaveInsert, selection } from "./vim.js";

// Types keys into `text` with the cursor at "|". <esc> style names are special keys; in Insert mode
// characters are typed as the editor would.
function type(start, keys) {
  const v = newVim(); let cur = start.indexOf("|"), text = start.replace("|", ""), out = {};
  for (const k of keys.match(/<[^>]+>|[\s\S]/g)) {
    const key = k.length > 1 ? k.slice(1, -1) : k;
    if (v.mode === "insert") {
      if (key === "esc") ({ text, cur } = leaveInsert(v, text, cur));
      else { const c = key === "enter" ? "\n" : key; text = text.slice(0, cur) + c + text.slice(cur); cur += c.length; }
    } else { out = press(v, text, cur, key); ({ text, cur } = out); }
  }
  return { v, out, at: text.slice(0, cur) + "|" + text.slice(cur) };
}
const cases = {
  motions: [["|one two", "w", "one |two"], ["one tw|o", "b", "one |two"], ["|one two", "e", "on|e two"], ["a|bc\nd\nefg", "jj", "abc\nd\ne|fg"], ["abc|d\nx\nabcd", "jj", "abcd\nx\nabc|d"],
    ["|a\nb\nc", "G", "a\nb\n|c"], ["a\nb\n|c", "gg", "|a\nb\nc"], ["|a\nb\nc", "2G", "a\n|b\nc"], ["|f(a, b)", "f,", "f(a|, b)"], ["f|(a(b))", "%", "f(a(b)|)"], ["  a|b", "0", "|  ab"], ["  a|b", "^", "  |ab"], ["|abc\nd", "$", "ab|c\nd"],
    ["|a\nb\n", "G", "a\n|b\n"], ["|a\n\nb", "w", "a\n|\nb"], ["|a.b", "W", "a.|b"]],
  delete: [["|one two", "dw", "|two"], ["one |two\nx", "dw", "one| \nx"], ["a\n|b\nc", "dd", "a\n|c"], ["a\n|b", "dd", "|a"], ["|a\nb\nc", "2dd", "|c"], ["|a\nb\nc", "dj", "|c"], ["ab|cd", "D", "a|b"], ["a|bc", "x", "a|c"], ["|abc", "2x", "|c"],
    ["f(|a, b)", "di(", "f(|)"], ["say \"h|i\" x", "da\"", "say | x"], ["one t|wo six", "diw", "one | six"], ["one t|wo six", "daw", "one |six"], ["|abc,d", "dt,", "|,d"], ["a\nb|\nc", "dG", "|a"], ["|one", "dd", "|"], ["a\n|b\n", "dd", "|a\n"]],
  change: [["|one two", "cwhi<esc>", "h|i two"], ["  a|b\nc", "ccx<esc>", "  |x\nc"], ["a|b", "Ax<esc>", "ab|x"], ["  |ab", "ox<esc>", "  ab\n  |x"], ["a\n|b", "Ox<esc>", "a\n|x\nb"], ["|ab", "rz", "|zb"], ["a|b", "ix<esc>", "a|xb"], ["|ab", "~", "A|b"], ["|a\n  b", "J", "a| b"]],
  paste: [["|a\nb", "yyp", "a\n|a\nb"], ["a\n|b", "yyP", "a\n|b\nb"], ["|a\nb", "yyjp", "a\nb\n|a"], ["|ab", "xp", "b|a"], ["|one two", "yiwwP", "one on|etwo"]],
  undo: [["|one two", "dwu", "|one two"], ["|one two", "dwu<C-r>", "|two"], ["|ab", "ix<esc>u", "|ab"], ["|a b c", "dwdwuu", "|a b c"]],
  repeat: [["|a b c", "dw.", "|c"], ["|a\nb", "Ax<esc>j.", "ax\nb|x"], ["|aa bb", "cwz<esc>w.", "z |z"]],
  visual: [["|abc", "vld", "|c"], ["|a\nb\nc", "Vjd", "|c"], ["a|bc", "vcX<esc>", "a|Xc"], ["|ab cd", "viwd", "| cd"], ["|a\nb", "Vj>", "  |a\n  b"], ["|  a", "<<", "|a"]],
  search: [["|a foo foo", "/foo<enter>", "a |foo foo"], ["|a foo foo", "/foo<enter>n", "a foo |foo"], ["|Foo x", "/foo<enter>", "|Foo x"], ["|foo a foo", "*", "foo a |foo"], ["|a\na", ":%s/a/b/g<enter>", "|b\nb"], ["|a\nb\nc", ":3<enter>", "a\nb\n|c"]],
};
for (const [name, list] of Object.entries(cases)) test(name, () => { for (const [from, keys, to] of list) assert.equal(type(from, keys).at, to, `${JSON.stringify(from)} ${keys}`); });
test("ex commands and the leader reach the caller", () => {
  assert.equal(type("|a", ":wq<enter>").out.ex, "wq");
  assert.equal(type("|a", " ").out.leader, true);
  assert.equal(type("|a b", "f ").out.leader, undefined);
});
test("selection covers the cursor, characters and lines", () => {
  const v = newVim();
  assert.deepEqual(selection(v, "ab", 0), { start: 0, end: 1 });
  v.mode = "vline"; v.anchor = 0;
  assert.deepEqual(selection(v, "ab\ncd\n", 4), { start: 0, end: 5 });
});
test("random keys never break the cursor", () => {
  const keys = [..."hjklwbeWBE0^$GxXDJp~uvVdcyiao{}%;,n*rfg.<> ", "esc", "enter", "C-d", "C-u", "C-r"]; let seed = 7;
  const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  for (let r = 0; r < 300; r++) {
    const v = newVim(); let text = "select a, (b)\n\n  from \"t\"\nwhere x = 1\n", cur = 0;
    for (let k = 0; k < 80; k++) {
      const key = keys[rnd(keys.length)];
      const o = v.mode === "insert" ? leaveInsert(v, text, cur) : press(v, text, cur, key);
      text = o.text; cur = o.cur;
      assert.ok(Number.isInteger(cur) && cur >= 0 && cur <= text.length, `cursor ${cur}/${text.length} after ${key}`);
    }
  }
});
