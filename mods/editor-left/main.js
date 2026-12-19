// The editor is LazyVim in a terminal on the left of the tab, the agent or shell on the right.
// 1. Opens LazyVim once in the first tab of each local project space (not home), even when that
//    space isn't on screen. Quit it with :q and it stays closed there; Cmd+Shift+E reopens it.
// 2. Puts a newly opened editor (LazyVim, or the Power Tools File Editor) to the left of the pane
//    it opened beside. Herdr only splits right or down, so the new pane is swapped once.
// Drawn as a 0 px block in the status row.
import { View, div } from "gpui-kit";
import { panes, spaces, run, checking, home } from "herdr";

const isNvim = p => /^n?vim$|neovim/i.test(p.program?.key ?? "") || /neovim/i.test(p.program?.name ?? "");
const isEditor = p => p.mod === "file-editor" || isNvim(p);
const OPENED = "lazyvim-opened"; // tab ids LazyVim was opened in automatically
export const lazyvimArgv = folder => ["sh", "-c", 'cd "$1" 2>/dev/null; exec env NVIM_APPNAME=nvim-lazyvim nvim', "sh", folder];

export default class EditorLeft extends View {
  init(_props, cx) {
    this.seen = new Set(panes().filter(isEditor).map(p => p.pane)); // already placed
    try { this.opened = new Set(JSON.parse(localStorage.getItem(OPENED) ?? "[]")); } catch { this.opened = new Set(); }
    this.started = Date.now();
    if (!checking()) cx.timer.every(400, cx => this.check(cx));
  }

  check() {
    // Give restored terminals a few seconds to report what runs in them before opening anything.
    if (Date.now() - this.started > 4000) this.autoOpen();
    for (const p of panes()) {
      if (!isEditor(p) || this.seen.has(p.pane)) continue;
      this.seen.add(p.pane);
      // Only the plain case: the editor and one pane beside it. Bigger splits are left as they are.
      // By target, not direction: Herdr only swaps by direction in the tab on screen, and the user
      // may be looking at another tab when the editor starts.
      const here = panes().filter(q => q.tab === p.tab);
      const other = here.find(q => q.pane !== p.pane);
      if (here.length === 2 && other) run("pane.swap", { pane: p.pane, target: other.pane });
    }
  }

  autoOpen() {
    const all = panes(), me = home();
    for (const s of spaces()) {
      if (s.machine || !s.folder || s.folder === me || s.folder === "~") continue;
      const tab = [...(s.tabs ?? [])].sort((a, b) => a.index - b.index)[0];
      if (!tab || this.opened.has(tab.id)) continue;
      const here = all.filter(p => p.tab === tab.id);
      if (!here.length) continue; // not drawn yet
      this.remember(tab.id);
      if (here.some(isEditor) || here.length > 1) continue; // already has an editor, or a split the user made
      const beside = here[0];
      if (!beside.terminal) continue; // a mod pane on its own
      run("pane.split", { pane: beside.pane, direction: "right", argv: lazyvimArgv(s.folder) });
    }
  }

  remember(id) {
    this.opened.add(id);
    const list = [...this.opened].slice(-500);
    try { localStorage.setItem(OPENED, JSON.stringify(list)); } catch {}
  }

  render() { return div(); }
}
