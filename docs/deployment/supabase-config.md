# Supabase Configuration Guide

**Platform**: Supabase (PostgreSQL + Auth)
**Updated**: October 9, 2025 (Session 21O)

---

## Authentication Configuration

### Magic Link Setup

Protocol Memory uses magic link authentication (passwordless email login).

**Configuration in Supabase Dashboard:**
1. Go to: Authentication → Settings
2. Enable "Email" provider
3. Disable "Email confirmation" (for faster UX)
4. Configure email templates (optional)

### Email Rate Limiting

Supabase has built-in email rate limiting:
- **Per email**: 4 emails per hour (including OTP, magic link, confirmation)
- **Change email**: Sends 2 emails (old + new address)
- **Total limit**: 2 email changes per hour max

**Production behavior:**
- First change: Works immediately (2 emails sent)
- Second change within 1 hour: Rate limited (but emails still sent)
- User sees confirmation modal explaining 2-step process

### CORS Configuration

**Allow these origins:**
```
https://protocolmemory.com
https://your-project.pages.dev
http://localhost:3000
```

**Configure in:** Authentication → Settings → Site URL

---

## Database Schema

### Core Tables

**users** (Supabase auth.users)
- Managed by Supabase Auth
- Contains email, id, metadata

**profiles** (public.profiles)
- User profiles with RLS policies
- Linked to auth.users via user_id
- Contains: profile data, contexts, seeds, settings

**Key columns:**
- `user_id` (UUID, references auth.users)
- `is_public` (boolean)
- `public_username` (text, unique)
- `profile_type` (enum)
- `member_since` (timestamp)

### Row Level Security (RLS)

**Public profiles policy:**
```sql
-- Allow anyone to read public profiles
CREATE POLICY "Public profiles are viewable by everyone"
ON profiles FOR SELECT
USING (is_public = true);
```

**User data policy:**
```sql
-- Users can read/write their own data
CREATE POLICY "Users can manage own profile"
ON profiles FOR ALL
USING (auth.uid() = user_id);
```

---

## Database Functions

### get_public_profile_by_username

Returns public profile data by username.

```sql
CREATE OR REPLACE FUNCTION get_public_profile_by_username(username_input text)
RETURNS TABLE (
  id uuid,
  user_id uuid,
  profile_name text,
  current_state jsonb,
  member_since timestamp with time zone,
  profile_type text,
  public_username text
)
LANGUAGE sql
SECURITY DEFINER
AS $$
  SELECT
    id,
    user_id,
    profile_name,
    current_state,
    created_at as member_since,
    profile_type,
    public_username
  FROM profiles
  WHERE public_username = username_input
    AND is_public = true
  LIMIT 1;
$$;
```

**Security**: Uses SECURITY DEFINER to bypass RLS for public profile viewing.

---

## Environment Variables

### For Cloudflare Pages

Set in Cloudflare Pages Dashboard:

```
SUPABASE_URL=https://urfuxifxphtqsrkuoifn.supabase.co
SUPABASE_ANON_KEY=your_anon_key_here
```

### For Edge Functions

Set via Supabase CLI:

```bash
supabase secrets set SERVICE_ROLE_KEY=your_service_role_key
```

**IMPORTANT**: Never expose service_role key to client. Edge Functions only.

---

## API Keys

### Anonymous Key (Public)
- Safe to expose in client-side code
- Respects Row Level Security (RLS)
- Used for all client operations
- Location: Project Settings → API

### Service Role Key (Secret)
- Full database access (bypasses RLS)
- Server-side only (Edge Functions)
- Never commit to git
- Never expose to client
- Location: Project Settings → API (click "Reveal")

---

## Security Checklist

Before production:

- [ ] RLS policies enabled on all tables
- [ ] Public profiles readable without auth
- [ ] User data protected by auth.uid() checks
- [ ] Service role key set as secret (not in code)
- [ ] CORS origins configured correctly
- [ ] Email rate limiting understood
- [ ] Magic link authentication tested
- [ ] Account deletion cascade verified

---

## Common Issues

### Issue: "Row Level Security policy violation"

**Cause**: RLS policy doesn't allow operation

**Fix**:
1. Check RLS policies on table
2. Verify user is authenticated
3. For public data, add policy with `USING (true)`

### Issue: "Invalid API key"

**Cause**: Wrong key or not set

**Fix**:
1. Check environment variables
2. Verify anon key vs service role key usage
3. Check key hasn't been rotated in dashboard

### Issue: Email rate limiting

**Symptoms**: "Email rate limit exceeded"

**Explanation**:
- Supabase limits to 4 emails/hour per address
- Change email sends 2 emails (old + new)
- This is expected behavior

**User message**:
Show modal explaining confirmation emails sent to both addresses.

---

## Maintenance

### Rotating API Keys

If keys compromised:

1. **Rotate in Supabase Dashboard:**
   - Project Settings → API → Reset anon/service key

2. **Update environment variables:**
   - Cloudflare Pages: Settings → Environment variables
   - Edge Functions: `supabase secrets set SERVICE_ROLE_KEY=new_key`

3. **Redeploy:**
   - Cloudflare Pages: Auto-redeploys on env var change
   - Edge Functions: `supabase functions deploy`

### Database Migrations

**Active migrations:**
- `public_profiles_schema.sql` - Latest schema
- `verify_and_fix_metadata.sql` - Metadata fix
- `drop_security_definer_view.sql` - Security fix

**Run migrations:**
```sql
-- In Supabase SQL Editor
\i database/public_profiles_schema.sql
\i database/verify_and_fix_metadata.sql
```

---

## Important URLs

**Supabase Dashboard:**
- Project: https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn
- Authentication: https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn/auth/users
- Database: https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn/editor
- SQL Editor: https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn/sql
- API Settings: https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn/settings/api

---

**Status**: Production-configured with proper security policies.
