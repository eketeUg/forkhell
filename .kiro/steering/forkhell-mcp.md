---
inclusion: always
---

# Using the ForkHell MCP server

ForkHell's own MCP server (`.kiro/settings/mcp.json`) is available in this workspace. Use it on this repo and on any repo you are asked to work in.

- **Before working in an unfamiliar repo**, call `explain_repo` (pass `dir` for a local clone, or `repo` as `owner/repo`). Read its reading order before opening files at random.
- **To pick what to fix**, call `list_haunted_issues`. A higher haunt score means older, quieter and more painful.
- **Before fixing an issue**, call `issue_context`. Start from its top files and read the earlier pull requests it lists, so you don't repeat a failed attempt.
- **For a non-trivial fix**, call `write_kiro_spec` and work from the spec it writes in `.kiro/specs/`. Confirm or rewrite every line marked `REFINE` before you implement.
- ForkHell is read-only on GitHub. Never claim it commented on, labelled or closed an issue.
