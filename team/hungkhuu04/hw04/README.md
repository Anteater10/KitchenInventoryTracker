# HW04A - Evaluation Baseline (Team 12)

## Metadata
- Student: Hung Khuu (`hungkhuu04`)
- Team: 12
- Topic: Evaluation
- Assessment Partner: Nathan Ngo
- Baseline Date: March 2, 2026

## Purpose
This folder documents the current testing and coverage baseline before my HW04 evaluation contribution.  
It provides evidence of what is already covered, where coverage gaps exist, and which high-impact files are targeted next.  
My assessor and the teaching team can use this baseline to compare before/after impact in HW04 Part B.

## Current Baseline Metrics
Source: `mobile/coverage/lcov-report/index.html`
- Mobile statements: `38.61%` (`117/303`)
- Mobile branches: `29.29%` (`29/99`)
- Mobile functions: `32.6%` (`15/46`)
- Mobile lines: `40.23%` (`103/256`)

Source: `backend/coverage.xml`
- Backend line-rate: `49.62%` (`195/393`)

## Evidence Inventory (Current State)
All images are stored in `team/hungkhuu04/hw04/images/`.

- `01_mobile_coverage_summary.png`: Overall mobile coverage dashboard showing baseline percentages.
- `02_mobile_coverage_gaps.png`: Mobile files with 0% or low coverage (primary utility test targets).
- `03_mobile_existing_tests.png`: Existing mobile tests currently present in `mobile/__tests__/utils/`.
- `04_backend_existing_tests.png`: Existing backend tests currently present in `backend/tests/`.
- `05_backend_coverage_baseline.png`: Backend baseline coverage report evidence from `coverage.xml`.

## Starting-Point Gap Statement
Current missing or incomplete coverage includes key mobile UI files:
- `mobile/app/(tabs)/inventory.tsx`
- `mobile/app/(tabs)/add.tsx`
- `mobile/components/AddItemForm.tsx`
- `mobile/components/EditItemForm.tsx`

Current backend gaps are concentrated in branches and edge paths in:
- `backend/app/main.py`
- `backend/app/services/pricing.py`
- `backend/app/services/notifications.py`
- `backend/app/utils/units.py`

## Planned Evaluation Contribution
- Add and expand tests across mobile and backend modules.
- Improve line, function, and branch coverage in high-impact paths.
- Record small bugs discovered during testing and document fixes that refine user experience.

## How to Verify Baseline
Mobile:
```bash
cd mobile && npm test -- --coverage
```

Backend:
```bash
cd backend && .venv/bin/pytest --cov=app --cov-report=xml
```

These commands are included for reproducibility of baseline evidence.

## Assessment Guidance
Assessment should compare before/after coverage and evaluate whether added tests target high-impact user flows and backend edge cases.

## HW04B Results Pointer
For the implemented evaluation pass results (exact commands, dated outputs, improvements, known blockers, and remaining gaps), see:

- `team/hungkhuu04/hw04/HW04B_RESULTS.md`
