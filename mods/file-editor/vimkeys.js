// Local addition: what the editor's Vim keys need besides the engine (vim.js, copied from
// mods/zed-file): which presses are Vim keys, the Space menu, and the : commands. No Herdr imports.

const SPECIAL = { escape: "esc", enter: "enter", backspace: "backspace", delete: "delete", up: "up", down: "down", left: "left", right: "right", home: "home", end: "end" };

// A key press as the engine names it, or null for one Herdr keeps (Cmd, Alt, function keys).
export function keyName(e) {
  const m = e.modifiers ?? {};
  if (m.platform || m.function || m.alt) return null;
  if (e.keystroke === "ctrl-[") return "esc";
  if (m.control) return e.key?.length === 1 ? `C-${e.key}` : null;
  if (SPECIAL[e.key]) return SPECIAL[e.key];
  if (e.key === "space") return " ";
  const ch = e.key_char ?? (e.key?.length === 1 ? e.key : null);
  return ch && ch.length === 1 ? ch : null;
}

// Space, then a key: the Herdr tool it opens.
const LEADER = {
  f: { run: "mod.open", args: { name: "go-to-file" } },
  w: { command: "search-project" },
  "/": { command: "search-project" },
  e: { panel: "files" },
  g: { panel: "changes" },
  s: { symbols: true },
};
export const leaderAction = key => LEADER[key] ?? null;
export const LEADER_HELP = "f file · s symbols · w search · e files · g git";

export function exCommand(line) {
  if (line === "w" || line === "w!") return { save: true };
  if (["wq", "wq!", "x"].includes(line)) return { save: true, close: true };
  if (line === "q" || line === "q!") return { close: true };
  if (line === "bn" || line === "bp") return { tab: line === "bn" ? 1 : -1 };
  if (line === "set wrap" || line === "set nowrap") return { wrap: line === "set wrap" };
  if (line === "noh") return { noh: true };
  return { error: `Not a command: ${line}` };
}
