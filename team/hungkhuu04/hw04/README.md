# HW04 - Evaluation (Team 12)

## Metadata
- Student: Hung Khuu (`hungkhuu04`)
- Team: 12
- Topic: Evaluation (Testing & Coverage)
- Assessment Partner: Siddhant(Andy) Subramanian
- Baseline Date: March 2, 2026
- Completion Date: March 8, 2026

## Folder Structure

```
team/hungkhuu04/hw04/
  README.md                  <-- This file (overview and navigation guide)
  HW04B_RESULTS.md           <-- Detailed results: coverage deltas, defects found, Q&A answers
  images/
    01_mobile_coverage_summary.png   <-- Baseline mobile coverage dashboard
    02_mobile_coverage_gaps.png      <-- Mobile files with 0% or low coverage (before)
    03_mobile_existing_tests.png     <-- Existing mobile tests before contribution
    04_backend_existing_tests.png    <-- Existing backend tests before contribution
    05_backend_coverage_baseline.png <-- Backend baseline coverage from coverage.xml

mobile/__tests__/utils/            <-- 9 new mobile test files added
  barcodeProduct.test.ts
  categorization.test.ts
  categoryMapping.test.ts
  dateAddedStorage.test.ts
  ingredientMatching.test.ts
  notification-history.test.ts
  notifications-async.test.ts
  settingsStorage.test.ts
  style-helpers.test.ts

backend/tests/                     <-- 3 new backend test files added
  test_account.py
  test_categories.py
  test_recipe_consume.py
```

Extended existing files:
- `mobile/__tests__/utils/notifications.test.ts` — 7 additional edge case tests
- `backend/tests/test_main_extended.py` — additional endpoint + structural safety tests

## What This Contribution Does

This evaluation contribution expanded automated test coverage across the full KIT stack (Python FastAPI backend + React Native/Expo mobile app). It targeted modules with zero or minimal coverage, wrote unit tests, API integration tests, and async function tests, and fixed 5 defects discovered during the process.

## Before/After Summary

### Backend (pytest)
| Metric | Before | After |
|---|---:|---:|
| Overall coverage | 49.62% | **90%** |
| Tests passing | ~220 | **433** |

Key modules improved: `main.py` (41% -> 99%), `recipes.py` (33% -> 89%), `categories.py` (0% -> 100%), `account.py` (0% -> 100%), `notifications.py` (13% -> 100%).

### Mobile Utils (Jest)
| Metric | Before | After |
|---|---:|---:|
| Statements | 38.61% | **94.83%** |
| Branches | 29.29% | **86.36%** |
| Functions | 32.6% | **91.17%** |
| Lines | 40.23% | **96.06%** |
| Tests passing | ~100 | **291** |

## Baseline Evidence

The `images/` folder contains 5 screenshots documenting the starting point (captured March 2, 2026):
1. `01_mobile_coverage_summary.png` — Overall mobile coverage dashboard showing baseline percentages
2. `02_mobile_coverage_gaps.png` — Mobile files with 0% or low coverage (primary targets)
3. `03_mobile_existing_tests.png` — Existing mobile tests before this contribution
4. `04_backend_existing_tests.png` — Existing backend tests before this contribution
5. `05_backend_coverage_baseline.png` — Backend baseline coverage report

## Detailed Results

See [HW04B_RESULTS.md](HW04B_RESULTS.md) for:
- Per-file coverage deltas (backend and mobile)
- Exact commands and outputs used for verification
- 5 defects found and fixed during evaluation (D-01 through D-05)
- Testing layers used (unit, API integration, rendered component, structural safety)
- Full list of all 12 new test files
- CI guardrail configuration
- Complete HW04-B submission answers (Q2-Q7)

## How to Verify

```bash
# Backend: 433 passed, 90% coverage
cd backend && pytest -c pytest.ini --cov=app --cov-report=term-missing tests/

# Mobile logic-level: 289 passed
cd mobile && TZ=UTC npx jest --coverage

# Mobile rendered: 2 passed
cd mobile && npm run test:render
```
