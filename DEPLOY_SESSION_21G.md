# Session 21g Deployment Guide

**Date**: October 7, 2025
**Status**: Ready for deployment
**Critical**: These fixes are BLOCKING for public profiles feature

---

## Overview

Session 21g fixes critical username management and public profile viewer bugs:

1. ✅ Usernames now clear when profiles made private (prevents squatting)
2. ✅ Username availability check only looks at public profiles
3. ✅ Public profile lookup is case-insensitive
4. ✅ Empty `public_fields` handled gracefully
5. ✅ Enhanced debug logging in Edge Function

---

## Deployment Steps

### Step 1: Deploy Database Functions (5 min)

**Open Supabase Dashboard**: https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn

1. Navigate to: **SQL Editor** (left sidebar)
2. Click: **New Query**
3. Copy and paste: `database/migration_21g_username_fixes.sql`
4. Click: **Run** (or Cmd+Enter)
5. Verify: Both functions show "Success. No rows returned"

**What this does**:
- Updates `is_username_available()` to filter by `is_public = true`
- Updates `get_public_profile_by_username()` for case-insensitive search
- Adds `COALESCE()` to handle empty `public_fields`

**Test immediately**:
```sql
-- Test case-insensitive search
SELECT * FROM get_public_profile_by_username('phillip');
SELECT * FROM get_public_profile_by_username('PHILLIP');
-- Both should return same result

-- Test username availability (should ignore private profiles)
SELECT is_username_available('some_username');
```

---

### Step 2: Deploy Edge Function (10 min)

**Option A: Supabase CLI (Recommended)**

```bash
# If Supabase CLI not installed:
brew install supabase/tap/supabase

# Login (one-time setup)
supabase login

# Link to project (one-time setup)
supabase link --project-ref urfuxifxphtqsrkuoifn

# Deploy the updated function
supabase functions deploy public-profile
```

**Option B: Supabase Dashboard**

1. Navigate to: **Edge Functions** (left sidebar)
2. Click: **public-profile** function
3. Click: **Deploy new version**
4. Upload: `supabase/functions/public-profile/` directory
5. Click: **Deploy**

**What this does**:
- Adds debug logging for troubleshooting
- Logs RPC calls and responses
- Helps identify 404 issues

**Test immediately**:
```bash
# Test Edge Function directly
curl https://urfuxifxphtqsrkuoifn.supabase.co/functions/v1/public-profile/phillip

# Expected response (if profile exists):
{
  "username": "Personal 2",
  "fields": {},
  "custom_bio": "",
  "last_updated": "2025-10-07T..."
}
```

---

### Step 3: Deploy Frontend Changes (Automatic)

The frontend changes in `js/public-profiles-manager.js` will deploy automatically on next git push:

**File**: `js/public-profiles-manager.js`
**Line ~87-93**: Username clearing logic

```javascript
// When making private, clear username to free it for reuse
const updateData = { is_public: isPublic };
if (!isPublic) {
    updateData.public_username = null;
}
```

**No action needed** - already in codebase, will deploy with Cloudflare Pages.

---

### Step 4: Verify Deployment (10 min)

**Test 1: Username Lifecycle**

1. Sign in to Protocol Memory
2. Make default profile public with username "test123"
3. Toggle profile private
4. Check database:
   ```sql
   SELECT id, is_public, public_username FROM profiles WHERE user_id = 'YOUR_USER_ID';
   ```
5. Verify: `public_username` is NULL after toggling private

**Test 2: Username Availability**

1. Make Profile A public with username "shared"
2. Toggle Profile A private
3. Try to use username "shared" on Profile B
4. Expected: Username is available (no "taken" error)

**Test 3: Public Profile Viewer**

1. Make profile public with username "phillip"
2. Visit: `http://localhost:5173/public-profile.html?u=phillip` (local)
3. Or visit: `https://protocolmemory.com/u/phillip` (production)
4. Expected: Profile loads (not 404)
5. Check browser console for Edge Function logs

**Test 4: Case Sensitivity**

1. Create username "TestUser"
2. Visit: `/u/testuser` (lowercase)
3. Expected: Profile loads (case-insensitive)

---

### Step 5: Monitor Edge Function Logs (Optional)

**View Edge Function Logs**:

1. Supabase Dashboard → **Edge Functions**
2. Click: **public-profile**
3. Click: **Logs** tab
4. Look for:
   - `🔍 Fetching profile for username: phillip`
   - `📊 RPC Response: { data: [...], error: null }`
   - `✅ Profile found: { username: phillip, profileName: "Personal 2" }`

**If 404 persists**:
- Check logs for RPC errors
- Verify database function deployed correctly
- Confirm profile is actually public (`is_public = true`)
- Confirm username is set (`public_username IS NOT NULL`)

---

## Rollback Plan

If deployment causes issues:

**Database Functions**:
```sql
-- Rollback to original is_username_available (no is_public filter)
CREATE OR REPLACE FUNCTION is_username_available(
  username VARCHAR(50),
  excluding_profile_id UUID DEFAULT NULL
)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE public_username = username
    AND public_username IS NOT NULL
    AND (excluding_profile_id IS NULL OR id != excluding_profile_id)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

**Edge Function**:
- Revert to previous version in Supabase Dashboard
- Or redeploy from git history: `git checkout HEAD~1 supabase/functions/public-profile/`

**Frontend**:
- Revert: `git revert <commit-hash>`
- Push: `git push`

---

## Success Criteria

After deployment, verify:

- ✅ Public profiles accessible at `/u/username` (not 404)
- ✅ Usernames freed when profile made private
- ✅ Username availability check only looks at public profiles
- ✅ Empty `public_fields` doesn't break viewer
- ✅ Case-insensitive username search works
- ✅ Username reuse works correctly

---

## Troubleshooting

**Issue**: Profile still returns 404

1. Check database state:
   ```sql
   SELECT id, is_public, public_username, public_fields
   FROM profiles
   WHERE public_username = 'phillip';
   ```
2. Verify `is_public = true` and `public_username IS NOT NULL`
3. Test RPC directly in console:
   ```javascript
   const { data, error } = await window.supabase
     .rpc('get_public_profile_by_username', { username: 'phillip' });
   console.log({ data, error });
   ```
4. Check Edge Function logs (Supabase Dashboard)

**Issue**: Username still shows as "taken" when it shouldn't

1. Check if profile is actually private:
   ```sql
   SELECT is_public FROM profiles WHERE public_username = 'username';
   ```
2. If private but username set, manually clear:
   ```sql
   UPDATE profiles SET public_username = NULL WHERE is_public = false;
   ```
3. Verify database function deployed:
   ```sql
   \df is_username_available
   ```

**Issue**: Edge Function not updating

1. Clear Supabase Edge Function cache
2. Redeploy with: `supabase functions deploy public-profile --no-verify-jwt`
3. Check function version in dashboard

---

## Files Modified

**Database**:
- `database/public_profiles_schema.sql` (functions updated)
- `database/migration_21g_username_fixes.sql` (new migration)

**Edge Function**:
- `supabase/functions/public-profile/index.ts` (debug logging added)

**Frontend**:
- `js/public-profiles-manager.js` (username clearing on private toggle)

---

## Next Steps

After successful deployment:

1. Test with real user account (Phill's profile)
2. Make profile public with username "phill"
3. Visit `/u/phill` and verify it loads
4. Toggle private, verify username freed
5. Update Session 21g completion notes
6. Commit and push to git
7. Update `next_steps.md` to mark Session 21g complete
8. Plan Session 22 (Phill's site integration)

---

**Ready to deploy? Follow steps 1-4 in order.**
