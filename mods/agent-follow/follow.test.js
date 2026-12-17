import assert from "node:assert/strict";
import { test } from "node:test";
import { skip, changedLine, hunkLine, newest, followTarget, candidates, tickets } from "./follow.js";

test("skip leaves out tool folders, generated files and paths outside the project", () => {
  for (const p of ["/r/.git/HEAD", "/r/node_modules/a.js", "/r/x.pyc", "/r/uv.lock", "/other/a.py", "/r/.venv/lib/x.py", "/r/a/__pycache__/m.py", "/r/img.png", "/r/.DS_Store"]) assert.equal(skip(p, "/r"), true, p);
  assert.equal(skip("/r/src/a.py", "/r"), false);
  assert.equal(skip("/rx/a.py", "/r"), true); // a sibling folder that starts with the same letters
});

test("changedLine finds the first line that differs", () => {
  assert.equal(changedLine("a\nb\nc", "a\nB\nc"), 2);
  assert.equal(changedLine(null, "x"), 1);
  assert.equal(changedLine("a\nb", "a\nb\nc"), 3);
  assert.equal(changedLine("same", "same"), 1);
});

test("hunkLine reads the new side of the first hunk", () => {
  assert.equal(hunkLine("diff --git a/x b/x\n@@ -10,2 +12,3 @@ def f():\n+x\n@@ -40 +44 @@\n"), 12);
  assert.equal(hunkLine(""), null);
});

test("newest is the last changed file that is not skipped", () => {
  assert.equal(newest(["/r/a.py", "/r/.git/x", "/r/b.py", "/r/node_modules/y"], "/r"), "/r/b.py");
  assert.equal(newest(["/r/.git/x"], "/r"), null);
});

test("followTarget follows the shown tab's working agent, and refuses the home folder", () => {
  const panes = [{ pane: "p1", tab: "t1", cwd: "/proj" }, { pane: "p2", tab: "t2", cwd: "/home/me" }];
  const a = (tab, pane, status) => ({ tab, pane, status, address: pane, program: { name: "Pi" } });
  assert.equal(followTarget([a("t1", "p1", "idle")], panes, "t1", "/home/me"), null);
  assert.equal(followTarget([a("t2", "p2", "working")], panes, "t1", "/home/me"), null);
  assert.deepEqual(followTarget([a("t1", "p1", "working")], panes, "t1", "/home/me"), { agent: a("t1", "p1", "working"), cwd: "/proj" });
  assert.ok(followTarget([a("t2", "p2", "working")], panes, "t2", "/home/me").refuse);
});

test("candidates lists changed files newest first, once each, without temp and swap files", () => {
  assert.deepEqual(candidates(["/r/a.py", "/r/b.py.tmp", "/r/.c.py.swp", "/r/a.py", "/r/d.py~", "/r/x.py.tmp.4821", "/r/e.py"], "/r"), ["/r/e.py", "/r/a.py"]);
  assert.deepEqual(candidates(["/r/.git/x"], "/r"), []);
});

test("tickets: only the latest jump for the same agent may finish", () => {
  const t = tickets();
  const first = t.next("A"), second = t.next("A");
  assert.equal(t.current(first, "A"), false); // overtaken by a newer jump
  assert.equal(t.current(second, "A"), true);
  assert.equal(t.current(second, "B"), false); // the shown tab now follows another agent
  assert.equal(t.current(second, undefined), false); // nothing followed any more
});
