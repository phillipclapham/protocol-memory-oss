# Cloudflare Pages Deployment Guide

**Session 21k**: Complete setup instructions for deploying Protocol Memory to Cloudflare Pages

## Prerequisites

- GitHub repository with Protocol Memory code
- Cloudflare account (free tier works)
- Supabase project with public profiles configured

## Step 1: Create Cloudflare Pages Project

1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com)
2. Navigate to **Workers & Pages**
3. Click **Create application** → **Pages** → **Connect to Git**
4. Select your GitHub repository
5. Configure build settings:

```
Framework preset: Vite (or None)
Build command: npm run build
Build output directory: dist
Root directory: (leave empty)
```

**IMPORTANT Build Configuration**:
- `npm run build` - Runs Vite to bundle, minify, and optimize all code
- `dist` - Output directory where Vite places production-ready files
- **Without these settings, Cloudflare will deploy raw source files (app won't work!)**

6. Click **Save and Deploy**

**Note**: If you already created the project with wrong settings, go to:
Settings → Builds & deployments → Edit configurations → Update and save

## Step 2: Setup Supabase Database

**Run Database Migrations First**

Before deploying, ensure your database has the correct schema:

```sql
-- In Supabase SQL Editor, run:
\i database/verify_and_fix_metadata.sql
```

This migration ensures:
- ✅ `get_public_profile_by_username()` returns metadata fields
- ✅ `member_since` and `profile_type` display on public profiles

### Verify Migration Success

Check the SQL Editor output for:
```
✅ Function working! Found profile: ...
   - member_since: ...
   - profile_type: ...
```

## Step 3: Deploy Supabase Edge Functions

**IMPORTANT**: Deploy Edge Functions BEFORE configuring Cloudflare Pages

### Install Supabase CLI

```bash
npm install -g supabase
```

### Deploy delete-account Function

```bash
# Login to Supabase
supabase login

# Link to your project
supabase link --project-ref your-project-ref

# Deploy the delete-account Edge Function
supabase functions deploy delete-account

# Set required secret for Edge Function
# Note: SUPABASE_URL and SUPABASE_ANON_KEY are provided automatically by Supabase
# Only need to set the service role key (without SUPABASE_ prefix)
supabase secrets set SERVICE_ROLE_KEY=your-service-role-key
```

**Security Note**: The service role key is used server-side only in the Edge Function and is never exposed to the client.

**Where to find SERVICE_ROLE_KEY**: Supabase Dashboard → Project Settings → API → service_role key (click "Reveal")

### Verify Edge Function Deployment

Test the function is deployed:

```bash
curl https://your-project-ref.supabase.co/functions/v1/delete-account \
  -H "Authorization: Bearer your-anon-key"
```

Expected response: `{"error":"Unauthorized"}` (this is correct - function requires user auth)

## Step 4: Configure Cloudflare Pages Environment Variables

After initial deployment, add Supabase credentials:

1. Go to **Settings** → **Environment variables**
2. Add the following variables:

```
SUPABASE_URL=your-supabase-url
SUPABASE_ANON_KEY=your-anon-key
```

**Note**: Do NOT add `SUPABASE_SERVICE_ROLE_KEY` to Cloudflare - it's only for Edge Functions

3. Save and redeploy

## Step 5: Verify Deployment

### Test Static Pages

Visit your deployment URL (e.g., `your-project.pages.dev`):

- ✅ Main app should load: `https://your-project.pages.dev`
- ✅ Public profile viewer should load: `https://your-project.pages.dev/public-profile.html`

### Test Dynamic Routes

Test the Cloudflare Pages Function:

```
https://your-project.pages.dev/u/phill
```

**Expected behavior:**
- Should serve `public-profile.html`
- JavaScript should extract username from URL
- Should display public profile if it exists in database

### Debug with Headers

Check the response headers to verify the function is running:

```bash
curl -I https://your-project.pages.dev/u/phill
```

Look for:
- `X-Protocol-Memory-Username: phill` (debug header from function)
- `Content-Type: text/html; charset=utf-8`
- `Cache-Control: public, max-age=300`

## Step 6: Custom Domain (Optional)

1. Go to **Custom domains** tab
2. Click **Set up a custom domain**
3. Enter your domain (e.g., `protocolmemory.com`)
4. Follow DNS configuration instructions
5. Wait for SSL certificate provisioning (~5-10 minutes)

### Update URLs After Custom Domain

Once custom domain is active, update these files:

**public-profile.html** (line ~472):
```javascript
// Old
<small class="field-hint">Your public URL: <code>protocolmemory.com/u/<span>...

// New (if using custom domain)
<small class="field-hint">Your public URL: <code>your-domain.com/u/<span>...
```

**index.html** (Settings tab public URL display):
Similar update for consistency.

## Troubleshooting

### Issue: 404 on /u/:username routes

**Symptoms:**
- Main app loads fine
- `/u/phill` returns 404

**Causes & Solutions:**

1. **Functions directory not deployed**
   - Ensure `functions/` directory is in your repository root
   - Check deployment logs for "Functions: Found X functions"
   - Solution: Verify `functions/u/[[username]].js` exists

2. **Function syntax error**
   - Check deployment logs for JavaScript errors
   - Test locally with Wrangler (see below)

3. **ASSETS binding issue**
   - Cloudflare Pages automatically provides ASSETS binding
   - If missing, check Cloudflare status page
   - Solution: Redeploy project

### Issue: Profile data not loading

**Symptoms:**
- Route works but shows "Profile not found"
- Console shows RPC errors

**Causes & Solutions:**

1. **Database function missing**
   - Run migration: `database/verify_and_fix_metadata.sql`
   - Verify function exists in Supabase SQL Editor

2. **RLS policies blocking access**
   - Public profiles should be readable without auth
   - Check RLS policies on `profiles` table

3. **Username doesn't exist**
   - Verify profile has `public_username` set
   - Check `is_public = true`
   - Test in Supabase SQL Editor:
     ```sql
     SELECT * FROM get_public_profile_by_username('phill');
     ```

### Issue: Metadata not displaying

**Symptoms:**
- Profile loads but "Member since" and "Profile type" missing

**Solution:**
Run the metadata migration:

```bash
# In Supabase SQL Editor
\i database/verify_and_fix_metadata.sql
```

Or manually:
1. Copy contents of `database/verify_and_fix_metadata.sql`
2. Paste into Supabase SQL Editor
3. Run
4. Check output for success message

## Local Testing with Wrangler

Test Cloudflare Pages Functions locally before deployment:

### Install Wrangler

```bash
npm install -g wrangler
```

### Run Local Dev Server

```bash
npx wrangler pages dev . --compatibility-date=2024-01-01
```

This will:
- Serve static files from root directory
- Run Functions from `functions/` directory
- Simulate production environment

### Test Routes

```
http://localhost:8788/                  # Main app
http://localhost:8788/u/phill          # Public profile
```

## Production Checklist

Before going live:

- [ ] Database migration verified (`verify_and_fix_metadata.sql`)
- [ ] Public profiles tested in Supabase
- [ ] Cloudflare deployment successful
- [ ] `/u/:username` routes working
- [ ] Metadata displaying correctly
- [ ] Custom domain configured (if applicable)
- [ ] Environment variables set
- [ ] Console shows no errors
- [ ] Mobile responsive
- [ ] Dark mode working

## Architecture Notes

### Why Cloudflare Pages Functions?

**Alternative considered:** `_redirects` file
- Limit: 2,100 total redirects
- Problem: Doesn't scale to millions of users

**Chosen solution:** Pages Functions
- ✅ Unlimited routes
- ✅ Scales infinitely
- ✅ Enables future server-side logic
- ✅ Same global edge network

### Function Location

```
functions/
  u/
    [[username]].js  ← Catch-all route handler
```

**Route pattern:** `/u/:username`
- `[[username]]` = catch-all (matches `/u/phill`, `/u/alice`, etc.)
- Returns array: `params.username = ["phill"]`

### Future Enhancements

Pages Functions enable:
- Server-side analytics
- SEO meta tag injection
- A/B testing
- Rate limiting
- Custom redirects
- API endpoints

## Support

If you encounter issues not covered here:

1. Check Cloudflare deployment logs
2. Check browser console for JavaScript errors
3. Check Supabase logs for RPC errors
4. Test database function directly in SQL Editor
5. Test locally with Wrangler

## References

- [Cloudflare Pages Functions Docs](https://developers.cloudflare.com/pages/functions/)
- [Dynamic Routes](https://developers.cloudflare.com/pages/functions/routing/)
- [Environment Variables](https://developers.cloudflare.com/pages/configuration/build-configuration/)
