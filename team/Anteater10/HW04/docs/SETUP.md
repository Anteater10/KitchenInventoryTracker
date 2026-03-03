# KIT — Setup & Testing Guide

This document explains how to:

1. Run KIT locally (backend + mobile)
2. Run tests
3. Test using the deployed Expo preview build

---

# 1. Prerequisites

Install the following:

- Node.js ≥ 20.x
- npm (comes with Node)
- Python ≥ 3.13
- Git

Install Expo CLI:

```bash
npm install -g expo-cli
```

Optional (for building device packages):

```bash
npm install -g eas-cli
```

---

# 2. Clone Repository

```bash
git clone https://github.com/ucsb-cs184-w26/team12-KIT.git
cd team12-KIT
```

---

# 3. Backend Setup (FastAPI)

## 3.1 Install Dependencies

```bash
cd backend
pip install -r requirements.txt
```

## 3.2 Configure Environment Variables

Create a file:

```
backend/.env
```

Add:

```
SUPABASE_URL=https://<your-project>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>
SUPABASE_ANON_KEY=<your-anon-key>
SPOONACULAR_API_KEY=<your-spoonacular-key>
```

## 3.3 Start Backend

```bash
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Backend runs at:

```
http://<your-lan-ip>:8000
```

Keep this running.

---

# 4. Mobile Setup (Expo)

## 4.1 Install Dependencies

```bash
cd ../mobile
npm install
```

## 4.2 Configure Mobile Environment

Create:

```
mobile/.env
```

Add:

```
EXPO_PUBLIC_SUPABASE_URL=https://<your-project>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<your-anon-key>
EXPO_PUBLIC_API_BASE=http://<your-lan-ip>:8000
```

Make sure the LAN IP matches where your backend is running.

---

## 4.3 Start Mobile App

```bash
npx expo start
```

Options after it starts:

- Press `i` → iOS simulator
- Press `a` → Android emulator
- Scan QR code → Open on phone using Expo Go

⚠️ Device must be on the same WiFi network as your backend.

---

# 5. Running Tests

## Mobile Tests

```bash
cd mobile
npm run test
```

CI-style run with coverage:

```bash
npm run test:ci
```

Lint:

```bash
npm run lint
```

---

# 6. Testing the Deployed Preview Build

Instead of running locally, you can test the deployed preview build.

Open this link on your phone (with Expo Go installed):

https://expo.dev/preview/update?message=Point+to+Cloudflare+backend&updateRuntimeVersion=1.0.0&createdAt=2026-02-27T22%3A48%3A55.035Z&slug=exp&projectId=42e40117-5df6-4f53-8bf3-3bf40659ee76&group=1453f956-8520-47a8-89ad-860366507109

Steps:

1. Install Expo Go from the App Store or Play Store.
2. Open the preview link on your mobile device.
3. The app will launch automatically.
4. This version connects to the deployed backend (Cloudflare-hosted).

No local backend required.

---

# 7. Common Issues

## Backend Not Reachable
- Ensure backend is running.
- Ensure device and backend are on the same LAN.
- Verify `EXPO_PUBLIC_API_BASE`.

## Supabase Errors
- Confirm environment variables are correct.
- Verify project URL and keys.

## Expo Not Loading
Restart with cache clear:

```bash
npx expo start -c
```

---

# Summary

Local development:
- Run backend
- Run Expo
- Scan QR

Preview testing:
- Open Expo preview link
- Uses deployed backend automatically