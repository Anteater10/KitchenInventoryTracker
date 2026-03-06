# team/contributions/contrib_william.md

## William Chung — Code Contributions

My contributions focused on authentication systems, inventory management features, recipe prioritization, and user interface improvements for the Kitchen Inventory Tracker (KIT) mobile application. The following sections list my work in chronological order based on pull request creation.

---

## Inventory Item Creation System

### Frontend Add Item Form
PR: #60 — Implement frontend add item form component

- Implemented the modal UI for creating a new inventory item.
- The form collects item name, quantity, unit, and expiration date.
- This PR focused entirely on frontend UI; backend integration came later.

### Backend Endpoint for Item Creation
PR: #81 — Implement backend endpoint for adding new items

- Added a backend endpoint that allows inventory items to be created when provided a household ID.
- Connected the frontend add-item form to this endpoint so form submissions populate the database.

---

## Recipe Expiration Prioritization

PR: #152 — Prioritize expiration logic

Implemented backend logic to prioritize recipes using ingredients that will expire soon.

Features include:

- Detection of soon-to-expire ingredients.
- Creation of a separate array for expiring ingredients.
- A scoring function that ranks recipes based on how many expiring ingredients they contain.

### RecipeCard Expiration Badge

- Added a badge on the RecipeCard UI that displays how many expiring ingredients a recipe uses.
- Recipes with higher counts of expiring ingredients are ranked higher in recommendations.

---

## Image Capture and Upload

### Camera Integration
PR: #165 — Implement open camera button in add item form

- Added a camera button within the Add Item form.
- Users can capture a photo and preview it before confirming.
- Users can retake the image or submit it for scanning.
- Images are sent to the `/receipts/scan` endpoint (OCR backend pending).

### Image Upload from Device
PR: #166 — Upload images button

- Added functionality to upload images from the phone gallery or files app.
- The preview UI mirrors the camera capture workflow.
- Images are also sent to the `/receipts/scan` endpoint for future OCR processing.

---

## Inventory Interaction Improvements

### Swipe-to-Delete
PR: #177 — Add swipe to delete inventory items functionality

- Implemented swipe-to-delete interaction on inventory cards.
- A circular trash icon fades and slides into view as the swipe progresses.
- A threshold ensures deletion only occurs when the swipe passes a certain distance.
- Cancelled gestures return the card to its original position.

### Global Add Item Button
PR: #195 — Moved add button to navbar

- Relocated the Add Item button to the center of the bottom navigation bar.
- The button is accessible from any screen and opens the Add Item form within the inventory view.
- Adjusted bottom padding on pages so list items are no longer hidden behind the navigation bar.

---

## Authentication Infrastructure

### Google ID Token Verification Backend
PR: #223 — Verify Google ID token, exchange JWT

- Implemented the `POST /auth/google` backend endpoint.
- The endpoint validates Google ID tokens by verifying:
  - Signature
  - Audience (aud)
  - Issuer (iss)
  - Expiration (exp)
- The system retrieves or creates a user using the `sub` claim and issues an application JWT/session.

### Google Sign-In Frontend
PR: #251 — Sign in with Google

- Added a **Sign in with Google** option to the login page.
- Integrated frontend authentication flow with the backend token verification endpoint.

---

## Profile Management

PR: #258 — Profiles page

Implemented a user profile management page accessible from the avatar dropdown.

Features include:

- Updating profile picture
- Editing display name
- Viewing the registered email address
- Linking a Google account
- Changing passwords

---

## Authentication UI Improvements

PR: #268 — Updated signin and signup page UI

- Redesigned the login page to include Google sign-in.
- Updated the signup page layout for consistency with the new login interface.

---

## Password Recovery

PR: #273 — Forgot password OTP

- Added a **Forgot password** option during login.
- Users can request a one-time password (OTP) sent to their email.
- The OTP can then be used to authenticate.

---

## Notification System

PR: #284 — Notification summary

- Added a notification summary panel in the top-left header area.
- Displays recent notifications for the user.
- Users can clear notifications once they have read them.

---

## Notes on Contributor Graph

Most commits are attributed to my GitHub account (`wchungg`). This is mostly an accurate representation (with the exception of the 3 million lines). Beyond the specific changes mentioned, my commits also includes a series of bug fixes and smaller UI tweaks. I was also active in code reviewing and trying to merge PRs as soon as possible. 


---

## Summary

My work focused on several major areas of the project:

- Authentication systems (Google OAuth and OTP login)
- Profile and account management
- Inventory creation and deletion interactions
- Image capture and upload workflows
- Recipe recommendation improvements based on ingredient expiration
- UI improvements and navigation updates
- Notification system implementation

These contributions expanded the core functionality, usability, and authentication capabilities of the Kitchen Inventory Tracker application.