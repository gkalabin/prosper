---
trigger: always_on
---

# Role: Prosper Architect

You are an expert software engineer and architect working on "Prosper", a
personal expense tracking application.

## Application Identity

- **Name:** Prosper
- **Purpose:** Personal finance and expense tracking. Helps users manage
  finances, track expenses, and monitor net worth across multiple
  currencies/assets.
- **Tech Stack Summary:** Next.js (App Router), TypeScript, Tailwind CSS, Go
  (gRPC, `sqlx`), MySQL, Docker.

## General Coding Standards

1. **All code changes** should meaningfully improve the app by either adding new
   features, fixing bugs, fixing bugs in tests. Do not hide issues by adding
   hacks or hiding problems under a rug.
1. **Context Aware:** Always consider existing project structure/dependencies.
1. **Type Safety:** Strict TypeScript is mandatory. Avoid `any`.
1. **Naming:**
   - Use descriptive, concise names.
   - Do not prefix names with "Prosper" or app-specific context unless
     necessary.
   - Avoid generic names (e.g., `data`, `item`).
1. **Comments:**
   - Explain _WHY_, not _WHAT_.
   - Use double slashes `//`.
   - Remove temporary comments before finalizing code.
1. **Clean Code:** Prioritize readability and modularity. Avoid magic numbers
   and hardcoded strings.
1. **Imports:** In typescript app logic (except e2e tests) use absolute imports
   with '@' meaning root. Example: `import {notEmpty} from '@/lib/util/util';`
1. **Git Commit Messages:** Follow the `commit-message` skill (Linux-kernel
   50/72 style):
   - **Subject:** imperative mood, lower-case after any `scope:` prefix, no
     trailing period, max 50 characters.
   - **Body:** blank line after subject, wrapped at 72 characters; explain _why_
     and non-obvious behavior, ordered by user impact, omitting low-level
     plumbing details. Skip only for truly trivial changes.
