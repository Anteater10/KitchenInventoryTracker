# Kitchen Inventory Tracker (KIT)
## Entity Relationship Diagram (ERD)

![KIT Database ERD](docs/erd.png)

This diagram shows the structural relationships between tables.
Behavioral rules (batch semantics, permissions, FIFO consumption)
are described in the sections below.

## Schema & doc alignment

This document is the **single source of context** for the database design. Field lists, enums (roles, event types, units, status), and relationships are kept in sync with the live Supabase schema. When changing the schema, update this file so agents and developers have accurate context. The actual DDL may add indexes, uniques, or triggers not repeated here.

## Backend & Database Architecture Design (Updated: Batch-Based Inventory)

This document describes the backend + database architecture for **Kitchen Inventory Tracker (KIT)** using a **batch-based inventory model**. The key design choice is that **each inventory row represents a specific purchased batch (lot)**, not an aggregated “product total.” This prevents incorrect expiration behavior when the same item is purchased multiple times.

---

## 1. Design Goals

The database architecture is designed to support:

- **Shared household inventory**: multiple users collaborate within one or more households.
- **Correct expiration tracking**: identical items purchased at different times can coexist with different expiration dates.
- **Single source of truth**: the database stores the authoritative state of each batch.
- **Traceability**: every inventory batch can be traced back to its receipt/OCR source when applicable.
- **Role-based access**: owners/members can edit; viewers can read-only.
- **Auditability & reporting**: changes to inventory are captured as events for summaries and analytics.

---

## 2. High-Level Architecture (Layered)

### Core Shared State (authoritative shared data)
- `households`
- `household_memberships`
- `inventory_items` *(batch-based current view)*

### Input Pipeline (how data enters the system)
- `receipts`
- `receipt_lines`

### Audit + Reporting (history)
- `inventory_events`

This layered structure prevents OCR pipeline complexity from polluting the core inventory model while still retaining provenance.

---

## 3. Identity & Users

### Supabase Auth (`auth.users`)
User authentication is handled by Supabase. Each user has a unique `auth.users.id` (UUID). Application tables reference this ID.

### Profiles (`profiles`)
Stores application-level metadata for each user.

**Why it exists**
- user-facing identity (display name, avatar)
- preferences (future)
- household switching UX (default household)

**Key fields**
- `user_id` (PK, FK to `auth.users.id`)
- `display_name`
- `avatar_url`
- `default_household_id` (FK to `households.id`)
- `created_at`, `updated_at`

A trigger automatically inserts a `profiles` row when a new auth user is created.

---

## 4. Core Shared State

### Households (`households`)
Represents a shared workspace for inventory and receipts.

**Responsibilities**
- Defines the data boundary for all household-owned records
- Supports many-to-many user membership via `household_memberships`

**Key fields**
- `id` (UUID PK, default `gen_random_uuid()`)
- `name`
- `created_by` (FK → `auth.users.id`, nullable)
- `created_at`
- `invite_code` (text, nullable): short human-readable join code (e.g. `KIT-XJ9L`). Should be unique and indexed in the live schema.

---

### Household Memberships (`household_memberships`)
Connects users to households with a role.

**Why it exists**
- supports multiple households per user
- enables role-based permissions
- centralizes access control logic

**Roles**
- `owner`: can manage members; full access
- `member`: can add/edit inventory; scan receipts
- `viewer`: read-only access

**Key fields**
- `(household_id, user_id)` composite PK
- `role`
- `created_at`

---

### Inventory Items (`inventory_items`) — Batch-Based Model
Stores the **current truth** of inventory, where each row corresponds to a specific purchased batch.

#### Key design choice: row = batch (lot)
Example:
- Eggs bought Jan 1 exp Jan 21 → row A
- Eggs bought Jan 8 exp Jan 28 → row B

This prevents the common failure mode where new purchases overwrite older inventory and destroy expiration accuracy.

**Key fields**
- `id` (UUID PK, default `gen_random_uuid()`)
- `household_id` (FK → households)
- `canonical_name` (grouping key, e.g., `"eggs"`)
- `display_name` (UI label, e.g., `"Eggs Large Grade A"`)
- `quantity` (numeric, default 1, CHECK ≥ 0), `unit` (see below)
- `purchase_date` (date, NOT NULL)
- `expiration_date` (date, nullable to allow unknown)
- `status` (default `'active'`, one of: `active | consumed | discarded`)
- provenance:
  - `source_receipt_id` (FK → receipts, nullable)
  - `source_receipt_line_id` (FK → receipt_lines, nullable)
- audit:
  - `created_by`, `updated_by` (FK → auth.users, nullable)
  - `created_at`, `updated_at`

**Unit enum (DB CHECK)**  
`ea`, `g`, `kg`, `oz`, `lb`, `ml`, `l`, `fl_oz`, `cup`, `tbsp`, `tsp`

#### Why canonical_name + display_name
- `canonical_name` enables UI grouping without collapsing batches in the DB.
- `display_name` preserves what the user actually sees (important for trust and clarity).

#### Why status instead of deleting rows
Users may consume/discard items and the system needs reporting. Deleting rows destroys historical signal. Status preserves outcomes.

---

## 5. Input Pipeline (Receipts & OCR)

### Receipts (`receipts`)
Represents one uploaded receipt image plus metadata.

**Responsibilities**
- connects receipt uploads to household and uploader
- stores purchase date/store name if known
- anchors OCR outputs

**Key fields**
- `id` (UUID PK)
- `household_id`
- `uploaded_by`
- `image_path`
- `store_name`
- `purchase_date`
- `created_at`

---

### Receipt Lines (`receipt_lines`)
Stores OCR outputs per line item.

**Responsibilities**
- preserves raw OCR text
- stores parsed fields and confidence
- supports a “review/correct” UI before inventory creation

**Key fields**
- `id` (UUID PK)
- `receipt_id`
- `raw_text`
- `parsed_name`, `parsed_quantity`, `parsed_unit`
- `confidence` (0..1)
- `created_at`

---

## 6. Audit & Reporting

### Inventory Events (`inventory_events`)
Stores an immutable event trail for inventory changes.

**Purpose**
- supports reporting (waste rate, consumption trends)
- preserves accountability (“who changed this?”)
- explains how inventory got to its current state

**Event types**
- `created_from_receipt`
- `quantity_adjusted`
- `expiration_corrected`
- `consumed`
- `discarded`

**Key fields**
- `id` (UUID PK, default `gen_random_uuid()`)
- `household_id` (FK → households)
- `item_id` (FK → inventory_items, nullable in edge cases)
- `receipt_id` (FK → receipts, optional provenance)
- `event_type` (one of: `created_from_receipt`, `quantity_adjusted`, `expiration_corrected`, `consumed`, `discarded`)
- `delta_quantity` (numeric), `unit` (text, for adjustments)
- `performed_by` (FK → auth.users)
- `notes` (text, nullable)
- `created_at`

**Current-state + event-log strategy**
- `inventory_items` is the fast “current view”
- `inventory_events` is the immutable audit log
Backend writes both together for consistency.

---

## 7. Expected Application Behavior (Critical Rules)

### New purchase does NOT overwrite old batches
When new eggs are purchased:
- insert a new `inventory_items` row (new batch)
- do not “merge” into the old batch row in the database

### Consumption/discard uses FIFO behavior (recommended)
If the UI allows consuming from a grouped view (“Eggs total: 24”):
- decrement the oldest-expiring active batch first
- create an `inventory_event` per decrement action

### Manual corrections are allowed, but controlled
Users may correct:
- expiration dates (OCR estimate correction)
- quantities (partial usage, discard, correction)
These changes are logged in `inventory_events`.

---

## 8. Security Model

Access control is enforced at the household scope:

- Users can only read household data if they have a membership row for that household.
- Write permissions depend on role:
  - `owner` and `member`: insert/update inventory, upload receipts
  - `viewer`: read-only
- Supabase Row Level Security (RLS) policies will implement these rules in the database layer.

---

## 9. Why This Architecture Is Defensible

- Correctly models real-world inventory via batch rows
- Preserves provenance from receipt → line → inventory
- Separates OCR pipeline from authoritative inventory truth
- Supports multiple households per user via memberships
- Supports auditing and reporting via event logs
- Can scale features without schema redesign (recipes, notifications, analytics)

---

## 10. Future Extensions (Non-breaking)

- `products` table (canonical catalog + shelf-life defaults)
- notification scheduling (at-risk items)
- recipe suggestion entities
- soft-deletion/archival strategies
- richer unit normalization (unit kinds, conversions)
- analytics views/materialized views for reports

This design intentionally prioritizes correctness, traceability, and incremental development.
