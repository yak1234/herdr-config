// Pure helpers for follow mode (tested in follow.test.js): which files count, where a change is,
// and which agent the shown tab is following. No Herdr imports.

const DIRS = new Set([".git", "node_modules", ".venv", "venv", "__pycache__", ".pytest_cache", ".cache", "dist", "build", ".next", "target", ".mypy_cache", ".ruff_cache"]);
const FILES = /(^|\/)\.DS_Store$|\.(pyc|lock|png|jpe?g|gif|webp|ico|pdf|zip|gz|tar|dmg|so|dylib|o|a|class|jar|db|duckdb|sqlite|parquet|mp3|mp4|wav|woff2?|ttf)$/i;

export function skip(path, root) {
  const base = root.replace(/\/+$/, "") + "/";
  if (!path.startsWith(base)) return true;
  const parts = path.slice(base.length).split("/");
  return parts.slice(0, -1).some(p => DIRS.has(p)) || FILES.test(path);
}

export function changedLine(before, after) {
  if (before === null || before === undefined) return 1;
  const a = before.split("\n"), b = after.split("\n");
  for (let i = 0; i < b.length; i++) if (a[i] !== b[i]) return i + 1;
  return 1;
}

export function hunkLine(diff) {
  const m = /^@@ -\d+(?:,\d+)? \+(\d+)/m.exec(diff ?? "");
  return m ? Number(m[1]) : null;
}

export function newest(paths, root) {
  for (let i = paths.length - 1; i >= 0; i--) if (!skip(paths[i], root)) return paths[i];
  return null;
}

// The working agent of `tab` and its folder; { refuse } when that folder is the whole home.
export function followTarget(agents, panes, tab, home) {
  const agent = agents.find(a => a.tab === tab && a.status === "working");
  if (!agent) return null;
  const cwd = panes.find(p => p.pane === agent.pane)?.cwd?.replace(/\/+$/, "");
  if (!cwd) return null;
  if (cwd === home.replace(/\/+$/, "") || cwd === "/") return { refuse: "Follow: folder too broad" };
  return { agent, cwd };
}

const TEMP = /(\.tmp(\.\d+)?|~|\.swp|\.swx)$/i;

// Changed files of one batch, newest first, each once, without editors' temp and swap files.
export function candidates(paths, root) {
  const out = [];
  for (let i = paths.length - 1; i >= 0; i--) {
    const p = paths[i];
    if (!skip(p, root) && !TEMP.test(p) && !out.includes(p)) out.push(p);
  }
  return out;
}

// One number per jump: a jump may finish only while it is the latest and its agent is still followed.
export function tickets() {
  let n = 0, latest = null;
  return {
    next(address) { latest = { n: ++n, address }; return latest; },
    current(ticket, address) { return ticket === latest && address !== undefined && ticket.address === address; },
  };
}
