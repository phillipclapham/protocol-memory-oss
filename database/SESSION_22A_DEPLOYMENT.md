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

### Step 2: Create Database Function (2 minutes) - **REVISED**

**File**: `database/add_public_content_function.sql` (**Updated after architecture discovery**)

**To Deploy**:
1. Open [Supabase SQL Editor](https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn/sql)
2. Copy contents of `database/add_public_content_function.sql` (revised version)
3. Paste into SQL Editor
4. Click "Run"
5. Verify: "Success. No rows returned"

**What This Does (Simplified for Session 22a)**:
- Creates `get_public_profile_with_content(username)` function
- Returns basic profile data from `profiles` table
- Returns **empty arrays** for seeds/contexts (for now)
- ⏳ Full seeds/contexts extraction will be added in Session 22b

**Why Simplified**:
- Your production database stores data in `protocol_memory` JSONB table
- `conversation_seeds` and `context_items` separate tables don't exist
- This gets the API working immediately for testing
- Session 22b will implement proper JSONB extraction when building selection UI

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

#### Important: Supabase Edge Functions Require Authorization Header

Supabase Edge Functions require the `Authorization: Bearer` header with your project's anon/public key. This is for rate limiting and project identification. The anon key is PUBLIC and safe to use in client-side code.

**Get Your Anon Key**:
1. Go to [Supabase Dashboard → Settings → API](https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn/settings/api)
2. Copy the "anon public" key
3. Set as environment variable (recommended):
   ```bash
   export SUPABASE_ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
   ```

**Test the API**:

```bash
# With environment variable (recommended)
curl https://urfuxifxphtqsrkuoifn.supabase.co/functions/v1/public-profile/phill \
  -H "Authorization: Bearer $SUPABASE_ANON_KEY"

# Or inline (your key)
curl https://urfuxifxphtqsrkuoifn.supabase.co/functions/v1/public-profile/phill \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVyZnV4aWZ4cGh0cXNya3VvaWZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTgwNTY5NzUsImV4cCI6MjA3MzYzMjk3NX0.i_OioOUbgn6BN-38-ps26siSY4_iRH6Ac3boAHywPng"
```

**Expected Response** (after migrations):

```json
{
  "username": "Phill's Personal",
  "fields": {
    "current_state": {
      "focus": "Session 22a - Database & API Foundation",
      "energy": {"physical": "h", "mental": "h", "social": "m"},
      "location": "home",
      "availability": "Available"
    }
  },
  "custom_bio": "Building the missing layer between humans and AI",
  "last_updated": "2025-10-09T...",
  "seeds": [],        // Empty in 22a (JSONB extraction in 22b)
  "contexts": []      // Empty in 22a (JSONB extraction in 22b)
}
```

**Note**: Seeds and contexts return empty arrays in Session 22a. This is expected! Session 22b will implement the JSONB extraction logic when building the selection UI.

**Troubleshooting**:

- **401 "Missing authorization header"**: You forgot the `Authorization: Bearer` header (see above)
- **404 "Profile not found"**: Username doesn't exist or profile not public
- **500 "relation 'conversation_seeds' does not exist"**: You need to run the **REVISED** function from Step 2 (updated after architecture discovery)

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

## About Public API Accessibility

**Question**: Does the Authorization header requirement mean this isn't a "true public API"?

**Answer**: It depends on your definition:

**What Supabase Provides:**
- The `Authorization: Bearer` header is required at the platform level
- The anon key is PUBLIC and meant for client-side use
- It's safe to include in JavaScript, mobile apps, etc.
- This enables rate limiting and abuse prevention

**For Protocol Memory's Use Case:**
- ✅ phillipclapham.com integration: Just include the header in the fetch request
- ✅ Public profile viewer: Already includes the key
- ✅ Mobile/desktop apps: Include key in requests
- ⚠️ Command-line simplicity: Users need to add `-H "Authorization: Bearer ..."` to curl

**If You Need Header-Free Public API:**
- Option A: Proxy through Cloudflare Workers (adds header automatically)
- Option B: Use Cloudflare Pages Functions instead (no header requirement)
- Option C: Accept the header requirement (industry standard for managed platforms)

**Recommendation**: Keep current setup. The Authorization header is standard for managed API platforms (similar to AWS API Gateway, Firebase, etc.) and doesn't compromise accessibility for your target use cases.
