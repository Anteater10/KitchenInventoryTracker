# team/contributions/CONTRIBS.md
## Summary Explanations for Contributions Graph
**More detailed explanations are included under each team member's section below.**
- 3 million lines added and deleted: Jasmine mistakenly ran npm install in the root instead of mobile and it got merged to main. Nathan reverted this.
- 7/low number of total commits: Andy has been working on entire issues and pages on his own but performs a singular commit at the end, which is not representative of all his contributions. Also any team members squashing commits have a lower amount reflected through the graph.
<img width="745" height="756" alt="Screenshot 2026-03-06 at 4 01 51 PM" src="https://github.com/user-attachments/assets/bea1e374-2f49-4301-91ef-e4996c31e097" />

# Team Member Breakdown
## Evania (evaniacheng)

I contributed to both the **frontend feature development and backend logic** of the application. My work focused on improving the user experience, implementing data-driven insights, and developing core functionality for food tracking and recommendations.

#### Feature Development

I developed the initial **Weekly Insights dropdown** and the **Shop Smarter recommendations system**, which helps users make better grocery decisions based on their inventory and waste patterns. I also implemented **recipe matching with inventory ingredients**, including scoring recipes based on ingredient expiration to prioritize recipes that reduce food waste. In addition, I added the **“Can Make Now” recipe toggle**, allowing users to filter recipes that can be prepared with ingredients currently in their inventory.

#### Backend & Data Logic

For backend, I implemented:

* Usage and waste aggregation logic for analytics
* Expiration status calculation for inventory items
* `calculateDaysToExpiration` utility for tracking freshness
* Money saved calculation based on BLS item data

These features support the application’s goal of helping users track and reduce food waste through meaningful data insights.

#### UI Development & Improvements

On the frontend, I contributed improvements to the interface, including:

* Functionalizing the **Settings page**
* Unifying and refactoring the **Add Item form**
* Fixing **dark mode inconsistencies**
* Improving overall navigation by allowing the app to **launch directly to the Home screen**

I also worked on refining UI components to ensure a consistent user experience across screens.

#### Bug Fixes & Maintenance

I addressed various bugs and usability issues throughout development, including fixes to form behavior, expiration logic, and UI inconsistencies.

#### Collaboration

I regularly opened pull requests and incorporated feedback through code reviews. My work involved coordinating frontend features with backend logic and ensuring that new functionality integrated cleanly into the existing application architecture.

## Jasmine (jasminetan0510)

#### Contribution Breakdown
1. During sprint 1 I worked on the CRUD operations story with Timothy and William. I was in charge of the DEL endpoints. This covered issues regarding the frontend and backend.
2. In between the sprints I recorded the MVP video.
3. During sprint 2 I worked on the Weekly Insights Card with Evania. I was responsible for weekly notifications, refactoring, and adding cards to the Home screen.
4. Throughout I worked on scribing some standup meetings, putting together documentation, performing some CRs, and testing individual branches.

#### Active Issues I'm Working On
- Sort recipes by carbon, land, water footprint

#### Contributions Graph Clarification
It notes that I have added over 3 million lines in the contributions graph, which can be explained by my mistake in performing npm install in the root directory instead of mobile. Nathan reverted this issue.

#### Summary of Completed Issues
- Create all CRUD story issues w/ acceptance criteria
- DEL frontend
- DEL backend
- Record MVP video
- Weekly notification trigger
- Fetch recipes using prioritized ingredients
- Refactor weekly insights into separate card components
- Rearrange top priorities card
- Add recommended recipes to weekly insights
- Add weekly insights date

## Timothy (timothytwu)

#### Contribution Breakdown
1. During sprint 1 I worked on the CRUD operations story with Jasmine and William, making the frontend edit item form as well as the related backend endpoints on the form.
2. During sprint 2 I worked on camera capabilties. I worked on creating the input type navigation popup, camera integrations, and barcode functionalities.
3. Other misc. items I've worked on include small UI changes (buttons, colors), testing, and code reviewing.

#### Active Issues:
UI Debugging for the Camera modals

#### Contributions Graph Clarification
I think my commit/code history is pretty reflective of my contributions. I will say that I think a majority of my commits are large, as I like to test locally and ensure that features are properly developed before commiting the code to a branch.

#### Summary of Completed Issues
- camera button on add item form
- barcode scanner and camera capture toggle
- Google ML Kit integration
- Food Facts API endpoint
- Edit Item form, edit endpoint (for backend)
- Bulk Add item Screen
- Prefilled edit item forms
- Bulk Add endpoint capabilities
- bulk Add modal popup debugging 

## William (wchungg)

#### William Chung — Code Contributions
My contributions focused on authentication systems, inventory management features, recipe prioritization, and user interface improvements for the Kitchen Inventory Tracker (KIT) mobile application. The following sections list my work in chronological order based on pull request creation.

### Inventory Item Creation System

#### Frontend Add Item Form
PR: #60 — Implement frontend add item form component

- Implemented the modal UI for creating a new inventory item.
- The form collects item name, quantity, unit, and expiration date.
- This PR focused entirely on frontend UI; backend integration came later.

#### Backend Endpoint for Item Creation
PR: #81 — Implement backend endpoint for adding new items

- Added a backend endpoint that allows inventory items to be created when provided a household ID.
- Connected the frontend add-item form to this endpoint so form submissions populate the database.

### Recipe Expiration Prioritization

PR: #152 — Prioritize expiration logic

Implemented backend logic to prioritize recipes using ingredients that will expire soon.

Features include:

- Detection of soon-to-expire ingredients.
- Creation of a separate array for expiring ingredients.
- A scoring function that ranks recipes based on how many expiring ingredients they contain.

#### RecipeCard Expiration Badge

- Added a badge on the RecipeCard UI that displays how many expiring ingredients a recipe uses.
- Recipes with higher counts of expiring ingredients are ranked higher in recommendations.

### Image Capture and Upload

#### Camera Integration
PR: #165 — Implement open camera button in add item form

- Added a camera button within the Add Item form.
- Users can capture a photo and preview it before confirming.
- Users can retake the image or submit it for scanning.
- Images are sent to the `/receipts/scan` endpoint (OCR backend pending).

#### Image Upload from Device
PR: #166 — Upload images button

- Added functionality to upload images from the phone gallery or files app.
- The preview UI mirrors the camera capture workflow.
- Images are also sent to the `/receipts/scan` endpoint for future OCR processing.

### Inventory Interaction Improvements

#### Swipe-to-Delete
PR: #177 — Add swipe to delete inventory items functionality

- Implemented swipe-to-delete interaction on inventory cards.
- A circular trash icon fades and slides into view as the swipe progresses.
- A threshold ensures deletion only occurs when the swipe passes a certain distance.
- Cancelled gestures return the card to its original position.

#### Global Add Item Button
PR: #195 — Moved add button to navbar

- Relocated the Add Item button to the center of the bottom navigation bar.
- The button is accessible from any screen and opens the Add Item form within the inventory view.
- Adjusted bottom padding on pages so list items are no longer hidden behind the navigation bar.

### Authentication Infrastructure

#### Google ID Token Verification Backend
PR: #223 — Verify Google ID token, exchange JWT

- Implemented the `POST /auth/google` backend endpoint.
- The endpoint validates Google ID tokens by verifying:
  - Signature
  - Audience (aud)
  - Issuer (iss)
  - Expiration (exp)
- The system retrieves or creates a user using the `sub` claim and issues an application JWT/session.

#### Google Sign-In Frontend
PR: #251 — Sign in with Google

- Added a **Sign in with Google** option to the login page.
- Integrated frontend authentication flow with the backend token verification endpoint.

### Profile Management

PR: #258 — Profiles page

Implemented a user profile management page accessible from the avatar dropdown.

Features include:

- Updating profile picture
- Editing display name
- Viewing the registered email address
- Linking a Google account
- Changing passwords

### Authentication UI Improvements

PR: #268 — Updated signin and signup page UI

- Redesigned the login page to include Google sign-in.
- Updated the signup page layout for consistency with the new login interface.

### Password Recovery

PR: #273 — Forgot password OTP

- Added a **Forgot password** option during login.
- Users can request a one-time password (OTP) sent to their email.
- The OTP can then be used to authenticate.

### Notification System

PR: #284 — Notification summary

- Added a notification summary panel in the top-left header area.
- Displays recent notifications for the user.
- Users can clear notifications once they have read them.

### Notes on Contributor Graph

Most commits are attributed to my GitHub account (`wchungg`). This is mostly an accurate representation (with the exception of the 3 million lines). Beyond the specific changes mentioned, my commits also includes a series of bug fixes and smaller UI tweaks. I was also active in code reviewing and trying to merge PRs as soon as possible. 

### Summary

My work focused on several major areas of the project:

- Authentication systems (Google OAuth and OTP login)
- Profile and account management
- Inventory creation and deletion interactions
- Image capture and upload workflows
- Recipe recommendation improvements based on ingredient expiration
- UI improvements and navigation updates
- Notification system implementation

These contributions expanded the core functionality, usability, and authentication capabilities of the Kitchen Inventory Tracker application.

## Nathan (ngostream)

I contributed across the full stack throughout the project, with 42 pull requests (41 merged, 1 open draft).

#### Frontend / Mobile (React Native)

My earliest contributions set up the core app structure:  tab-based navigation, the inventory page and item components, and the initial infrastructure (components, hooks, theme). From there I built out key UI features including:

- Search bar for inventory items
- Floating sort menu and filter button upgrades
- Universal header component
- Group-by-category view
- Profile dropdown with refactored settings page
- Unified edit/add item form
- Toast popups and haptic feedback for household actions and item management
- Scan review page
- Receipt OCR feature *(in progress, #282)*

#### Backend (Python / FastAPI)

- Added CORS middleware early on to unblock frontend–backend communication
- Refactored `main.py` into modular routers for cleaner code organization
- Made backend communication changes to support the mobile client

#### Recipes

- Built the recipe detail page with live backend fetching
- Added routing to the recipes section
- Updated the recipe scoring system with UI integration

#### Testing

- Added tests for Google authentication helpers (#242)
- Improved auth and inventory test coverage on mobile (#243)
- Enhanced `AddItemForm` categorization logic with tests (#244)
- Updated Jest configuration for `@testing-library/react-native` (#277)

#### Documentation / Miscellaneous

- Standup and section files: class08, class11, sec04, sec06, lect13
- Contributed to Retro01
- Added `.pycache` to `.gitignore`
- Reset the project scaffold early in the quarter

#### Scribing & Emergency Fixes

- Served as scribe once for sprint planning, capturing decisions and action items for the team
- Regularly scribed during standups, documenting progress, blockers, and next steps
- Made several emergency direct commits to `main` to restore stability when a PR broke the main branch or code was accidentally reverted, these contributions may not appear as PRs in the contributor graph but were critical to keeping the codebase functional

#### Pull Request Summary

| # | Title |
|---|-------|
| #282 | nn - receipt ocr *(open draft)* |
| #279 | nn - scan review page |
| #277 | nn - Update Jest configuration and tests for @testing-library/react-native |
| #275 | nn - Refactor main.py: extract API routes into modular routers |
| #267 | nn - hw04 b |
| #265 | nn - unify edit and additem form |
| #244 | nn - Enhance AddItemForm categorization logic and tests |
| #243 | nn - Improve auth + inventory test coverage on mobile |
| #242 | nn - Add tests for Google authentication helpers |
| #234 | nn - add toast popups for household actions, adding and deleting items along with haptic feedback |
| #231 | nn - hw04a |
| #200 | nn - add profile dropdown and move refactored settings page to the dropdown |
| #190 | nn - group by category |
| #188 | nn - floating sort menu |
| #187 | nn - add universal header component |
| #170 | reorganize sprint planning into its own file, lect13 standup |
| #167 | nn - update recipe scoring system and apply to ui |
| #161 | nn - Add group by category capability WIP |
| #160 | Sec06 |
| #157 | nn - Recipe Detail Page that Fetches Backend |
| #156 | nn - Add search bar for inventory items |
| #141 | class11 standup |
| #117 | nn - add routing to recipes and a placeholder recipe details page |
| #111 | nn - restore filter alignment and modal, backend support for expo go, prevent save button spam, refresh indicator consistency |
| #104 | nn - backend communication changes |
| #96 | sec04 standup |
| #94 | nn - add frontend wiring for sorting by add date |
| #92 | add purchase date sorting capability to inventoryview |
| #87 | class08 standup |
| #85 | nn - filter button upgrade |
| #84 | nn - add Additem handling to inventory screen and update AddItemForm component |
| #83 | nn - add cors middleware to backend |
| #71 | nn - refactor inventory and edit pages |
| #61 | Add Backend inventory fetch and localhost support |
| #59 | add pycache to gitignore |
| #58 | introduce tab based navigation and placeholder dashboard page |
| #56 | Retro01 |
| #55 | add inventory page and inventory item component |
| #53 | restore infrastructure: components, hooks, theme for reference |
| #50 | run reset-project, keep example app |
| #8 | Add Initial README.md for Class04 |
| #6 | Add NathanN.md for Lab01 |

## Hung (Hungkhuu04)
#### Role

Full-stack developer and DevOps lead. Responsible for scaffolding the initial project infrastructure (mobile app, backend, database, CI/CD), implementing core features across the entire stack, and maintaining code quality through testing and code review.

#### GitHub Stats

- **~103 commits** across the project (attributed to three Git identities: "Hung Khuu" — 89, "Hungkhuu04" — 12, "hungkhuu08" — 2)
- **30 merged pull requests** out of ~150 total repo PRs (~20%)

> **Note on the Contributors graph:** My commits are split across three GitHub-linked identities because I worked from different machines with different Git configs. All three ("Hung Khuu", "Hungkhuu04", "hungkhuu08") are me.

#### Key Contributions by Area

#### Infrastructure & DevOps

| PR | Description |
|----|-------------|
| [#41](https://github.com/ucsb-cs184-w26/team12-KIT/pull/41) | Scaffolded the React Native / Expo mobile app (initial project structure, dependencies, tooling) |
| [#57](https://github.com/ucsb-cs184-w26/team12-KIT/pull/57) | Set up Supabase database and the FastAPI backend folder |
| [#199](https://github.com/ucsb-cs184-w26/team12-KIT/pull/199) | Added GitHub Actions CI/CD workflows for automated backend and mobile PR checks |
| [#119](https://github.com/ucsb-cs184-w26/team12-KIT/pull/119) | Wrote installation and deployment instructions |

#### Authentication & User Management

| PR | Description |
|----|-------------|
| [#121](https://github.com/ucsb-cs184-w26/team12-KIT/pull/121) | Built the login system with auth-aware backend access and user provisioning |
| [#149](https://github.com/ucsb-cs184-w26/team12-KIT/pull/149) | Implemented multi-user household invitations (invite codes, share UI, join-by-code flow) |
| [#266](https://github.com/ucsb-cs184-w26/team12-KIT/pull/266) | Replaced native Google Sign-In with Supabase OAuth for cross-platform compatibility |
| [#276](https://github.com/ucsb-cs184-w26/team12-KIT/pull/276) | Added display name support and "added by" tracking for inventory items |

#### Core Features

| PR | Description |
|----|-------------|
| [#82](https://github.com/ucsb-cs184-w26/team12-KIT/pull/82) | Sort inventory by expiration date and alphabetically |
| [#100](https://github.com/ucsb-cs184-w26/team12-KIT/pull/100) | Spoonacular-backed recipe fetching and mobile integration |
| [#176](https://github.com/ucsb-cs184-w26/team12-KIT/pull/176) | Backend endpoints for household delete (owner only) and leave |
| [#229](https://github.com/ucsb-cs184-w26/team12-KIT/pull/229) | Household delete/leave UI with confirmation dialogs and error handling |
| [#184](https://github.com/ucsb-cs184-w26/team12-KIT/pull/184) | Moved household management into the bottom tab navigation |
| [#278](https://github.com/ucsb-cs184-w26/team12-KIT/pull/278) | Custom inventory categories (full-stack: backend + mobile) |

#### Bug Fixes & UX Improvements

| PR | Description |
|----|-------------|
| [#250](https://github.com/ucsb-cs184-w26/team12-KIT/pull/250) | Fixed app crash when changing unit type in the edit item form |
| [#249](https://github.com/ucsb-cs184-w26/team12-KIT/pull/249) | Added pull-to-refresh across all tabs and fixed leave household button |
| [#245](https://github.com/ucsb-cs184-w26/team12-KIT/pull/245) | Clarified trash icon action to distinguish "consumed" vs "delete" |
| [#262](https://github.com/ucsb-cs184-w26/team12-KIT/pull/262) | Added loading indicators for household and inventory screens |
| [#288](https://github.com/ucsb-cs184-w26/team12-KIT/pull/288) | Optimized backend queries and mobile rendering performance |
| [#292](https://github.com/ucsb-cs184-w26/team12-KIT/pull/292) | Fixed keyboard covering input fields on iOS/Android |

#### Testing & Documentation

| PR | Description |
|----|-------------|
| [#175](https://github.com/ucsb-cs184-w26/team12-KIT/pull/175) | Added unit tests for backend and aligned ARCHITECTURE.md with the actual schema |
| [#228](https://github.com/ucsb-cs184-w26/team12-KIT/pull/228) | HW04 test coverage push — backend and mobile component tests |
| [#182](https://github.com/ucsb-cs184-w26/team12-KIT/pull/182) | Created DESIGN.md |
| [#9](https://github.com/ucsb-cs184-w26/team12-KIT/pull/9) | Initial project documentation |

#### Non-Code Contributions

- Led team retrospectives and documented outcomes (RETRO_01, RETRO_02)
- Reviewed and merged teammates' PRs throughout the project
- Set up and maintained the CI/CD pipeline that the whole team relies on for PR checks
- Wrote contributing guide and deployment docs so teammates could onboard quickly

## Andy (Anteater10)

I contributed to the project in several important areas, including feature development, debugging, research, and deployment. Although my commit count may appear smaller on the GitHub contributors graph, that does not fully reflect the scope of my work. While I had fewer commits than some teammates, those commits were often larger and tied to major feature development.

### My main contributions

#### Expiration-date feature development
- I implemented core work for the **expiration date** functionality.
- I built the **expiration labeling system** and related settings support.
- I worked on **expiration notifications**, including scheduling/buffer logic.
- I contributed to the overall **notification MVP** and expiration workflows.

#### Settings and customization
- I independently implemented substantial parts of the **settings** feature.
- I contributed to **custom categories** work. Some of this effort is not directly attributed to me in the PR history because a teammate submitted the final PR after completing the required database integration, but I contributed to the feature design and implementation work beforehand.

#### Bug fixes and support work
I also worked on fixes and support tasks including:
- **Manual.md**
- **swiping** on consumed / deleted item - fixed
- **household** UI page was too clusted, conditional rendering - fixed
- **scrolling** some pages had scrollings issue - fixed

#### Research and technical decision-making
- I spent significant time researching the project’s **tech stack** and implementation options.
- I helped identify **Spoonacular** as an API option.
- I researched a **FSIS database/source** for expiration-related data.
- I investigated approaches for **notification systems** and feature feasibility.

#### Deployment
- One of my biggest contributions was **deployment research and setup**.
- I spent about 2 weeks working through how to deploy both the frontend and backend.
- This was especially difficult because the repository was private inside the organization, which caused problems with external deployment services such as **Railway** and **Render** accessing the codebase.
- I spent multiple hours across the week troubleshooting this and eventually figured out a workable deployment path.
- Deployed on Fly.io for backend
- Deplpoyed on Expo Go EAS - Publish for frontend

#### Examples of visible feature/work areas
Some of the work I contributed to is reflected in:
- **Add expiration labeling system and settings feature**
- **Mobile: expiration notifications, buffer-based scheduling, settings**
- **Notification MVP**
- **Expiration date**
- **Custom categories**
- **Household**
- **Manual.md**
- **Swiping fix**
- **Scrolling issue fix**

Because of the way work was split across the team, the GitHub contributors graph does not fully capture everything I worked on. Some of my contributions involved research, integration, troubleshooting, and feature work that was later pushed through a teammate’s PR. Overall, my contribution was not just in the number of commits, but in the size, importance, and technical difficulty of the work I completed.

