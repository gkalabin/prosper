---
trigger: model_decision
description: When working on client-side features
---

## Frontend Architecture

### Core Framework

- **Next.js:** Use App Router conventions (`frontend/app`).
- **State:** Use standard React hooks for local state.
- **Components:** Located in `frontend/components`. Keep them small and focused.

### Styling Guidelines

- **Framework:** Tailwind CSS.
- **Class Management:** Use `cn` (`@/lib/utils`, backed by `tailwind-merge`) for
  conditional classes.
- **Libraries:** Radix UI and Headless UI for accessible, unstyled primitives.
- **Design Language:** Follow existing Tailwind patterns; ensure UX consistency.

### Best Practices

- **Server vs Client:** Prefer Server Components where possible. Use Client
  Components only for interactivity.
- **Accessibility:** Ensure all interactive elements remain accessible via
  keyboard and screen readers (leveraging Radix/Headless). ARIA attributes
  should follow their intended purpose, not mask actual values, and genuinely
  add value to make the system more accessible.
