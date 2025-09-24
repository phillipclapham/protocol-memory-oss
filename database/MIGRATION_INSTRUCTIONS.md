# Database Migration Instructions

## Context Checkbox Fix (Session 17a Hotfix)

### Problem
Context checkboxes were showing the same state across all profiles instead of being saved per-profile.

### Solution
Created a new database function that returns all user contexts with profile-specific checkbox state.

### How to Apply the Migration

1. Open your Supabase project dashboard
2. Go to SQL Editor
3. Copy and run the contents of `context_checkbox_fix.sql`
4. The function will be created and permissions granted automatically

### What This Does

The new function `get_all_user_contexts_with_profile_state()`:
- Returns ALL contexts owned by the user
- LEFT JOINs with profile_contexts to get profile-specific checkbox state
- Returns NULL for is_included if context is not linked to that profile
- UI treats NULL as unchecked (false)

### Result

After applying this migration:
- All contexts are visible to all profiles (as intended)
- Checkbox state is saved per-profile
- Each profile can have different contexts checked
- Editing/deleting a context affects all profiles (as intended)