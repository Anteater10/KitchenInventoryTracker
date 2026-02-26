Tue Feb 24 KIT SCRUM MEETING

# Standup
Attendance: Evania Cheng, Hung Khuu, Jasmine Tan, Nathan Ngo, Siddhant Subramanian, Timothy Wu, William Chung

Andy: Finished/pushed expiration changes. Works locally but needs to fix merge conflicts with main because an old branch was merged (broke main). Should be done by EOTD. Working on default expiration to autofill that field (either using LLM or JSON).

Hung: Finished household page/UI and tab on the bottom. Now working on continuous integration + testing on Github. So with each PR, code is tested first so any future merges are less messy.

Nathan: Pushed fixes for eslint related issues to main. Refactored code. Added header component so we can use it for every page, instead of having to redo it for each page. Changed the sort menu. Working on grouping items by category. Working on camera/OCR stuff afterwards.

William: Worked on frontend of uploading photos from album/files. Will work on moving the add item to the middle/bottom of the NavBar. Will work on OCR stuff afterwards.

Timothy: Working on integrating Google ML Kit Barcode scanning (camera --> barcode --> API call). Will get this done end of the week. Work on rendering API call to frontend (currently returns JSON).

Jasmine: Drafted PR for prioritized ingredients recipe fetch. Just need to wrap up testing and then it's ready for CR. Then will continue working on Report/Summary screen.

Evania: Did weekly insights UI. Working on finding price API to calculate average money saved. No blockers.
