# Nathan Ngo (ngostream) — Contributions

I contributed across the full stack throughout the project, with 42 pull requests (41 merged, 1 open draft).

## Frontend / Mobile (React Native)

My earliest contributions set up the core app structure:  tab-based navigation, the inventory page and item components, and the initial infrastructure (components, hooks, theme). From there I built out key UI features including:

- Search bar for inventory items
- Floating sort menu and filter button upgrades
- Universal header component
- Group-by-category view
- Profile dropdown with refactored settings page
- Unified edit/add item form
- Toast popups and haptic feedback for household actions and item management
- Scan review page
- Receipt OCR feature *(in progress, #282)*

## Backend (Python / FastAPI)

- Added CORS middleware early on to unblock frontend–backend communication
- Refactored `main.py` into modular routers for cleaner code organization
- Made backend communication changes to support the mobile client

## Recipes

- Built the recipe detail page with live backend fetching
- Added routing to the recipes section
- Updated the recipe scoring system with UI integration

## Testing

- Added tests for Google authentication helpers (#242)
- Improved auth and inventory test coverage on mobile (#243)
- Enhanced `AddItemForm` categorization logic with tests (#244)
- Updated Jest configuration for `@testing-library/react-native` (#277)

## Documentation / Miscellaneous

- Standup and section files: class08, class11, sec04, sec06, lect13
- Contributed to Retro01
- Added `.pycache` to `.gitignore`
- Reset the project scaffold early in the quarter

## Scribing & Emergency Fixes

- Served as scribe once for sprint planning, capturing decisions and action items for the team
- Regularly scribed during standups, documenting progress, blockers, and next steps
- Made several emergency direct commits to `main` to restore stability when a PR broke the main branch or code was accidentally reverted, these contributions may not appear as PRs in the contributor graph but were critical to keeping the codebase functional

## Pull Request Summary

| # | Title |
|---|-------|
| #282 | nn - receipt ocr *(open draft)* |
| #279 | nn - scan review page |
| #277 | nn - Update Jest configuration and tests for @testing-library/react-native |
| #275 | nn - Refactor main.py: extract API routes into modular routers |
| #267 | nn - hw04 b |
| #265 | nn - unify edit and additem form |
| #244 | nn - Enhance AddItemForm categorization logic and tests |
| #243 | nn - Improve auth + inventory test coverage on mobile |
| #242 | nn - Add tests for Google authentication helpers |
| #234 | nn - add toast popups for household actions, adding and deleting items along with haptic feedback |
| #231 | nn - hw04a |
| #200 | nn - add profile dropdown and move refactored settings page to the dropdown |
| #190 | nn - group by category |
| #188 | nn - floating sort menu |
| #187 | nn - add universal header component |
| #170 | reorganize sprint planning into its own file, lect13 standup |
| #167 | nn - update recipe scoring system and apply to ui |
| #161 | nn - Add group by category capability WIP |
| #160 | Sec06 |
| #157 | nn - Recipe Detail Page that Fetches Backend |
| #156 | nn - Add search bar for inventory items |
| #141 | class11 standup |
| #117 | nn - add routing to recipes and a placeholder recipe details page |
| #111 | nn - restore filter alignment and modal, backend support for expo go, prevent save button spam, refresh indicator consistency |
| #104 | nn - backend communication changes |
| #96 | sec04 standup |
| #94 | nn - add frontend wiring for sorting by add date |
| #92 | add purchase date sorting capability to inventoryview |
| #87 | class08 standup |
| #85 | nn - filter button upgrade |
| #84 | nn - add Additem handling to inventory screen and update AddItemForm component |
| #83 | nn - add cors middleware to backend |
| #71 | nn - refactor inventory and edit pages |
| #61 | Add Backend inventory fetch and localhost support |
| #59 | add pycache to gitignore |
| #58 | introduce tab based navigation and placeholder dashboard page |
| #56 | Retro01 |
| #55 | add inventory page and inventory item component |
| #53 | restore infrastructure: components, hooks, theme for reference |
| #50 | run reset-project, keep example app |
| #8 | Add Initial README.md for Class04 |
| #6 | Add NathanN.md for Lab01 |
