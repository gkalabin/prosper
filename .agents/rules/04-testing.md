---
trigger: model_decision
description: When working on tests
---

## Testing Standards

### Unit Testing

- **Frontend:** Jest (`cd frontend && npm test`).
- **Backend:** Go `testing` (`cd backend && go test ./...`).
- **Scope:** Critical business logic and utilities.
- **Mocks:** Mock external API calls (e.g., Open Banking, Exchange Rates).

### End-to-End (E2E) Testing

- **Framework:** Playwright.
- **Location:** `e2e/` directory at project root (`e2e/specs/` grouped by
  feature).
- **Selectors:**
  - **Do NOT** use test IDs unless absolutely necessary.
  - **Prefer** semantic locators (e.g., `getByRole`, `getByText`, `getByLabel`).
  - **Accessibility:** Verify that ARIA attributes are used correctly and are
    not masking actual values or misrepresenting the state of elements.
- **Test data:** prefer realistic values in tests. For example, "HSBC" instead
  of "Test Bank". Use a few different values across the tests, do not use the
  same value in every single test.
- Tests should be hermetic, there should be no external API calls to fetch data
  like exchange rate or stock market data.
- Start the e2e database with `npm --prefix e2e run db:up` and run tests with
  `cd e2e && npx playwright test`.
- When debugging e2e tests, use `localhost:3003` to access the app.

#### E2E testing strategy

Each test validates a specific feature of the app, not the whole app feature
surface. Specifically

- **Transaction form:** creates/update transaction and verify
  - Transaction values on the transaction list page.
  - Total value of the corresponding bank account on the overview page.
  - Total amount of money on the overview page.
- **Stats:** seed transaction data and verify
  - Core charts on stats pages
  - Core statistics on monthly/yearly pages
  - Stats on the transactions list
