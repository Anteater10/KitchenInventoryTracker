# KIT — System Architecture & Repository Guide

This document explains the technical structure of the Kitchen Inventory Tracker (KIT) project. It serves as a centralized architectural overview for new contributors, evaluators, and teaching staff.

This file is part of the HW04 Documentation contribution and addresses the previous lack of a single architectural entry point in the repository.

---

# 1. High-Level System Overview

KIT is a cross-platform mobile application built using a client–server architecture.

It consists of:

- **Mobile Client:** React Native (Expo)
- **Backend API:** FastAPI (Python)
- **Database:** Supabase (PostgreSQL with RLS)
- **External Services:** Spoonacular API, OCR, Cloud Storage

The mobile app never talks directly to the database. All communication flows through the backend REST API.

---

# 2. System Architecture

## 2.1 Component Overview

Mobile App (Expo / React Native)  
⬇ HTTPS  
FastAPI Backend  
⬇  
Supabase Database  

External APIs (Spoonacular, OCR, Storage) are accessed only through the backend.

This separation ensures:

- Security (no direct DB access from client)
- Clear responsibility boundaries
- Easier debugging and testing
- Scalability

---

# 3. Repository Structure

This section explains the purpose of major folders in the project.

```
team12-KIT/
├── backend/
├── mobile/
├── team/
├── README.md
├── CONTRIBUTING.md
```

---

## 3.1 `backend/`

Contains the FastAPI server.

Key elements:

- `app/main.py` — Entry point for FastAPI
- Business logic services (inventory, matching, expiration)
- API route definitions
- `.env` configuration via python-dotenv
- `requirements.txt` — Backend dependencies

Responsibilities:

- Enforces household-scoped permissions
- Processes receipt OCR
- Manages inventory batches
- Connects to Supabase
- Integrates Spoonacular for recipes

---

## 3.2 `mobile/`

Contains the Expo / React Native app.

Key elements:

- `app/` — File-based routing (expo-router)
- `utils/` — Expiration logic, notifications, helpers
- `types/` — Shared TypeScript interfaces
- `package.json` — Dependencies and scripts
- `.env` — Frontend environment configuration

Responsibilities:

- UI rendering
- Household selection
- Inventory display and editing
- Receipt scanning (camera)
- Calling backend API

---

## 3.3 `team/`

Contains process documentation.

Includes:

- Sprint notes (`sprint01/`, `sprint02/`)
- Retrospectives
- Product backlog
- Individual contribution files
- Evaluation materials

Before HW04, documentation was primarily process-focused and distributed here without a centralized architectural explanation.

This HW04 folder now provides that structure:

```
team/Anteater10/HW04/
├── README.md
├── starting-point/
├── docs/
│   ├── SETUP.md
│   ├── ARCHITECTURE.md
│   └── CONTRIBUTING_GUIDE.md
```

---

# 4. Data Flow

## 4.1 Example: Receipt Scan

1. User scans receipt in mobile app
2. Mobile sends image to backend via REST endpoint
3. Backend runs OCR pipeline
4. Parsed items are validated and normalized
5. Backend writes inventory batch records to Supabase
6. Mobile refetches updated inventory

---

## 4.2 Example: Viewing Inventory

1. Mobile requests `/inventory` endpoint
2. Backend verifies household membership
3. Backend queries Supabase
4. Inventory items returned
5. Mobile renders list with expiration indicators

---

# 5. Database Design Philosophy

KIT uses a **batch-based inventory model**.

Instead of aggregating all “Milk” into one row:

- Each purchase creates a new batch
- Each batch has its own expiration
- FIFO consumption is supported
- Inventory history is preserved

Core Tables (Supabase):

- households
- household_memberships
- inventory_items (batch-based)
- receipts
- receipt_lines
- inventory_events (audit log)

Row-Level Security (RLS) ensures users can only access their household data.

---

# 6. Environment Configuration

Environment variables are separated by layer:

Backend (`backend/.env`):
- SUPABASE_URL
- SUPABASE_SERVICE_ROLE_KEY
- SUPABASE_ANON_KEY
- SPOONACULAR_API_KEY

Mobile (`mobile/.env`):
- EXPO_PUBLIC_SUPABASE_URL
- EXPO_PUBLIC_SUPABASE_ANON_KEY
- EXPO_PUBLIC_API_BASE

This separation prevents leaking service-role keys to the client.

---

# 7. Key Architectural Decisions

## 7.1 REST API Separation

The mobile app does not directly access Supabase.
All business logic flows through FastAPI.

Benefit:
- Centralized validation
- Secure permissions
- Clear debugging boundary

---

## 7.2 Household-Scoped Data

Every inventory item belongs to a household.
Users can:
- Create
- Join
- Switch households

This enables shared fridge functionality.

---

## 7.3 Modular Mobile Structure

The Expo app uses:

- File-based routing
- Utility modules
- Centralized type definitions

This keeps UI logic separate from data logic.

---

# 8. How This Improves the Project

Before this contribution:

- Architecture was implicit
- Repo structure required inference
- No single architectural overview existed
- Setup and contribution guidance were fragmented

After this contribution:

- New contributors understand system flow
- Evaluators can quickly assess structure
- Backend/frontend separation is documented
- Data model decisions are clearly stated
- Documentation now mirrors system design

---

# 9. Intended Audience

This document is written for:

- New developers joining the project
- Teaching staff evaluating structure
- In-team assessment partner (Evania Cheng)
- Future maintainers

---

# 10. Definition of Done (Documentation Contribution)

This architecture documentation is complete when:

- Repo structure is explained
- Data flow is described
- Backend/frontend responsibilities are clear
- Environment setup boundaries are documented
- Architectural decisions are justified
- A reader can understand system flow without reading source code

This document fulfills that definition.
