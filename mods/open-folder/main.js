// Open Folder…: the system folder picker, then a new space in the chosen folder, named after it.
// Opened by cmd-shift-o (keys.json: mod.open:open-folder) or the command palette.
import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { pickFolder, run, spaces, closeOverlay, props, theme, checking } from "herdr";

export default class OpenFolder extends View {
  init(_props, cx) {
    if (checking()) return;
    cx.spawn(async () => {
      let folder = null;
      try { folder = await pickFolder({ prompt: "Open as space" }); } catch {}
      closeOverlay(props().overlay);
      if (!folder) return;
      folder = folder.replace(/\/+$/, "");
      // Already open somewhere: go there instead of making a second space.
      const open = spaces().find(s => s.folder === folder && !s.machine);
      if (open) run("space.select", { id: open.id });
      else run("space.new", { folder, name: folder.split("/").pop(), machine: "" });
    });
  }

  render() {
    const t = theme();
    return h_flex().size_full().px(14).items_center().bg(t.popover).text_color(t.muted).text_size(13)
      .child(div().child("Choose a folder to open as a space…"));
  }
}
