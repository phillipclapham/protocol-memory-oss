# Supabase Edge Functions Deployment

## Overview

Protocol Memory uses Supabase Edge Functions for server-side operations requiring elevated permissions (service_role key).

## Current Edge Functions

### 1. `delete-account`
**Purpose**: Complete account deletion with proper cascade cleanup
**Location**: `supabase/functions/delete-account/index.ts`
**Required Secrets**: `SERVICE_ROLE_KEY`

## Deployment Steps

### Prerequisites

1. Install Supabase CLI:
```bash
brew install supabase/tap/supabase
```

2. Login to Supabase:
```bash
supabase login
```

3. Link to your project:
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

To get your service_role key:
1. Go to: https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn/settings/api
2. Copy "service_role" key (keep it secret!)

**Verify secrets:**
```bash
supabase secrets list
```

## Testing Edge Functions

### Test delete-account locally:

```bash
# Start Supabase local stack
supabase start

# Serve functions locally
supabase functions serve delete-account
```

### Test in production:

```bash
# Get your auth token from browser console:
# supabase.auth.getSession().then(r => console.log(r.data.session.access_token))

curl -i --location --request POST \
  'https://urfuxifxphtqsrkuoifn.supabase.co/functions/v1/delete-account' \
  --header 'Authorization: Bearer YOUR_ACCESS_TOKEN' \
  --header 'Content-Type: application/json' \
  --data '{"user_id":"YOUR_USER_ID"}'
```

## Troubleshooting

### Function not found (404)
- Run `supabase functions deploy delete-account`
- Verify deployment: Check Supabase Dashboard > Edge Functions

### Unauthorized (401)
- Verify auth token is valid
- Check CORS headers

### Internal error (500)
- Check Edge Function logs: Supabase Dashboard > Edge Functions > Logs
- Verify SERVICE_ROLE_KEY is set: `supabase secrets list`

### "Failed to delete account"
- Check logs for specific error
- Verify RLS policies allow deletion
- Verify CASCADE constraints are set up correctly

## Current Status

- ❓ **delete-account**: Needs deployment verification
- ❓ **SERVICE_ROLE_KEY**: Needs to be set

## Next Steps

1. Deploy delete-account function
2. Set SERVICE_ROLE_KEY secret
3. Test with a test account
4. Verify cascading deletion works correctly
