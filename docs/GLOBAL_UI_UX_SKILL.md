# Global UI/UX Skill

The user's `evidence-based-ui-ux` 1.0.0 skill was installed on November 7, 2026 for this local account. This is a personal, cross-project installation, not a system-wide installation for all accounts or a cloud sync.

## Location and integrity

- Source: `~/Downloads/SKILL.md` on the original local account.
- Primary copy: `~/.agents/skills/evidence-based-ui-ux/SKILL.md`.
- Claude Code: `~/.claude/skills/evidence-based-ui-ux` is a symlink to the primary directory.
- File size: 89,111 bytes. SHA-256: `c558e8d9168ba9fd6774b50b96b618bf06a0dc9664cc7c3514ee566c7906e112`.
- The primary file is byte-for-byte identical to the source. The `name`, `description`, and `version` metadata parsed successfully. The skill is not in Droid's `disabledSkills` list.

## Installed agents

| Agent         | Path supported by official documentation                           | Verification in this session                                                                                                                             |
| ------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Factory Droid | `~/.agents/skills/` (personal compatibility)                       | The file, metadata, personal instructions, and disabled ledger were checked; discovery and invocation through the skill loader succeeded in this session |
| Codex         | `~/.agents/skills/` (user scope)                                   | The file and global instructions were checked; no new Codex model session was run                                                                        |
| Claude Code   | `~/.claude/skills/`                                                | The symlink resolves to the identical file; the directory validator notes that it skips symlinks, so this is not evidence of runtime invocation          |
| Gemini CLI    | `~/.agents/skills/` (user alias)                                   | `gemini skills list --all` timed out while loading an older extension/MCP; runtime discovery remains unconfirmed                                         |
| OpenCode      | `~/.agents/skills/` and `~/.claude/skills/` (global compatibility) | Official paths are available; QA instructions use the global `~/.claude/CLAUDE.md` fallback; no new model session was run                                |

No extra copies were created under `.codex/skills`, `.gemini/skills`, or `.factory/skills` because documentation supports the shared paths. Other agents that do not support these paths have not been verified.

## Usage instructions

Instructions to load the skill before QA, visual/accessibility audits, or UI changes were added to:

- `~/.agents/AGENTS.md` for Droid and compatible agents.
- `~/.codex/AGENTS.md`.
- `~/.claude/CLAUDE.md` for Claude and the OpenCode fallback.
- `~/.gemini/GEMINI.md`.
- `AGENTS.md` in this project.

The original contents of the three existing global files remain intact as prefixes. Identical backups from before the additions are in `~/.agents/backups/evidence-based-ui-ux-20261107T231245/`. No model configuration, permissions, tokens, or extensions were changed.

Restart other agent sessions so they reload discovery and personal instructions. Droid's catalog reloaded the skill in this session, and invocation of `evidence-based-ui-ux` through the loader succeeded. This does not prove that other agents have run it.

## Verification limits

- Gemini reported older `cavecrew-*` definitions with `tools` as a string rather than an array, and a disconnected `computerUse` MCP connection. These are not errors in the new skill metadata. This work did not change that configuration.
- Gemini rejected an isolation flag for the `skills list` subcommand; no settings were changed.
- The Claude validator run directly on the skill folder expected a plugin manifest and failed. Skills-directory validation succeeded but skipped the symlink. YAML parsing and an independent hash check establish file integrity, not that every agent has run the skill.
- The instructions improve automatic selection; they do not guarantee that every model will always follow them. Explicitly request `evidence-based-ui-ux` for important audits.

## Installation references

- Factory: <https://docs.factory.com/harness/skills.md> and <https://docs.factory.com/harness/agents-md.md>.
- Codex: <https://developers.openai.com/codex/skills>.
- Claude Code: <https://code.claude.com/docs/en/skills>.
- Gemini CLI: <https://geminicli.com/docs/cli/skills/>.
- OpenCode: <https://opencode.ai/docs/skills/> and <https://opencode.ai/docs/rules/>.
