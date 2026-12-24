---
name: design
description: Designs or revises screens, flows and mockups for จดจ่าย as claude.ai design artifacts, grounded in the app's real code and its Design System. Use when the user types /design, asks to design/mock up/redesign a screen or pop-up ("ออกแบบ", "ทำ design", "ม็อคหน้า"), pastes a claude.ai design link to change, or when a ticket is blocked waiting for a PO design.
---
Runs in the main session (needs the claude-artifacts MCP tools). Don't delegate to a subagent: design is a back-and-forth with the user.

## Sources of truth

- **Design System artifact** `83fff014-baff-4d26-9d2f-fe3e822ac50b` (https://claude.ai/artifact/HJPqg7y1hqgiEg5ANPcQW6): colours, type scale, spacing, radii, component looks, Thai voice rules. Read `project/README.md` with `read_file` first, every time; read `project/tokens.json` or a `project/components/<Comp>/README.md` only when you need an exact value or a component spec.
- **The code** beats the Design System when they disagree (tell the user and fix the Design System afterwards). Read only the screen you design: `grep -rn` its Thai title or component name under `src/features/`, then `sed -n` the range. Shared pieces: `src/components/ui/` (Page, Sheet, ConfirmDialog, controls).
- **The ticket**, if there is one: `grep -n '^### JJ-' docs/BACKLOG.md`, then `sed -n` only that ticket.

## New design

1. Ask only what you can't get from the ticket or the code (which states to show, wording the user cares about). One question round at most.
2. Call `guide` with intent `design`, then `create_from_type` with the slug it gives and a short Thai or English title (e.g. "JJ-97 card delete pop-up"). Follow the instructions that come back.
3. Build it to the Design System: phone width (~390px), IBM Plex Sans Thai, the tokens' exact values, existing containers (Page, Sheet, ConfirmDialog, bottom nav) before new ones. Show every state the ticket needs (empty, normal, error, confirm) side by side.
4. All UI text in Thai, short. Data is made up but realistic in kind (baht amounts, Thai bank and card names); never real names, card numbers or anything from the user's statements or slips.
5. Hand over: the link plus one Thai line on what is shown and any choice you made that the user should check.

## Change an existing design

The user pastes a claude.ai link or names a design. `get_artifact` / `list_files` to see what it is, read only the file(s) you change, edit with `edit_version` (or `publish_files` for a typed artifact), keeping hand edits the user made. Hand over as above.

## After the design is agreed

- Designs are artifacts, not repo files: no worktree, branch or PR for design work alone.
- Append to the team board (format in CLAUDE.md): task, the design link, `Files: none (claude.ai design)`. If a ticket was waiting on the design, add `Next: ba finalizes JJ-xx with the design link`. Don't implement code in the same session.
- If the agreed design adds or changes a token or a shared component, update the Design System artifact too (revise its files as its type's instructions say: read first, change only what changed, `design-system.json` last).

## Keeping the Design System current

When a merged change alters `src/index.css`, `src/lib/categories.ts` or `src/components/ui/`, the Design System is stale. On the user's request, re-sync it from code: read its `project/tokens.json` `meta` and the changed source files, update only the changed tokens or component cards, set `meta.ref` and `lastChange`.
