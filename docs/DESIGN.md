# Kitchen Inventory Tracker (KIT) — Design Document

This document describes the high-level design of KIT: system architecture, important team decisions (with references to meeting logs in the repo), and user experience (UX) considerations including task and user flows.

---

## 1. System Architecture Overview

### 1.1 Architecture Diagram

The following diagram shows how the main parts of KIT fit together: mobile client, backend API, database, and external services.

```mermaid
flowchart TB
    subgraph Client["Mobile Client"]
        App[React Native / Expo App]
        App --> Auth[Auth & Profiles]
        App --> Inventory[Inventory UI]
        App --> Receipts[Receipt / Barcode Scan]
        App --> Recipes[Recipes & Cook UX]
        App --> HHMgmt[Household Management]
        App --> Settings[Settings & Preferences]
        App --> Dashboard[Dashboard & Insights]
    end

    subgraph Backend["Backend (FastAPI)"]
        API[REST API]
        API --> Biz[Business Logic]
        Biz --> InvLogic[Inventory & Batch Logic]
        Biz --> OCRPipe[Receipt / OCR Pipeline]
        Biz --> Reports[Reports & Events]
        Biz --> RecipeEngine[Recipe Matching & Caching]
        Biz --> EnvService[Environmental Impact]
        Biz --> PricingService[Pricing & Savings]
        Biz --> CatService[Category Management]
    end

    subgraph Data["Data Layer (Supabase)"]
        AuthDB[(auth.users)]
        Profiles[(profiles)]
        HH[(households)]
        Members[(household_memberships)]
        Inv[(inventory_items)]
        Rec[(receipts)]
        Lines[(receipt_lines)]
        Events[(inventory_events)]
        Categories[(inventory_categories)]
        Realtime[Supabase Realtime]
    end

    subgraph External["External Services"]
        Spoonacular[Spoonacular API]
        OCR[OCR / Text Extraction]
        Storage[Cloud Storage]
        FoodFacts[Open Food Facts API]
        GoogleOAuth[Google OAuth 2.0]
        BLS[BLS Pricing API]
        OpenRouter[OpenRouter LLM API]
    end

    App <-->|HTTPS| API
    App <-->|WebSocket| Realtime
    API <--> AuthDB
    API <--> Profiles
    API <--> HH
    API <--> Members
    API <--> Inv
    API <--> Rec
    API <--> Lines
    API <--> Events
    API <--> Categories
    API <--> Spoonacular
    API <--> OCR
    API <--> Storage
    API <--> FoodFacts
    API <--> GoogleOAuth
    API <--> BLS
    API <--> OpenRouter
```

**Data layer (simplified):**

- **Identity & users:** Supabase `auth.users` and application `profiles` (display name, avatar, default household). Supports email/password and Google OAuth login.
- **Core shared state:** `households`, `household_memberships`, `inventory_items` (batch-based), `inventory_categories` (per-household custom categories). This is the single source of truth for current inventory.
- **Input pipeline:** `receipts` and `receipt_lines` for receipt uploads and OCR output before items are written to inventory.
- **Audit & reporting:** `inventory_events` for an immutable log of changes (created, adjusted, consumed, discarded). Powers the activity feed and weekly insights.
- **Realtime sync:** Supabase Realtime subscriptions on `inventory_items` so all household members see changes instantly.

**Entity-relationship diagram (database schema):**

![KIT Database ERD](../backend/docs/erd.png)

The database design and full schema description are in [backend/ARCHITECTURE.md](../backend/ARCHITECTURE.md), which is the single source of context for the schema.

### 1.2 Explanation

- **Mobile client (React Native / Expo):** Single cross-platform app for auth (email + Google OAuth), profile management, household administration, inventory CRUD, receipt/barcode input via a gesture-driven FAB menu, recipe discovery with cook UX, environmental insights, and a settings screen. Communicates with the FastAPI backend over HTTPS and subscribes to Supabase Realtime for live inventory updates.
- **Backend (FastAPI):** REST API that enforces household-scoped access (owner/member/viewer roles), implements batch-based inventory rules (e.g. new purchase = new batch, FIFO consumption), runs the receipt/OCR pipeline, manages per-household custom categories, provides recipe matching with eco-mode sorting, computes environmental impact scores, estimates money saved via BLS pricing data, and caches expensive API calls (Spoonacular recipe lookups).
- **Database (Supabase):** PostgreSQL with Row Level Security (RLS) so access is constrained by household membership and role (owner, member, viewer). Batch-based `inventory_items` keep correct expiration behavior when the same product is bought multiple times. Supabase Realtime is enabled on `inventory_items` with REPLICA IDENTITY FULL for live household sync.
- **External services:** Spoonacular for recipe search and scoring; OCR for receipt text; cloud storage for receipt images; Open Food Facts for barcode-to-product mapping; Google OAuth 2.0 for social login; BLS (Bureau of Labor Statistics) API for item pricing and money-saved estimates; OpenRouter LLM API for fuzzy ingredient-to-environmental-impact matching.

This keeps a clear separation: core inventory state in the DB, input and audit in dedicated layers, and external integrations behind the API so the mobile app stays simple and testable.

---

## 2. Important Design Decisions (Meeting Logs)

Summaries below refer to meeting notes and planning docs in the GitHub repo. Paths are relative to the repo root (e.g. `team/sprint01/...`, `team/sprint02/...`).

### 2.1 Database and Backend Design

- **Batch-based inventory:** The team adopted a database design where each inventory row is a **batch (lot)**, not an aggregated product total. This avoids overwriting expiration when the same item is bought multiple times ([team/sprint01/lect07.md](../team/sprint01/lect07.md) — Tue Jan 27). The full design is in [backend/ARCHITECTURE.md](../backend/ARCHITECTURE.md).
- **Custom categories per household:** Inventory items are classified by per-household categories stored in `inventory_categories`. Seven default categories (Produce, Protein, Dairy, Pantry, Snack, Beverage, Other) are seeded automatically; households can create, rename, and delete custom categories with automatic reassignment.
- **Realtime inventory sync:** `inventory_items` uses REPLICA IDENTITY FULL and is registered with Supabase Realtime, enabling all household members to see changes (adds, edits, consumption, discards) in real time via WebSocket subscriptions.

### 2.2 Product and MVP Priorities

- **MVP scope (Slack + PRODUCT_BACKLOG):** The team voted and aligned on MVP vs later work. High-priority design themes: search bar, barcode scanning, item images/attachments, ownership tracking, and a clear expiration/notification strategy ([team/PRODUCT_BACKLOG.md](../team/PRODUCT_BACKLOG.md); [team/sprint02/lect11.md](../team/sprint02/lect11.md) — Tue Feb 10).
- **Sprint 2 feature focus ([team/sprint02/sprint02.md](../team/sprint02/sprint02.md)):** Multi-user household invitation and access control; scan receipt/barcodes to populate inventory; weekly summary/report. These reflect the design choice to prioritize shared households and reduced manual entry.

### 2.3 Technical and Integration Choices

- **Household and access:** Household creation, invite codes (e.g. join-by-ID/code), and household switching were designed and implemented so multi-user shared inventory is first-class ([team/sprint02/sec06.md](../team/sprint02/sec06.md), [lect11.md](../team/sprint02/lect11.md)).
- **Barcode and receipt input:** The team chose to use **Open Food Facts API** for barcode → product info; Google ML Kit was considered for camera/scanning ([team/sprint02/lect13.md](../team/sprint02/lect13.md), [lect14.md](../team/sprint02/lect14.md)).
- **Notifications and reporting:** Design direction: expiration notifications (including summarized daily notifications from MVP feedback), automated triggers, and weekly summary plus waste/usage reporting ([team/sprint02/lect11.md](../team/sprint02/lect11.md), [lect13.md](../team/sprint02/lect13.md), [lect14.md](../team/sprint02/lect14.md)).
 - **Receipt interpretation (VLM choice):** For receipt photos, the backend converts HEIC/HEIF images to JPEG and then sends the JPEG to a multimodal model hosted on OpenRouter (currently `openai/gpt-4o-mini`) with a strict JSON-only prompt that asks for structured line items and an optional purchase date. GPT‑4o mini was chosen because it provides reliable extraction quality on messy, real-world receipts (e.g. a heavily crumpled test receipt) while keeping inference costs low enough for frequent use in the mobile app; we also found JPEGs to work more reliably with this model than HEIC.
- **Unified scanned-items flow:** Both barcode scans and receipt scans are normalized into the same `ScannedProduct` shape and go through a shared “scanned items” review component. Barcode lookups create `ScannedProduct` objects from product metadata, receipt scans are converted into `ScannedProduct` objects via a small adapter, and the UI then uses a single list/edit/add flow to move any combination of scanned items into household inventory.

### 2.4 Post-MVP Feature Decisions

- **Environmental impact tracking:** Adopted Poore & Nemecek (2018) Science data for CO2 emissions, water usage, and land use per food item. Fuzzy matching via OpenRouter LLM classifies ingredients to their closest environmental impact entry. This powers the eco-mode recipe sorting and the environmental impact insights card.
- **Recipe cook UX:** Rather than simply listing recipes, KIT implements a full cook flow: ingredient grouping into "needs attention" vs "auto-resolved" buckets, per-item deductions with unit conversion, serving scaling, and a review/summary modal so users confirm exactly what gets consumed from inventory.
- **Pricing and money saved:** BLS (Bureau of Labor Statistics) API integration with a persistent 7-day cache and rate-limit backoff provides item pricing estimates. Weekly insights use this to compute a "money saved" figure from consumed (vs wasted) food.
- **Google OAuth:** Added as an alternative authentication method alongside email/password. Users can link/unlink Google accounts, with a safety check ensuring at least one auth method remains active.
- **Activity feed and audit trail:** `inventory_events` powers a household activity feed that shows who performed each action (created_from_receipt, consumed, discarded, quantity_adjusted, expiration_corrected) with relative timestamps and performer display names.

---

## 3. User Experience (UX) Considerations

### 3.1 Design Context

KIT is built for **shared households** where multiple people shop and cook. The main UX goals are:

- **Low cognitive load:** Use receipt scanning and barcode as primary inputs so manual entry is the fallback, not the default ([team/Scenario.md](../team/Scenario.md)). The FAB menu uses a tap-to-add + long-press-to-camera gesture for quick access.
- **Shared visibility:** One inventory per household, so all members see the same state and can coordinate. Realtime sync ensures changes appear instantly for all members.
- **Trust and control:** Users can correct names, quantities, and expiration dates so the system stays accurate and trustworthy. An undo window (4.5 seconds) on consume/discard actions provides a safety net.
- **Actionability:** Highlight at-risk food and suggest recipes that use expiring ingredients first. Eco-mode sorting promotes environmentally friendly recipe choices.
- **Sustainability awareness:** Environmental impact cards show the CO2, water, and land footprint of consumed food, nudging users toward sustainable choices.

### 3.2 High-Level Task / User Flow

A high-level **task flow** (what users accomplish) and **user flow** (steps they take) is outlined below. This also guides the manual's structure (e.g. "Getting started", "Adding items", "Managing inventory", "Recipes and reports").

```mermaid
flowchart LR
    subgraph Onboarding
        A1[Sign up / Log in]
        A1b[Google OAuth]
        A2[Create or join household]
        A3[Set default household]
    end

    subgraph InventoryLifecycle
        B1[Add items]
        B2[View & search inventory]
        B3[Edit / correct items]
        B4[Mark consumed or discarded]
        B5[Undo action]
    end

    subgraph InputMethods
        C1[Scan receipt]
        C2[Scan barcode]
        C3[Manual entry]
        C4[FAB menu gesture]
    end

    subgraph Recipes
        D3[Recipe suggestions]
        D3b[Eco-mode sorting]
        D3c[Cook flow & ingredient deduction]
    end

    subgraph Insights
        D1[View expiring items]
        D2[Notifications]
        D4[Weekly summary / waste]
        D5[Environmental impact]
        D6[Money saved]
    end

    subgraph HouseholdAdmin
        E1[Manage members & roles]
        E2[Transfer ownership]
        E3[Activity feed]
        E4[Custom categories]
    end

    subgraph Account
        F1[Profile & avatar]
        F2[Google account linking]
        F3[Password recovery]
        F4[Settings & notifications]
    end

    A1 --> A2 --> A3
    A1b --> A2
    A3 --> B1
    B1 --> C4
    C4 --> C1 & C2 & C3
    C1 & C2 & C3 --> B2
    B2 --> B3
    B3 --> B2
    B2 --> B4
    B4 --> B5
    B2 --> D1
    D1 --> D2
    D1 --> D3
    D3 --> D3b
    D3 --> D3c
    D3c --> B4
    B4 --> D4
    D4 --> D5 & D6
    A3 --> E1
    A3 --> F1
```

**Narrative summary:**

1. **Onboarding:** User signs up or logs in via email/password or Google OAuth (Supabase Auth), then creates a household or joins one via invite code. They can set a default household for quicker access.
2. **Adding items:** The FAB (floating action button) menu provides gesture-driven input: tap to open the manual-add form, long-press to launch the camera for receipt/barcode scanning. Receipt scanning uses OCR to extract line items; barcode scanning queries Open Food Facts for product info. Each path creates one or more batch rows in `inventory_items` with optional provenance (receipt/line) and an `added_by` avatar.
3. **Viewing and managing inventory:** User sees household inventory with search, sort (expiration, purchase date, name, quantity), and filter (by custom category). Swipe actions allow quick consume/discard with a 4.5-second undo window. All changes are logged to `inventory_events` and synced in realtime to other household members.
4. **Recipes and cooking:** Users browse recipe suggestions prioritized by expiring ingredients, with optional eco-mode sorting by environmental impact. The cook flow groups ingredients into "needs attention" (manual confirmation) vs "auto-resolved" buckets, supports serving scaling and unit conversion, and presents a review summary before deducting from inventory.
5. **Insights and sustainability:** The dashboard shows expiring items, weekly stats (consumed vs discarded, waste ratio, most wasted category), money saved estimates (via BLS pricing data), and environmental impact (CO2 emissions, water usage, land use per consumed item). Notification scheduling is configurable in settings.
6. **Household administration:** Owners can transfer ownership, manage member roles (owner/member/viewer), remove members, and regenerate invite codes. The activity feed shows a chronological audit trail of all household inventory actions.
7. **Account and settings:** Users manage their profile (display name, avatar), link/unlink Google accounts, recover passwords, configure notification timing, and create/rename/delete custom inventory categories per household.

---

## 4. Feature Reference

### 4.1 Authentication & Account

| Feature | Description |
|---------|-------------|
| Email/password auth | Standard signup and login via Supabase Auth |
| Google OAuth | Link/unlink Google account; ID token verification |
| Password recovery | Email-based forgot-password flow with deep link reset |
| Account deletion | Self-service account deletion (blocked if sole household owner) |
| Profile management | Display name, avatar upload, password change |

### 4.2 Household Management

| Feature | Description |
|---------|-------------|
| Create/join household | Create with auto-generated invite code, or join via code |
| Role-based access | Owner, member, viewer roles enforced by backend + RLS |
| Transfer ownership | Owner can transfer to another member |
| Member management | Update roles, remove members |
| Invite code regeneration | Owner can generate a new invite code |
| Activity feed | Chronological log of household inventory actions with performer names |

### 4.3 Inventory

| Feature | Description |
|---------|-------------|
| Batch-based items | Each purchase creates a separate batch row (never merged) |
| FAB menu | Tap-to-add manual entry, long-press-to-camera for scanning |
| Receipt scanning | OCR pipeline extracts line items from receipt photos |
| Barcode scanning | Open Food Facts API resolves barcode to product info |
| Sort & filter | Sort by expiration, purchase date, name, quantity; filter by category |
| Swipe actions | Swipe to consume or discard with 4.5s undo window |
| Custom categories | Per-household categories (7 defaults + custom create/rename/delete) |
| Realtime sync | Supabase Realtime WebSocket updates across all household members |
| Added-by tracking | Avatar display showing who added each item |

### 4.4 Recipes & Cook UX

| Feature | Description |
|---------|-------------|
| Recipe suggestions | Spoonacular-based recipes matched against household inventory |
| Eco-mode sorting | Sort recipes by environmental impact score |
| Recipe search | Free-text search with "can make now" (100% match) filter |
| Cook flow | Ingredient grouping, unit conversion, serving scaling |
| Ingredient deduction | Per-item review with "needs attention" vs "auto-resolved" buckets |
| Recipe caching | Dashboard-level cache with inventory fingerprint validation |

### 4.5 Insights & Sustainability

| Feature | Description |
|---------|-------------|
| Weekly stats | Consumed vs discarded counts, waste ratio, top items |
| Money saved | Estimated savings from consumed food (BLS pricing API) |
| Environmental impact | CO2 emissions, water usage, land use per consumed item (Poore & Nemecek 2018 data) |
| Expiration warnings | Configurable warning buffer (days before expiration) |
| Notification scheduling | Enable/disable and set preferred notification time |

### 4.6 External Service Integrations

| Service | Purpose |
|---------|---------|
| Spoonacular API | Recipe search, scoring, and nutritional information |
| Open Food Facts API | Barcode-to-product mapping |
| OCR / Vision | Receipt text extraction |
| Google OAuth 2.0 | Social login and account linking |
| BLS Pricing API | Item pricing estimates with 7-day cache and rate-limit backoff |
| OpenRouter LLM API | Fuzzy ingredient classification for environmental impact matching |
| Supabase Realtime | Live inventory sync via WebSocket |
| Cloud Storage | Receipt image storage |

---

*For database schema, entities, and behavioral rules (batch semantics, FIFO, RLS), see [backend/ARCHITECTURE.md](../backend/ARCHITECTURE.md).*
