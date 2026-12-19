// OpenSpec board: the current space's OpenSpec changes as a kanban, every step of the process
// visible on each card, archiving one drag away, and new proposals written in a new agent tab.
// Design: DESIGN.md (mockup.html). Logic: openspec.js. CLI and disk: ops.js.
//
// Roles (props.part):
//   "status"   the status-bar item: "N to archive", a click opens the board
//   (none)     the board (dialog), props { root? }: the space's folder by default
//   "confirm"  Archive "<title>"? props { root, name, title, unticked }
//   "propose"  the new-proposal form, props { root, back }
import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex, InputState, Input, ScrollHandle } from "gpui-base";
import { props, theme, settings, checking, openOverlay, closeOverlay, setShared, shared, watchFolder, notify, run, focused, agents as liveAgents, spaces, nextCommand, pickFolder } from "herdr";
import { COLUMNS, canArchive, reminderCount, unticked, proposalPrompt } from "./openspec.js";
import * as ops from "./ops.js";

const CHANGED = "openspec-board.changed";
const REFUSE = "Not built yet: archiving would write its planned specs into specs/";
const mono = () => settings()?.font_family ?? "JetBrains Mono";
const tint = (c, a) => (typeof c === "string" && c.length === 7 ? c + a : c);
const DOT = { proposal: "ansi5", ready: "accent", progress: "ansi3", nearly: "ansi2", archived: "ansi2" };
const STEP = { done: "ansi2", current: "accent", skipped: "ansi3", todo: "border" };
const WHAT = { done: "done", current: "now", skipped: "skipped", todo: "not yet" };
const FILE = { proposal: "proposal.md", specs: "specs/", design: "design.md", tasks: "tasks.md" };
const base = p => String(p ?? "").split("/").filter(Boolean).pop() ?? "";

export function boardSpec(rootDir) {
  return { mod: "openspec-board", kind: "dialog", width: 1180, height: 0.85, props: { root: rootDir } };
}

export default class OpenSpecBoard extends View {
  init(_p, cx) {
    const p = props() ?? {};
    this.p = p; this.part = p.part ?? "board"; this.overlay = p.overlay;
    this.data = null; this.sel = null; this.busy = false; this.error = null;
    this.handle = cx.focus_handle();
    if (this.part === "propose") return this.initPropose(cx);
    if (checking()) return;
    if (this.part === "status") return this.initStatus(cx);
    if (this.part === "board") return this.initBoard(cx);
    if (this.part === "confirm") {
      cx.timer.after(60, () => this.handle.focus());
    }
  }

  // ---- status item
  initStatus(cx) {
    this.root = null; this.stampOf = null; this.count = 0;
    const tick = cx => cx.spawn(async cx => {
      const r = ops.root();
      const s = await ops.stamp(r);
      const bump = shared(CHANGED);
      if (r === this.root && s === this.stampOf && bump === this.bump) return;
      this.root = r; this.stampOf = s; this.bump = bump;
      const g = this.gen = (this.gen ?? 0) + 1;
      const d = await ops.load(r);
      if (this.root !== r || g !== this.gen) return;
      this.count = d.cards ? reminderCount(d.cards) : 0;
      cx.notify();
    });
    tick(cx);
    // "open" opens the board for this space; "open <folder>" for another project (for checks).
    cx.spawn(async () => {
      for (;;) {
        const c = await nextCommand();
        if (c === "open" || c.startsWith("open ")) openOverlay(boardSpec(c === "open" ? ops.root() : c.slice(5)));
        if (c.startsWith("propose ")) openOverlay({ mod: "openspec-board", kind: "dialog", width: 520, height: 260, props: { part: "propose", root: c.slice(8) } });
      }
    });
    let n = 0;
    // A space switch or an archive is noticed within 2 s; the files themselves every 60 s.
    cx.timer.every(2000, cx => {
      n++;
      if (ops.root() !== this.root || shared(CHANGED) !== this.bump || n % 30 === 0) tick(cx);
    });
  }

  renderStatus(t) {
    if (!this.count) return div();
    return h_flex().id("openspec-status").size_full().px(8).gap(6).items_center().justify_end().cursor_pointer().text_size(12)
      .text_color(t.ansi3).hover(s => s.text_color(t.foreground))
      .tooltip("OpenSpec changes with 3 or fewer tasks left: open the board to archive them")
      .on_click(() => openOverlay(boardSpec(this.root)))
      .child(div().size(6).flex_none().rounded(3).bg(t.ansi3))
      .child(div().truncate().child(`${this.count} to archive`));
  }

  // ---- board
  initBoard(cx) {
    this.space = this.p.root ? null : ops.spaceFolder(); // set when this is the active space's board
    this.root = this.p.root ?? ops.root();
    this.bump = shared(CHANGED);
    this.reload(cx);
    cx.timer.after(60, () => this.handle.focus());
    if (this.root) this.watch(cx);
    // An archive from the confirm dialog says so in shared state.
    cx.timer.every(1500, cx => { if (shared(CHANGED) !== this.bump) { this.bump = shared(CHANGED); this.reload(cx); } });
  }

  reload(cx) {
    const r = this.root, g = this.gen = (this.gen ?? 0) + 1;
    cx.spawn(async cx => {
      const d = await ops.load(r);
      if (r !== this.root || g !== this.gen) return; // a newer read started meanwhile
      this.data = d;
      const cards = d.cards ?? [];
      if (!cards.some(c => c.name === this.sel)) this.sel = (cards.find(c => c.column === "nearly") ?? cards[0])?.name ?? null;
      cx.notify();
    });
  }

  watch(cx) {
    const g = this.wgen = (this.wgen ?? 0) + 1; // a newer watch (another folder picked) ends this one
    cx.spawn(async cx => {
      try {
        while (this.alive !== false && g === this.wgen) {
          this.watching = watchFolder(`${this.root}/openspec`);
          const paths = await this.watching;
          if (this.alive === false || g !== this.wgen) break;
          this.reload(cx); // also when a reclaimed watch comes back empty
        }
      } catch {}
    });
  }

  close() { this.alive = false; this.watching?.cancel?.(); }

  // Asks for the folder that holds openspec/ (picking openspec/ itself is fine too) and keeps it
  // for this space, so the board and the status item read it from now on.
  pickRoot(cx) {
    cx.spawn(async cx => {
      let dir = null;
      try { dir = await pickFolder({ prompt: "Choose the folder that has openspec/" }); } catch {}
      if (!dir) return;
      dir = String(dir).replace(/\/+$/, "").replace(/\/openspec$/, "");
      if (!(await ops.hasOpenspec(dir))) return void notify({ title: `${base(dir)} has no openspec/ folder`, body: "Choose the folder that contains openspec/.", level: "info" });
      if (this.space) ops.remember(this.space, dir);
      this.root = dir; this.data = null; this.sel = null;
      this.watching?.cancel?.(); this.watch(cx); this.reload(cx); cx.notify();
    });
  }

  cards() { return this.data?.cards ?? []; }
  column(id) { return this.cards().filter(c => c.column === id); }

  renderBoard(t) {
    const d = this.data, cards = this.cards(), n = reminderCount(cards);
    const head = h_flex().flex_none().items_center().gap(10).px(18).py(12).border_b(1).border_color(t.border)
      .child(div().flex_none().text_size(15).font_semibold().text_color(t.foreground).child("OpenSpec"))
      .child(div().flex_none().text_size(12).text_color(t.dim).child(base(this.root)))
      .when(n > 0, el => el.child(div().flex_none().px(8).py(1).rounded(10).text_size(11).bg(tint(t.ansi3, "22")).text_color(t.ansi3).child(`${n} nearly done · archive?`)))
      .child(div().flex_1())
      .children(this.headButtons(t));
    let body;
    if (!d) body = this.empty(t, "Reading OpenSpec…", []);
    else if (!this.root) body = this.empty(t, "No local project folder", ["The board reads openspec/ in this space's folder on this computer."]);
    else if (d.none) body = this.empty(t, "No OpenSpec found here", [`${base(this.root) || "This space"} has no openspec/ folder. If it's in a subfolder, choose it.`, "Or start one with: openspec init"],
      ["os-pick", "Choose folder…", cx => this.pickRoot(cx)]);
    else if (d.error) body = this.empty(t, "OpenSpec couldn't be read", [d.error]);
    else body = h_flex().id("os-columns").flex_1().min_h(0).gap(10).p(14).bg(t.background).items_start()
      .children(COLUMNS.map(col => this.renderColumn(t, col)));
    const foot = h_flex().flex_none().gap(16).px(18).py(8).border_t(1).border_color(t.border).text_size(11).text_color(t.dim)
      .child(this.legend(t))
      .child(div().flex_1())
      .child(div().child("↑↓←→ move · Enter proposal · T tasks · A archive · N new · Esc close"));
    return v_flex().id("openspec-board").track_focus(this.handle).size_full().min_h(0).bg(t.popover).text_size(13)
      .on_key_down((e, cx) => this.boardKey(e, cx))
      .on_window_mouse_move((e, cx) => this.dragMove(e, cx))
      .on_window_mouse_up("left", (_e, cx) => this.dragEnd(cx))
      .child(head).child(body).child(foot);
  }

  headButtons(t) {
    const btn = (id, label, tip, action) => h_flex().id(id).flex_none().h(24).px(8).items_center().rounded(6).text_size(12).text_color(t.muted)
      .cursor_pointer().hover(s => s.bg(t.hover).text_color(t.foreground)).tooltip(tip)
      .on_click((_e, cx) => { cx.stop_propagation(); action(cx); cx.notify(); }).child(label);
    return [
      btn("os-new", "+ New proposal", "An agent writes it in a new tab; your current agent is left alone (N)", cx => this.openPropose(cx)),
      btn("os-refresh", "↻ Refresh", "Read OpenSpec again", cx => this.reload(cx)),
      ...(this.space ? [btn("os-folder", "Folder…", "Read OpenSpec from another folder of this project (kept for this space)", cx => this.pickRoot(cx))] : []),
      btn("os-close", "Esc", "Close", () => closeOverlay(this.overlay)),
    ];
  }

  legend(t) {
    const item = (state, label) => h_flex().flex_none().gap(5).items_center()
      .child(div().w(14).h(5).rounded(2).bg(t[STEP[state]])).child(div().child(label));
    return h_flex().flex_none().gap(12).child(item("done", "done")).child(item("current", "now")).child(item("skipped", "skipped")).child(item("todo", "not yet"));
  }

  empty(t, title, lines, action = null) {
    return v_flex().flex_1().min_h(0).p(24).gap(6).items_center().justify_center().bg(t.background).text_size(12)
      .child(div().text_size(13).font_medium().text_color(t.muted).child(title))
      .children(lines.map(l => div().max_w(520).text_center().text_color(t.dim).child(l)))
      .when(Boolean(action), el => el.child(h_flex().id(action[0]).mt(8).h(28).px(12).items_center().rounded(6).text_size(12)
        .bg(t.accent).text_color(t.background).cursor_pointer().hover(s => s.opacity(0.85))
        .on_click((_e, cx) => { cx.stop_propagation(); action[2](cx); }).child(action[1])));
  }

  renderColumn(t, col) {
    const isArchive = col.id === "archived";
    const cards = isArchive ? [] : this.column(col.id);
    const count = isArchive ? (this.data?.archived ?? []).length : cards.length;
    const hot = isArchive && this.dragging && canArchive(this.dragging);
    const el = v_flex().id(`os-col-${col.id}`)
      .when(isArchive, x => x.on_hover((h, cx) => { this.overArchive = h; if (this.dragging) cx.notify(); })).flex_1().min_w(0).h_full().min_h(0).rounded(10).border_1()
      .border_color(hot ? t.ansi2 : isArchive ? tint(t.ansi2, "55") : t.border)
      .bg(hot ? tint(t.ansi2, "14") : t.surface)
      .child(h_flex().flex_none().items_center().gap(7).px(12).pt(10).pb(8).text_size(11).text_color(t.dim)
        .child(div().size(7).flex_none().rounded(4).bg(t[DOT[col.id]]))
        .child(div().child(col.label.toUpperCase()))
        .child(div().flex_1())
        .child(div().child(String(count))));
    const list = v_flex().id(`os-list-${col.id}`).flex_1().min_h(0).overflow_y_scrollbar().px(8).pb(10).gap(8);
    if (isArchive) {
      list.child(div().flex_none().mt(2).px(10).py(18).rounded(8).border_1().border_color(tint(t.ansi2, "88")).text_center().text_size(12).text_color(t.ansi2)
        .child(div().child("Drop to archive")).child(div().text_size(11).text_color(t.dim).child("updates specs/ and moves it to changes/archive")));
      for (const a of this.data?.archived ?? []) list.child(h_flex().flex_none().px(10).py(6).gap(8).rounded(7).opacity(0.65).bg(t.popover)
        .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.muted).child(a.name))
        .child(div().flex_none().text_size(10.5).text_color(t.dim).child(a.date)));
    } else if (!cards.length) {
      list.child(div().flex_none().mt(2).px(10).py(14).rounded(8).border_1().border_color(t.border).text_center().text_size(11.5).text_color(t.dim)
        .child({ proposal: "Changes still being planned", ready: "Planned, no tasks ticked yet", progress: "Being built", nearly: "3 or fewer tasks left" }[col.id]));
    } else list.children(cards.map(c => this.renderCard(t, c)));
    return el.child(list);
  }

  renderCard(t, c) {
    const sel = c.name === this.sel, green = c.column === "nearly";
    const left = c.left > 0 && c.left <= 3 ? ` · ${c.left} left` : "";
    return v_flex().id(`os-card-${c.name}`).flex_none().px(11).py(10).gap(3).rounded(8).border_1()
      .border_color(sel ? t.accent : t.border).bg(t.popover).cursor_pointer().hover(s => s.bg(t.hover))
      .when(this.dragging?.name === c.name, el => el.opacity(0.5))
      .on_mouse_down("left", e => { this.sel = c.name; this.press = { card: c, x: e.position.x, y: e.position.y }; })
      .on_click((e, cx) => { this.sel = c.name; if (e.click_count === 2) this.openFile(c, "proposal.md"); cx.notify(); })
      .child(div().text_size(12.8).font_medium().text_color(t.foreground).child(c.title))
      .child(div().text_size(11).font_family(mono()).text_color(t.dim).truncate().child(c.name))
      .child(this.strip(t, c))
      .when(c.total > 0, el => el.child(h_flex().mt(4).h(4).rounded(2).overflow_hidden().bg(t.border)
        .child(div().h_full().flex_grow(c.done).bg(green ? t.ansi2 : t.accent))
        .child(div().h_full().flex_grow(c.left))))
      .child(h_flex().mt(3).gap(4).text_size(11).text_color(t.muted)
        .child(div().child(c.total ? `${c.done} / ${c.total} tasks` : "no tasks yet"))
        .when(Boolean(left), el => el.child(div().text_color(t.ansi3).child(left))));
  }

  strip(t, c) {
    return v_flex().mt(6).gap(2)
      .child(h_flex().gap(3).children(c.steps.map(s => div().id(`os-st-${c.name}-${s.id}`).flex_1().h(5).rounded(2).bg(t[STEP[s.state]])
        .tooltip(s.state === "skipped" ? `${s.label}: skipped (write ${FILE[s.id] ?? s.id})` : `${s.label}: ${WHAT[s.state]}`))))
      .child(h_flex().gap(3).children(c.steps.map(s => div().flex_1().text_center().text_size(9.5)
        .text_color(s.state === "skipped" ? t.ansi3 : t.dim).child(s.label))));
  }

  boardKey(e, cx) {
    const k = e.key, cards = this.cards(), m = e.modifiers ?? {};
    if (k === "escape") return void closeOverlay(this.overlay);
    if (m.platform || m.control || m.alt || m.shift) return; // leave app shortcuts (Cmd-T, Cmd-N…) alone
    const cur = cards.find(c => c.name === this.sel);
    const cols = COLUMNS.slice(0, 4).map(c => this.column(c.id));
    if (["up", "down", "left", "right"].includes(k) && cards.length) {
      let ci = cur ? cols.findIndex(l => l.includes(cur)) : 0, ri = cur ? cols[ci].indexOf(cur) : 0;
      if (k === "up" || k === "down") ri = Math.max(0, Math.min(cols[ci].length - 1, ri + (k === "up" ? -1 : 1)));
      else { let n = ci; do n += k === "left" ? -1 : 1; while (n >= 0 && n < 4 && !cols[n].length); if (n >= 0 && n < 4) { ci = n; ri = Math.min(ri, cols[ci].length - 1); } }
      this.sel = cols[ci][ri]?.name ?? this.sel;
    } else if (k === "enter" && cur) this.openFile(cur, "proposal.md");
    else if (k === "t" && cur) this.openFile(cur, "tasks.md");
    else if (k === "a" && cur) this.askArchive(cur, cx);
    else if (k === "n") this.openPropose(cx);
    else return;
    cx.stop_propagation(); cx.notify();
  }

  openFile(c, file) {
    setShared("file-editor.open", { tab: focused()?.tab, path: `${this.root}/openspec/changes/${c.name}/${file}`, on: null, at: Date.now(), select: null });
    closeOverlay(this.overlay);
  }

  // Only built changes go to the archive; the dialog asks first and says what isn't ticked.
  askArchive(c, cx) {
    if (!canArchive(c)) return void notify({ title: REFUSE, level: "info" });
    const r = this.root;
    if (this.asking) return;
    this.asking = true;
    cx.timer.after(1500, () => { this.asking = false; });
    cx.spawn(async () => {
      const md = await ops.tasks(r, c.name);
      openOverlay({ mod: "openspec-board", kind: "dialog", width: 460, height: 300, props: { part: "confirm", root: r, name: c.name, title: c.title, unticked: unticked(md) } });
    });
  }

  // A card dragged more than 5 px; let go over Archived to archive it.
  dragMove(e, cx) {
    const p = this.press;
    if (p && e.pressed_button !== "left") { this.press = null; if (this.dragging) { this.dragging = null; cx.notify(); } return; }
    if (!p || this.dragging) return;
    if (Math.hypot(e.position.x - p.x, e.position.y - p.y) > 5) { this.dragging = p.card; cx.notify(); }
  }
  dragEnd(cx) {
    const d = this.dragging, over = this.overArchive;
    this.press = null; this.dragging = null;
    if (d && over) this.askArchive(d, cx);
    cx.notify();
  }
  openPropose(cx) {
    if (!this.root || this.data?.none) return void notify({ title: "This project has no openspec/ folder yet: run openspec init first", level: "info" });
    openOverlay({ mod: "openspec-board", kind: "dialog", width: 520, height: 260, props: { part: "propose", root: this.root } });
  }

  // ---- propose: an agent writes the proposal in a new tab, so the current agent is left alone
  initPropose(cx) {
    this.root = this.p.root ?? ops.root();
    this.idea = InputState.new({ placeholder: "What should change? e.g. add speaker labels to captions" });
    this.idea.on("change", (_v, cx) => cx.notify());
    this.idea.on("submit", (_v, cx) => this.start(cx));
    this.agentList = [];
    // The agent used last in this space, else Claude.
    const space = spaces().find(s => s.active)?.id;
    const last = (checking() ? [] : liveAgents()).filter(a => a.space === space).sort((a, b) => (b.since ?? 0) - (a.since ?? 0))[0];
    const app = String(last?.app ?? "").toLowerCase();
    this.agent = app.startsWith("claude") ? "claude" : app.startsWith("codex") ? "codex" : app.startsWith("pi") ? "pi" : "claude";
    if (checking()) return;
    cx.spawn(async cx => {
      this.agentList = await ops.agents();
      if (this.agentList.length && !this.agentList.includes(this.agent)) this.agent = this.agentList[0];
      cx.notify();
    });
    cx.timer.after(60, () => this.idea.focus());
  }

  start(cx) {
    const idea = String(this.idea.value() ?? "").trim();
    if (!idea || !this.root) return;
    if (this.agentList.length && !this.agentList.includes(this.agent)) return;
    const words = idea.split(/\s+/).slice(0, 4).join(" ");
    run("tab.new", { name: `proposal: ${words}`, folder: this.root, argv: [this.agent], task: proposalPrompt(idea), focus: false });
    notify({ title: "Writing a proposal in a new tab", level: "info" });
    closeOverlay(this.overlay);
  }

  renderPropose(t) {
    const empty = !String(this.idea.value() ?? "").trim();
    const none = !this.agentList.length;
    const seg = a => h_flex().id(`os-ag-${a}`).flex_none().h(24).px(10).items_center().rounded(6).text_size(12).cursor_pointer()
      .bg(a === this.agent ? t.selection : t.surface).text_color(a === this.agent ? t.foreground : t.muted)
      .border_1().border_color(a === this.agent ? t.accent : t.border)
      .on_click((_e, cx) => { this.agent = a; cx.notify(); }).child(a === "claude" ? "Claude" : a === "codex" ? "Codex" : "Pi");
    return v_flex().id("os-propose").size_full().p(18).gap(10).bg(t.popover).text_size(12.5)
      .on_key_down((e, cx) => { if (e.key === "escape") { cx.stop_propagation(); closeOverlay(this.overlay); } })
      .child(div().text_size(14).font_semibold().text_color(t.foreground).child("New proposal"))
      .child(div().text_color(t.muted).child(`An agent writes the OpenSpec documents (no code) in a new tab in ${base(this.root)}. You stay where you are.`))
      .child(h_flex().h(30).px(8).items_center().rounded(6).border_1().border_color(t.border).bg(t.background).child(Input.new(this.idea).flex_1().h_full().text_size(12.8).text_color(t.foreground)))
      .child(h_flex().gap(6).items_center()
        .child(div().flex_none().text_size(12).text_color(t.dim).mr(4).child("Agent"))
        .children(none ? [div().text_size(12).text_color(t.dim).child("Looking for installed agents…")] : this.agentList.map(seg)))
      .child(div().flex_1())
      .child(h_flex().gap(8).justify_end()
        .child(h_flex().id("os-p-cancel").h(26).px(12).items_center().rounded(6).border_1().border_color(t.border).text_size(12).cursor_pointer()
          .on_click(() => closeOverlay(this.overlay)).child("Cancel"))
        .child(h_flex().id("os-p-start").h(26).px(12).items_center().rounded(6).text_size(12).font_semibold()
          .bg(t.accent).text_color(t.background).when(empty, el => el.opacity(0.4)).cursor_pointer()
          .on_click((_e, cx) => this.start(cx)).child("Start")));
  }

  // ---- confirm
  archiveNow(cx) {
    const p = this.p;
    if (this.busy) return;
    this.busy = true; this.error = null; cx.notify();
    cx.spawn(async cx => {
      const err = await ops.archive(p.root, p.name);
      this.busy = false;
      if (err) { this.error = err; cx.notify(); return; }
      notify({ title: `Archived ${p.name}`, level: "success" });
      setShared(CHANGED, Date.now());
      closeOverlay(this.overlay);
    });
  }

  renderConfirm(t) {
    const p = this.p, open = p.unticked ?? [], extra = open.length > 5 ? open.length - 5 : 0;
    const go = cx => this.archiveNow(cx);
    const btn = (id, label, primary, action) => h_flex().id(id).flex_none().h(26).px(12).items_center().rounded(6).text_size(12)
      .when(primary, el => el.bg(t.ansi2).text_color(t.background).font_semibold())
      .when(!primary, el => el.border_1().border_color(t.border).text_color(t.foreground))
      .when(this.busy, el => el.opacity(0.5))
      .cursor_pointer().on_click((_e, cx) => { cx.stop_propagation(); action(cx); }).child(label);
    return v_flex().id("os-confirm").track_focus(this.handle).size_full().p(18).gap(8).bg(t.popover).text_size(12.5)
      .on_key_down((e, cx) => { if (e.key === "escape") closeOverlay(this.overlay); else if (e.key === "enter") go(cx); else return; cx.stop_propagation(); })
      .child(div().text_size(14).font_semibold().text_color(t.foreground).child(`Archive “${p.title}”?`))
      .child(div().text_color(t.muted).child("Its spec changes go into specs/, and the folder moves to changes/archive/. Git keeps the old version if you change your mind."))
      .when(open.length > 0, el => el.child(v_flex().gap(3).px(10).py(8).rounded(7).border_1().border_color(tint(t.ansi3, "40")).bg(tint(t.ansi3, "14")).text_size(12).text_color(t.ansi3)
        .child(div().child(`${open.length} task${open.length === 1 ? "" : "s"} not ticked:`))
        .children(open.slice(0, 5).map(x => div().truncate().text_color(t.muted).child(`· ${x}`)))
        .when(extra > 0, x => x.child(div().text_color(t.dim).child(`+${extra} more`)))))
      .when(Boolean(this.error), el => el.child(div().text_size(12).text_color(t.blocked).child(this.error)))
      .child(div().flex_1())
      .child(h_flex().gap(8).justify_end()
        .child(btn("os-cancel", "Cancel", false, () => closeOverlay(this.overlay)))
        .child(btn("os-go", this.busy ? "Archiving…" : open.length ? "Archive anyway" : "Archive", true, go)));
  }

  render() {
    const t = theme();
    if (this.part === "status") return this.renderStatus(t);
    if (this.part === "confirm") return this.renderConfirm(t);
    if (this.part === "propose") return this.renderPropose(t);
    if (this.part === "board") return this.renderBoard(t);
    return div();
  }
}

