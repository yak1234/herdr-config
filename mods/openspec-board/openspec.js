// The board's logic, no Herdr imports (tested in openspec.test.mjs): which column a change is
// in, its step strip (Proposal · Specs · Design · Tasks · Build · Archive), what counts as
// "to archive", and reading what the openspec CLI says.

export const COLUMNS = [
  { id: "proposal", label: "Proposal" },
  { id: "ready", label: "Ready to build" },
  { id: "progress", label: "In progress" },
  { id: "nearly", label: "Nearly done" },
  { id: "archived", label: "Archived" },
];
const PLAN = ["proposal", "specs", "design", "tasks"];
const LABELS = { proposal: "Proposal", specs: "Specs", design: "Design", tasks: "Tasks", build: "Build", archive: "Archive" };
const NEARLY = 3;

export const humanName = slug => {
  const words = String(slug).replace(/-/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

// Ready to build is OpenSpec's own rule: everything in applyRequires is done.
export function columnOf(c) {
  if (!c.ready) return "proposal";
  if (c.done === 0) return "ready";
  if (c.total > 0 && c.total - c.done <= NEARLY) return "nearly";
  return "progress";
}

export function steps(artifacts, done, total, column, applyRequires = []) {
  const status = Object.fromEntries((artifacts ?? []).map(a => [a.id, a.status]));
  const built = total > 0 && done === total, started = done > 0;
  let current = null;
  if (column === "proposal") current = PLAN.find(id => applyRequires.includes(id) && status[id] !== "done") ?? PLAN.find(id => status[id] !== "done") ?? null;
  const out = PLAN.map((id, i) => {
    const later = PLAN.slice(i + 1).some(x => status[x] === "done") || started;
    const state = status[id] === "done" ? "done" : later ? "skipped" : id === current ? "current" : "todo";
    return { id, label: LABELS[id], state };
  });
  const building = column === "progress" || column === "nearly" || (column === "ready" && total > 0);
  out.push({ id: "build", label: LABELS.build, state: built ? "done" : building ? "current" : "todo" });
  out.push({ id: "archive", label: LABELS.archive, state: built ? "current" : "todo" });
  return out;
}

export function buildCards(list, status) {
  const byName = new Map((status?.changes ?? []).map(s => [s.changeName, s]));
  return (list?.changes ?? []).map(ch => {
    const s = byName.get(ch.name), done = Number(ch.completedTasks) || 0, total = Number(ch.totalTasks) || 0;
    const applyRequires = s?.applyRequires ?? [];
    const ready = Boolean(s) && applyRequires.every(id => s.artifacts?.find(a => a.id === id)?.status === "done");
    const card = { name: ch.name, title: humanName(ch.name), done, total, left: Math.max(0, total - done), ready, modified: ch.lastModified ?? null };
    card.column = columnOf(card);
    card.steps = steps(s?.artifacts, done, total, card.column, applyRequires);
    card.missing = card.steps.filter(x => x.state === "skipped").map(x => x.id);
    return card;
  });
}

export const canArchive = c => c.column === "progress" || c.column === "nearly";
export const reminderCount = cards => cards.filter(c => c.column === "nearly").length;

export const unticked = md => String(md ?? "").split("\n").map(l => /^\s*[-*]\s+\[ \]\s+(.*)$/.exec(l)).filter(Boolean).map(m => m[1].trim());

export function archivedNames(dirs) {
  return dirs.map(d => /^(\d{4}-\d{2}-\d{2})-(.+)$/.exec(d)).filter(Boolean)
    .map(m => ({ name: m[2], date: m[1] })).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
}

export function archiveError(stdout, stderr, code) {
  let j = null;
  try { j = JSON.parse(stdout); } catch {}
  const e = j?.error;
  if (e) return typeof e === "string" ? e : e.message ?? e.code ?? "Archive failed";
  // openspec 1.12: problems come as { status: [{ severity: "error", code, message }] }.
  const bad = (Array.isArray(j?.status) ? j.status : []).filter(x => x?.severity === "error");
  if (bad.length) return bad.map(x => x.message ?? x.code).join(" ");
  if (code === 0) return null;
  return String(stderr ?? "").trim() || j?.message || String(stdout ?? "").trim() || "Archive failed";
}

export const proposalPrompt = idea => `Create a new OpenSpec change for this idea: "${idea}". Pick a short kebab-case change name. Use \`openspec instructions proposal --change <name>\` (then specs, design and tasks) to get the exact format and write those files. Only write the OpenSpec documents. Do not change any code. When done, run \`openspec validate <name>\` and stop.`;
