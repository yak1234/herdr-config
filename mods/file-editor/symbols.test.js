import assert from "node:assert/strict";
import { test } from "node:test";
import { symbolsIn, wordAt, defPattern, parseHits, rankHits } from "./symbols.js";

test("symbolsIn lists Python functions and classes with their lines", () => {
  const py = "import os\n\nclass Caption:\n    def __init__(self):\n        pass\n\nasync def run(x):\n    return x\n";
  assert.deepEqual(symbolsIn(py, "py").map(s => [s.name, s.line, s.kind]), [["Caption", 3, "class"], ["__init__", 4, "def"], ["run", 7, "def"]]);
});

test("symbolsIn lists JS, SQL, Go and Markdown definitions", () => {
  assert.deepEqual(symbolsIn("export function load(a) {}\nconst save = async (b) => {}\nclass View {}\n", "js").map(s => s.name), ["load", "save", "View"]);
  assert.deepEqual(symbolsIn("CREATE OR REPLACE VIEW people AS\nselect 1;\ncreate table towns (id int);\n", "sql").map(s => s.name), ["people", "towns"]);
  assert.deepEqual(symbolsIn("func (s *Srv) Start() {}\ntype Srv struct {}\n", "go").map(s => s.name), ["Start", "Srv"]);
  assert.deepEqual(symbolsIn("# Title\ntext\n## Part two\n", "md").map(s => [s.name, s.line]), [["Title", 1], ["Part two", 3]]);
});

test("wordAt finds the identifier under the cursor", () => {
  const s = "x = load_file(path)";
  assert.equal(wordAt(s, 6), "load_file");
  assert.equal(wordAt(s, 4), "load_file"); // on its first letter
  assert.equal(wordAt(s, 1), null); // on a space
});

test("defPattern matches definitions of the name, not its uses", () => {
  const re = new RegExp(defPattern("load"), "i");
  for (const l of ["def load(x):", "  async def load(", "class load:", "function load() {", "export const load = () =>", "CREATE VIEW load AS", "func load() {", "fn load()"]) assert.ok(re.test(l), l);
  for (const l of ["load(x)", "def loader():", "x = load"]) assert.ok(!re.test(l), l);
});

test("parseHits reads ripgrep lines and rankHits puts this file, then same language, first", () => {
  const out = "/r/b.js:3:function load() {}\n/r/a.py:10:def load():\n/r/c.py:2:def load(x):\n";
  const hits = parseHits(out);
  assert.deepEqual(hits[1], { path: "/r/a.py", line: 10, text: "def load():" });
  assert.deepEqual(rankHits(hits, "/r/c.py").map(h => h.path), ["/r/c.py", "/r/a.py", "/r/b.js"]);
});
