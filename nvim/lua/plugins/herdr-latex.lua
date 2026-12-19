-- LaTeX writing in Herdr (logic in lua/herdr_latex.lua). vimtex and texlab come from LazyVim's
-- lang.tex extra; vimtex's own viewer is off because the PDF shows in a Herdr pane.
--
--   <leader>vw  writing mode on/off: compile continuously, PDF left, agent under LazyVim
--   <leader>vp  show the PDF at the cursor        <leader>vx  close the PDF pane
--   <leader>vf  fit the PDF to its width (press again if it's still too wide)
--   <leader>ve  compile errors                    :LatexWriter / :LatexWriterOff
local function call(name)
  return function() require("herdr_latex")[name]() end
end

return {
  {
    "lervag/vimtex",
    init = function()
      vim.g.vimtex_view_enabled = 0
      vim.g.vimtex_quickfix_open_on_warning = 0
    end,
  },
  {
    "LazyVim/LazyVim",
    keys = {
      { "<leader>v", "", desc = "+latex" },
      { "<leader>vw", call("toggle"), desc = "LaTeX: Writing Mode (PDF + Compile)" },
      { "<leader>vp", call("show"), desc = "LaTeX: Show PDF at Cursor" },
      { "<leader>vx", call("close"), desc = "LaTeX: Close PDF" },
      { "<leader>vf", call("fit"), desc = "LaTeX: Fit PDF to Width (again if still wide)" },
      { "<leader>ve", "<cmd>VimtexErrors<cr>", desc = "LaTeX: Compile Errors" },
    },
    init = function()
      vim.api.nvim_create_user_command("LatexWriter", call("start"), { desc = "LaTeX: compile, PDF left, agent under" })
      vim.api.nvim_create_user_command("LatexWriterOff", call("stop"), { desc = "LaTeX: stop compiling, close the PDF" })
      local g = vim.api.nvim_create_augroup("herdr_latex", { clear = true })
      vim.api.nvim_create_autocmd("User", { group = g, pattern = "VimtexEventCompileSuccess", callback = call("refresh") })
      vim.api.nvim_create_autocmd("CursorHold", { group = g, pattern = "*.tex", callback = call("follow") })
    end,
  },
}
