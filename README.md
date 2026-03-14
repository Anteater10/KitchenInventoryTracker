# Kitchen Inventory Tracker (KIT)

Kitchen Inventory Tracker (KIT) is a mobile application that helps households reduce food waste by scanning grocery receipts, tracking purchased ingredients, estimating expiration dates, and suggesting recipes to use expiring food.

## Team

| Name                 | GitHub          |
|----------------------|-----------------|
| William Chung        | wchungg         |
| Evania Cheng         | evaniacheng     |
| Siddhant Subramanian | Anteater10      |
| Hung Khuu            | Hungkhuu04      |
| Timothy Wu           | timothytwu      |
| Jasmine Tan          | jasminetan0510  |
| Nathan Ngo           | ngostream       |

## Tech Stack

- **Frontend:** React Native (Expo SDK 54, React 19)
- **Backend:** Python FastAPI
- **Database:** Supabase (PostgreSQL + Row Level Security)
- **APIs:** Spoonacular (recipes), OpenFoodFacts (barcode lookup), OCR (receipt scanning)
- **Deployment:** Fly.io (backend), EAS Update (mobile)

## Features

- **Receipt Scanning** — Photograph or upload grocery receipts; OCR extracts items, quantities, and prices automatically
- **Barcode Scanning** — Scan product barcodes to look up item details via OpenFoodFacts
- **Shared Household Inventory** — All household members see the same inventory in real time; items track per-batch expiration dates
- **Expiration Tracking** — Items approaching expiration are highlighted on the dashboard with daily notification checks
- **Recipe Suggestions** — Recipes scored by ingredient match percentage, prioritizing items about to expire
- **Environmental Priority Sorting** — Toggle eco-mode to sort recipes by environmental impact score
- **Recipe Search** — Search Spoonacular's database by name or ingredient
- **Cook & Consume** — Select a recipe and deduct used ingredients directly from inventory
- **Household Management** — Create/join households via invite code, manage members and roles (owner/member/viewer), transfer ownership
- **Member Avatars** — Upload profile pictures shown on household member lists
- **Activity Feed** — Track who added, consumed, or removed items
- **Weekly Insights** — Dashboard stats for items added, consumed, and wasted over the past 7 days
- **Custom Categories** — Organize inventory items into user-defined categories
- **Pull-to-Refresh & Client Caching** — Cached recipe results with 10-minute TTL; pull-to-refresh bypasses cache

## User Roles

| Action                     | Owner | Member | Viewer |
|----------------------------|:-----:|:------:|:------:|
| View inventory             |   Y   |   Y    |   Y    |
| Add/edit/delete items      |   Y   |   Y    |        |
| Scan receipts              |   Y   |   Y    |        |
| View dashboard & reports   |   Y   |   Y    |   Y    |
| Manage household members   |   Y   |        |        |
| Delete household           |   Y   |        |        |

## Installation

### Prerequisites
- Node.js >= 20.20.0
- Python >= 3.13
- Git

### Setup
```bash
# Clone
git clone https://github.com/ucsb-cs184-w26/team12-KIT.git
cd team12-KIT

# Mobile
cd mobile
npm install
cp .env.example .env   # fill in Supabase + API values
npx expo start

# Backend (separate terminal)
cd backend
pip install -r requirements.txt
cp .env.example .env   # fill in Supabase + Spoonacular keys
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

For local development, set `EXPO_PUBLIC_API_BASE` in `mobile/.env` to `http://<YOUR_LAN_IP>:8000`. Both your phone and computer must be on the same network.

### Running Tests
```bash
# Backend
cd backend
pip install -r requirements-dev.txt
ruff check app tests && ruff format --check app tests
pytest -c pytest.ini --cov=app --cov-report=term-missing tests

# Mobile
cd mobile
npm run lint
npm run test:ci
npm run build:web
```

## CI/CD

Pull requests and pushes to `main` trigger:
- **Backend CI** — ruff lint/format, pytest with 50% coverage minimum, compile check
- **Mobile CI** — ESLint, TypeScript type check, Jest tests (50% coverage minimum), web export build

On merge to `main`, two deploy jobs run automatically:
- **Backend** — Deploys to Fly.io via `flyctl deploy`
- **Mobile** — Publishes an OTA update via `eas update` and updates the Expo Go preview link in this README

## Deployment

### Live App
The latest deployed build is available via Expo Go:

**[Expo Go Preview Link](https://expo.dev/preview/update?message=deploy+e12e24e06c0e430445074efe4f792920f75f8500**[Expo Go Preview Link](https://expo.dev/preview/update?message=fix%3A+API+URL+and+eco+loading&updateRuntimeVersion=1.0.0&createdAt=2026-03-14T02%3A02%3A26.499Z&slug=exp&projectId=6c749804-f22f-407d-9993-c1339ac57b45&group=8a350852-9ea3-4163-b8b1-3633d6bdcaee)**updateRuntimeVersion=1.0.0**[Expo Go Preview Link](https://expo.dev/preview/update?message=fix%3A+API+URL+and+eco+loading&updateRuntimeVersion=1.0.0&createdAt=2026-03-14T02%3A02%3A26.499Z&slug=exp&projectId=6c749804-f22f-407d-9993-c1339ac57b45&group=8a350852-9ea3-4163-b8b1-3633d6bdcaee)**createdAt=2026-03-14T02%3A43%3A28.014Z**[Expo Go Preview Link](https://expo.dev/preview/update?message=fix%3A+API+URL+and+eco+loading&updateRuntimeVersion=1.0.0&createdAt=2026-03-14T02%3A02%3A26.499Z&slug=exp&projectId=6c749804-f22f-407d-9993-c1339ac57b45&group=8a350852-9ea3-4163-b8b1-3633d6bdcaee)**slug=exp**[Expo Go Preview Link](https://expo.dev/preview/update?message=fix%3A+API+URL+and+eco+loading&updateRuntimeVersion=1.0.0&createdAt=2026-03-14T02%3A02%3A26.499Z&slug=exp&projectId=6c749804-f22f-407d-9993-c1339ac57b45&group=8a350852-9ea3-4163-b8b1-3633d6bdcaee)**projectId=6c749804-f22f-407d-9993-c1339ac57b45**[Expo Go Preview Link](https://expo.dev/preview/update?message=fix%3A+API+URL+and+eco+loading&updateRuntimeVersion=1.0.0&createdAt=2026-03-14T02%3A02%3A26.499Z&slug=exp&projectId=6c749804-f22f-407d-9993-c1339ac57b45&group=8a350852-9ea3-4163-b8b1-3633d6bdcaee)**group=ed867b45-ec79-476f-a8a0-d67971bf5b68)**

1. Install [Expo Go](https://expo.dev/go) on your iOS or Android device
2. Click the link above and scan the QR code
3. The app launches in Expo Go

### Backend
The backend API is deployed on [Fly.io](https://fly.io) at `https://kit-backend.fly.dev`.

### Building Installation Packages (APK/IPA)
```bash
cd mobile
eas login
eas build -p android --profile preview   # generates APK
eas build -p ios --profile preview       # generates IPA
```
Download the APK/IPA from the EAS build URL after the build completes.

## Known Issues
- Recipe data depends on the Spoonacular API and may be rate-limited (150 calls/day on free tier)
- iOS production builds require valid Apple Developer provisioning profiles
- Physical devices must be on the same LAN as the backend for local development

## Contributing
1. Fork the repo
2. Create a feature branch: `git checkout -b my-feature`
3. Commit changes: `git commit -m 'feat: add something'`
4. Push: `git push origin my-feature`
5. Open a pull request

## License
See `LICENSE`.
