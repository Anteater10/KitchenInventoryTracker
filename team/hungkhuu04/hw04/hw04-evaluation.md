# HW04 Evaluation

## Teammate Evaluated
Nathan Ngo (`ngostream`)

## Link to Teammate's GitHub Folder
[team/ngostream/HW04/](https://github.com/ucsb-cs184-w26/team12-KIT/tree/main/team/ngostream/HW04)

## Brief Assessment
Nathan's HW04B focused on expanding test coverage for auth and context layers that had zero tests before his contribution. On the backend, he added unit tests for `verify_google_id_token` and `create_app_jwt` covering edge cases like missing config, invalid tokens, and bad issuers, plus API-level tests for the `/auth/google` endpoint. On the frontend, he wrote context tests for AuthProvider and InventoryProvider with mocked Supabase, and rendered screen tests for Login and Signup flows including validation and navigation.

This work didn't make it into the project as a visible feature, but it filled a real gap — our auth path had no test coverage at all before this, which was a risk heading into the final stretch. His tests overlap somewhat with the coverage work I did in my own HW04B, but they target different layers (auth flow vs. general endpoint coverage), so they complement rather than duplicate. The auth tests in particular give the team more confidence that login/signup won't silently break as we push final changes.
