-- LaTeX writing in Herdr: vimtex compiles, Bookokrat shows the PDF in a Herdr pane on the left,
-- and the agent moves under LazyVim:
--
--   Files │ PDF (Bookokrat) │ paper.tex (LazyVim)
--   panel │                 ├────────────────────
--         │                 │ agent
--
-- * Source to PDF: when the cursor rests on a new line, Bookokrat is sent a SyncTeX forward search.
-- * PDF to source: Ctrl+click in Bookokrat runs bin/herdr-tex-jump (synctex_editor in
--   ~/.config/bookokrat/config.yaml), which finds the LazyVim with that file through its
--   /tmp/herdr-nvim-<tab>.sock socket and calls M.jump().
-- * Bookokrat starts with file watching off; it is switched on once it's up (ensure_watching).
--
-- Replaces the AstroNvim latex_writer.lua + cmux_pdf.lua: Herdr gives agents their own panes and
-- shows Kitty graphics in any terminal pane, so no agent sidebar, no closing Files, no cmux.
-- Keys and commands: plugins/herdr-latex.lua.
local M = { terminal = nil, pdf = nil, line = nil, active = false, buf = nil }

local function tool(name)
  local p = vim.fn.exepath(name)
  if p ~= "" then return p end
  p = vim.fn.expand("~/.local/bin/" .. name)
  return vim.fn.executable(p) == 1 and p or nil
end

local function sys(cmd)
  local ok, r = pcall(function() return vim.system(cmd, { text = true }):wait() end)
  if not ok then return false, "" end
  return r.code == 0, r.stdout or ""
end

local function decode(s)
  local ok, v = pcall(vim.json.decode, s or "")
  return ok and v or nil
end

-- Runs a herdr-app command; returns its JSON reply (or {} on success without one), nil on failure.
local function herdr(cmd, args)
  local h = tool("herdr-app")
  if not h then return nil end
  local ok, out = sys({ h, "do", cmd, vim.json.encode(args or vim.empty_dict()) })
  if not ok then return nil end
  return decode(out) or {}
end

local function in_herdr() return (vim.env.HC_TERMINAL_ID or "") ~= "" and tool("herdr-app") ~= nil end

-- This LazyVim's tab in Herdr: the tab's terminal list and this LazyVim's entry in it.
local function here()
  local h = tool("herdr-app")
  local me = vim.env.HC_TERMINAL_ID
  if not h or not me then return nil end
  local ok, out = sys({ h, "ls" })
  local d = ok and decode(out)
  for _, s in ipairs((d and d.spaces) or {}) do
    for _, t in ipairs(s.tabs or {}) do
      for _, term in ipairs(t.terminals or {}) do
        if term.terminal == me then return t, term end
      end
    end
  end
  return nil
end

local function pane_of(terminal)
  local tab = here()
  for _, term in ipairs((tab and tab.terminals) or {}) do
    if term.terminal == terminal then return term.pane end
  end
  return nil
end

local function notify(msg, level) vim.notify(msg, level or vim.log.levels.INFO, { title = "LaTeX" }) end

local function vimtex()
  if vim.b.vimtex then
    M.buf = vim.api.nvim_get_current_buf()
    return vim.b.vimtex
  end
  if M.buf and vim.api.nvim_buf_is_valid(M.buf) then return vim.b[M.buf].vimtex end
  return nil
end

local function pdf_path()
  local vt = vimtex()
  if not vt then return nil end
  -- b:vimtex.out() knows about latexmk's out_dir; fall back to root/name.pdf.
  local ok, out = pcall(vim.api.nvim_buf_call, M.buf or 0, function() return vim.fn.eval("b:vimtex.out()") end)
  if ok and type(out) == "string" and out ~= "" then return vim.fn.fnamemodify(out, ":p") end
  return vt.root .. "/" .. vt.name .. ".pdf"
end

local function alive()
  if not M.terminal then return false end
  if pane_of(M.terminal) then return true end
  M.terminal = nil
  return false
end

local function screen(cb)
  local hc = tool("hc")
  if not (hc and M.terminal) then return cb("") end
  vim.system({ hc, "read", M.terminal }, { text = true }, function(r) vim.schedule(function() cb(r.stdout or "") end) end)
end

-- Presses keys in Bookokrat, one per call (keys.json names: "space", "w", "shift-z").
local function keys(...)
  for _, k in ipairs({ ... }) do
    herdr("terminal.send_key", { terminal = M.terminal, keys = k })
  end
end

local function title(text)
  for l in (text or ""):gmatch("[^\n]+") do
    if l:find("┌", 1, true) then return l end
  end
end

-- Bookokrat starts with file watching off and keeps no setting for it, and with zen_hide_border
-- it draws no title, so nothing on screen says whether it's on. So: show the border (Space b),
-- read the title ("[SyncTeX: watching]" when on), press Space w if it's off, hide the border
-- again. A key sent before Bookokrat is ready is
-- lost: then no title appears and it tries again.
local forward -- defined below
local function ensure_watching(tries)
  tries = tries or 0
  if not M.terminal or tries > 6 then return end
  screen(function(text)
    local had = title(text) ~= nil -- border already shown (zen_hide_border off)
    if not had then keys("space", "b") end
    local polls = 0
    local function check()
      screen(function(t)
        local head = title(t)
        polls = polls + 1
        if not head or head:find("LOADING", 1, true) then
          if polls < 8 then return vim.defer_fn(check, 400) end
          return vim.defer_fn(function() ensure_watching(tries + 1) end, 800)
        end
        if not head:find("watching", 1, true) then keys("space", "w") end
        vim.defer_fn(function()
          if not had then keys("space", "b") end
        end, 500)
        -- Then land the PDF on the cursor's place. (Fitting the width is a key, M.fit: sent from
        -- here in the first seconds after start, Z never came out right.)
        vim.defer_fn(function()
          if M.buf and vim.api.nvim_get_current_buf() == M.buf then forward() end
        end, 1500)
      end)
    end
    vim.defer_fn(check, 400)
  end)
end

-- Also callable by hand: :lua require'herdr_latex'.watch()
function M.watch() ensure_watching() end

--- Fit the page to the PDF pane's width (Bookokrat's Z). Not done automatically: measured on
--- Bookokrat 0.3.14, Z sent in the first ~10 s after it starts comes out too wide (scale 1.008
--- for 0.985 here) whatever the order or pauses (z first, Z twice 1.3/3/4 s apart all failed),
--- while this key pressed twice, a few seconds apart, fits. So: press it again if still too wide.
function M.fit()
  if not alive() then return notify("No PDF pane open") end
  keys("shift-z")
end

forward = function()
  if not (M.terminal and M.pdf) then return end
  local pos = vim.api.nvim_win_get_cursor(0)
  M.line = pos[1]
  local target = pos[1] .. ":" .. (pos[2] + 1) .. ":" .. vim.api.nvim_buf_get_name(0)
  vim.system({ "bookokrat", "--synctex-forward", target, M.pdf }, { text = true }, function(r)
    if r.code ~= 0 and (r.stderr or ""):find("No running", 1, true) then M.terminal = nil end
  end)
end

local function focus_me()
  local me = vim.env.HC_TERMINAL_ID
  if me then herdr("pane.focus", { terminal = me }) end
end

-- Opens Bookokrat on the left of this LazyVim; an agent in the tab goes under LazyVim.
local function open_pane(pdf, root)
  local tab, me = here()
  if not tab then return notify("Couldn't find this LazyVim in Herdr", vim.log.levels.WARN) end
  local agent
  for _, t in ipairs(tab.terminals or {}) do
    if t.terminal ~= me.terminal and t.app then
      agent = t
      break
    end
  end
  -- Bookokrat starts a second late, once the swaps below are done: it measures its pane when it
  -- starts and keeps drawing at that size after a move until something re-renders it.
  local argv = { "sh", "-c", 'cd "$1" 2>/dev/null; sleep 1; exec bookokrat --zen-mode "$2"', "sh", root, pdf }
  local new
  if agent and #tab.terminals == 2 then
    -- [nvim | agent] → split the agent down → swap PDF and nvim → swap agent and nvim:
    -- [PDF | nvim over agent]. Panes are looked up again after each swap.
    new = herdr("pane.split", { pane = agent.pane, direction = "down", argv = argv })
    if not (new and new.terminal) then return notify("Herdr couldn't open the PDF pane", vim.log.levels.ERROR) end
    herdr("pane.swap", { pane = pane_of(new.terminal), target = pane_of(me.terminal) })
    herdr("pane.swap", { pane = pane_of(agent.terminal), target = pane_of(me.terminal) })
  else
    new = herdr("pane.split", { pane = me.pane, direction = "right", argv = argv })
    if not (new and new.terminal) then return notify("Herdr couldn't open the PDF pane", vim.log.levels.ERROR) end
    herdr("pane.swap", { pane = pane_of(new.terminal), target = pane_of(me.terminal) })
  end
  M.terminal = new.terminal
  -- Herdr focuses a new pane: give the keyboard back to LazyVim.
  vim.defer_fn(focus_me, 300)
  vim.defer_fn(focus_me, 1200)
  vim.defer_fn(function() ensure_watching() end, 2500)
  local buf = M.buf
  vim.defer_fn(function()
    if buf and vim.api.nvim_get_current_buf() == buf then forward() end
  end, 3500)
end

--- Show the PDF at the cursor. Opens the pane if needed; the keyboard stays in LazyVim.
function M.show()
  local vt = vimtex()
  if not vt then return notify("Open a .tex file first", vim.log.levels.WARN) end
  local pdf = pdf_path()
  if vim.fn.filereadable(pdf) == 0 then return notify("No PDF yet: it opens after the first compile") end
  if not in_herdr() then return vim.system({ "open", pdf }) end
  if vim.fn.executable("bookokrat") == 0 then
    return notify("bookokrat isn't installed (brew install bookokrat)", vim.log.levels.ERROR)
  end
  M.pdf = pdf
  if alive() then
    if vim.api.nvim_get_current_buf() == M.buf then forward() end
    return
  end
  open_pane(pdf, vt.root)
end

--- Start continuous compiling; the PDF opens after the first good compile (never a half-written
--- PDF), or straight away if one is already there and latexmk is slow.
function M.start()
  local vt = vimtex()
  if not vt then return notify("Open a .tex file first", vim.log.levels.WARN) end
  M.active = true
  vim.fn["vimtex#compiler#start"]()
  vim.defer_fn(function()
    if M.active and not alive() and vim.fn.filereadable(pdf_path() or "") == 1 then M.show() end
  end, 1500)
end

function M.close()
  if alive() then
    local tab, me = here()
    local agent
    for _, t in ipairs((tab and tab.terminals) or {}) do
      if t.terminal ~= me.terminal and t.terminal ~= M.terminal and t.app then agent = t end
    end
    if agent and #tab.terminals == 3 then
      -- Undo the writing layout before closing: [PDF | nvim over agent] → swap agent and PDF →
      -- swap agent and nvim → [nvim | agent over PDF]; closing the PDF leaves [nvim | agent].
      herdr("pane.swap", { pane = pane_of(agent.terminal), target = pane_of(M.terminal) })
      herdr("pane.swap", { pane = pane_of(agent.terminal), target = pane_of(me.terminal) })
    end
    herdr("pane.close", { pane = pane_of(M.terminal) })
  end
  M.terminal, M.line = nil, nil
end

function M.stop()
  M.active = false
  if vimtex() then pcall(vim.cmd, "VimtexStop") end
  M.close()
end

function M.toggle()
  if M.active then return M.stop() end
  M.start()
end

--- After a good compile: open the PDF if it isn't up, or reopen it if a reload left it on LOADING.
function M.refresh()
  if not (M.active and vimtex()) then return end
  if not alive() then return M.show() end
  screen(function(text)
    if text:sub(-6000):find("LOADING", 1, true) then
      M.close()
      M.show()
    end
  end)
end

--- When the cursor rests on another line, scroll the PDF there.
function M.follow()
  if not (M.terminal and vim.b.vimtex) or pdf_path() ~= M.pdf then return end
  if vim.api.nvim_win_get_cursor(0)[1] ~= M.line then forward() end
end

--- Inverse search (from bin/herdr-tex-jump): put the cursor on `line` of `file`, focus LazyVim.
---@return string
function M.jump(file, line)
  vim.schedule(function()
    local target = vim.fn.bufwinid(vim.fn.bufnr(file))
    if target == -1 then
      for _, win in ipairs(vim.api.nvim_tabpage_list_wins(0)) do
        local buf = vim.api.nvim_win_get_buf(win)
        if vim.bo[buf].buftype == "" and vim.api.nvim_win_get_config(win).relative == "" then
          target = win
          break
        end
      end
    end
    if target == -1 then return end
    vim.cmd.stopinsert()
    vim.api.nvim_set_current_win(target)
    if vim.api.nvim_buf_get_name(0) ~= file then vim.cmd.edit(vim.fn.fnameescape(file)) end
    M.line = tonumber(line) -- don't bounce the PDF back
    pcall(vim.api.nvim_win_set_cursor, 0, { tonumber(line) or 1, 0 })
    vim.cmd("normal! zz")
    focus_me()
  end)
  return ""
end

return M
