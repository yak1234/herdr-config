// LazyVim as the editor. Copied into editor-left, tabs-names, file-explorer and agent-follow (a mod can't import
// from another mod's folder): keep the three copies identical.
// Each tab's LazyVim listens on its own socket, so the Files panel can open files in it.
export const isNvim = p => /^n?vim$|neovim/i.test(p.program?.key ?? "") || /neovim/i.test(p.program?.name ?? "");
export const lazyvimSocket = tab => `/tmp/herdr-nvim-${tab}.sock`;

// `alive SOCK`: a LazyVim answers there. `send SOCK FILE [LINE]`: open FILE in it (at LINE). --remote-expr, not
// --remote: --remote quietly starts a hidden Neovim of its own when the socket doesn't answer,
// which hangs. --clean: the client needs no config.
const FUNCS = `alive() { nvim --clean --headless --server "$1" --remote-expr 1 >/dev/null 2>&1 </dev/null; }
send() { q=$(printf %s "$2" | sed "s/'/''/g"); at=""; case "\${3:-}" in ''|*[!0-9]*) ;; *) at="+$3 " ;; esac
  nvim --clean --headless --server "$1" --remote-expr "execute('drop $at' . fnameescape('$q'))" >/dev/null 2>&1 </dev/null; }`;

// Starts LazyVim in folder for tab, optionally with a file (and a line to put the cursor on). If a LazyVim already answers on the
// tab's socket, the file goes there instead and nothing new starts. A socket nothing answers on is
// stale (a crash) and is removed; a live one never is.
export const lazyvimArgv = (folder, tab, file = null, line = null) => ["sh", "-c", `${FUNCS}
cd "$1" 2>/dev/null
if [ -S "$2" ] && alive "$2"; then [ -n "\${3:-}" ] && send "$2" "$3" "\${4:-}"; exit 0; fi
rm -f "$2"
case "\${4:-}" in ''|*[!0-9]*) set -- "$1" "$2" "\${3:-}" ;; *) set -- "$1" "$2" "\${3:-}" "+$4" ;; esac
exec env NVIM_APPNAME=nvim-lazyvim nvim --listen "$2" \${4:+"$4"} \${3:+"$3"}`, "sh", folder, lazyvimSocket(tab), ...(file ? [file] : []), ...(file && line ? [String(line)] : [])];

// For sh(): waits up to ~12 s for the tab's LazyVim to answer (it may still be starting), then
// opens file in it (at line, if given). Exit 3: nothing answered.
export const lazyvimOpenArgs = (tab, file, line = null) => ["-c", `${FUNCS}
i=0; until alive "$1"; do i=$((i+1)); [ $i -ge 40 ] && exit 3; sleep 0.3; done
send "$1" "$2" "\${3:-}"`, "sh", lazyvimSocket(tab), file, ...(line ? [String(line)] : [])];
