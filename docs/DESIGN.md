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
        App --> Recipes[Recipes & Reports]
    end

    subgraph Backend["Backend (FastAPI)"]
        API[REST API]
        API --> Biz[Business Logic]
        Biz --> InvLogic[Inventory & Batch Logic]
        Biz --> OCRPipe[Receipt / OCR Pipeline]
        Biz --> Reports[Reports & Events]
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
    end

    subgraph External["External Services"]
        Spoonacular[Spoonacular API]
        OCR[OCR / Text Extraction]
        Storage[Cloud Storage]
        FoodFacts[Open Food Facts API]
    end

    App <-->|HTTPS| API
    API <--> AuthDB
    API <--> Profiles
    API <--> HH
    API <--> Members
    API <--> Inv
    API <--> Rec
    API <--> Lines
    API <--> Events
    API <--> Spoonacular
    API <--> OCR
    API <--> Storage
    API <--> FoodFacts
```

**Data layer (simplified):**

- **Identity & users:** Supabase `auth.users` and application `profiles` (display name, default household).
- **Core shared state:** `households`, `household_memberships`, `inventory_items` (batch-based). This is the single source of truth for current inventory.
- **Input pipeline:** `receipts` and `receipt_lines` for receipt uploads and OCR output before items are written to inventory.
- **Audit & reporting:** `inventory_events` for an immutable log of changes (created, adjusted, consumed, discarded).

**Entity-relationship diagram (database schema):**

![KIT Database ERD](../backend/docs/erd.png)

The database design and full schema description are in [backend/ARCHITECTURE.md](../backend/ARCHITECTURE.md), which is the single source of context for the schema.

### 1.2 Explanation

- **Mobile client (React Native / Expo):** Single cross-platform app for auth, household switching, inventory CRUD, receipt/barcode input, recipes, and reports. It talks only to the FastAPI backend over HTTPS.
- **Backend (FastAPI):** REST API that enforces household-scoped access, implements batch-based inventory rules (e.g. new purchase = new batch, FIFO consumption), runs the receipt/OCR pipeline, and aggregates data for reports and recipe suggestions.
- **Database (Supabase):** PostgreSQL with Row Level Security (RLS) so access is constrained by household membership and role (owner, member, viewer). Batch-based `inventory_items` keep correct expiration behavior when the same product is bought multiple times.
- **External services:** Spoonacular for recipe search and scoring; OCR for receipt text; cloud storage for receipt images; Open Food Facts (or similar) for barcode-to-product mapping.

This keeps a clear separation: core inventory state in the DB, input and audit in dedicated layers, and external integrations behind the API so the mobile app stays simple and testable.

---

## 2. Important Design Decisions (Meeting Logs)

Summaries below refer to meeting notes and planning docs in the GitHub repo. Paths are relative to the repo root (e.g. `team/sprint01/...`, `team/sprint02/...`).

### 2.1 Database and Backend Design

- **Batch-based inventory:** The team adopted a database design where each inventory row is a **batch (lot)**, not an aggregated product total. This avoids overwriting expiration when the same item is bought multiple times ([team/sprint01/lect07.md](../team/sprint01/lect07.md) — Tue Jan 27). The full design is in [backend/ARCHITECTURE.md](../backend/ARCHITECTURE.md).

### 2.2 Product and MVP Priorities

- **MVP scope (Slack + PRODUCT_BACKLOG):** The team voted and aligned on MVP vs later work. High-priority design themes: search bar, barcode scanning, item images/attachments, ownership tracking, and a clear expiration/notification strategy ([team/PRODUCT_BACKLOG.md](../team/PRODUCT_BACKLOG.md); [team/sprint02/lect11.md](../team/sprint02/lect11.md) — Tue Feb 10).
- **Sprint 2 feature focus ([team/sprint02/sprint02.md](../team/sprint02/sprint02.md)):** Multi-user household invitation and access control; scan receipt/barcodes to populate inventory; weekly summary/report. These reflect the design choice to prioritize shared households and reduced manual entry.

### 2.3 Technical and Integration Choices

- **Household and access:** Household creation, invite codes (e.g. join-by-ID/code), and household switching were designed and implemented so multi-user shared inventory is first-class ([team/sprint02/sec06.md](../team/sprint02/sec06.md), [lect11.md](../team/sprint02/lect11.md)).
- **Barcode and receipt input:** The team chose to use **Open Food Facts API** for barcode → product info; Google ML Kit was considered for camera/scanning ([team/sprint02/lect13.md](../team/sprint02/lect13.md), [lect14.md](../team/sprint02/lect14.md)).
- **Notifications and reporting:** Design direction: expiration notifications (including summarized daily notifications from MVP feedback), automated triggers, and weekly summary plus waste/usage reporting ([team/sprint02/lect11.md](../team/sprint02/lect11.md), [lect13.md](../team/sprint02/lect13.md), [lect14.md](../team/sprint02/lect14.md)).
 - **Receipt interpretation (VLM choice):** For receipt photos, the backend converts HEIC/HEIF images to JPEG and then sends the JPEG to a multimodal model hosted on OpenRouter (currently `openai/gpt-4o-mini`) with a strict JSON-only prompt that asks for structured line items and an optional purchase date. GPT‑4o mini was chosen because it provides reliable extraction quality on messy, real-world receipts (e.g. a heavily crumpled test receipt) while keeping inference costs low enough for frequent use in the mobile app; we also found JPEGs to work more reliably with this model than HEIC.
- **Unified scanned-items flow:** Both barcode scans and receipt scans are normalized into the same `ScannedProduct` shape and go through a shared “scanned items” review component. Barcode lookups create `ScannedProduct` objects from product metadata, receipt scans are converted into `ScannedProduct` objects via a small adapter, and the UI then uses a single list/edit/add flow to move any combination of scanned items into household inventory.

---

## 3. User Experience (UX) Considerations

This section begins our UX documentation. It will be expanded (e.g. accessibility, visual hierarchy, error handling) and will also inform the structure of the user manual.

### 3.1 Design Context

KIT is built for **shared households** where multiple people shop and cook. The main UX goals are:

- **Low cognitive load:** Use receipt scanning and barcode as primary inputs so manual entry is the fallback, not the default ([team/Scenario.md](../team/Scenario.md)).
- **Shared visibility:** One inventory per household, so all members see the same state and can coordinate.
- **Trust and control:** Users can correct names, quantities, and expiration dates so the system stays accurate and trustworthy.
- **Actionability:** Highlight at-risk food and suggest recipes that use expiring ingredients first.

### 3.2 High-Level Task / User Flow

A high-level **task flow** (what users accomplish) and **user flow** (steps they take) is outlined below. This will also guide the manual’s structure (e.g. “Getting started”, “Adding items”, “Managing inventory”, “Recipes and reports”).

```mermaid
flowchart LR
    subgraph Onboarding
        A1[Sign up / Log in]
        A2[Create or join household]
        A3[Set default household]
    end

    subgraph InventoryLifecycle
        B1[Add items]
        B2[View & search inventory]
        B3[Edit / correct items]
        B4[Mark consumed or discarded]
    end

    subgraph InputMethods
        C1[Scan receipt]
        C2[Scan barcode]
        C3[Manual entry]
    end

    subgraph Insights
        D1[View expiring items]
        D2[Notifications]
        D3[Recipe suggestions]
        D4[Weekly summary / waste]
    end

    A1 --> A2 --> A3
    A3 --> B1
    B1 --> C1 & C2 & C3
    C1 & C2 & C3 --> B2
    B2 --> B3
    B3 --> B2
    B2 --> B4
    B2 --> D1
    D1 --> D2
    D1 --> D3
    B4 --> D4
    D3 --> B4
```

**Narrative summary:**

1. **Onboarding:** User signs up or logs in (Supabase Auth), then creates a household or joins one (e.g. via invite code). They can set a default household for quicker access.
2. **Adding items:** User adds inventory via one or more of: **scan receipt** (OCR), **scan barcode** (e.g. Open Food Facts), or **manual entry**. Each path should lead to one or more batch rows in `inventory_items` with optional provenance (receipt/line).
3. **Viewing and managing inventory:** User sees household inventory (list/grid), with search, sort, and filter (e.g. by category, expiration). They can edit or correct item details and mark items as consumed or discarded; these actions update state and write to `inventory_events`.
4. **Insights and actions:** User sees expiring/at-risk items (dashboard/notifications), gets recipe suggestions that prioritize those ingredients, and can view weekly summary and waste/usage. Consuming or discarding from the inventory or from a recipe flow keeps the model in sync.

This flow is intentionally high-level; detailed screen-by-screen flows and edge cases (e.g. no household, first-time receipt scan) can be added here or in a separate UX spec and will feed into the manual’s table of contents and step-by-step instructions.

---

*For database schema, entities, and behavioral rules (batch semantics, FIFO, RLS), see [backend/ARCHITECTURE.md](../backend/ARCHITECTURE.md).*
