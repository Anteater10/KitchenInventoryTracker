# Kitchen Inventory Tracker (KIT)

## Expo Go Deploment Here:
https://expo.dev/preview/update?message=Merge+pull+request+%23402+from+ucsb-cs184-w26%2Ffeat%2Fhousehold-avatars-recipe-cache%0A%0Afeat%3A+household+member+avatars%2C+recipe+caching%2C&updateRuntimeVersion=1.0.0&createdAt=2026-03-14T01%3A37%3A23.854Z&slug=exp&projectId=6c749804-f22f-407d-9993-c1339ac57b45&group=9ff604e9-9408-4b64-8a9d-46f446f158b4

Have expo go installed and scan QR code shown after clicking the link and the app will run on your expo go.
## One-Sentence Description
Kitchen Inventory Tracker (KIT) is a mobile application that helps households reduce food waste by scanning grocery receipts, tracking purchased ingredients, estimating expiration dates, and encouraging timely use of food.

## Members
| Name                 | Username        |
|----------------------|-----------------|
| William Chung        | wchungg         |
| Evania Cheng         | evaniacheng     |
| Siddhant Subramanian | Anteater10      |
| Hung Khuu            | Hungkhuu04      |
| Timothy Wu           | timothytwu      |
| Jasmine Tan          | jasminetan0510  |
| Nathan Ngo           | ngostream       |

---

## App Type
Cross-platform mobile application

---

## Tech Stack

**Selected Stack**
- **Frontend:** React Native (via Expo)
    - Expo SDK: 54.x
    - React Native: 0.81.5
    - React: 19.1.0
- **Backend:** FastAPI 
- **Database:** Supabase  
- **Image Storage:** Cloud object storage (for receipt images)  
- **Text Extraction:** OCR for receipt parsing  

**Prerequisites**
- Node.js (>= 20.19.4, recommended 20.20.0)
- npm (comes bundled with Node.js)
- Python (>= 3.13)
- Git

**Why This Stack**
React Native allows us to build a single mobile application that works across iOS and Android, which is ideal for a household-based app where different users may have different devices. A REST-based backend with a relational database provides a clear and scalable way to manage shared household data, user roles, and inventory state. OCR is a natural fit for extracting structured purchase information from receipts with minimal user effort.

---

## Project Overview

KIT aims to reduce household food waste by lowering the mental and manual effort required to track groceries. When users shop for food, they scan their grocery receipts using the mobile app. The system extracts purchased items, quantities, and the purchase date, then estimates expiration dates based on the type of food and typical shelf life. These items are added to a shared household inventory that all members can view and update.

Because automated extraction and estimation can be imperfect, users are able to manually edit item details such as expiration dates and quantities. As food approaches its estimated expiration, the app highlights at-risk items and suggests recipes that prioritize using those ingredients. Users can mark items as consumed or discarded, helping keep the inventory accurate over time.

This project focuses on building a practical, shared mobile system that combines OCR, simple prediction logic, and collaborative features to address a real-world sustainability problem.

---

## User Roles

### Household Owner
- Creates and manages a household
- Invites or removes household members
- Has full access to the shared inventory
- Views household-level summaries and insights

### Household Member
- Scans grocery receipts
- Views and updates the shared inventory
- Edits expiration dates and quantities
- Marks food as consumed or discarded
- Receives alerts and recipe suggestions for at-risk items

### Viewer (Read-Only)
- Can view the household inventory and reports
- Cannot add, edit, or remove items

### Admin (Internal / Project Use)
- Monitors system usage and health
- Can remove inappropriate or corrupted data if necessary
- Does not interact with household inventory directly

---

## Roles and Permissions

| Action | Owner | Member | Viewer | Admin |
|------|------|--------|--------|-------|
| View inventory | ✓ | ✓ | ✓ | ✓ |
| Edit inventory | ✓ | ✓ | ✗ | ✗ |
| Scan receipts | ✓ | ✓ | ✗ | ✗ |
| View reports | ✓ | ✓ | ✓ | ✓ (aggregated only) |
| Manage household members | ✓ | ✗ | ✗ | ✗ |
| Delete household | ✓ | ✗ | ✗ | ✗ |

Permissions are enforced at the household level to ensure shared data remains consistent and protected from unauthorized changes.

---

## User Goals and How the App Supports Them

- **Reduce food waste:** The app highlights food that is nearing expiration and encourages timely use.
- **Track groceries easily:** Receipt scanning minimizes manual data entry.
- **Coordinate in shared households:** A shared inventory ensures everyone has the same view of available food.
- **Make better meal decisions:** Recipe suggestions help users cook with what they already have.
- **Maintain control:** Manual overrides allow users to correct or adjust system estimates as needed.

---

## Project Status

This project is currently in the planning and early implementation phase. Initial development will focus on receipt scanning, shared inventory management, and basic expiration tracking, with additional features added incrementally.

---

## Installation

### Prerequisites
- Node.js >= 20.19.4 (recommended 20.20.0)
- npm (bundled with Node.js)
- Python >= 3.13
- Git
- Expo CLI: `npm install -g expo-cli`
- EAS CLI (for building APK/IPA): `npm install -g eas-cli`
- Android Studio (for Android emulator) or Xcode (for iOS simulator)

### Dependencies
- **Expo / React Native**: mobile UI and device integrations
- **expo-router**: file-based routing
- **@react-navigation/\***: navigation primitives
- **@react-native-community/datetimepicker**: date input controls
- **@react-native-picker/picker**: unit picker
- **FastAPI**: backend REST API
- **requests**: backend HTTP client for Supabase + Spoonacular
- **Supabase**: database + REST API

### Installation Steps
1) Clone and install mobile dependencies:
```bash
git clone https://github.com/ucsb-cs184-w26/team12-KIT.git
cd team12-KIT/mobile
npm install
```

2) Configure mobile environment (local dev):
Copy `mobile/.env.example` to `mobile/.env` and fill in values:
```
EXPO_PUBLIC_SUPABASE_URL=https://<your-project>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<your-supabase-anon-key>
EXPO_PUBLIC_API_BASE=http://<YOUR_LAN_IP>:8000
```

3) Install backend dependencies and set environment:
```bash
cd ../backend
pip install -r requirements.txt
```
Copy `backend/.env.example` to `backend/.env` and fill in values:
```
SUPABASE_URL=https://<your-project>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<your-supabase-service-role-key>
SUPABASE_ANON_KEY=<your-supabase-anon-key>
SPOONACULAR_API_KEY=<your-spoonacular-key>
```

4) Start the backend:
```bash
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

5) Start the mobile app:
```bash
cd ../mobile
npx expo start
```

### Installation Packages (Android/iOS)
We support Android and iOS. For a device-installable package:
1) Log in to Expo:
```bash
eas login
```
2) Create a preview build:
```bash
cd mobile
eas build -p android --profile preview
eas build -p ios --profile preview
```
3) Install the generated APK/IPA from the EAS build URL.

For local testing without a package, install **Expo Go** on your device and scan the QR code from `npx expo start`.\

### Using an Expo Development Build (Optional)
Some features that rely on native modules may require an Expo Development Build instead of Expo Go.
1) Build and install the development client:
```bash
cd mobile
npx expo run:ios
```
For Android:
```bash
npx expo run:android
```
This compiles the native app and installs it on the simulator or emulator.
2) Start the Expo development server:
```bash
npx expo start
```
3) Open the app:
- Press **i** to open the iOS simulator
- Press **a** to open the Android emulator

Once the development client is installed, future runs of `npx expo start` will connect to it automatically.

### Functionality
1) Open the app and navigate to the Inventory tab.
2) Add items with quantities and dates.
3) View expiring items and open the Recipes tab to fetch suggestions.
4) Edit or delete items to keep inventory accurate.

### Known Problems
- Physical devices must be on the same LAN as the backend; otherwise API requests will fail.
- iOS/Android production builds require valid EAS credentials and provisioning profiles.
- Recipe data depends on the external Spoonacular API and may be rate-limited.

### CI/CD

#### What Runs Automatically
- Pull requests to `main`: backend and mobile lint, tests, and build/smoke checks
- Pushes to `main`: the same validation checks
- Version tags matching `vX.Y.Z`: create a GitHub Release and attach a mobile web build artifact

#### Local Validation Commands
Backend:
```bash
cd backend
pip install -r requirements-dev.txt
ruff check app tests
ruff format --check app tests
pytest --cov=app --cov-report=term-missing
python -m compileall app
```

Mobile:
```bash
cd mobile
npm ci
npm run lint
npm run test:ci
npm run build:web
```

#### How to Cut a Release
Create and push a semantic version tag:

```bash
git tag v1.2.3
git push origin v1.2.3
```

GitHub Actions will create a GitHub Release and attach the mobile web export zip artifact.

#### Branch Protection Setup (One-Time, Repo Admin)
1) Open the repository **Settings** page.
2) Go to **Branches** (or **Rules / Rulesets**, depending on GitHub UI).
3) Add or edit a rule targeting `main`.
4) Enable:
   - `Require a pull request before merging`
   - `Require status checks to pass before merging`
5) Mark these checks as required:
   - `backend-ci`
   - `mobile-ci`
6) Optional but recommended:
   - require at least one approval
   - dismiss stale approvals
   - require conversation resolution
7) Save the rule.

After this is configured, pull requests will show GitHub checkmarks/X indicators and failing CI will block merges into `main`.

### Contributing
Fork it!
Create your feature branch: `git checkout -b my-new-feature`
Commit your changes: `git commit -am 'Add some feature'`
Push to the branch: `git push origin my-new-feature`
Submit a pull request :D

### License
See `LICENSE`.
