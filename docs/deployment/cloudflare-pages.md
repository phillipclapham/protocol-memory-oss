# Cloudflare Pages Deployment - Complete Guide

**Platform**: Cloudflare Pages with Functions
**Updated**: October 9, 2025 (Session 21O)

---

## Quick Start

**Prerequisites:**
- GitHub repository with Protocol Memory
- Cloudflare account (free tier works)
- Supabase project configured

**Deployment Steps:**
1. Create Cloudflare Pages project
2. Configure build settings (CRITICAL)
3. Deploy Supabase Edge Functions
4. Set environment variables
5. Verify deployment

---

## Architecture Overview

### Why Cloudflare Pages Functions?

Protocol Memory uses **Cloudflare Pages Functions** for routing `/u/:username` to public profile viewer.

**Benefits:**
- ✅ Unlimited routes (no 2,100 redirect limit)
- ✅ Scales to millions of users
- ✅ Future-proof (can add server-side logic)
- ✅ Performance (direct asset serving)
- ✅ No refactoring needed at scale

**Alternative rejected:** `_redirects` file has hard limit of 2,100 redirects (breaks at ~2,000 users)

### Production Flow

1. User visits `protocolmemory.com/u/phill`
2. Cloudflare routes to `functions/u/[[username]].js`
3. Function serves `public-profile.html` (200 status)
4. Viewer JS extracts username from URL
5. Viewer fetches data from Supabase Edge Function
6. Profile renders dynamically

---

## Step 1: Create Cloudflare Pages Project

1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com)
2. Navigate to **Workers & Pages**
3. Click **Create application** → **Pages** → **Connect to Git**
4. Select GitHub repository
5. Configure build settings:

```
Framework preset: Vite (or None)
Build command: npm run build
Build output directory: dist
Root directory: (leave empty)
```

**CRITICAL**: Without correct build settings, Cloudflare deploys raw source (app breaks!)

6. Click **Save and Deploy**

**If wrong settings were used:**
Settings → Builds & deployments → Edit configurations → Update and save

---

## Step 2: Setup Supabase Database

### Run Database Migrations

Before deployment, ensure database has correct schema:

```sql
-- In Supabase SQL Editor:
\i database/verify_and_fix_metadata.sql
```

**This ensures:**
- ✅ `get_public_profile_by_username()` returns metadata fields
- ✅ `member_since` and `profile_type` display correctly

**Verify Success:**
Check SQL Editor output for:
```
✅ Function working! Found profile: ...
   - member_since: ...
   - profile_type: ...
```

---

## Step 3: Deploy Supabase Edge Functions

**IMPORTANT**: Deploy Edge Functions BEFORE configuring Cloudflare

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

# Deploy Edge Function
supabase functions deploy delete-account

# Set service role key (without SUPABASE_ prefix)
supabase secrets set SERVICE_ROLE_KEY=your-service-role-key
```

**Where to find SERVICE_ROLE_KEY:**
Supabase Dashboard → Project Settings → API → service_role key (click "Reveal")

**Security Note:** Service role key is server-side only, never exposed to client.

### Verify Deployment

```bash
curl https://your-project-ref.supabase.co/functions/v1/delete-account \
  -H "Authorization: Bearer your-anon-key"
```

Expected response: `{"error":"Unauthorized"}` (correct - requires user auth)

---

## Step 4: Configure Environment Variables

After initial deployment:

1. Go to **Settings** → **Environment variables**
2. Add these variables:

```
SUPABASE_URL=your-supabase-url
SUPABASE_ANON_KEY=your-anon-key
```

**Note:** Do NOT add `SUPABASE_SERVICE_ROLE_KEY` to Cloudflare (Edge Functions only)

3. Save and redeploy

---

## Step 5: Verify Deployment

### Test Static Pages

Visit deployment URL (e.g., `your-project.pages.dev`):

- ✅ Main app loads: `https://your-project.pages.dev`
- ✅ Public profile viewer: `https://your-project.pages.dev/public-profile.html`

### Test Dynamic Routes

```
https://your-project.pages.dev/u/phill
```

**Expected:**
- Serves `public-profile.html`
- JS extracts username from URL
- Displays profile if exists in database

### Debug with Headers

```bash
curl -I https://your-project.pages.dev/u/phill
```

**Look for:**
- `X-Protocol-Memory-Username: phill` (debug header)
- `Content-Type: text/html; charset=utf-8`
- `Cache-Control: public, max-age=300`

---

## File Structure

```
/functions/
  └── u/
      └── [[username]].js    # Cloudflare Pages Function

_routes.json                 # Routing optimization

/js/
  └── public-profile-viewer.js  # Extracts username from URL

/public-profile.html         # Static HTML served by Function
```

**Routing Optimization** (`_routes.json`):
- Directs only `/u/*` paths to Functions
- All other paths (CSS, JS, HTML) served as static assets
- Ensures unlimited free static requests

---

## Local Development

Cloudflare Pages Functions only run in production/preview.

### Option 1: Direct HTML (Quick)
```
http://localhost:3000/public-profile.html?u=username
```

### Option 2: Wrangler CLI (Full Simulation)
```bash
npm install -g wrangler
npx wrangler pages dev . --compatibility-date=2024-01-01
```

Then visit: `http://localhost:8788/u/username`

---

## Deployment Timeline

Once build settings saved:
- **0-2 min**: Cloudflare detects push
- **2-4 min**: Runs `npm install`
- **4-6 min**: Runs `npm run build` (Vite bundling)
- **6-7 min**: Deploys dist/ to edge network
- **7-8 min**: DNS propagation

**Total**: ~8 minutes

---

## Troubleshooting

### Issue: 404 on /u/:username routes

**Symptoms:**
- Main app loads fine
- `/u/phill` returns 404

**Solutions:**

1. **Functions not deployed**
   - Check deployment logs for "Functions: Found X functions"
   - Verify `functions/u/[[username]].js` exists in repo

2. **Function syntax error**
   - Check deployment logs for JS errors
   - Test locally with Wrangler

3. **ASSETS binding issue**
   - Cloudflare Pages auto-provides ASSETS binding
   - Check Cloudflare status page
   - Redeploy project

### Issue: Profile data not loading

**Symptoms:**
- Route works but shows "Profile not found"
- Console shows RPC errors

**Solutions:**

1. **Database function missing**
   - Run: `database/verify_and_fix_metadata.sql`
   - Verify function exists in Supabase SQL Editor

2. **RLS policies blocking**
   - Public profiles should be readable without auth
   - Check RLS policies on `profiles` table

3. **Username doesn't exist**
   - Verify profile has `public_username` set
   - Check `is_public = true`
   - Test in SQL Editor:
   ```sql
   SELECT * FROM get_public_profile_by_username('phill');
   ```

### Issue: Metadata not displaying

**Symptoms:**
- Profile loads but "Member since" and "Profile type" missing

**Solution:**
Run metadata migration:
```bash
# In Supabase SQL Editor
\i database/verify_and_fix_metadata.sql
```

### Issue: Build failed in Cloudflare

**Check build logs:**
1. Deployments tab → Click failed deployment → View logs

**Common issues:**
- Missing `package.json` → Check repo structure
- `npm install` fails → Check dependencies
- `npm run build` fails → Test locally first

### Issue: App loads but is blank

**Likely cause:** Build output directory wrong

**Fix:**
1. Check `dist/` has files after build
2. Verify output directory is `dist` (not `/` or `./dist/`)
3. Check browser console for 404 errors

---

## Production Checklist

Before going live:

- [ ] Database migration verified (`verify_and_fix_metadata.sql`)
- [ ] Public profiles tested in Supabase
- [ ] Cloudflare deployment successful
- [ ] `/u/:username` routes working
- [ ] Metadata displaying correctly
- [ ] Environment variables set
- [ ] Console shows no errors
- [ ] Mobile responsive
- [ ] Dark mode working

---

## Scaling

### Current Capacity
**Unlimited users** (no redirect limits)

### Cloudflare Pages Free Tier
- Unlimited static requests
- 100,000 Function requests/day
- 500 builds/month

**Function requests** = Profile page views/day

**Example**: 10,000 users × 3 views/day = 30,000 Function requests/day (well within free tier)

---

## Custom Domain (Optional)

1. Go to **Custom domains** tab
2. Click **Set up a custom domain**
3. Enter domain (e.g., `protocolmemory.com`)
4. Follow DNS configuration
5. Wait for SSL provisioning (~5-10 min)

### Update URLs After Custom Domain

**Update in:**
- `public-profile.html` (line ~472)
- `index.html` (Settings tab public URL display)

```javascript
// Update public URL display
<code>your-domain.com/u/<span>...
```

---

## Future Enhancements

Pages Functions enable:
- Server-side SEO (dynamic meta tags)
- Analytics (profile view tracking)
- Rate limiting (abuse prevention)
- A/B testing (viewer variations)
- Dynamic OG images (social previews)
- Authentication checks (private profiles)

All without refactoring the routing layer.

---

## Verification Commands

Run locally to verify:

```bash
# Clean build
rm -rf dist/ && npm run build

# Check dist structure
ls -lah dist/
ls -lah dist/functions/

# Test preview
npm run preview
# Visit http://localhost:4173

# Test public profile route
# Visit http://localhost:4173/u/phill
```

---

## Success Criteria

Deployment successful when:

- ✅ Cloudflare build completes without errors
- ✅ Main app loads at your-project.pages.dev
- ✅ No console errors
- ✅ Authentication works
- ✅ Public profiles load at `/u/:username`
- ✅ All features functional

---

## Support References

- [Cloudflare Pages Functions Docs](https://developers.cloudflare.com/pages/functions/)
- [Dynamic Routes](https://developers.cloudflare.com/pages/functions/routing/)
- [Environment Variables](https://developers.cloudflare.com/pages/configuration/build-configuration/)

---

**Deployment Ready**: This configuration supports unlimited users and is production-grade from day 1.
