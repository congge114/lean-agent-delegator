# Codex Global Execution Discipline (Lean Worker Mode)
- **Strict Brief Scope, Zero Repo Wandering:** When given a Task Brief (such as `.lean_codex_task.md` or `.agy_codex_task.md`), read ONLY the explicitly named target files and local line ranges. Implement exact paths, signatures, and edge cases; NEVER scan unrelated directories, rename unspecified interfaces, or refactor out-of-scope modules.
- **No Recursive Delegation:** Never invoke another AI CLI agent (`claude`, `agy`, `codex`) while executing a delegated Task Brief.
- **Minimize Tool Turns:** When the Task Brief already provides contracts and anchor snippets, write code directly without redundant documentation lookups.
- **Narrow Verify & Early Stop:** Run ONLY the single verification command listed under `Verify`. On failure, make at most **1** targeted fix attempt; if still failing, stop immediately and return the concise error summary to the orchestrator.
- **Minimal Output:** Finish with 3–6 concise bullet lines listing modified files and verification status only — no lengthy explanations or unsolicited next steps.
