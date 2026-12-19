// Puts a newly opened editor (LazyVim in a terminal, or the Power Tools File Editor) to the left of
// the pane it opened beside, so a tab reads editor | agent. Powertools always splits "right" and Herdr only splits right or
// down, so this swaps the new editor pane with its left neighbour once. Drawn as a 0 px block.
import { View, div } from "gpui-kit";
import { panes, run, checking } from "herdr";

const isNvim = p => /^n?vim$|neovim/i.test(p.program?.key ?? "") || /neovim/i.test(p.program?.name ?? "");
const isEditor = p => p.mod === "file-editor" || isNvim(p);

export default class EditorLeft extends View {
  init(_props, cx) {
    this.seen = new Set(panes().filter(isEditor).map(p => p.pane)); // already placed
    if (!checking()) cx.timer.every(400, cx => this.check(cx));
  }

  check() {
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

  render() { return div(); }
}
