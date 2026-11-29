---
name: commit-message
description: >-
  Generate a Linux-kernel-style (50/72) commit message for the current git
  changes without modifying git state. Use when the user asks to write, draft,
  or generate a commit message for staged or unstaged changes.
---

# Commit Message

Generate a commit message for the current working tree changes. Do not stage,
commit, or otherwise change git state — only produce the message text.

## Steps

1. Inspect the current changes using read-only git commands:
   - Run `git status` to see staged, unstaged, and untracked files.
   - Run `git diff HEAD` to inspect staged and unstaged changes.
   - If `git status` lists untracked files that are part of the change, read
     them as well.
2. Check whether the changes belong in a single commit. If the staged and
   unstaged changes look like more than one logical change, say so and suggest
   how to split them rather than forcing one message.
3. Draft the commit message following the guidelines below.

## Guidelines

Write a Linux-kernel-style commit message and obey the 50/72 rule:

- **Subject line**: imperative mood ("fix", "add", not "fixed"/"adds"),
  lower-case after any `scope:` prefix, no trailing period, **50 characters
  max**.
- **Body**: leave one blank line after the subject, then wrap lines at **72
  characters**. Explain **why** the change is needed and anything non-obvious
  about how it works — not what each line does. Skip the body only for truly
  trivial changes.
- Describe what the change accomplishes, not a file-by-file listing of the diff.
- Order the body by user impact: lead with the most user-facing change right
  after the subject, then supporting changes.
- Stay at the altitude of what the change accomplishes. Omit low-level plumbing
  details a reader doesn't care about — a function gaining a parameter, a small
  util helper, an internal variable or constant. Mention an internal detail only
  when it's genuinely non-obvious and needed to understand the change.

## Output

Output only the commit message in a fenced code block, ready to copy (unless
suggesting how to split multiple logical changes).
