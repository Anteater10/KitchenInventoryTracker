# HW04B: Jasmine Tan

## Q2 Staying the Course or Pivot ?

Please state if you stayed truthful to your planned agenda as voiced in Part A of this HW04, or if you ended up pivoting and working on a amended or even completely different problem (which is perfectly legit).

I pivoted

If you did pivot, please list the new problem description you devised (on your chosen topic):

I partially pivoted and instead of just focusing on the weekly insights, I expanded my scope to include the entire Home Screen/Dashboard. The new problem description is that the starting home screen was not the easiest or clearest to read with the weekly insights dropdown on the top of the screen, stats cards in the middle, and top priorities only accessible through scrolling down. The design was not cohesive and there were no actions to prompt users to easily navigate or check out other tabs.

Also, if you did pivot, please briefly document the starting point of this new scope, like you did in PartA for your previous scope. Describe the state of the project before your HW04 contribution with as much evidence as possible via materials in your HW04 folder under team/<your_github_handle>/, describing here what they are and what they mean:

The starting point of the new scope is pretty much exactly the same as I described before with the home screen being unorganized with no call to action. These are documented through HW04A and also the visuals under my HW04 folder.

As a reminder, who is the person on your team who is designated to comment on your solution?

Timothy Wu

## Q3 GitHub Folder

Please list the GitHub folder(s) that contain the contribution you made, which should include a README.md that explains the overall structure. The starting point and main information should be in a HW04 folder under team/<your_github_handle>/, but it can also be distributed over your team's github repo. List all the affected folder URLs. List all the affected folders!

The GitHub folders that contain the contribution I made are in mobile/components for the top priorities card, mobile/components/insights for the insight styles, recipes suggestions, and weekly insights section, and backend/app/api for the GET recipes within a specific date range endpoint in households. Also jasminetan0510/HW04 contains all the documentation following this experiments starting and ending points.

- mobile/components: https://github.com/ucsb-cs184-w26/team12-KIT/tree/main/mobile/components
- mobile/components/insights: https://github.com/ucsb-cs184-w26/team12--KIT/tree/main/mobile/components/insights
- backend/app/api: https://github.com/ucsb-cs184-w26/team12-KIT/tree/main/backend/app/api
- jasminetan0510/HW04: https://github.com/ucsb-cs184-w26/team12-KIT/tree/main/team/jasminetan0510/HW04

## Q4 Scope and Purpose

What type of implementation have you worked on (front-end, back-end, new interaction technique, new library use and integration, new features or debugging/fortifying existing code, profiling and improving, ...)?

I worked primarily on front-end changes to the Home screen, specifically implementing and improving the Top Priorities (next to expire) Card, Recipe Suggestions Card, and Weekly Insights Card. These components were designed to organize key information more clearly and make the Home screen more informative for users when they first open the app. I also contributed to the backend by updating a GET endpoint for fetching recipes within a specific date threshold, which supports prioritizing recipes based on ingredient expiration. Additionally, I refactored several files to improve code organization and make the codebase easier for teammates to read and maintain.

What specific problem are you tackling with your implementation contribution?

My implementation contribution focused on improving the Home screen experience in the KIT app. Previously, users were greeted with information that was ordered in a messy and uninformative way, so I worked on restructuring the layout and adding clearer components to present the information in a more meaningful and organized format.

What is the acceptance criterion or Definition of Done (in SCRUM lingo) for your implementation contribution?

The acceptance criterion for my implementation contribution is when the Home screen presents information in a clear and organized way through the Top Priorities (Next-to-Expire) Card, Recipe Suggestions Card, and Weekly Insights Card. Also the weekly notification must be deep-linked to the weekly insights. The Top Priorities card must correctly and dynamically display the top 3-5 items closest to expiration, the Recipe Suggestions card must recommend recipes based on available or soon to expire ingredients, and the Weekly Insights card must show updated weekly metrics. Additionally, the backend recipe GET endpoint must correctly return recipes within the expiration threshold, and the refactored files must run without errors while improving code readability.

## Q5 Main Products/Results

Please describe your main results in plain text (potentially by contrasting with what the status quo was before your contribution). Please give sufficient information to guide your in-team evaluator and the teaching team through your contribution as presented at the above-listed github folder URL:

The main results of my implementation are a more clearly organized Home Screen that includes a new Next To Expire Card, Recipe Suggestions Card, and an updated Weekly Insights Card. The cards are reordered so users see the most important information first, and the layout is condensed to avoid overwhelming users when they open the app. The new cards also include actionable buttons that navigate users to the Inventory and Recipes tabs, improving the overall app flow. Additionally, the Home Screen code was refactored so the components are more modular and easier for teammates and reviewers to understand.

Please document your main results with visual(s) (potentially by contrasting with what your starting point was). Instead of submitting files here, please collect them in your HW04 folder under team/<your_github_handle>/, but describe here what they are and what they mean:

I included visuals of the new home screen/dashboard, where from the top to bottom there is now a Next To Expire Card, Recipe Suggestions Card, Stats Cards, and Weekly Insights Card. Previously they were ordered from top to bottom with just the Weekly Insights, Stats, and Top Priorities (now renamed to next to expire for clarification). I also included visuals of how the Github directory has changed, primarily the components and insights directory.

![Alt text](new-dashboard-collapsed.png)
![Alt text](new-dashboard-open.png)
![Alt text](new-mobile-directory.png)
![Alt text](refactoring-insights.png)

## Q6 Resources Used

What are some ingredients/elements (e.g. outside libraries, tools, resources, AI help ...) you used in your experiment?

In my attempt to work on the carbon, land, water footprint integration I researched Eaternity API. It did not end up working out and I have pivoted to experimenting with a JSON file (outside the scope of this current experiment). I also used Google searches, Claude, and ChatGPT to help with debugging and conceptual clarification.

## Q7 Impact on Project

What did you learn from the experiment with respect to the final stretch trajectory of your group project?

I learned from this experiment with respect to the final stretch trajectory of my group project that when given a specific portion of the app to work on that does not overlap with other people's current workload, it is a lot easier to get things done and tested with minimal merge or testing conflicts. I learned how to refactor other people's code to benefit the overall team and also how to create and stylize cards that are meaningful and cohesive to the existing product.

Is your group project better off now that you have completed this HW04? Why or why not?

Yes, my group is better off now that I have completed this HW04. We now have a clearer Home screen that presents users with concise and actionable information, as opposed to an incomplete, disordered, and confusing one that we started off with.
