# Contributing

## Before you commit

```
pnpm format
pnpm check-imports
pnpm turbo run lint check-types test build
```

## Commit messages

- Subject: imperative, sentence case, no trailing period, about 72 characters ("Fix preflight wiring").
- Body (optional): what changed and why, wrapped at about 72 characters.
- One logical change per commit. Keep formatting-only changes in their own commit.

Nothing enforces this automatically; it is checked in review.
