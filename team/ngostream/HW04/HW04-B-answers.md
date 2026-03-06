# HW04-B answers

---

## Q1
Evaluation

---

## Q2
Choice: Agenda as planned

Assessment partner: Hung Khuu, I mistakenly put William Chung in HW04-A, but I am evaluating William Chung.

---

## Q3
Main folder is team/ngostream/HW04/. It has README.md (overall structure, starting point, scope, how to run tests), this answers file, ci-before.yml (CI workflow as it was when I started), and two subfolders: before/ (backend-tests.png and mobile-tests.png — screenshots of the test folders before any changes) and after/ (backend-tests-after.png and backend-tests-run.png — folder screenshot and pytest output; mobile-tests-after.png and mobile-tests-run.png — folder screenshot and npm test output).

The rest of the work lives elsewhere in the repo:
- backend/tests/ — added test_main_extended.py (auth helpers and /auth/google endpoint tests)
- mobile/__tests__/context/ — added auth-context.test.tsx, inventory-context.test.tsx
- mobile/__tests__/rendered/ — added LoginScreen.rendered.test.tsx, SignupScreen.rendered.test.tsx
- mobile/declarations.d.ts and mobile/tsconfig.json for test tooling

Repo URLs:
https://github.com/ucsb-cs184-w26/team12-KIT/tree/main/team/ngostream/HW04
https://github.com/ucsb-cs184-w26/team12-KIT/tree/main/backend/tests
https://github.com/ucsb-cs184-w26/team12-KIT/tree/main/mobile/__tests__

---

## Q4 — What type of Evaluation?
I worked on testing: unit tests for backend auth helpers and JWT, API tests for /auth/google, component/context tests for React context with mocks, and rendered screen tests for Login/Signup with React Native Testing Library and jest-expo.

## Q4 — What specific problem?
The problem was that auth and inventory had no test coverage, so regressions in login, signup, or API auth would go unnoticed. I added tests so backend auth/JWT and /auth/google are covered, and so mobile auth context, inventory context, and the Login/Signup screens are covered by unit and rendered tests.

## Q4 — Definition of Done?
(1) All new backend tests in test_main_extended.py pass, (2) all new mobile tests pass with npm test and npm run test:render, (3) CI still passes, (4) README in team/ngostream/HW04/ documents the starting point, what was added, and how to run the tests.

---

## Q5 — Main results (text)
Before: no backend tests for Google auth or JWT, no frontend tests for auth context, inventory context, or Login/Signup screens.

After: test_main_extended.py adds unit tests for verify_google_id_token (config missing, invalid token, bad issuer, valid payload) and create_app_jwt (missing secret, valid claims), plus API tests for POST /auth/google (HTTPS required, 401 when sub missing, new user creation, existing user reuse). On the frontend I added context tests for AuthProvider and InventoryProvider (signIn/signUp, fetch URL and auth header, display_name mapping, empty household, stats helpers) and rendered tests for Login and Signup (validation, signIn/signUp calls, navigation). You can run everything with pytest in backend and npm test / npm run test:render in mobile. The README in team/ngostream/HW04/ has the full contrast with the starting point.

## Q5 — Visuals (describe what they are and what they mean)
Visuals in team/ngostream/HW04/: before/ has backend-tests.png and mobile-tests.png (screenshots of backend/tests/ and mobile/__tests__/ before any changes). after/ has four screenshots: backend-tests-after.png (backend/tests/ folder with new files), backend-tests-run.png (pytest output with tests passing), mobile-tests-after.png (mobile/__tests__/ folder with new files), mobile-tests-run.png (npm test / test:render output with tests passing). ci-before.yml in the main folder is the CI config before changes.

---

## Q6
Backend: pytest, FastAPI TestClient (via conftest), unittest.mock.patch for Supabase and Google auth, PyJWT for decoding JWTs in tests. Frontend: Jest, ts-jest, jest-expo, React Test Renderer, @testing-library/react-native, plus mocks for Supabase, AsyncStorage, expo-router, settings-context, react-native, expo-constants, and TypeScript declarations for react-test-renderer. I used the project README, Jest and pytest docs, and React Testing Library docs. I also used AI help for drafting tests and mocks and fixing environment issues like __DEV__ and Jest mock hoisting.

---

## Q7 — What did you learn?
We have a clearer picture of what's tested (auth and main inventory flows) and what isn't. The new tests should catch regressions in login/signup and backend auth. One takeaway: React 19 with react-test-renderer in the Node Jest setup can be flaky on state-heavy context tests, so we leaned on rendered screen tests and simpler context tests where we could.

## Q7 — Is the project better off?
The project is in a better place. Important paths (Google auth, JWT, login/signup UI, inventory fetch and helpers) are covered by automated tests, and CI runs them on each push. The README and folder layout make it obvious where the evaluation evidence lives for grading or onboarding.
