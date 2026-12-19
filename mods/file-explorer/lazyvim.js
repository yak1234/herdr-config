// LazyVim as the editor (copied into editor-left, tabs-names and file-explorer; keep the
// copies the same). Each tab's LazyVim listens on its own socket, so the Files panel can open
// files in it with `nvim --server <socket> --remote <file>`.
export const isNvim = p => /^n?vim$|neovim/i.test(p.program?.key ?? "") || /neovim/i.test(p.program?.name ?? "");
export const lazyvimSocket = tab => `/tmp/herdr-nvim-${tab}.sock`;
export const lazyvimArgv = (folder, tab, file = null) => ["sh", "-c",
  'cd "$1" 2>/dev/null; rm -f "$2"; exec env NVIM_APPNAME=nvim-lazyvim nvim --listen "$2" ${3:+"$3"}', "sh", folder, lazyvimSocket(tab), ...(file ? [file] : [])];
