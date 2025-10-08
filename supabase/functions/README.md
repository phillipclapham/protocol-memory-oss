# Supabase Edge Functions

This directory contains **Supabase Edge Functions** for server-side operations that require database access or service_role permissions.

## Directory Structure

```
supabase/functions/
  delete-account/
    index.ts     - Deletes user account and all associated data
    deno.json    - Deno dependencies configuration
  public-profile/
    index.ts     - (legacy) Public profile API endpoint
    deno.json    - Deno dependencies configuration
```

## Deployment

Deploy functions using Supabase CLI:

```bash
# Deploy a single function
supabase functions deploy delete-account

# Deploy all functions
supabase functions deploy

# View logs
supabase functions logs delete-account
```

## Environment Variables

Set secrets for Edge Functions (never commit these!):

```bash
supabase secrets set SUPABASE_URL=https://your-project.supabase.co
supabase secrets set SUPABASE_ANON_KEY=your-anon-key
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

## Current Functions

### delete-account
- **Purpose**: Securely delete user accounts with complete data cleanup
- **Security**: Verifies user is deleting their own account
- **Process**:
  1. Authenticates user with JWT token
  2. Deletes all user's profiles (CASCADE handles contexts/seeds)
  3. Deletes user from auth.users using service_role key
- **Called from**: `js/auth.js` → `deleteAccount()` method

### public-profile (legacy)
- **Status**: Not currently used (RPC function used instead)
- **Purpose**: Originally intended to serve public profile data
- **Why not used**: Direct RPC call simpler for read-only data
- **May be needed for**: Future features like analytics, caching, SEO

## Security Notes

- Edge Functions run on Supabase's servers (not client-side)
- Can safely use `SUPABASE_SERVICE_ROLE_KEY` (never exposed to client)
- Always verify user authentication before sensitive operations
- Use RLS policies as defense-in-depth even with service_role

## Local Development

Test functions locally:

```bash
# Start local Supabase
supabase start

# Serve function locally
supabase functions serve delete-account

# Test with curl
curl -i --location --request POST 'http://localhost:54321/functions/v1/delete-account' \
  --header 'Authorization: Bearer your-anon-key' \
  --header 'Content-Type: application/json' \
  --data '{"user_id":"test-user-id"}'
```

## Documentation

See [CLOUDFLARE_SETUP.md](../../CLOUDFLARE_SETUP.md) for complete deployment guide.
