# Cloudflare Pages Deployment Guide

**Target Platform**: Cloudflare Pages
**Session**: 21e - Cloudflare Pages Function implementation

---

## Architecture Decision

Protocol Memory uses **Cloudflare Pages Functions** for routing `/u/:username` to the public profile viewer, instead of the `_redirects` file approach.

### Why Pages Functions?

✅ **Unlimited routes** - No 2,100 redirect limit
✅ **Scales to millions of users** - No artificial limits
✅ **Future-proof** - Can add server-side logic later (analytics, SEO injection, auth checks)
✅ **Performance** - Direct asset serving via `ASSETS.fetch`
✅ **No refactoring at scale** - Built right from day 1

❌ **Why NOT _redirects**: Hard limit of 2,100 redirects would break at ~2,000 users

---

## Deployment Configuration

### Build Settings

```
Build command: (leave empty)
Build output directory: /
Root directory: (leave empty)
```

### Environment Variables

Set these in Cloudflare Pages dashboard:

```
SUPABASE_URL=https://urfuxifxphtqsrkuoifn.supabase.co
SUPABASE_ANON_KEY=your_anon_key_here
```

### Files

**Pages Function**: `functions/u/[[username]].js`
- Handles all `/u/*` routes
- Serves `public-profile.html` for any username
- Returns 404 for missing usernames (handled by viewer JS + API)

**Routing Optimization**: `_routes.json`
- Directs only `/u/*` paths to Functions
- All other paths (CSS, JS, HTML) served as static assets
- Ensures unlimited free static requests

---

## How It Works

### Production Flow

1. User visits `protocolmemory.com/u/phill`
2. Cloudflare Pages routes to `functions/u/[[username]].js`
3. Function serves `public-profile.html` with 200 status
4. Viewer JS extracts `phill` from URL path
5. Viewer fetches profile data from Supabase Edge Function API
6. Profile renders dynamically

### Local Development

Cloudflare Pages Functions only run in production/preview environments.

**Option 1: Direct HTML access (Quick)**
```
http://localhost:3000/public-profile.html?u=username
```

**Option 2: Wrangler CLI (Full Simulation)**
```bash
npm install -g wrangler
npx wrangler pages dev .
```

Then visit: `http://localhost:8788/u/username`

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

---

## Testing

### Production URL Format
```
https://protocolmemory.com/u/username
```

### Test Checklist

- [ ] Visit `/u/validusername` → Profile loads
- [ ] Visit `/u/nonexistent` → 404 error shown by viewer
- [ ] Visit `/u/` (no username) → 404 error
- [ ] Verify CSS/JS loaded from static assets (check Network tab)
- [ ] Check response headers: `X-Protocol-Memory-Username` header present

---

## Scaling

**Current capacity**: Unlimited users (no redirect limits)

**Cloudflare Pages Free Tier**:
- Unlimited static requests
- 100,000 Function requests per day
- 500 builds per month

**Function requests** = Number of profile page views per day

With 10,000 users averaging 3 profile views/day:
- 30,000 Function requests/day
- Well within free tier

---

## Future Enhancements (Enabled by Functions)

Because we're using Pages Functions instead of static redirects, we can easily add:

- **Server-side SEO**: Inject dynamic meta tags before HTML delivery
- **Analytics**: Track profile views
- **Rate limiting**: Prevent abuse
- **A/B testing**: Serve different viewer variations
- **Dynamic OG images**: Generate social preview images on-the-fly
- **Authentication checks**: Require login for certain profiles

All without refactoring the routing layer.

---

## Migration Notes

**Removed files** (Session 21e):
- `netlify.toml` - Netlify-specific (2,100 redirect limit)
- `vercel.json` - Vercel-specific

**Added files** (Session 21e):
- `functions/u/[[username]].js` - Cloudflare Pages Function
- `_routes.json` - Routing optimization
- `CLOUDFLARE_DEPLOYMENT.md` - This file

---

## Troubleshooting

### Function not running in production

1. Check Cloudflare Pages dashboard → Functions tab
2. Verify `functions/u/[[username]].js` is deployed
3. Check build logs for errors

### Viewer shows "Profile not found" for all users

1. Check browser console for API errors
2. Verify Supabase Edge Function is deployed
3. Test API directly: `curl https://urfuxifxphtqsrkuoifn.supabase.co/functions/v1/public-profile/username`

### Static assets not loading

1. Verify `_routes.json` excludes `/css/*`, `/js/*`
2. Check Network tab - should show direct static asset delivery (not Function)
3. Clear Cloudflare cache if needed

---

**Deployment Ready**: This configuration supports unlimited users and is production-grade from day 1.
