import assert from "node:assert/strict";
import { test } from "node:test";
import { keyName, leaderAction, exCommand } from "./vimkeys.js";

const ev = (key, extra = {}) => ({ key, key_char: extra.char ?? (key.length === 1 ? key : null), keystroke: extra.stroke ?? key, modifiers: extra.mods ?? {} });

test("keyName turns key presses into Vim keys", () => {
  assert.equal(keyName(ev("j")), "j");
  assert.equal(keyName(ev("4", { char: "$", mods: { shift: true }, stroke: "shift-4" })), "$");
  assert.equal(keyName(ev("escape")), "esc");
  assert.equal(keyName(ev("[", { mods: { control: true }, stroke: "ctrl-[" })), "esc");
  assert.equal(keyName(ev("space", { char: " " })), " ");
  assert.equal(keyName(ev("d", { mods: { control: true }, stroke: "ctrl-d" })), "C-d");
  assert.equal(keyName(ev("enter")), "enter");
});

test("keyName leaves Cmd and Alt shortcuts to Herdr", () => {
  assert.equal(keyName(ev("s", { mods: { platform: true }, stroke: "cmd-s" })), null);
  assert.equal(keyName(ev("up", { mods: { alt: true }, stroke: "alt-up" })), null);
  assert.equal(keyName(ev("f3")), null);
});

test("leaderAction maps Space menus to Herdr tools", () => {
  assert.deepEqual(leaderAction("f"), { run: "mod.open", args: { name: "go-to-file" } });
  assert.deepEqual(leaderAction("w"), { command: "search-project" });
  assert.deepEqual(leaderAction("/"), { command: "search-project" });
  assert.deepEqual(leaderAction("e"), { panel: "files" });
  assert.deepEqual(leaderAction("g"), { panel: "changes" });
  assert.deepEqual(leaderAction("s"), { symbols: true });
  assert.equal(leaderAction("z"), null);
});

test("exCommand understands the usual : commands", () => {
  assert.deepEqual(exCommand("w"), { save: true });
  assert.deepEqual(exCommand("wq"), { save: true, close: true });
  assert.deepEqual(exCommand("x"), { save: true, close: true });
  assert.deepEqual(exCommand("q"), { close: true });
  assert.deepEqual(exCommand("q!"), { close: true });
  assert.deepEqual(exCommand("bn"), { tab: 1 });
  assert.deepEqual(exCommand("bp"), { tab: -1 });
  assert.deepEqual(exCommand("set wrap"), { wrap: true });
  assert.deepEqual(exCommand("set nowrap"), { wrap: false });
  assert.deepEqual(exCommand("noh"), { noh: true });
  assert.deepEqual(exCommand("frobnicate"), { error: "Not a command: frobnicate" });
});
