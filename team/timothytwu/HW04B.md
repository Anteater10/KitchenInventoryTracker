# HW04B - Implementation 

## Q3 GitHub Folder(s)

Primary HW04 folder:
- `team/timothytwu`
- `team/timothytwu/HW04B.md` explains the overall structure of this HW04 submission folder.

Main folders containing implementation contributions:
- `mobile/app/(tabs)/`
- `mobile/components/ui/Camera`


Repository URLs:
- https://github.com/ucsb-cs184-w26/team12-KIT/tree/main/mobile/app/(tabs)
- https://github.com/ucsb-cs184-w26/team12-KIT/tree/main/mobile/components/ui/Camera

Related Pull Requests: 
- https://github.com/ucsb-cs184-w26/team12-KIT/pull/272
- https://github.com/ucsb-cs184-w26/team12-KIT/pull/253
- https://github.com/ucsb-cs184-w26/team12-KIT/pull/227
- https://github.com/ucsb-cs184-w26/team12-KIT/pull/222
- https://github.com/ucsb-cs184-w26/team12-KIT/pull/289

Pull Requests contain videos of improved user flow and screenshots of new components and features.
Before and after folders (`team/timothytwu/before` and `team/timothytwu/after`) contain screenshots of said flows and features.

## Q4 Scope and Purpose

### What type of implementation have you worked on (front-end, back-end, new interaction technique, new library use and integration, new features or debugging/fortifying existing code, profiling and improving, ...)?

My main implementations was mainly frontend with modified calls and uses of existing backend features, and also fortifying existing camera capabilities. Frontend-wise, I had to build a new form component that displayed the scanned items on the screen with pressable components that would lead to prefilled edit item forms. This screen also needed access to prior POST endpoints to bulk push the items into the inventory. My implementation also fortified barcode scanning by allowing for multiple items to be scanned at once and an alert and UI change to the camera screen.

### What specific problem are you tackling with your implementation contribution?
The problem I was tackling with this contribution was getting the barcode scanning to add items functionality fully working. Prior to this, the camera could scan and retrieve item info, but the information was not yet rendered on the frontend and could not be manipulated by the user to send that information to the backend. 

### What is the acceptance criterion or Definition of Done (in SCRUM lingo) for your implementation contribution?
- Barcode scanning allows for scanning multiple items at once
- Once the user closes the camera, a page aggregates all scanned items
- Each item is pressable feature, which takes you to the edit item form with prefilled relevant information (like name, category, purchase date)
- Users can edit this form which updates the item information
- Users can delete items they scanned they no longer want to insert
- Users can bulk add items on the scanned items screen

## Q5 Main Product / Results
### Please describe your main results in plain text (potentially by contrasting with what the status quo was before your contribution). Please give sufficient information to guide your in-team evaluator and the teaching team through your contribution as presented at the above-listed github folder URL:

The barcode scanner was modified to store and scan multiple items in one pass. The scan success alert was modified to occur as a banner when the camera was still open. A screen component was created to show all scanned items, with users being able to delete and modify  item details by clicking on it. All items on scanned could be added to inventory backend with the click of a single button (bulk adding to the inventory)

### Please document your main results with visual(s) (potentially by contrasting with what your starting point was). Instead of submitting files here, please collect them in your HW04 folder under team/<your_github_handle>/, but describe here what they are and what they mean:

All visuals in team/timothytwu/after
- newAlert - shows the modified in-camera alert after an item is successfully scanned
- scannedItemsPage - shows the page of all scanned items that renders once camera is closed (done is clicked)
- editScannedItemForm - shows that scanned item fields are prefilled, making adding items easier
- addedInv - shows that the add items button on the scanned page successfully submits a POST request for each item, and the items are now present in the inventory.

## Q6 - Resources Used

I had to use the Google ML Kit library to implement and modify the barcode scanning functionalities, so I used the online documentation for that. I used AI minimally for modal debugging (nested modals wouldn't disappear properly) and  troubleshooting passing item information down to the item form to prefill it. 

## Q7 - Impact

I enjoyed working on this experiment, as it allowed me to touch and expand upon existing features in the project. I liked that I got to expand upon POST backend calls, render new information onto existing components, and overall make the add item process a lot smoother. I learned the importance of understanding the codebase, as I was building upon existing code and needed to know how things work in order to do so efficiently. 

### Yes. Having to manually add each item was a huge pain point in out MVP feedback, so building these features allows users to scan items quickly, have general information prefilled for them, and add several items with the click of a button.

Yes. Having to manually add each item was a huge pain point in out MVP feedback, so building these features allows users to scan items quickly, have general information prefilled for them, and add several items with the click of a button.
