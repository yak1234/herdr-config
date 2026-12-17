// A list to jump from: a file's functions and classes (Space s in the editor), or the places a
// name is defined when `gd` finds more than one. Opened by file-editor with
// props { title, items: [{ name, kind, path, line, detail }], tab, on }. Typing filters it;
// Up/Down (or Ctrl-N/P, Ctrl-J/K, keys.json "mod:code-symbols > Input") move; Enter goes.
import { View, div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, ScrollHandle } from "gpui-base";
import { props, closeOverlay, setShared, theme, nextCommand, checking } from "herdr";

const ROW = 30, TALL = 16;

// Letters typed, in order, anywhere in the name; names that start with them first.
export function filter(items, q) {
  const s = q.trim().toLowerCase();
  if (!s) return items;
  const hit = n => { let i = 0; for (const c of n.toLowerCase()) if (c === s[i]) i++; return i === s.length; };
  const found = items.filter(x => hit(x.name));
  const starts = x => x.name.toLowerCase().startsWith(s) ? 0 : x.name.toLowerCase().includes(s) ? 1 : 2;
  return found.sort((a, b) => starts(a) - starts(b));
}

export default class CodeSymbols extends View {
  init(_p, cx) {
    const p = props() ?? {};
    this.p = p; this.overlay = p.overlay; this.at = 0;
    this.input = InputState.new({ placeholder: "Filter…" });
    this.input.on("change", (_e, cx) => { this.at = 0; cx.notify(); });
    this.input.on("submit", () => this.pick(this.rows()[this.at]));
    this.scroll = ScrollHandle.new();
    this.handle = cx.focus_handle();
    this.input.focus();
    if (checking()) return;
    cx.timer.after(60, () => this.input.focus());
    cx.spawn(async cx => {
      for (;;) {
        const c = await nextCommand();
        if (c === "up" || c === "down") { this.move(c === "up" ? -1 : 1); cx.notify(); }
      }
    });
  }

  rows() { return filter(this.p.items ?? [], this.input.value()); }

  move(by) {
    const n = this.rows().length;
    if (!n) return;
    this.at = (this.at + by + n) % n;
    this.scroll.scroll_to_item(this.at);
  }

  pick(item) {
    if (!item) return;
    setShared("file-editor.open", { tab: this.p.tab, path: item.path, on: this.p.on ?? null, at: Date.now(), select: { line: item.line, start: 0, end: 0 } });
    closeOverlay(this.overlay);
  }

  render() {
    const t = theme(), rows = this.rows();
    this.at = Math.max(0, Math.min(this.at, rows.length - 1));
    return v_flex().id("code-symbols").track_focus(this.handle).w_full().min_h(0).p(16).gap(10).bg(t.popover).text_size(13)
      .on_key_down((e, cx) => {
        if (e.key === "escape") return void closeOverlay(this.overlay);
        if (e.key === "down") this.move(1);
        else if (e.key === "up") this.move(-1);
        else if (e.key === "enter") this.pick(rows[this.at]);
        else return;
        cx.stop_propagation(); cx.notify();
      })
      .child(h_flex().items_center().gap(8)
        .child(div().flex_none().text_size(15).font_semibold().text_color(t.foreground).child(this.p.title ?? "Symbols"))
        .child(div().flex_1())
        .child(div().flex_none().text_size(11).text_color(t.dim).child(`${rows.length} of ${(this.p.items ?? []).length}`)))
      .child(h_flex().h(34).flex_none().px(10).items_center().rounded(8).border_1().border_color(t.accent).bg(t.background)
        .child(Input.new(this.input).flex_1().h_full().text_size(12.8).text_color(t.foreground)))
      .child(rows.length
        ? v_flex().id("cs-list").flex_none().h(Math.min(rows.length, TALL) * ROW).overflow_y_scrollbar().track_scroll(this.scroll)
          .children(rows.map((r, i) => h_flex().id(`cs-${i}`).h(ROW).flex_none().px(8).gap(10).items_center().rounded(6).cursor_pointer()
            .when(i === this.at, el => el.bg(t.selection))
            .hover(s => s.bg(t.hover))
            .on_click((_e, cx) => { this.pick(r); cx.notify(); })
            .child(div().w(64).flex_none().text_size(11).text_color(t.ansi5).child(r.kind ?? ""))
            .child(div().flex_none().text_color(t.foreground).child(r.name))
            .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(r.detail ?? ""))))
        : div().text_color(t.dim).child("Nothing matches"))
      .child(div().flex_none().text_size(11).text_color(t.dim).child("Type to filter · ↑↓ or Ctrl-N/P · Enter goes · Esc closes"));
  }
}
