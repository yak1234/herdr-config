// Follow mode: while the shown tab's agent is working (any agent Herdr tracks), each file it changes
// opens in that tab's LazyVim at the changed line (through its socket, see lazyvim.js), and the
// keyboard stays with the agent. A tab without LazyVim gets one beside the agent. Clicking into the
// editor pauses it; this status-bar button resumes it or turns it off.
// Design: DESIGN.md. Helpers: follow.js.
import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { agents, panes, spaces, focused, watchFolder, readTextFile, exec, run, setShared, theme, home, nextCommand, checking } from "herdr";
import { changedLine, hunkLine, followTarget, candidates, tickets } from "./follow.js";
import { isNvim, lazyvimArgv, lazyvimOpenArgs } from "./lazyvim.js";
import { sh } from "./sh.js";

const KEY = "agent-follow.v1", EDITOR = "file-editor", GAP = 700, BIG = 1024 * 1024;

export default class AgentFollow extends View {
  init(_props, cx) {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    this.on = saved.on !== false; this.paused = saved.paused === true;
    this.target = null; this.refuse = null; this.root = null;
    this.cache = new Map(); this.last = 0; this.pending = null; this.quietUntil = 0; this.splitUntil = 0;
    this.gen = 0; this.watching = null; this.tickets = tickets();
    if (checking()) return;
    cx.timer.every(500, cx => this.poll(cx));
    cx.spawn(async cx => {
      for (;;) {
        const c = await nextCommand();
        if (c === "toggle") this.set({ on: !this.on, paused: false });
        else if (c === "resume") this.set({ on: true, paused: false });
        cx.notify();
      }
    });
  }

  set(state) {
    Object.assign(this, state);
    localStorage.setItem(KEY, JSON.stringify({ on: this.on, paused: this.paused }));
  }

  editorOf(tab) { return panes().find(p => p.tab === tab && (isNvim(p) || p.mod === EDITOR)); }

  poll(cx) {
    const f = focused(), tab = f?.tab;
    const space = spaces().find(s => s.tabs?.some(t => t.id === tab));
    const t = this.on && tab && !space?.machine ? followTarget(agents(), panes(), tab, home()) : null;
    const before = `${this.target?.agent.address}|${this.refuse}|${this.paused}`;
    this.refuse = t?.refuse ?? null;
    this.target = t?.agent ? { ...t, tab } : null;
    if (this.pending && this.pending.address !== this.target?.agent.address) this.pending = null; // switched away
    // Clicking or typing in the editor means you're reading: stop moving it under you.
    const editor = this.editorOf(tab);
    if (this.target && !this.paused && editor && f?.pane === editor.pane && Date.now() > this.quietUntil) this.set({ paused: true });
    this.watch(this.target?.cwd ?? null, cx);
    if (`${this.target?.agent.address}|${this.refuse}|${this.paused}` !== before) cx.notify();
  }

  // One watch at a time: a new folder (or none) cancels the old one, and its loop ends.
  watch(root, cx) {
    if (root === this.root) return;
    this.root = root;
    this.watching?.cancel(); this.watching = null;
    const gen = ++this.gen;
    if (!root) return;
    cx.spawn(async cx => {
      try {
        while (this.gen === gen) {
          this.watching = watchFolder(root);
          const paths = await this.watching;
          if (this.gen !== gen) break;
          const list = candidates(paths, root);
          if (list.length) this.queue(list, cx);
        }
      } catch { if (this.gen === gen) { this.root = null; this.watching = null; } }
    });
  }

  // At most one jump every GAP ms; the newest batch wins. A queued batch keeps the agent it is for.
  queue(list, cx) {
    if (!this.target || this.paused) return;
    const address = this.target.agent.address, wait = this.last + GAP - Date.now(), first = !this.pending;
    this.pending = { list, address };
    if (wait <= 0) { this.pending = null; this.jump(list, address, cx); }
    else if (first) cx.timer.after(wait, cx => { const p = this.pending; this.pending = null; if (p) this.jump(p.list, p.address, cx); });
  }

  jump(list, address, cx) {
    const target = this.target;
    if (!target || this.paused || target.agent.address !== address) return;
    const ticket = this.tickets.next(address);
    const live = () => !this.paused && this.tickets.current(ticket, this.target?.agent.address);
    cx.spawn(async cx => {
      // The newest changed file that can still be read as text (a rename or delete leaves others).
      let path = null, text = null;
      for (const p of list) {
        let t = null;
        try { t = await readTextFile(p); } catch {}
        if (!live()) return;
        if (t !== null && !t.includes("\0")) { path = p; text = t; break; }
      }
      if (!path) return;
      this.last = Date.now();
      let line = this.cache.has(path) ? changedLine(this.cache.get(path), text) : null;
      if (line === null) {
        const d = await exec("git", ["--no-optional-locks", "diff", "-U0", "--", path], { cwd: target.cwd, timeout: 5000 }).catch(() => null);
        if (!live()) return;
        line = hunkLine(d?.stdout ?? "") ?? 1;
      }
      if (text.length < BIG) { this.cache.set(path, text); if (this.cache.size > 200) this.cache.delete(this.cache.keys().next().value); }
      if (!this.editorOf(target.tab) && Date.now() > this.splitUntil) {
        // No LazyVim here: start one with the file at the line. Herdr focuses a new pane: give the
        // keyboard back to the agent, and don't read that as you clicking into the editor.
        // splitUntil stops a second launch while the first starts (later jumps wait for its socket).
        this.splitUntil = this.quietUntil = Date.now() + 15000;
        const folder = spaces().find(s => s.tabs?.some(t => t.id === target.tab))?.folder || target.cwd;
        run("pane.split", { pane: target.agent.pane, direction: "right", argv: lazyvimArgv(folder, target.tab, path, line) });
        cx.timer.after(400, () => run("pane.focus", { pane: target.agent.pane }));
        cx.timer.after(1500, () => run("pane.focus", { pane: target.agent.pane }));
      } else {
        // Opening a file through the socket doesn't move Herdr's focus: the agent keeps the keyboard.
        sh(lazyvimOpenArgs(target.tab, path, line), { timeout: 15000 }).catch(() => {});
      }
      cx.notify();
    });
  }

  close() { this.gen++; this.root = null; this.watching?.cancel(); this.watching = null; }

  click(cx) {
    if (this.paused) this.set({ paused: false }); else this.set({ on: !this.on, paused: false });
    cx.notify();
  }

  render() {
    const t = theme();
    const label = !this.on ? "Follow: off" : this.paused ? "Follow paused · resume" : this.refuse ?? (this.target ? `Following ${this.target.agent.program?.name ?? "agent"}` : "Follow: on");
    const color = !this.on ? t.dim : this.paused ? t.ansi3 : this.target ? t.ansi2 : this.refuse ? t.ansi3 : t.muted;
    return h_flex().id("agent-follow").size_full().px(8).items_center().justify_end().cursor_pointer().text_size(12)
      .hover(s => s.text_color(t.foreground))
      .on_click((_e, cx) => this.click(cx))
      .child(div().size(6).mr(6).flex_none().rounded(3).bg(color))
      .child(div().truncate().text_color(color).child(label));
  }
}
