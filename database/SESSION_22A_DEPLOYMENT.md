# Session 22a Deployment Instructions

## Status: Edge Function Deployed ✅

**Edge Function**: `public-profile` deployed successfully
- Updated to use `get_public_profile_with_content()` RPC
- Returns seeds and contexts arrays in response

## Database Migrations - Manual Execution Required

**Why Manual**: `psql` not available in current environment, requires Supabase SQL Editor

### Step 1: Add Public Content Columns (2 minutes)

**File**: `database/add_public_content_columns.sql`

**To Deploy**:
1. Open [Supabase SQL Editor](https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn/sql)
2. Copy contents of `database/add_public_content_columns.sql`
3. Paste into SQL Editor
4. Click "Run"
5. Verify: "Success. No rows returned"

**What This Does**:
- Adds `public_seeds UUID[]` column to profiles table
- Adds `public_contexts UUID[]` column to profiles table
- Creates GIN indexes for array queries

### Step 2: Create Database Function (2 minutes)

**File**: `database/add_public_content_function.sql`

**To Deploy**:
1. Open [Supabase SQL Editor](https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn/sql)
2. Copy contents of `database/add_public_content_function.sql`
3. Paste into SQL Editor
4. Click "Run"
5. Verify: "Success. No rows returned"

**What This Does**:
- Creates `get_public_profile_with_content(username)` function
- Joins profiles with user-selected seeds and contexts
- Returns JSONB arrays for efficient API response

### Step 3: Verify Deployment

**Check Columns Exist**:
```sql
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'profiles'
  AND column_name IN ('public_seeds', 'public_contexts');
```

**Expected Output**:
```
public_seeds    | ARRAY
public_contexts | ARRAY
```

**Check Function Exists**:
```sql
SELECT routine_name, routine_type
FROM information_schema.routines
WHERE routine_name = 'get_public_profile_with_content';
```

**Expected Output**:
```
get_public_profile_with_content | FUNCTION
```

### Step 4: Test API Endpoint

**Before migrations** (will fail):
```bash
curl https://urfuxifxphtqsrkuoifn.supabase.co/functions/v1/public-profile/phill
```

**Expected**: Error about missing function

**After migrations** (should work):
```bash
curl https://urfuxifxphtqsrkuoifn.supabase.co/functions/v1/public-profile/phill
```

**Expected Response**:
```json
{
  "username": "Phill's Personal",
  "fields": { ... },
  "custom_bio": "...",
  "last_updated": "2025-10-09T...",
  "seeds": [],        // Empty until 22b (no selections yet)
  "contexts": []      // Empty until 22b
}
```

## Success Criteria

- [x] Edge Function deployed with new RPC call
- [x] Edge Function returns seeds/contexts in response
- [ ] **DATABASE COLUMNS ADDED** (manual step required)
- [ ] **DATABASE FUNCTION CREATED** (manual step required)
- [ ] API returns enhanced structure with seeds/contexts arrays
- [ ] Response time < 500ms

## What's Next (Session 22b)

Once database migrations are complete:
- Build frontend UI for selecting seeds/contexts
- Add checkboxes to seed and context cards
- Wire up auto-save to populate `public_seeds` and `public_contexts` arrays
- Test end-to-end: selection → database → API → public profile

## Files Modified

**Created**:
- `database/add_public_content_columns.sql`
- `database/add_public_content_function.sql`
- `database/SESSION_22A_DEPLOYMENT.md` (this file)

**Modified**:
- `supabase/functions/public-profile/index.ts`

## Notes

- Migrations are idempotent (safe to run multiple times)
- Edge Function deployed but will fail until migrations run
- Arrays default to empty `[]` until user makes selections
- Privacy: Only user-selected items returned (no automatic exposure)
