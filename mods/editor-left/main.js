// Puts a newly opened File Editor (powertools) to the left of the pane it opened beside, so a tab
// reads Files | editor | agent. Powertools always splits "right" and Herdr only splits right or
// down, so this swaps the new editor pane with its left neighbour once. Drawn as a 0 px block.
import { View, div } from "gpui-kit";
import { panes, run, checking } from "herdr";

export default class EditorLeft extends View {
  init(_props, cx) {
    this.seen = new Set(panes().filter(p => p.mod === "file-editor").map(p => p.pane)); // already placed
    if (!checking()) cx.timer.every(400, cx => this.check(cx));
  }

  check() {
    for (const p of panes()) {
      if (p.mod !== "file-editor" || this.seen.has(p.pane)) continue;
      this.seen.add(p.pane);
      // Only the plain case: the editor and one pane beside it. Bigger splits are left as they are.
      if (panes().filter(q => q.tab === p.tab).length === 2) run("pane.swap", { pane: p.pane, direction: "left" });
    }
  }

  render() { return div(); }
}
