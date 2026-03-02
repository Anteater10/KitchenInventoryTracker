# Technology Stack

**Analysis Date:** 2026-03-02

## Languages

**Primary:**
- Python 3.13 - Backend API runtime
- TypeScript 5.9+ - Mobile app and shared types
- JavaScript - Expo mobile framework

**Secondary:**
- JSX/TSX - React Native UI components in mobile app

## Runtime

**Environment:**
- Node.js 20.20.0 (specified in `.nvmrc`)
- Python 3.13 (specified in `backend/ruff.toml`)

**Package Manager:**
- npm (Node.js) - Mobile app dependencies
- pip - Python backend dependencies
- Lockfile: `mobile/package-lock.json` (present), `backend/requirements.txt` (present)

## Frameworks

**Core:**
- FastAPI 0.128.0 - Backend REST API framework
- Expo 54.0.31 - Cross-platform mobile development (React Native)
- React 19.1.0 - Mobile app UI framework
- React Native 0.81.5 - Mobile runtime

**Mobile Navigation:**
- Expo Router 6.0.22 - File-based routing for mobile
- @react-navigation/native 7.1.8 - Navigation framework
- @react-navigation/bottom-tabs 7.4.0 - Tab-based navigation
- @react-navigation/native-stack - Stack-based navigation

**Build/Dev:**
- Uvicorn 0.40.0 - ASGI server for FastAPI backend
- Starlette 0.47.3 - ASGI web framework (FastAPI dependency)
- TypeScript 5.9.2+ - Static type checking
- Expo CLI - Development and build tooling
- Jest 29.7.0 - Testing framework (mobile)
- ts-jest 29.2.5 - TypeScript support for Jest

## Key Dependencies

**Critical:**
- @supabase/supabase-js 2.95.2 - Database and authentication client
  - Used for user auth, household management, inventory tracking
- requests 2.32.5 - HTTP client for backend (Spoonacular API, Supabase REST API)
- pydantic 2.12.5 - Data validation and serialization in backend
- python-dotenv 1.2.1 - Environment variable management

**Mobile UI:**
- @react-native-async-storage/async-storage 2.2.0 - Local session persistence
- @react-native-community/datetimepicker 8.4.4 - Date/time picker
- @react-native-picker/picker 2.11.1 - Dropdown/picker component
- @expo/vector-icons 15.0.3 - Icon library
- expo-blur 15.0.8 - Blur visual effect
- expo-camera 17.0.10 - Camera integration for barcode/receipt scanning
- expo-image-picker 17.0.10 - Photo library access
- expo-image 3.0.11 - Image display component
- expo-document-picker 14.0.8 - File picker for receipts
- expo-notifications 0.32.16 - Push notifications (configured in app)

**Backend Services:**
- apscheduler 3.11.2 - Background job scheduling (daily expiration notifications)
- APScheduler with CronTrigger - Scheduled daily checks at 9:00 AM

**Testing:**
- pytest 9.0.2 - Backend test runner
- pytest-cov 7.0.0 - Coverage reporting
- httpx 0.27.2 - Async HTTP client for backend tests
- @testing-library/react-native 12.6.0 - React Native testing utilities
- @testing-library/jest-native 5.4.3 - Jest matchers for React Native
- jest-expo 54.0.0 - Expo testing utilities

**Code Quality:**
- ruff 0.8.6 - Python linter and formatter
- eslint 9.38.0 - JavaScript/TypeScript linting
- eslint-config-expo 10.0.0 - Expo-specific ESLint rules

**Utilities:**
- react-native-gesture-handler 2.28.0 - Gesture recognition
- react-native-reanimated 4.1.1 - Animation library
- react-native-safe-area-context 5.6.0 - Safe area handling (notches/insets)
- react-native-screens 4.16.0 - Performance optimization for navigation
- react-native-url-polyfill 3.0.0 - URL polyfill for React Native
- react-native-web 0.21.0 - React Native for web platform
- react-native-worklets 0.5.1 - Worklet support for animations
- expo-constants 18.0.13 - Access app constants (manifest, native modules)
- expo-font 14.0.11 - Custom font loading
- expo-haptics 15.0.8 - Haptic feedback
- expo-clipboard 8.0.8 - Clipboard access
- expo-linking 8.0.11 - Deep linking
- expo-splash-screen 31.0.13 - Splash screen
- expo-status-bar 3.0.9 - Status bar styling
- expo-symbols 1.0.8 - SF Symbols icon support
- expo-system-ui 6.0.9 - System UI styling
- expo-web-browser 15.0.10 - Web browser integration
- expo-dev-client 6.0.20 - Development client for Expo

## Configuration

**Environment:**
- Backend: `.env` file in `backend/` directory
  - Required: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`
  - Required: `SPOONACULAR_API_KEY` (recipe API)
  - Optional: `KIT_DISABLE_SCHEDULER` (disable background jobs in CI)
- Mobile: `.env` file in `mobile/` directory
  - Expo public vars: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_API_BASE`

**Build:**
- Backend config: `backend/ruff.toml` (Python linting - target Python 3.13, line length 100)
- Backend test config: `backend/pytest.ini` (test discovery, verbose output)
- Mobile config: `mobile/app.json` (Expo configuration, iOS/Android settings, plugins)
- Mobile build: `mobile/tsconfig.json` (extends Expo base TypeScript config)
- Mobile linting: `mobile/eslint.config.js` (ESLint setup)
- Mobile testing: `mobile/jest.config.js` (Jest configuration)

## Platform Requirements

**Development:**
- Node.js 20.20.0+
- Python 3.13+
- npm (comes with Node.js)
- pip (comes with Python)
- Git

**Production:**
- Backend: Linux/Docker container with Python 3.13, Uvicorn ASGI server
- Mobile: iOS (14+), Android (API 31+) via Expo
- Web: Modern browsers (Expo web export)
- Database: Supabase PostgreSQL

---

*Stack analysis: 2026-03-02*
