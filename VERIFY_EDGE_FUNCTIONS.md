# Edge Function Verification Guide

**Created**: Session 21L (follow-up)
**Purpose**: Verify that Supabase Edge Functions are properly deployed and configured

---

## Background

Session 21k created the `delete-account` Edge Function, but account deletion is still broken in production. This guide helps verify the deployment.

---

## Step 1: Verify Supabase CLI Setup

```bash
# Check if Supabase CLI is installed
supabase --version

# If not installed:
brew install supabase/tap/supabase

# Login to Supabase
supabase login
```

---

## Step 2: Verify Project Linkage

```bash
# List all your Supabase projects
supabase projects list

# Should show: urfuxifxphtqsrkuoifn (Protocol Memory)

# If not linked, link to the project:
supabase link --project-ref urfuxifxphtqsrkuoifn
```

---

## Step 3: List Current Edge Functions

```bash
# List all deployed Edge Functions
supabase functions list

# Expected output should include:
# - delete-account (if already deployed)
# - public-profile (if already deployed)
```

---

## Step 4: Deploy delete-account Function

Even if already deployed, redeploy to ensure latest code:

```bash
# Deploy the function
supabase functions deploy delete-account

# Expected output:
# ✓ Deploying function delete-account...
# ✓ Function deployed successfully
```

**Troubleshooting:**
- If you get "Function not found": Check that `supabase/functions/delete-account/index.ts` exists
- If you get "Project not linked": Run `supabase link --project-ref urfuxifxphtqsrkuoifn`
- If you get "Not authenticated": Run `supabase login`

---

## Step 5: Verify Secrets are Set

```bash
# List all secrets
supabase secrets list

# Expected output should include:
# SERVICE_ROLE_KEY (set)
```

If `SERVICE_ROLE_KEY` is NOT listed:

```bash
# Get your service_role key:
# 1. Go to: https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn/settings/api
# 2. Copy the "service_role" key (NOT anon key)
# 3. Set it as a secret:

supabase secrets set SERVICE_ROLE_KEY=your_actual_service_role_key_here
```

**IMPORTANT**: Never commit the service_role key to git. It has admin privileges.

---

## Step 6: Test Edge Function Locally (Optional)

```bash
# Start local Supabase stack
supabase start

# Serve the function locally
supabase functions serve delete-account

# In another terminal, test it:
curl -i --location --request POST \
  'http://localhost:54321/functions/v1/delete-account' \
  --header 'Authorization: Bearer YOUR_TEST_TOKEN' \
  --header 'Content-Type: application/json' \
  --data '{"user_id":"test-user-id"}'
```

---

## Step 7: Test Edge Function in Production

### Get Your Auth Token

1. Go to: https://protocolmemory.com
2. Open browser console (F12)
3. Run:
   ```javascript
   supabase.auth.getSession().then(r => console.log(r.data.session.access_token))
   ```
4. Copy the token

### Test the Function

```bash
curl -i --location --request POST \
  'https://urfuxifxphtqsrkuoifn.supabase.co/functions/v1/delete-account' \
  --header 'Authorization: Bearer YOUR_ACCESS_TOKEN' \
  --header 'Content-Type: application/json' \
  --data '{"user_id":"YOUR_USER_ID"}'
```

**Expected response** (if working):
```json
{
  "success": true,
  "message": "Account deleted successfully"
}
```

**If NOT working** (common errors):
- `401 Unauthorized` - Check your access token
- `500 Internal Server Error` - Check Edge Function logs
- `404 Not Found` - Function not deployed

---

## Step 8: Check Edge Function Logs

If the function returns 500 errors:

```bash
# View logs for the function
supabase functions logs delete-account

# Or view logs in Supabase Dashboard:
# https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn/logs/edge-functions
```

Common issues in logs:
- `SERVICE_ROLE_KEY is not defined` - Secret not set
- `Cannot read property 'id' of null` - Auth token invalid
- `RLS policy violated` - Database permissions issue

---

## Step 9: Test Account Deletion in App

**WARNING**: This will actually delete an account. Use a test account!

1. Create a test account at: https://protocolmemory.com
2. Use email: `test+delete@yourdomain.com` (+ trick for same inbox)
3. Log in to the test account
4. Go to Settings tab
5. Scroll to "Delete Account" section
6. Click "Delete Account"
7. Type "DELETE" in the prompt
8. Click OK

**Expected behavior:**
- Button shows "Deleting..."
- Toast message: "Account deleted successfully"
- Page refreshes to logged-out state
- Test account no longer exists in Supabase Dashboard

**If it fails:**
- Check browser console for errors
- Check Edge Function logs: `supabase functions logs delete-account`
- Verify SERVICE_ROLE_KEY is set: `supabase secrets list`

---

## Troubleshooting Common Issues

### Issue 1: "Function not found" (404)

**Cause**: Edge Function not deployed

**Fix**:
```bash
supabase functions deploy delete-account
```

### Issue 2: "Internal server error" (500) with "SERVICE_ROLE_KEY is not defined"

**Cause**: Secret not set

**Fix**:
```bash
# Get service_role key from dashboard, then:
supabase secrets set SERVICE_ROLE_KEY=your_key_here
```

### Issue 3: Account deletion freezes or errors

**Cause**: Multiple possible issues

**Debug steps**:
1. Check browser console for errors
2. Check Edge Function logs: `supabase functions logs delete-account`
3. Verify function is deployed: `supabase functions list`
4. Verify secret is set: `supabase secrets list`
5. Test function directly with curl (Step 7 above)

### Issue 4: "Not authenticated" when deploying

**Cause**: Not logged in to Supabase CLI

**Fix**:
```bash
supabase login
```

### Issue 5: Edge Function works locally but not in production

**Cause**: Secrets not set in production

**Fix**:
```bash
# Secrets are environment-specific
# Make sure to set them for production:
supabase secrets set SERVICE_ROLE_KEY=your_key_here
```

---

## Verification Checklist

After following all steps, verify:

- [ ] Supabase CLI installed and logged in
- [ ] Project linked: `supabase projects list` shows Protocol Memory
- [ ] Edge Function deployed: `supabase functions list` shows delete-account
- [ ] SERVICE_ROLE_KEY secret set: `supabase secrets list` shows it
- [ ] Function responds to curl test (Step 7)
- [ ] Account deletion works in production app (Step 9)
- [ ] No errors in Edge Function logs
- [ ] Test account fully deleted from database

---

## Success Criteria

✅ You're ready for Session 22 when:
1. Account deletion works without errors
2. Test account is completely removed from database
3. No console errors during deletion
4. Edge Function logs show successful operations
5. All checklist items above are checked

---

## Getting Help

If still stuck after following this guide:

1. Check Edge Function logs: `supabase functions logs delete-account`
2. Check browser console for client-side errors
3. Verify all environment variables are set
4. Review the Edge Function code: `supabase/functions/delete-account/index.ts`

**Supabase Dashboard URLs:**
- Project: https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn
- Edge Functions: https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn/functions
- Logs: https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn/logs/edge-functions
- API Keys: https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn/settings/api

---

Last updated: Session 21L (follow-up)
