# Supabase Edge Functions - Complete Guide

**Platform**: Supabase Edge Functions (Deno runtime)
**Updated**: October 9, 2025 (Session 21O)

---

## Overview

Protocol Memory uses Supabase Edge Functions for server-side operations requiring elevated permissions (service_role key).

### Current Edge Functions

**1. delete-account**
- **Purpose**: Complete account deletion with cascade cleanup
- **Location**: `supabase/functions/delete-account/index.ts`
- **Required Secrets**: `SERVICE_ROLE_KEY`
- **Syntax**: Must use `serve()` (NOT `export default`)

---

## Quick Start

### Prerequisites

1. **Install Supabase CLI:**
```bash
brew install supabase/tap/supabase
```

2. **Login to Supabase:**
```bash
supabase login
```

3. **Link to project:**
```bash
supabase link --project-ref urfuxifxphtqsrkuoifn
```

### Deploy Edge Functions

**Deploy all functions:**
```bash
supabase functions deploy
```

**Deploy specific function:**
```bash
supabase functions deploy delete-account
```

### Set Environment Secrets

**Set SERVICE_ROLE_KEY:**
```bash
supabase secrets set SERVICE_ROLE_KEY=your_service_role_key_here
```

**To get service_role key:**
1. Go to: https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn/settings/api
2. Copy "service_role" key (keep secret!)

**Verify secrets:**
```bash
supabase secrets list
```

---

## Critical: serve() Syntax Required

**IMPORTANT**: All Supabase Edge Functions MUST use `serve()` syntax (Session 21M discovery).

**✅ Correct (Always use this):**
```typescript
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

serve(async (req) => {
  // Function logic
  return new Response(JSON.stringify({ success: true }), {
    headers: { 'Content-Type': 'application/json' }
  })
})
```

**❌ Incorrect (Causes auth timeouts):**
```typescript
export default async (req: Request) => {
  // This syntax is incompatible with auth headers
  // Function will timeout (10+ seconds)
}
```

**Why**: `export default` syntax causes authentication timeouts. `serve()` is Deno standard library and handles auth headers correctly.

---

## Verification Steps

### Step 1: Verify CLI Setup

```bash
# Check Supabase CLI installed
supabase --version

# Check logged in
supabase projects list

# Should show: urfuxifxphtqsrkuoifn (Protocol Memory)
```

### Step 2: List Deployed Functions

```bash
supabase functions list

# Expected output:
# - delete-account
# - public-profile (if deployed)
```

### Step 3: Redeploy (Ensure Latest Code)

Even if deployed, redeploy to ensure latest code:

```bash
supabase functions deploy delete-account

# Expected output:
# ✓ Deploying function delete-account...
# ✓ Function deployed successfully
```

### Step 4: Verify Secrets

```bash
supabase secrets list

# Expected:
# SERVICE_ROLE_KEY (set)
```

If missing:
```bash
supabase secrets set SERVICE_ROLE_KEY=your_actual_service_role_key
```

**SECURITY NOTE**: Never commit service_role key to git. It has admin privileges.

---

## Testing

### Local Testing (Optional)

```bash
# Start local Supabase stack
supabase start

# Serve function locally
supabase functions serve delete-account

# In another terminal, test:
curl -i --location --request POST \
  'http://localhost:54321/functions/v1/delete-account' \
  --header 'Authorization: Bearer YOUR_TEST_TOKEN' \
  --header 'Content-Type: application/json' \
  --data '{"user_id":"test-user-id"}'
```

### Production Testing

**Get auth token:**
1. Go to: https://protocolmemory.com
2. Open browser console (F12)
3. Run:
```javascript
supabase.auth.getSession().then(r => console.log(r.data.session.access_token))
```
4. Copy token

**Test function:**
```bash
curl -i --location --request POST \
  'https://urfuxifxphtqsrkuoifn.supabase.co/functions/v1/delete-account' \
  --header 'Authorization: Bearer YOUR_ACCESS_TOKEN' \
  --header 'Content-Type: application/json' \
  --data '{"user_id":"YOUR_USER_ID"}'
```

**Expected response (if working):**
```json
{
  "success": true,
  "message": "Account deleted successfully"
}
```

**Common errors:**
- `401 Unauthorized` - Check access token
- `500 Internal Server Error` - Check Edge Function logs
- `404 Not Found` - Function not deployed

---

## Monitoring

### Check Edge Function Logs

```bash
# View logs for specific function
supabase functions logs delete-account

# Or view in Supabase Dashboard:
# https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn/logs/edge-functions
```

**Common issues in logs:**
- `SERVICE_ROLE_KEY is not defined` - Secret not set
- `Cannot read property 'id' of null` - Auth token invalid
- `RLS policy violated` - Database permissions issue
- `Timeout` - Using `export default` instead of `serve()`

---

## Testing in Production App

**WARNING**: Test with a test account!

1. Create test account at: https://protocolmemory.com
2. Use email: `test+delete@yourdomain.com` (+ trick for same inbox)
3. Log in to test account
4. Go to Settings tab
5. Scroll to "Delete Account" section
6. Click "Delete Account"
7. Type "DELETE" in prompt
8. Click OK

**Expected behavior:**
- Button shows "Deleting..."
- Toast: "Account deleted successfully"
- Page refreshes to logged-out state
- Test account removed from Supabase Dashboard

**If it fails:**
- Check browser console for errors
- Check Edge Function logs: `supabase functions logs delete-account`
- Verify SERVICE_ROLE_KEY: `supabase secrets list`

---

## Troubleshooting

### Issue: Function not found (404)

**Cause**: Edge Function not deployed

**Fix**:
```bash
supabase functions deploy delete-account
```

### Issue: Internal server error (500)

**Cause**: SERVICE_ROLE_KEY not set

**Fix**:
```bash
# Get service_role key from dashboard, then:
supabase secrets set SERVICE_ROLE_KEY=your_key_here
```

### Issue: Function times out (10+ seconds)

**Cause**: Using `export default` syntax instead of `serve()`

**Fix**: Convert function to use `serve()` syntax (see Critical section above)

### Issue: Account deletion freezes

**Debug steps:**
1. Check browser console for errors
2. Check Edge Function logs: `supabase functions logs delete-account`
3. Verify function deployed: `supabase functions list`
4. Verify secret set: `supabase secrets list`
5. Test with curl (see Testing section)

### Issue: Not authenticated when deploying

**Cause**: Not logged in to Supabase CLI

**Fix**:
```bash
supabase login
```

### Issue: Works locally but not in production

**Cause**: Secrets not set in production

**Fix**:
```bash
# Secrets are environment-specific
supabase secrets set SERVICE_ROLE_KEY=your_key_here
```

---

## Verification Checklist

Before proceeding to next session:

- [ ] Supabase CLI installed and logged in
- [ ] Project linked: `supabase projects list` shows Protocol Memory
- [ ] Edge Function deployed: `supabase functions list` shows delete-account
- [ ] SERVICE_ROLE_KEY secret set: `supabase secrets list` shows it
- [ ] Function uses `serve()` syntax (NOT `export default`)
- [ ] Function responds to curl test
- [ ] Account deletion works in production app
- [ ] No errors in Edge Function logs
- [ ] Test account fully deleted from database

---

## Important URLs

**Supabase Dashboard:**
- Project: https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn
- Edge Functions: https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn/functions
- Logs: https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn/logs/edge-functions
- API Keys: https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn/settings/api

---

## Technical Decision Log

**Session 21M Discovery** (October 8, 2025):
- All Supabase Edge Functions MUST use `serve()` syntax
- `export default` syntax causes authentication timeout issues
- Response times improved from 10+ seconds to <500ms after conversion
- This pattern is now documented and enforced for all future Edge Functions

---

## Success Criteria

✅ Ready for next session when:
1. All functions deployed successfully
2. All secrets configured
3. Account deletion works end-to-end
4. No console or server errors
5. Response times < 500ms
6. All checklist items verified

---

**Status**: Production-ready with proper authentication handling.
