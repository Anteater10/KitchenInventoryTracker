# HW04-B Answers (Implementation)

---

## Q2 Staying the Course or Pivot?

**Choice:** I pivoted.

I started with a Weekly Insights dashboard enhancement plan, and after completing one feature addition (Shop Smarter recommendations), I pivoted the remaining scope to dark-mode quality fixes because readability and contrast issues were affecting core user flows.

**New problem description after pivot:**  
Improve usability and consistency in dark mode across high-traffic screens while preserving and extending Weekly Insights value with actionable recommendations.

**Starting point of this new scope (project state before contribution):**
- `team/evaniacheng/HW04/hw4.md` documents the initial state and planned contribution.
- `team/evaniacheng/HW04/before/weekly_insights_before.png` captures the baseline Weekly Insights UI/state before this HW04 implementation work.
- Additional before-state evidence in `before/`: `add_item_before.PNG`, `edit_item_before.PNG`, `settings_before.PNG`, and `household_before.PNG`.
- Before the pivot, dark mode had inconsistent contrast/tint behavior across several app surfaces (dashboard, forms, and scan/camera-related UI), reducing readability.

**Assessment reviewer:**  
Jasmine (team-assigned in-team evaluator for my HW04-B submission).

---

## Q3 GitHub Folder(s)

Primary HW04 folder:
- `team/evaniacheng/HW04/`
- `team/evaniacheng/HW04/README.md` explains the overall structure of this HW04 submission folder.

Main implementation folders touched by this contribution:
- `mobile/app/(tabs)/`
- `mobile/components/insights/`
- `mobile/context/`
- `mobile/constants/`
- `mobile/components/`
- `backend/app/api/`
- `backend/data/`

Repository URLs (adjust branch if needed):
- https://github.com/ucsb-cs184-w26/team12-KIT/tree/main/team/evaniacheng/HW04
- https://github.com/ucsb-cs184-w26/team12-KIT/tree/main/mobile/app/(tabs)
- https://github.com/ucsb-cs184-w26/team12-KIT/tree/main/mobile/components/insights
- https://github.com/ucsb-cs184-w26/team12-KIT/tree/main/backend/app/api
- https://github.com/ucsb-cs184-w26/team12-KIT/tree/main/backend/data

---

## Q4 Scope and Purpose

**Implementation type:**  
Frontend + backend feature implementation and quality fortification (new recommendation feature integration, dashboard behavior/state handling, and dark-mode UI improvements).

**Specific problem tackled:**  
The dashboard mostly reported past behavior, but did not give clear forward-looking shopping guidance. At the same time, dark-mode readability/consistency problems reduced usability on important screens. I addressed both by adding actionable recommendation output (Shop Smarter) and improving dark theme clarity in core flows.

**Definition of Done / Acceptance criteria:**
1. Home dashboard shows a working **Shop Smarter** card when relevant stats exist.
2. Recommendations cover both directions:
   - “Avoid overbuying” from discarded patterns
   - “Consider buying more” from quickly consumed patterns
3. Weekly Insights loading/error/empty states remain stable and no major regressions are introduced.
4. Backend 7-day stats endpoint returns the fields needed for recommendations.
5. Dark mode readability and contrast are improved across prioritized screens/components used in daily flow.

---

## Q5 Main Products / Results

### Main results in plain text

Before this work, Weekly Insights focused on retrospective metrics (waste/saved totals, top consumed, money saved estimate) and lacked recommendation guidance. After this work, the Home dashboard includes a **Shop Smarter** section that turns recent usage patterns into concrete shopping suggestions. This includes “avoid overbuying” guidance from discarded trends and “consider buying more” guidance from quickly consumed items.

On the backend side, the 7-day household stats endpoint now supports these recommendation signals with richer outputs (including discarded and quickly-consumed groupings). On the frontend side, the dashboard consumes those outputs and conditionally renders recommendation cards/messages.

I also performed a dark-mode quality pass to improve text/control readability and consistency on important interaction paths, reducing low-contrast friction and improving overall usability in dark theme.

### Visuals (what they are and what they mean)

Visuals collected in `team/evaniacheng/HW04/`:
- `before/weekly_insights_before.png`: baseline screenshot of Weekly Insights before this HW04 contribution.
- `before/add_item_before.PNG`: add-item flow before dark-mode polish.
- `before/edit_item_before.PNG`: edit-item flow before dark-mode polish.
- `before/settings_before.PNG`: settings screen before dark-mode polish.
- `before/household_before.PNG`: household screen before dark-mode polish.
- `after/README.md`: reference list for after-state visuals and what each one demonstrates.

After screenshots now included for grading clarity:
- `after/weekly_insights_after.PNG`: Weekly Insights after implementation updates (including Shop Smarter).
- `after/add_item_after.PNG`: add-item flow after dark-mode improvements.
- `after/edit_item_after.PNG`: edit-item flow after dark-mode improvements.
- `after/settings_after.PNG`: settings screen after dark-mode improvements.
- `after/household_after.PNG`: household screen after dark-mode improvements.

These visuals demonstrate the contrast between starting point and delivered implementation outcome.

---

## Q6 Resources Used

- Existing KIT codebase architecture and APIs (`mobile` + `backend`).
- React Native / Expo app stack and existing theming system (`ThemedText`, `ThemedView`, theme constants/hooks).
- FastAPI backend route and aggregation logic for 7-day stats.
- Supabase-backed inventory/stats data flow already present in the project.
- AI assistance for drafting/refining implementation documentation and answer framing.

---

## Q7 Impact on Project

**What I learned for final-stretch trajectory:**  
The project benefits from balancing feature work with quality work. A targeted feature addition (Shop Smarter) can improve decision-making value, but usability polish (dark mode consistency/readability) is equally important for real day-to-day adoption. For final stretch planning, this suggests continuing to pair user-visible features with reliability/accessibility polish.

**Is the project better off now? Why/why not?**  
Yes. The dashboard now provides more actionable guidance instead of only historical reporting, and core app experience in dark mode is more usable and consistent. Together, these changes increase practical user value and improve confidence in the product’s readiness for final integration and presentation.
