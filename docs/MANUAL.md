# KIT (Kitchen Inventory Tracker) — User Manual

## 1. Introduction

### 1.1 What is KIT?

KIT (Kitchen Inventory Tracker) is a mobile application designed to help individuals and households manage food more efficiently. The app allows users to keep track of the items they currently have, monitor expiration dates, receive reminders about food that should be used soon, and explore recipe ideas based on available ingredients.

The overall goal of KIT is to reduce household food waste. Many people forget what is already in their fridge or pantry, buy duplicate groceries, or allow food to expire before using it. KIT helps users make better decisions by combining inventory tracking, expiration awareness, recipe suggestions, and household sharing in one app.

### 1.2 Product Purpose

KIT is built to answer a simple but important question:

**“What food do I already have, and what should I do with it before it goes bad?”**

The app supports this goal by helping users:

- track the food currently in their kitchen
- organize items by category and household
- view which items are most urgent to use
- receive local reminders for expiration-related tasks
- find recipes based on current inventory
- review weekly sustainability insights about usage and waste

### 1.3 Intended Audience

KIT is intended for a broad set of users, including:

- **Home cooks** who want meal ideas based on ingredients already in the kitchen
- **Students** who want to stretch grocery budgets and avoid unnecessary waste
- **Budget-conscious users** who want to reduce repeat purchases and save money
- **Eco-conscious users** who want to reduce food spoilage and household waste
- **Shared households** such as roommates, couples, and families who manage one common inventory together

### 1.4 Scope of This Manual

This manual provides an overview of the user-facing features currently available in KIT. It explains what each feature does, how to use it, and where the feature fits into the overall workflow of the app.

This is an in-progress manual and will continue to grow as the product evolves. Some sections also include screenshot placeholders for future revisions.

---

## 2. Getting Started

### 2.1 Signing Up

New users can create an account from the signup screen.

General signup flow:

1. Open the KIT app.
2. Choose the option to create a new account.
3. Enter the required account information.
4. Submit the signup form.
5. If email confirmation is required, follow the confirmation step before continuing.

KIT is designed so that each user has a personal account, but core app use happens within a **household**. After signing up, the user will usually need to create or join a household before inventory features become fully useful.

![IMG_9756](https://github.com/user-attachments/assets/191b8319-1de4-46c6-bb6c-e77e92b7ddf3)



### 2.2 Signing In

Returning users can sign in from the login screen.

General login flow:

1. Open the KIT app.
2. Enter login credentials.
3. Submit the sign-in form.
4. Wait for the app to load the authenticated user session.

The app may also support Google sign-in depending on environment and configuration.

![IMG_9757](https://github.com/user-attachments/assets/72ad4bf1-c338-485d-9ceb-b512c4d43348)



### 2.3 Confirming Email

If account confirmation is required, KIT shows a confirmation screen to guide users through the process. Users should complete the verification step before attempting to use household and inventory features.


### 2.4 Creating or Joining a Household

A household is the shared space in which inventory is stored. Users can either:

- create a new household, or
- join an existing household using an invite code

This household-based setup is important because inventory, recipes, and insights are tied to the currently active household.

Typical household setup flow:

1. Sign in or create an account.
2. Open the household screen.
3. Choose to create a household or join one.
4. If joining, enter the invite code.
5. Confirm the household selection.
6. Begin using inventory and recipe features.

![IMG_9758](https://github.com/user-attachments/assets/7b2bd711-237d-44fb-a716-ca771fa37a62)



### 2.5 Main App Areas

After setup, users primarily interact with these major sections of the app:

- **Home** — dashboard, priorities, and weekly insights
- **Inventory** — current items, search, filters, sorting, add/edit flows
- **Recipes** — recipe suggestions based on current inventory
- **Household** — shared-household setup and management
- **Settings/Profile** — preferences, notifications, categories, and account controls

![IMG_9759](https://github.com/user-attachments/assets/20cc38af-5907-4a19-951c-ae0a2e5be4fb)


---

## 3. Core App Workflow

For most users, the normal KIT workflow looks like this:

1. Sign in and select a household
2. Add food items manually or by barcode scanning
3. Review current inventory and expiration dates
4. Use recipe suggestions to decide what to cook
5. Mark items as consumed or discarded when appropriate
6. Review dashboard insights and reminders during the week
7. Adjust settings, categories, and account preferences as needed

This means KIT is not only a storage list. It is intended to support the entire cycle of:

**track → review → use → update → reflect**

---

## 4. Inventory Management

### 4.1 Purpose of Inventory Management

Inventory management is one of the main features of KIT. It allows users to maintain a record of food currently available in the active household.

Instead of relying on memory, users can open the app to see what ingredients they have, what is about to expire, and what should be used first.

### 4.2 Viewing the Inventory

The Inventory tab displays the current active items for the selected household.

Users can use the inventory screen to:

- browse all active items
- review expiration-related urgency
- check categories
- inspect quantities and units
- choose items to edit or update

The inventory list is household-scoped, meaning the items shown depend on the household currently selected by the user.

![IMG_9760](https://github.com/user-attachments/assets/3948c54a-d5a5-4e29-ac0c-0877db24c73a)



### 4.3 Pull to Refresh

Users can refresh the inventory list to reload the latest data for the active household. This is especially useful in shared-household situations where another member may have recently added, edited, consumed, or discarded items.

![IMG_9761](https://github.com/user-attachments/assets/4e5c4c8a-7bc2-40d6-ac00-82a1d4abff61)


### 4.4 Search

The inventory screen includes search functionality so users can quickly find an item by name.

Examples of search use cases:

- checking whether milk is already in the house
- finding all ingredients related to a planned meal
- locating a specific item in a long inventory list

### 4.5 Category Filters

Inventory can also be filtered by category. This helps users focus on only one part of the kitchen at a time, such as produce, dairy, snacks, or custom categories.

Category filtering is helpful when:

- cleaning out one category of food
- identifying categories with the most waste
- narrowing a long list to a smaller set of related items

### 4.6 Sorting

Users can sort inventory using available sort options such as:

- expiration date
- alphabetical order
- date added

Sorting by expiration is particularly useful for deciding what to cook or use first.

![IMG_9762](https://github.com/user-attachments/assets/7fd7ceb5-7308-4c28-b207-79208b021009)


---

## 5. Adding Items Manually

### 5.1 Purpose

Manual item entry allows users to add food items directly into inventory. This is useful when:

- an item has no barcode
- a barcode scan is not available
- the user wants precise control over the item details
- the user is entering produce, leftovers, or other non-packaged items

### 5.2 Opening the Add Form

The user can open the add-item flow from the app’s add button, typically shown as a central `+` button.

Once opened, the form allows the user to enter item details.

### 5.3 Information Entered in the Add Form

Depending on the form state and feature support, users may enter:

- item name
- quantity
- unit
- category
- purchase date
- expiration date

The more complete the data is, the more useful expiration tracking and recipe matching become.

### 5.4 Category Suggestions

KIT can suggest an item category automatically based on the item name. For example, if a user enters a food name that clearly belongs to a certain category, the app may prefill a likely category.

This saves time during data entry and helps keep the inventory more organized.

### 5.5 Default Expiration Suggestions

If a user does not manually enter an expiration date, KIT may suggest one based on default shelf-life logic. This is useful for fast entry and helps users avoid leaving expiration blank.

Users should still review the suggested value and adjust it if needed.

### 5.6 Saving the Item

After the form is completed:

1. Review the entered details
2. Submit the form
3. Wait for the item to be added to inventory
4. Return to the inventory screen to confirm the result


---

## 6. Barcode Scanning and Scanned Item Review

### 6.1 Purpose

Barcode scanning provides a faster way to add products into inventory, especially packaged foods. Rather than typing every field manually, users can scan items and review the detected information before saving.

### 6.2 Starting a Barcode Scan

From the add-item flow, users can open the camera and switch into barcode scanning mode.

Typical scan flow:

1. Open the add-item form
2. Launch the camera
3. Use barcode scanning mode
4. Scan one or more products
5. Wait for product information to load

### 6.3 Reviewing Scanned Items

After scanning, KIT presents a scanned-item review flow where the user can:

- inspect detected items
- review prefilled details
- select which scanned items to keep
- edit item data before final submission

This review step is important because not all scanned data may be complete or correct.

### 6.4 Editing Before Save

Users can still adjust item details before adding scanned products to inventory. This allows correction of:

- item names
- units
- category assignments
- expiration dates
- quantities

### 6.5 Saving Scanned Items

Once reviewed, selected scanned items can be added into inventory.

**Screenshot Placeholder:**  
`[Screenshot: Barcode scanner screen]`

**Screenshot Placeholder:**  
`[Screenshot: Scanned items review list]`

---

## 7. Editing Inventory Items

### 7.1 Purpose

Editing allows users to correct item details after creation. This is useful when:

- a quantity changes
- an expiration date was wrong
- the category needs correction
- an item was added with incomplete data

### 7.2 Opening the Edit Flow

Users can tap or open an item from the inventory list to launch the edit flow.

### 7.3 Fields That Can Be Updated

Depending on implementation and permissions, users may update:

- item name
- quantity
- unit
- category
- purchase date
- expiration date

### 7.4 Saving Changes

After editing:

1. Review the updated information
2. Save the changes
3. Confirm that the inventory view reflects the update

**Screenshot Placeholder:**  
`[Screenshot: Edit item modal or edit form]`

---

## 8. Consuming, Discarding, and Undoing Item Actions

### 8.1 Purpose

KIT does not just track what is in the kitchen. It also helps users record what happened to items.

An item may leave active inventory because it was:

- **consumed** — used successfully
- **discarded** — thrown away or spoiled

Tracking this difference is important because it supports weekly sustainability insights.

### 8.2 Marking an Item as Consumed

Users can mark an item as consumed when it has been used or eaten. This removes it from the active inventory list and records that it was successfully used.

### 8.3 Marking an Item as Discarded

Users can mark an item as discarded when it is thrown away or no longer usable. This also removes it from active inventory, but records a different outcome than consumption.

### 8.4 Swipe Actions

The inventory screen supports swipe actions that allow users to quickly apply consume or discard behavior.

Typical usage:

- swipe in one direction to mark consumed
- swipe in the other direction to mark discarded

### 8.5 Undo

After a consume or discard action, KIT may show a temporary undo option. This helps users quickly correct mistakes.

Undo is useful when:

- the wrong item was swiped
- the wrong status was chosen
- the action was accidental

**Screenshot Placeholder:**  
`[Screenshot: Swipe actions on inventory item]`

**Screenshot Placeholder:**  
`[Screenshot: Undo bar after status update]`

---

## 9. Expiration Tracking and Alerts

### 9.1 Purpose

Expiration awareness is one of the central sustainability features of KIT. The app is designed to help users notice which ingredients should be used soon.

### 9.2 Expiration Indicators

Inventory items may display expiration urgency visually. This allows users to identify risk more quickly than by reading dates alone.

Examples of what this helps with:

- identifying what to cook first
- finding items that need attention today
- planning meals around soon-to-expire ingredients

### 9.3 Dashboard Priorities

The Home dashboard includes a top-priorities area that highlights items that are closest to expiration or most important to use soon.

This gives users a fast overview of urgent food decisions without needing to inspect the entire inventory manually.

### 9.4 Warning Buffer

Users can configure how many days before expiration an item should be considered a warning case. This allows the app to be tailored to different habits and household preferences.

For example:

- some users may want earlier reminders
- others may prefer fewer warnings until the item is very close to expiration

### 9.5 Local Notifications

KIT supports local device notifications for expiration reminders. These alerts are generated on the device and are intended to help users remember to check or use items before they spoil.

Users should make sure:

- device notification permissions are enabled
- notifications are turned on in app settings
- a valid notification time is configured

### 9.6 Weekly Reminder Notifications

The app may also schedule a weekly reminder to encourage users to review inventory or weekly insights.

**Screenshot Placeholder:**  
`[Screenshot: Expiration warning indicators in inventory]`

**Screenshot Placeholder:**  
`[Screenshot: Home dashboard priorities card]`

---

## 10. Recipes and Ingredient Matching

### 10.1 Purpose

The Recipes feature helps users decide what to cook using ingredients they already have. This directly supports the waste-reduction goal of the app.

### 10.2 How Recipe Matching Works

KIT looks at the current household inventory and fetches recipe suggestions based on available ingredients. These recipe suggestions are scored according to how well they match the user’s inventory.

This means users can quickly see:

- which recipes are a strong match
- which recipes help use existing ingredients
- which items might still be missing

### 10.3 Opening the Recipes Tab

To use recipe matching:

1. Open the Recipes tab
2. Wait for recipe suggestions to load
3. Review the listed results
4. Choose a recipe to open its details

### 10.4 Recipe Match Scores

Recipes are presented with KIT match scoring so that users can judge how well the recipe fits the current inventory.

Higher match scores generally indicate that the household already has more of the required ingredients.

### 10.5 “Can Make Now” Filter

An optional filter can be used to show recipes that can be made immediately using current ingredients. This is useful when users want a quick answer without shopping first.

### 10.6 Recipe Detail Screen

When a user taps a recipe, the recipe detail page shows more complete information such as:

- recipe title
- ingredients
- instructions

This allows users to move from “what can I make?” to “how do I make it?” within the same app flow.

**Screenshot Placeholder:**  
`[Screenshot: Recipes list with match scores]`

**Screenshot Placeholder:**  
`[Screenshot: Recipe detail screen]`

---

## 11. Dashboard and Weekly Sustainability Insights

### 11.1 Purpose

The Home dashboard provides a summary view of the household’s current food situation. It helps users quickly understand urgency, recent behavior, and progress.

### 11.2 Top Priorities

The dashboard highlights expiring items and related priorities so users can identify what needs attention first.

### 11.3 Weekly Insights

KIT includes weekly sustainability insights that summarize how food was handled over the course of the week.

These insights may include information such as:

- consumed vs. discarded items
- estimated money saved
- waste ratio
- top saved items
- top discarded items

### 11.4 Shop Smarter Suggestions

The app may also include “Shop Smarter” guidance based on recent usage patterns. This helps users reflect on purchasing behavior and make better future decisions.

### 11.5 Why These Insights Matter

These features make KIT more than a basic inventory list. Instead of only tracking items, the app encourages users to reflect on habits and improve food decisions over time.

**Screenshot Placeholder:**  
`[Screenshot: Home dashboard overview]`

**Screenshot Placeholder:**  
`[Screenshot: Weekly insights section]`

---

## 12. Household Management

### 12.1 Purpose

Household management allows multiple users to share one kitchen inventory. This is a major part of the app because many kitchens are used by more than one person.

### 12.2 Creating a Household

A user can create a new household when starting the app or later from the household management screen.

### 12.3 Joining a Household

A user can join an existing household using an invite code. This lets multiple users collaborate in one shared inventory space.

### 12.4 Viewing Members

The Household tab can display household membership information so users know who is part of the shared inventory.

### 12.5 Invite Codes

Owners can generate or share invite codes so that other users can join the household.

### 12.6 Switching Households

If a user belongs to more than one household, the app can switch active household context. This changes which inventory, recipes, and insights are shown.

### 12.7 Leaving a Household

Users can leave a household when they no longer want to participate in that shared inventory space.

### 12.8 Deleting a Household

In some cases, household owners may be able to delete a household.

**Screenshot Placeholder:**  
`[Screenshot: Household management screen]`

**Screenshot Placeholder:**  
`[Screenshot: Invite code or members section]`

---

## 13. Settings and Category Management

### 13.1 Purpose

The Settings area lets users customize how KIT behaves.

### 13.2 Expiration Warning Settings

Users can set how early expiration warnings appear by adjusting the warning buffer.

### 13.3 Notification Controls

Users can:

- enable or disable local notifications
- choose notification timing
- review whether reminders fit their usage habits

### 13.4 Appearance Options

The app includes appearance controls such as light/dark mode toggles, though persistence behavior may depend on the current build.

### 13.5 Category Management

KIT supports category management so users can better organize inventory. Users may be able to:

- create custom categories
- rename categories
- delete categories

This is useful when standard categories do not fully match a household’s needs.

**Screenshot Placeholder:**  
`[Screenshot: Settings screen]`

**Screenshot Placeholder:**  
`[Screenshot: Category management controls]`

---

## 14. Profile and Account Management

### 14.1 Purpose

The Profile area allows users to manage account information and personal settings.

### 14.2 Updating Profile Information

Users may update:

- display name
- avatar or profile picture

### 14.3 Changing Password

Users can access password-change functionality from the account/profile area.

### 14.4 Deleting the Account

Users may also be able to delete their account. However, restrictions may apply if the user still owns a household that must be handled first.

### 14.5 Account Ownership Restrictions

If a user still has owner responsibilities in a household, the app may prevent immediate deletion until those responsibilities are resolved.

**Screenshot Placeholder:**  
`[Screenshot: Profile page]`

---

## 15. Notification History

### 15.1 Purpose

KIT includes an in-app notification history view so users can review recent alerts that were shown in the app.

### 15.2 Accessing Notification History

Users can open notification history from the bell icon in the app header.

### 15.3 What the History Shows

The history modal may group recent notifications by time window or recency, making it easier to understand what reminders were recently triggered.

### 15.4 Clearing History

Users may also be able to clear recent notification history from the notification panel.

**Screenshot Placeholder:**  
`[Screenshot: Notification history modal]`

---

## 16. In-Progress Feature: Receipt Upload and OCR

### 16.1 Current Status

KIT includes user-interface support for receipt upload and receipt camera capture, but this feature should currently be treated as **in progress**.

### 16.2 Intended Purpose

The long-term goal of this feature is to let users scan or upload receipts and automatically extract grocery items into inventory.

### 16.3 Current Limitation

Based on current implementation status, receipt capture and receipt upload may not fully complete the item-extraction flow end-to-end in all environments.

Users should not rely on this feature as the primary item-entry method until it is fully verified.

### 16.4 How It Should Be Described in the Manual

This feature is appropriate to mention as:

- present in the interface
- under development
- not yet fully reliable

**Screenshot Placeholder:**  
`[Screenshot: Receipt upload or receipt capture UI]`

---

## 17. Troubleshooting

### 17.1 Cannot Sign In

Possible causes:

- wrong login credentials
- account not yet confirmed
- environment or authentication configuration issue

Suggested actions:

- verify email and password
- confirm account if required
- restart the app and try again

### 17.2 No Inventory Appears

Possible causes:

- no active household selected
- household not created or joined yet
- backend connection issue

Suggested actions:

- verify active household selection
- refresh inventory
- reopen the app and try again

### 17.3 Recipes Are Not Loading

Possible causes:

- no useful inventory ingredients are present
- backend/API configuration issue
- recipe service configuration issue

Suggested actions:

- make sure inventory contains usable ingredients
- refresh the recipes page
- verify the backend is functioning correctly

### 17.4 Barcode Scanning Does Not Work

Possible causes:

- camera permission denied
- scanning environment too dark
- barcode not recognized
- backend connectivity issue during lookup

Suggested actions:

- allow camera access
- improve lighting
- retry with a clearer barcode
- use manual item entry if needed

### 17.5 Notifications Are Not Appearing

Possible causes:

- device notification permissions are disabled
- local notifications are turned off in settings
- notification time is not configured appropriately

Suggested actions:

- enable device notifications
- confirm notification settings in the app
- wait for the next scheduled reminder window

### 17.6 Shared Household Changes Are Missing

Possible causes:

- user is viewing the wrong household
- another user updated a different household
- data needs refreshing

Suggested actions:

- confirm the active household
- pull to refresh
- reopen the app if the issue continues

### 17.7 Receipt Scan Does Not Add Items

Possible cause:

- receipt/OCR flow is still incomplete in the current version

Suggested action:

- use manual add or barcode scanning instead

---

## 18. Best Practices for Using KIT

To get the most value from KIT, users should:

- add items soon after shopping
- include expiration dates whenever possible
- review the Home dashboard regularly
- use recipe suggestions before shopping again
- mark items as consumed or discarded promptly
- keep categories organized
- enable notifications for expiring items
- encourage all household members to update shared inventory consistently

These habits improve inventory accuracy and make weekly insights more meaningful.

---

## 19. Future Additions to This Manual

Future versions of this manual should include:

- real screenshots for every major feature
- step-by-step visual walkthroughs
- labels for icons and controls
- a section on permissions and setup requirements
- a FAQ section
- expanded documentation for any feature that becomes fully implemented later, especially receipt/OCR flows

---
