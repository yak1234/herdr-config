import assert from "node:assert/strict";
import { test } from "node:test";
import { humanName, buildCards, canArchive, reminderCount, unticked, archivedNames, archiveError, proposalPrompt } from "./openspec.js";

const art = (design = "done", tasks = "done") => [
  { id: "proposal", status: "done" }, { id: "specs", status: "done" }, { id: "design", status: design }, { id: "tasks", status: tasks },
];
const one = (done, total, artifacts = art(), name = "c") => buildCards(
  { changes: [{ name, completedTasks: done, totalTasks: total, lastModified: "2026-10-10T00:00:00Z" }] },
  { changes: [{ changeName: name, applyRequires: ["tasks"], artifacts }] })[0];
const st = card => Object.fromEntries(card.steps.map(s => [s.id, s.state]));

test("humanName turns a slug into words", () => {
  assert.equal(humanName("fix-server-timeouts-and-batch"), "Fix server timeouts and batch");
});

test("15 of 16 tasks without a design: nearly done, design flagged as skipped", () => {
  const c = one(15, 16, art("ready"));
  assert.equal(c.column, "nearly");
  assert.equal(c.left, 1);
  assert.deepEqual(st(c), { proposal: "done", specs: "done", design: "skipped", tasks: "done", build: "current", archive: "todo" });
  assert.ok(c.missing.includes("design"));
  assert.equal(c.title, "C");
});

test("2 of 16 with a design: in progress", () => {
  const c = one(2, 16);
  assert.equal(c.column, "progress");
  assert.equal(st(c).design, "done");
});

test("tasks not written yet: proposal column, not archivable", () => {
  const c = one(0, 0, art("ready", "ready"));
  assert.equal(c.column, "proposal");
  assert.equal(canArchive(c), false);
  assert.equal(st(c).tasks, "current");
});

test("planned but nothing ticked: ready to build, not archivable", () => {
  const c = one(0, 7);
  assert.equal(c.column, "ready");
  assert.equal(canArchive(c), false);
});

test("tasks file with no tasks: ready to build, build step not reached, no NaN", () => {
  const c = one(0, 0);
  assert.equal(c.column, "ready");
  assert.equal(st(c).build, "todo");
  assert.ok(!JSON.stringify(c).includes("NaN"));
});

test("all ticked: nearly done, build done, archive is next", () => {
  const c = one(7, 7);
  assert.equal(c.column, "nearly");
  assert.equal(canArchive(c), true);
  assert.equal(st(c).build, "done");
  assert.equal(st(c).archive, "current");
});

test("reminderCount over six sample changes is 5 (5/7 has 2 left)", () => {
  const list = [[15, 16], [13, 16], [28, 30], [9, 10], [5, 7], [2, 16]];
  const cards = buildCards(
    { changes: list.map(([d, t], i) => ({ name: `c${i}`, completedTasks: d, totalTasks: t })) },
    { changes: list.map((_, i) => ({ changeName: `c${i}`, applyRequires: ["tasks"], artifacts: art() })) });
  assert.equal(reminderCount(cards), 5);
});

test("a change missing from the status output is still shown, in proposal", () => {
  const cards = buildCards({ changes: [{ name: "x", completedTasks: 1, totalTasks: 3 }] }, { changes: [] });
  assert.equal(cards[0].column, "proposal");
});

test("unticked lists open checkboxes", () => {
  assert.deepEqual(unticked("- [x] a\n- [ ] b\n  - [ ] c\n"), ["b", "c"]);
});

test("archivedNames: newest first, gitkeep ignored", () => {
  const a = archivedNames([".gitkeep", "2026-01-02-a", "2026-03-01-b"]);
  assert.equal(a[0].name, "b");
  assert.equal(a[0].date, "2026-03-01");
  assert.equal(a.length, 2);
});

test("archiveError reads OpenSpec's JSON error, else stderr", () => {
  assert.equal(archiveError('{"error":{"code":"archive_validation_failed","message":"Spec x invalid"}}', "", 1), "Spec x invalid");
  assert.equal(archiveError("{}", "", 0), null);
  assert.equal(archiveError("not json", "boom", 2), "boom");
  const notFound = JSON.stringify({ archive: null, status: [{ severity: "error", code: "archive_change_not_found", message: "Change 'x' not found." }] });
  assert.equal(archiveError(notFound, "", 1), "Change 'x' not found.");
  assert.equal(archiveError(JSON.stringify({ archive: {}, status: [{ severity: "warning", message: "2 tasks open" }] }), "", 0), null);
});

test("proposalPrompt carries the idea and the no-code rule", () => {
  const p = proposalPrompt("add speaker labels");
  assert.ok(p.includes('"add speaker labels"'));
  assert.ok(p.includes("Do not change any code."));
});
