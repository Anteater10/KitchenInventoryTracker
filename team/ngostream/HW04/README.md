# HW04 – Evaluation (testing)

Team 12, ngostream. Topic: evaluation (unit tests, component/context tests, rendered screen tests). Assessment partner: Hung Khuu. I assess William Chung.

Planned scope (from Part A): Add more comprehensive tests (unit, component, or end-to-end) for untested parts of the app, document test results and gaps, and help the team see how testing affects quality and stability.

Starting point (before HW04): Very little testing. CI/CD was recently set up (GitHub Workflows) to check backend formatting and run existing tests. Only a few files had coverage.

Backend: Existing tests were in conftest.py, test_expiration.py, test_inventory_match.py, test_main.py. There were no tests for /auth/google, verify_google_id_token, create_app_jwt, or related API behavior.

Frontend: Existing tests were defaultExpiration.test.ts, expiration.test.ts, inventoryView.test.ts, notifications.test.ts, plus AddItemForm.test.tsx, EditItemForm.test.tsx (and one rendered EditItemForm test). No tests for auth context, inventory context, or Login/Signup screens.

Evidence in this folder:

before/ — screenshots of the test folders before any HW04 changes (starting point): backend-tests.png (files in backend/tests/), mobile-tests.png (files in mobile/__tests__/). ci-before.yml in the main HW04 folder is the CI workflow as it was when I started. The current repo’s .github/workflows/ci.yml has since been updated by Hung (e.g. backend coverage threshold, mobile rendered-tests step)—those CI changes are not part of my evaluation contribution.

after/ — four screenshots documenting the main results: backend-tests-after.png (backend/tests/ folder with new files), backend-tests-run.png (pytest output showing tests passing), mobile-tests-after.png (mobile/__tests__/ folder with new files), mobile-tests-run.png (npm test / test:render output showing tests passing).

What I added:

Backend: backend/tests/test_main_extended.py — unit tests for verify_google_id_token (missing config, invalid token, bad issuer, valid payload) and create_app_jwt (missing secret, valid claims), plus API tests for POST /auth/google (HTTPS required, 401 when sub missing, new user, existing user).

Frontend: mobile/__tests__/context/auth-context.test.tsx and inventory-context.test.tsx (AuthProvider/InventoryProvider with mocked Supabase and fetch), mobile/__tests__/rendered/LoginScreen.rendered.test.tsx and SignupScreen.rendered.test.tsx (validation, signIn/signUp, navigation). Also mocks for AsyncStorage, settings-context, __DEV__, and declarations.d.ts for react-test-renderer; small Jest/tsconfig tweaks.

Affected folders: team/ngostream/HW04/ (this folder), backend/tests/, mobile/__tests__/context/, mobile/__tests__/rendered/, mobile/declarations.d.ts, mobile/tsconfig.json.

How to run:

Backend:
```
cd backend
pytest tests/test_main_extended.py -q
pytest
```

Frontend (unit/context):
```
cd mobile
npm test
```

Frontend (rendered):
```
cd mobile
npm run test:render
```

Definition of done: All new backend tests pass and no regressions; all new mobile tests pass under npm test and npm run test:render; CI still passes; this README documents the starting point, what was added, and how to run the tests.
