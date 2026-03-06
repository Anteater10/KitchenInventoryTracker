# HW04 — Starting Point Documentation

**Topic:** Weekly insights (status quo before HW04 contribution)

---

## 1. Current situation (status quo)

### What exists today

The **Weekly insights** block appears on the **Home** tab (Dashboard). It is a collapsible section that shows 7-day consumption and waste statistics for the active household.

- **Location:** First content block on the home screen, below the header and above the “Expired / Expiring soon / Other items” stat cards and “Top priorities”.
- **Data source:** Backend endpoint `GET /households/{household_id}/stats/last-7-days`. The app fetches when the Home tab is focused and caches results in `inventory-context` (by household and invalidation version) to avoid duplicate requests.
- **Behavior:** The section can be expanded or collapsed via a header tap; the header shows a “Weekly insights” title with a stats-chart icon and a chevron (up when expanded, down when collapsed).

### What the UI shows (when expanded and data is loaded)

1. **Waste vs saved**
   - A horizontal progress bar: green = consumed (saved from expiring), red = discarded (wasted).
   - Legend text: “Saved X &lt;unit_summary&gt;” and “Wasted X &lt;unit_summary&gt;” from `stats.by_status.consumed` and `stats.by_status.discarded`.

2. **Top 3 saved from expiring**
   - List of up to three items the user marked as “Consumed” in the last 7 days, with display name, quantity, and unit (from `stats.top_consumed_items`).
   - If there are no consumed items, placeholder text: *Mark items as "Consumed" to see them here.*

3. **Money saved**
   - A single value: `stats.money_saved_estimate` formatted as currency (e.g. `$X.XX`).
   - If missing or zero, placeholder: *Mark items as "Consumed" to see your savings estimate.*

### Other states

- **Loading:** “Loading insights…” with a spinner.
- **Error:** Message from the API (e.g. auth or server error).
- **No household selected:** “Select a household to see weekly insights.”

### Relevant code and types

- **Frontend:** `mobile/app/(tabs)/index.tsx` — Home screen; `renderInsightsHeader()` and `fetchStats()`; state: `stats`, `statsLoading`, `statsError`, `insightsCollapsed`.
- **Types:** `mobile/types/stats.ts` — `WeeklyStats`, `WeeklyStatsByStatus`, `TopConsumedItem`.
- **Context:** `mobile/context/inventory-context.tsx` — `cachedWeeklyStats`, `cachedWeeklyStatsHouseholdId`, `cachedWeeklyStatsInvalidationVersion`, `setCachedWeeklyStats`.
- **Backend:** `backend/app/main.py` — `get_household_stats_last_7_days` (Supabase query for `consumed`/`discarded` in last 7 days, aggregation, top consumed, most wasted category, money saved estimate).

---

## 2. What the HW04 contribution will add or change

**Planned changes:**

1. **Avoid buying section** — Add a new block within Home that tells users what they have *not* been using from their inventory (e.g. items that tend to expire or get discarded rather than consumed). This helps users avoid over-buying items they don’t use.
2. **Zip code for money saved (if time permits)** — Add a user zip code prompt (e.g. in settings or onboarding). Use the zip code to improve the “money saved” estimate by calculating average prices with location-aware data (e.g. BLS or regional pricing) instead of a generic average.

**Scope:** Frontend (new “Avoid buying” UI in Weekly insights; optional zip code prompt/settings) and backend (logic for “not using” items; optional zip-based pricing for money saved).