# Cloudflare Pages Functions

This directory contains **Cloudflare Pages Functions** for client-side routing and middleware.

## Directory Structure

```
functions/
  u/
    [[username]].js  - Handles /u/:username routes for public profiles
```

## Important: Not for Supabase Edge Functions

**Do NOT put Supabase Edge Functions here!**

Supabase Edge Functions belong in:
```
supabase/functions/
  delete-account/
    index.ts  - Server-side account deletion
  public-profile/
    index.ts  - (future) Server-side public profile API
```

## How They Differ

| Feature | Cloudflare Pages Functions | Supabase Edge Functions |
|---------|---------------------------|------------------------|
| **Location** | `functions/` | `supabase/functions/` |
| **Runs on** | Cloudflare Edge | Supabase Edge |
| **Purpose** | Routing, middleware | Database operations, auth |
| **Deployment** | Auto-deploy with Pages | `supabase functions deploy` |
| **Access** | Public HTTP endpoints | Can use service_role key |

## Deployment

**Cloudflare Pages Functions:**
- Deploy automatically when you push to GitHub
- No manual deployment needed
- Configured in Cloudflare Pages dashboard

**Supabase Edge Functions:**
- Must deploy manually: `supabase functions deploy function-name`
- Requires Supabase CLI
- See [CLOUDFLARE_SETUP.md](../CLOUDFLARE_SETUP.md) for details

## Current Functions

### u/[[username]].js
- **Route**: `/u/:username`
- **Purpose**: Serves public profile viewer page
- **How it works**: Catches all `/u/*` routes and returns `public-profile.html`
- **Why**: Enables unlimited public profile URLs without redirect limits
