# Session 21k Testing Guide

**Date**: October 8, 2025
**Purpose**: Verify all bug fixes before deploying to production

## Prerequisites

Before testing, complete these setup steps:

### 1. Run Database Migration

In Supabase SQL Editor:

```sql
-- Copy and paste contents of database/verify_and_fix_metadata.sql
-- OR use this command if your SQL editor supports it:
\i database/verify_and_fix_metadata.sql
```

**Expected output:**
```
✅ Function working! Found profile: phill
   - member_since: 2025-10-07
   - profile_type: personal
```

### 2. Deploy Edge Function

In your terminal:

```bash
# Install Supabase CLI (if not installed)
npm install -g supabase

# Login
supabase login

# Link to project (get project-ref from Supabase dashboard URL)
supabase link --project-ref your-project-ref

# Deploy delete-account function
supabase functions deploy delete-account

# Set secrets
supabase secrets set SUPABASE_URL=https://your-project-ref.supabase.co
supabase secrets set SUPABASE_ANON_KEY=your-anon-key
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

**Find your keys:**
- Supabase Dashboard → Project Settings → API
- `SUPABASE_URL`: Project URL
- `SUPABASE_ANON_KEY`: anon/public key
- `SUPABASE_SERVICE_ROLE_KEY`: service_role key (never expose client-side!)

---

## Test Plan

### Test 1: Public Profile Metadata Display ✅

**Goal**: Verify member_since and profile_type display correctly

**Steps:**
1. Open your app (localhost or deployed)
2. Sign in with your account
3. Go to Settings tab
4. Make your current profile public
5. Set a public username (e.g., "phill")
6. Save Public Profile
7. Open public profile URL: `/u/phill` (or `https://your-domain.pages.dev/u/phill`)

**Expected Result:**
- ✅ "Member since [Month Year]" displays below username
- ✅ "[Type] Profile" displays (e.g., "Personal Profile", "Work Profile")
- ✅ No console errors
- ✅ No debug logs in console (we removed them)

**If it fails:**
- Check browser console for errors
- Verify migration ran successfully (Step 1 above)
- Check Supabase logs for RPC errors

---

### Test 2: Email Update Rate Limiting ✅

**Goal**: Verify friendly error message for rate limit

**Steps:**
1. Go to Settings tab → Account Management
2. Click "Change Email"
3. Enter a new email (e.g., test@example.com)
4. Click "Save Email"
5. **Immediately** click "Change Email" again
6. Enter another email
7. Click "Save Email" again

**Expected Result:**
- ✅ First request: Success toast "✅ Confirmation email sent! Check your inbox to complete the change."
- ✅ Second request (within 60 seconds): Error toast "⏱️ Please wait 60 seconds between email change requests (security measure)"
- ✅ No console errors
- ✅ Button re-enables after error

**If it fails:**
- Check browser console for actual error message
- Verify error handling code is in app.js (lines 1220-1228)

---

### Test 3: Delete Account Confirmation (Non-Destructive) ✅

**Goal**: Verify single confirmation prompt works correctly

**Steps:**
1. Go to Settings tab → Account Management → Danger Zone
2. Click "Delete Account" button
3. **Type "delete"** (lowercase) in the prompt
4. Click OK

**Expected Result:**
- ✅ Single prompt appears (no double confirmation)
- ✅ Toast message: "Account deletion cancelled" (because we didn't type all caps)
- ✅ Account NOT deleted
- ✅ No console errors

**Steps (Cancel):**
1. Click "Delete Account" again
2. Click "Cancel" in the prompt (don't type anything)

**Expected Result:**
- ✅ No toast message (silent cancel)
- ✅ Account NOT deleted

---

### Test 4: Delete Account (WITH TEST ACCOUNT!)  ⚠️ DESTRUCTIVE

**WARNING**: This test will permanently delete an account. Use a test account!

**Setup:**
1. Create a test account (new email, e.g., test-delete@example.com)
2. Create 1-2 test profiles
3. Add some test contexts and seeds
4. Note the account's user_id from Supabase (for verification later)

**Steps:**
1. Sign in with test account
2. Go to Settings tab → Account Management → Danger Zone
3. Click "Delete Account"
4. **Type "DELETE"** (all caps) in the prompt
5. Click OK

**Expected Result:**
- ✅ Button text changes to "Deleting..."
- ✅ Success toast: "Account deleted successfully"
- ✅ Page reloads after 2 seconds
- ✅ User is signed out
- ✅ Cannot sign in with deleted account

**Database Verification:**
In Supabase:
1. Go to Table Editor → `profiles`
2. Search for test account's profiles → Should be 0 results
3. Go to Authentication → Users
4. Search for test email → Should be deleted
5. Check `context_items` table → Test account's contexts should be gone
6. Check `conversation_seeds` table → Test account's seeds should be gone

**If it fails:**
- Check browser console for errors
- Check Supabase Edge Function logs:
  - Supabase Dashboard → Edge Functions → delete-account → Logs
- Verify Edge Function is deployed (Step 2 above)
- Verify secrets are set correctly
- Common issues:
  - 404: Edge Function not deployed
  - 401: Edge Function requires authentication
  - 500: Check Edge Function logs for details

---

## Troubleshooting

### Edge Function Not Found (404)

```bash
# Verify deployment
supabase functions list

# Should show: delete-account (deployed)

# If not listed, redeploy
supabase functions deploy delete-account
```

### Edge Function Unauthorized (401)

- Verify user is signed in
- Check auth token is being sent
- Check browser Network tab → delete-account request → Headers → Authorization

### Edge Function Error (500)

Check Edge Function logs:
```bash
# In Supabase Dashboard:
# Edge Functions → delete-account → Logs

# Common errors:
# - Missing secrets
# - RLS policy blocking deletion
# - Foreign key constraint issues
```

### Metadata Not Displaying

```sql
-- Test RPC function directly in Supabase SQL Editor:
SELECT * FROM get_public_profile_by_username('phill');

-- Should return:
-- profile_id, profile_name, public_fields, custom_bio, last_updated, member_since, profile_type

-- If member_since or profile_type are NULL:
-- Re-run migration: database/verify_and_fix_metadata.sql
```

---

## Completion Checklist

After all tests pass:

- [ ] Public profile metadata displays correctly
- [ ] Email rate limiting shows friendly error
- [ ] Delete account confirmation works (non-destructive test)
- [ ] Delete account actually deletes (tested with test account)
- [ ] Database cleanup verified (no orphaned data)
- [ ] No console errors
- [ ] No debug logs in console
- [ ] Edge Function deployed to Supabase
- [ ] Ready for Cloudflare Pages deployment

---

## Next Steps

Once all tests pass:

1. Follow [CLOUDFLARE_SETUP.md](CLOUDFLARE_SETUP.md) to deploy to production
2. Test on production URL
3. Move to Session 22: Phill's Site Integration

---

## Rollback Plan

If critical issues are found:

```bash
# Revert the commit
git revert bc97c64

# Redeploy without bug fixes
git push

# Document issues in GitHub Issues
```

**Note**: Edge Function can be undeployed if needed:
```bash
supabase functions delete delete-account
```
