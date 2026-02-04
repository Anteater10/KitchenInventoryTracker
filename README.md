# Kitchen Inventory Tracker (KIT)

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
