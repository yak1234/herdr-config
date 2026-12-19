-- Send what you're looking at to the agent beside this LazyVim in Herdr (Codex, Claude Code, Pi…).
-- Codex has no Neovim integration, so this does it by hand: it puts a reference on the clipboard
-- (`@path:L10-L20` plus the selected code), focuses the agent's pane in the same Herdr tab, pastes
-- it into the agent's input WITHOUT pressing Enter, and puts your clipboard back.
--
--   <leader>ax  (visual)  send the selection
--   <leader>ax  (normal)  send a reference to the current line
--   <leader>aX            send a reference to the whole file
--
-- Needs Herdr's `hc` and `herdr-app` (found on PATH or in ~/.local/bin). Outside Herdr it says so.

local AGENTS = { codex = true, ["claude-code"] = true, claude = true, pi = true, opencode = true, gemini = true }

local function tool(name)
  local p = vim.fn.exepath(name)
  if p ~= "" then return p end
  p = vim.fn.expand("~/.local/bin/" .. name)
  return vim.fn.executable(p) == 1 and p or nil
end

local function json(cmd)
  local out = vim.fn.system(cmd)
  if vim.v.shell_error ~= 0 then return nil end
  local ok, v = pcall(vim.json.decode, out)
  return ok and v or nil
end

-- The agent terminal in the same Herdr tab as this Neovim, as { address, name }.
local function agent_here()
  local hc = tool("hc")
  local me = vim.env.HC_TERMINAL_ID
  if not hc or not me or me == "" then return nil, "Not running inside Herdr" end
  local mine = json({ hc, "get", me, "--json" })
  local tab = mine and mine.labels and mine.labels["herdr.tab"]
  if not tab then return nil, "Couldn't tell which Herdr tab this is" end
  local list = json({ hc, "ls", "--json" })
  for _, t in ipairs((list and list.terminals) or {}) do
    if t.address ~= mine.address and AGENTS[t.agent or ""] then
      local info = json({ hc, "get", t.address, "--json" })
      if info and info.labels and info.labels["herdr.tab"] == tab then return { address = t.address, name = t.agent } end
    end
  end
  return nil, "No agent in this Herdr tab (start Codex or Claude beside LazyVim)"
end

local function send(text)
  local agent, why = agent_here()
  if not agent then return vim.notify(why, vim.log.levels.WARN, { title = "Send to agent" }) end
  local herdr = tool("herdr-app")
  if not herdr then return vim.notify("herdr-app not found", vim.log.levels.WARN, { title = "Send to agent" }) end
  local saved = vim.fn.system({ "pbpaste" })
  vim.fn.system({ "pbcopy" }, text)
  vim.fn.system({ herdr, "do", "pane.focus", vim.json.encode({ terminal = agent.address }) })
  vim.fn.system({ herdr, "do", "terminal.paste" })
  -- Give the paste a moment to land before the clipboard goes back to what it was.
  vim.defer_fn(function() vim.fn.system({ "pbcopy" }, saved) end, 800)
  vim.notify("Sent to " .. agent.name .. " (not submitted: press Enter there)", vim.log.levels.INFO, { title = "Send to agent" })
end

local function relpath()
  local file = vim.api.nvim_buf_get_name(0)
  if file == "" then return nil end
  return vim.fn.fnamemodify(file, ":.")
end

local function send_selection()
  local path = relpath()
  if not path then return vim.notify("This buffer has no file", vim.log.levels.WARN, { title = "Send to agent" }) end
  local s, e = vim.fn.line("v"), vim.fn.line(".")
  if s > e then s, e = e, s end
  local lines = vim.api.nvim_buf_get_lines(0, s - 1, e, false)
  vim.api.nvim_feedkeys(vim.api.nvim_replace_termcodes("<Esc>", true, false, true), "n", false)
  local ref = s == e and string.format("@%s:L%d", path, s) or string.format("@%s:L%d-L%d", path, s, e)
  send(ref .. "\n```" .. (vim.bo.filetype or "") .. "\n" .. table.concat(lines, "\n") .. "\n```\n")
end

local function send_line()
  local path = relpath()
  if not path then return vim.notify("This buffer has no file", vim.log.levels.WARN, { title = "Send to agent" }) end
  send(string.format("@%s:L%d ", path, vim.fn.line(".")))
end

local function send_file()
  local path = relpath()
  if not path then return vim.notify("This buffer has no file", vim.log.levels.WARN, { title = "Send to agent" }) end
  send("@" .. path .. " ")
end

return {
  {
    "LazyVim/LazyVim",
    keys = {
      { "<leader>ax", send_selection, mode = "x", desc = "Agent (Herdr): Send Selection" },
      { "<leader>ax", send_line, mode = "n", desc = "Agent (Herdr): Send Line" },
      { "<leader>aX", send_file, mode = "n", desc = "Agent (Herdr): Send File" },
    },
  },
}
