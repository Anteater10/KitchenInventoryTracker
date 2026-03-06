# Hung Khuu — Contributions

## Role

Full-stack developer and DevOps lead. Responsible for scaffolding the initial project infrastructure (mobile app, backend, database, CI/CD), implementing core features across the entire stack, and maintaining code quality through testing and code review.

## GitHub Stats

- **~103 commits** across the project (attributed to three Git identities: "Hung Khuu" — 89, "Hungkhuu04" — 12, "hungkhuu08" — 2)
- **30 merged pull requests** out of ~150 total repo PRs (~20%)

> **Note on the Contributors graph:** My commits are split across three GitHub-linked identities because I worked from different machines with different Git configs. All three ("Hung Khuu", "Hungkhuu04", "hungkhuu08") are me.

## Key Contributions by Area

### Infrastructure & DevOps

| PR | Description |
|----|-------------|
| [#41](https://github.com/ucsb-cs184-w26/team12-KIT/pull/41) | Scaffolded the React Native / Expo mobile app (initial project structure, dependencies, tooling) |
| [#57](https://github.com/ucsb-cs184-w26/team12-KIT/pull/57) | Set up Supabase database and the FastAPI backend folder |
| [#199](https://github.com/ucsb-cs184-w26/team12-KIT/pull/199) | Added GitHub Actions CI/CD workflows for automated backend and mobile PR checks |
| [#119](https://github.com/ucsb-cs184-w26/team12-KIT/pull/119) | Wrote installation and deployment instructions |

### Authentication & User Management

| PR | Description |
|----|-------------|
| [#121](https://github.com/ucsb-cs184-w26/team12-KIT/pull/121) | Built the login system with auth-aware backend access and user provisioning |
| [#149](https://github.com/ucsb-cs184-w26/team12-KIT/pull/149) | Implemented multi-user household invitations (invite codes, share UI, join-by-code flow) |
| [#266](https://github.com/ucsb-cs184-w26/team12-KIT/pull/266) | Replaced native Google Sign-In with Supabase OAuth for cross-platform compatibility |
| [#276](https://github.com/ucsb-cs184-w26/team12-KIT/pull/276) | Added display name support and "added by" tracking for inventory items |

### Core Features

| PR | Description |
|----|-------------|
| [#82](https://github.com/ucsb-cs184-w26/team12-KIT/pull/82) | Sort inventory by expiration date and alphabetically |
| [#100](https://github.com/ucsb-cs184-w26/team12-KIT/pull/100) | Spoonacular-backed recipe fetching and mobile integration |
| [#176](https://github.com/ucsb-cs184-w26/team12-KIT/pull/176) | Backend endpoints for household delete (owner only) and leave |
| [#229](https://github.com/ucsb-cs184-w26/team12-KIT/pull/229) | Household delete/leave UI with confirmation dialogs and error handling |
| [#184](https://github.com/ucsb-cs184-w26/team12-KIT/pull/184) | Moved household management into the bottom tab navigation |
| [#278](https://github.com/ucsb-cs184-w26/team12-KIT/pull/278) | Custom inventory categories (full-stack: backend + mobile) |

### Bug Fixes & UX Improvements

| PR | Description |
|----|-------------|
| [#250](https://github.com/ucsb-cs184-w26/team12-KIT/pull/250) | Fixed app crash when changing unit type in the edit item form |
| [#249](https://github.com/ucsb-cs184-w26/team12-KIT/pull/249) | Added pull-to-refresh across all tabs and fixed leave household button |
| [#245](https://github.com/ucsb-cs184-w26/team12-KIT/pull/245) | Clarified trash icon action to distinguish "consumed" vs "delete" |
| [#262](https://github.com/ucsb-cs184-w26/team12-KIT/pull/262) | Added loading indicators for household and inventory screens |
| [#288](https://github.com/ucsb-cs184-w26/team12-KIT/pull/288) | Optimized backend queries and mobile rendering performance |
| [#292](https://github.com/ucsb-cs184-w26/team12-KIT/pull/292) | Fixed keyboard covering input fields on iOS/Android |

### Testing & Documentation

| PR | Description |
|----|-------------|
| [#175](https://github.com/ucsb-cs184-w26/team12-KIT/pull/175) | Added unit tests for backend and aligned ARCHITECTURE.md with the actual schema |
| [#228](https://github.com/ucsb-cs184-w26/team12-KIT/pull/228) | HW04 test coverage push — backend and mobile component tests |
| [#182](https://github.com/ucsb-cs184-w26/team12-KIT/pull/182) | Created DESIGN.md |
| [#9](https://github.com/ucsb-cs184-w26/team12-KIT/pull/9) | Initial project documentation |

## Non-Code Contributions

- Led team retrospectives and documented outcomes (RETRO_01, RETRO_02)
- Reviewed and merged teammates' PRs throughout the project
- Set up and maintained the CI/CD pipeline that the whole team relies on for PR checks
- Wrote contributing guide and deployment docs so teammates could onboard quickly
