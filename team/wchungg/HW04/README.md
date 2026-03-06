# HW04-B Contribution - Implementation (wchungg)

Assessment: My work will be evaluated by Nathan Ngo, and I will evaluate Timothy Wu

## Purpose

This README documents my HW04 contribution for Team 12's app, KIT. Evidence of my changes can be viewed in the folders titled "starting-point" and "ending-point"

The goal of this contribution is to expand the authentication system and introduce user account management functionality, making it easier for new and returning users to use this app. 


## Starting Point

Screenshots of what the UI looked like prior to changes: `./starting-point/`
These screenshots show that:
- The app only supported a basic email & password auth flow, which required users to manually enter credentials in order to create an account or log in. 
- Sign In and Sign Up pages were functional but visually minimal, with limited styling. Nothing about it felt unique to our project. 
- No third-party authentication options existed such as Google Sign-In. 

A profile page had also yet to be implemented, meaning users could not view, manage, or update their account informations after the initial account creation. Linking authentication methods and editing user data was not available. 

---

## What This Contribution Adds (After)
### Implementation Type
My HW04 contribution went according to the agenda as planned, and involves a combination of:
- Front-end implementation
- Authentication system integration (New Authentication features)
- UI/UX improvements

#### Google Sign-In Integration
Allows users to authenticate using their Google account by adding support for Google OAuth authentication, removing the need to manually enter credentials and improving both convenience and security.

#### Profile Page / Account Management
Introduced a dedicated profile screen where users can view and manage their account information. They can update their profile picture, change their display names, view the email they used to create a KIT account, and delete their account.  

#### Improved Login and Signup UI
Refined styling and improved layout designs to ensure the authentication flow is visually consistent with the rest of the application. There's an extra icon that users can toggle to momentarily view their passwords. 

These changes can be viewed in the folder titled: `/ending-point/`, which includes:
- remodeled signup and signin page
- profiles page
The specific files changed include:
- `mobile/app/(auth)/`: which includes UI changes to `login.tsx` and `signup.tsx`
- `backend/app/main.py`: consists of backend logic for exchange and validating JWT tokens
- `backend/app/api/account.py`: deleting users feature
- `mobile/app/context/`: for profile and auth related changes
- `mobile/__tests__/rendered`: tests related to signup and login page have also been adjusted accordingly. 
links:
- https://github.com/ucsb-cs184-w26/team12-KIT/tree/main/mobile/app/(auth)
- https://github.com/ucsb-cs184-w26/team12-KIT/tree/main/backend/app
- https://github.com/ucsb-cs184-w26/team12-KIT/tree/main/backend/app/api
- https://github.com/ucsb-cs184-w26/team12-KIT/tree/main/mobile/context 
- https://github.com/ucsb-cs184-w26/team12-KIT/tree/main/mobile/__tests__/rendered

## Problem Being Addressed
Prior to this contribution, the project had several usability and customization limitations:
1. Limited authentication options: Users could only log in with email/password credentials, which increases friction and does not follow modern authentication standards. The auth page is the first impression the user has of an app, so it's important to start off strong. 

2. No account management interface:
Without a profile page, users had no way to view or manage their account information after signing up. This meant if they made a typo, or they suddenly decided they wanted to change, they were stuck with their choice. 

3. Inconsistent UI experience during onboarding
The login and signup screens had minimal styling and did not visually match the rest of the application. There were also additional dark mode inconsistencies that were addressed in these changes. 


## Acceptance Criteria / Definition of Done

The implementation is considered complete when the following conditions are satisfied:

### Authentication Features
- Users can log in using Google Sign-In successfully.
- Unsuccessfuly attempts / cancelling is handled without issues. The user is not logged in, but can try again. 
- Google authentication integrates with the backend authentication system by storing in db along with the rest of the users.
- Existing email/password login functionality (error checking & handling) continues to work without regression. 

### Profile Page
- A profile page exists within the application that cohesively fits with the rest of the pages. 
- The profile page accurately displays the current user's account information.
- The page loads correctly after login and integrates with the authentication context.
- The information is now saved until the user intentionally clicks the save button, after which changes are instantly and correctly reflected in the database.

### UI Improvements

- Login and signup pages have improved styling and visual consistency without compromising functionality. Everything can be clearly read and accessed.  
- The UI follows the application's design theme and layout structure.
- light and dark mode are properly handled to ensure visibility. 


## Evaluation Method
The changes can be evaluated through:
- Manual testing of the authentication flow. Ensure that authentication has not be broken, where only correct credentials are accepted, otherwise errors are clearly displayed. 
- Verification that the profile page loads and displays user data correctly.
- Checking that changes made to account info are reflected in the database.
- Contents in both light and dark mode are easy to see.

## Overall Impact
This contribution improves the user experience of the Kitchen Inventory Tracker project. For users, authentication becomes more convenient and intuitive, and the addition of a profile management page means more account customization. THese extra options help to make the app feel more personalized and user-centered. This contributes towards not just making the app functional, but also engaging and enjoyable to use. 
