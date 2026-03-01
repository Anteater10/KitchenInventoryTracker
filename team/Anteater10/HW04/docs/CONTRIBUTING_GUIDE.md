# Contributing Guide – Team 12 Mobile App

This document describes the workflow and standards for contributing to the Team 12 mobile app project. The goal is to ensure consistency, maintainability, and smooth collaboration across all team members.

## 1. Repository Structure Overview

Main folders relevant to development:

- `mobile/` – React Native / Expo mobile application  
- `backend/` – Backend services and API logic  
- `team/` – Documentation, sprint notes, retrospectives, HW folders  
- `team/Anteater10/HW04/` – Centralized documentation hub (created for HW04)

Before contributing, review:
- `docs/SETUP.md` for environment setup  
- `docs/ARCHITECTURE.md` for structural overview  

## 2. Branching Strategy

We use a feature-branch workflow.

### Main Branches
- `main` → Stable production-ready branch  
- Feature branches → Created for specific tasks  

### Naming Convention

Use clear, descriptive names:

feature/<short-description>  
bugfix/<short-description>  
docs/<short-description>  

Examples:

feature/add-expiration-warning  
bugfix/fix-notification-crash  
docs/update-setup-instructions  

## 3. Creating a New Branch

Always branch off the latest `main`.

git checkout main  
git pull origin main  
git checkout -b feature/your-feature-name  

## 4. Development Guidelines

### Code Style
- Follow consistent formatting  
- Use descriptive variable and function names  
- Avoid deeply nested logic  
- Keep components modular  
- Separate UI, logic, and utilities when possible  

### Mobile Folder Conventions

Inside `mobile/`:
- `types/` → Type definitions  
- `utils/` → Reusable helper functions  
- Screens/components → Organized logically by purpose  

## 5. Before Submitting a Pull Request (PR)

Before opening a PR:
1. Ensure the app builds successfully  
2. Test new features locally  
3. Remove debug logs  
4. Confirm no unrelated files are staged  
5. Write meaningful commit messages  

Commit message format:

Short summary (imperative tense)  
Optional longer description explaining why the change was made.  

Example:

Add expiration warning banner to inventory screen  
Displays a warning when an item is within 3 days of expiration.  

## 6. Pull Request Requirements

Each PR should include:
- Clear description of changes  
- Reason for the change  
- Screenshots (if UI-related)  
- Testing steps  
- Related issue (if applicable)  

PRs should be reviewed by at least one teammate before merging.

## 7. Code Review Expectations

Reviewers should check:
- Code clarity  
- Logic correctness  
- Edge cases  
- Architectural consistency  
- No unnecessary complexity  
- No breaking changes  

Constructive feedback is encouraged.

## 8. Documentation Updates

If your change affects:
- Setup  
- Architecture  
- Workflow  
- Major feature behavior  

You must update the relevant documentation file inside:

team/Anteater10/HW04/docs/

Documentation is part of the Definition of Done.

## 9. Definition of Done (DoD)

A feature is considered complete when:
- Code is implemented  
- Tested locally  
- PR reviewed and approved  
- No build errors  
- Documentation updated if needed  

## 10. General Collaboration Principles

- Communicate blockers early  
- Keep PRs small and focused  
- Avoid committing directly to `main`  
- Keep branches up-to-date  
- Respect team coding standards  

## 11. Questions or Issues

If unsure about:
- Architecture decisions  
- Branching strategy  
- Major refactors  

Discuss with the team before proceeding.

This guide ensures consistent development practices and improves long-term maintainability of the Team 12 mobile application.