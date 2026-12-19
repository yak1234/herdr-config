// What the board asks the openspec CLI and the disk. `openspec` is looked up once: the app's
// own PATH may not have it, so a login shell is asked where it is.
import { exec, spaces } from "herdr";
import { buildCards, archivedNames, archiveError } from "./openspec.js";

let bin = null;
async function openspecPath() {
  if (bin) return bin;
  for (const [cmd, args] of [["sh", ["-c", "command -v openspec"]], ["/bin/zsh", ["-lic", "command -v openspec"]]]) {
    const r = await exec(cmd, args, { timeout: 8000 }).catch(() => null);
    const line = (r?.stdout ?? "").split("\n").map(s => s.trim()).filter(s => s.startsWith("/")).pop();
    if (line) return (bin = line);
  }
  return null;
}

// Runs openspec with args in root: { code, stdout, stderr }; code 127 when it isn't installed.
export async function openspec(root, args, timeout = 20000) {
  const path = await openspecPath();
  if (!path) return { code: 127, stdout: "", stderr: "openspec CLI not found" };
  const dir = path.slice(0, path.lastIndexOf("/"));
  // Its node may sit beside it (pi-node), so that folder goes on PATH too.
  return exec("sh", ["-c", 'PATH="$1:$PATH"; shift; exec "$@"', "sh", dir, path, ...args], { cwd: root, timeout })
    .catch(e => ({ code: 1, stdout: "", stderr: String(e?.message ?? e) }));
}

export const spaceFolder = () => spaces().find(s => s.active && !s.machine)?.folder ?? null;

// A space whose folder has no openspec/ (it sits deeper, e.g. toska/creative-agent) can be pointed
// at another folder from the board; the choice is kept per space folder. Shared by the status item
// and the board (one mod, one localStorage).
const PICKED = "openspec-board.folders";
const picks = () => { try { return JSON.parse(localStorage.getItem(PICKED) ?? "{}") ?? {}; } catch { return {}; } };
export const root = () => { const f = spaceFolder(); return f ? (picks()[f] ?? f) : null; };
export function remember(space, dir) {
  const p = picks();
  if (dir && dir !== space) p[space] = dir; else delete p[space];
  localStorage.setItem(PICKED, JSON.stringify(p));
}

const has = async (path) => (await exec("test", ["-d", path]).catch(() => ({ code: 1 }))).code === 0;
export const hasOpenspec = dir => has(`${dir}/openspec`);

// { cards, archived } | { none: true } | { error }
export async function load(rootDir) {
  if (!rootDir || !(await has(`${rootDir}/openspec`))) return { none: true };
  const [list, status] = await Promise.all([openspec(rootDir, ["list", "--json"]), openspec(rootDir, ["status", "--all", "--json"])]);
  if (list.code === 127) return { error: "openspec CLI not found. Install it with: npm i -g @fission-ai/openspec" };
  // A failed list or status says why (openspec puts it in the JSON); guessing would hide every card.
  const bad = archiveError(list.stdout, list.stderr, list.code) ?? archiveError(status.stdout, status.stderr, status.code);
  if (bad) return { error: bad };
  let l, s;
  try { l = JSON.parse(list.stdout); s = JSON.parse(status.stdout); } catch { return { error: "openspec gave output the board couldn't read" }; }
  const dirs = await exec("ls", [`${rootDir}/openspec/changes/archive`]).catch(() => ({ stdout: "" }));
  return { cards: buildCards(l, s), archived: archivedNames((dirs.stdout ?? "").split("\n").filter(Boolean)) };
}

// Changes when a change folder or a tasks file does: cheap enough to ask every minute.
export async function stamp(rootDir) {
  if (!rootDir) return "";
  const r = await exec("sh", ["-c", 'cd "$1/openspec/changes" 2>/dev/null || exit 0; stat -f "%N %m" . * */tasks.md 2>/dev/null', "sh", rootDir]).catch(() => null);
  return r?.stdout ?? "";
}

export async function tasks(rootDir, name) {
  const r = await exec("cat", [`${rootDir}/openspec/changes/${name}/tasks.md`]).catch(() => null);
  return r?.code === 0 ? r.stdout : "";
}

// null on success, else what went wrong.
export async function archive(rootDir, name) {
  const r = await openspec(rootDir, ["archive", name, "--yes", "--json"], 60000);
  return archiveError(r.stdout, r.stderr, r.code);
}

export async function agents() {
  const r = await exec("/bin/zsh", ["-lic", "for a in claude codex pi; do command -v $a >/dev/null 2>&1 && echo $a; done"], { timeout: 8000 }).catch(() => null);
  return (r?.stdout ?? "").split("\n").map(s => s.trim()).filter(a => ["claude", "codex", "pi"].includes(a));
}
