# HW04 – Home Screen Insights Refactor

## Overview

My HW04 contribution focuses on improving the **Home Screen dashboard** by reorganizing the information shown to users and refactoring the code structure to make the feature easier to understand and maintain.

Previously, the Home screen presented information in a way that felt cluttered and difficult to interpret. My implementation reorganizes the dashboard into clearly separated cards that prioritize the most important information.

The updated Home screen now includes:

- **Next To Expire (Top Priorities) Card** – displays the inventory items that are closest to expiration.
- **Recipe Suggestions Card** – recommends recipes that can use ingredients currently in the user's inventory.
- **Weekly Insights Card** – shows weekly summary metrics such as items saved or wasted.

The cards are ordered so that users first see the most actionable information, helping them quickly decide what food to use next.

Additionally, the **Next To Expire** and **Recipe Suggestions** cards include buttons that navigate users directly to the **Inventory** and **Recipes** tabs, improving the app’s usability and flow.

---

## Refactoring and Code Organization

A major part of this contribution involved **refactoring the Home screen code to improve readability and structure**.

To make the insights feature easier to understand, I created a new folder that groups together the components responsible for the insights dashboard.

### Insights Components Folder

`mobile/components/insights/`

This folder contains the main components responsible for rendering the insights dashboard:

- `InsightStyles.tsx`  
  Shared styling used by the insights components.

- `RecipeSuggestionsCard.tsx`  
  Displays recipe recommendations based on inventory ingredients.

- `WeeklyInsightsSection.tsx`  
  Displays weekly insight metrics and summary information.

This separation makes it easier for developers to locate and understand the code related to the insights feature.

---

## Related Components

Additional components used by the Home screen dashboard include:

- `mobile/components/TopPrioritiesCard.tsx`  
  Displays the items that are closest to expiring.

- `mobile/components/recipeCard.tsx`  
  Reusable component used to render individual recipe cards.

These components work together to render the complete Home screen insights experience.

---

## Affected Repository Folders

The following repository folders contain code related to my HW04 implementation:

- `team/<your_github_handle>/HW04/`
- `mobile/components/insights/`
- `mobile/components/`
- `mobile/app/(tabs)/`

These folders contain the refactored components, Home screen layout, and related UI logic used to implement the updated dashboard.