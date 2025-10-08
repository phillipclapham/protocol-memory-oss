# Cloudflare Pages Deployment Checklist

**Date**: October 8, 2025
**Status**: Ready to deploy with correct build configuration

---

## ✅ What's Been Fixed

- [x] Vite build configuration (multi-entry, functions copy)
- [x] wrangler.toml created
- [x] dist/ added to .gitignore
- [x] CLOUDFLARE_SETUP.md updated with correct instructions
- [x] Local build tested (`npm run build` works)
- [x] Preview tested (`npm run preview` works)
- [x] All changes committed and pushed

---

## 🚨 ACTION REQUIRED: Update Cloudflare Build Settings

### Step 1: Go to Cloudflare Dashboard

1. Open https://dash.cloudflare.com
2. Navigate to **Workers & Pages**
3. Click on your **Protocol Memory** project

### Step 2: Update Build Configuration

1. Click **Settings** (in the sidebar)
2. Click **Builds & deployments**
3. Under "Build configurations", click **Edit configurations**
4. Update these fields:

```
Framework preset: Vite (or None - doesn't matter)
Build command: npm run build
Build output directory: dist
Root directory: (leave empty)
```

5. Click **Save**

### Step 3: Trigger New Deployment

Option A - Automatic (recommended):
```bash
# Push triggers auto-deployment (already done)
# Just wait for Cloudflare to rebuild
```

Option B - Manual redeploy:
1. Go to **Deployments** tab
2. Click **Create deployment**
3. Select branch: `main`
4. Click **Deploy**

---

## 📊 Deployment Timeline

Once you save the build settings:
- **0-2 min**: Cloudflare detects new push
- **2-4 min**: Runs `npm install`
- **4-6 min**: Runs `npm run build` (Vite bundling)
- **6-7 min**: Deploys dist/ to edge network
- **7-8 min**: DNS propagation

**Total**: ~8 minutes

---

## ✅ Post-Deployment Testing

Once deployed, test these:

### 1. Main App
- [ ] Visit your Cloudflare Pages URL
- [ ] App loads (no blank page)
- [ ] No console errors (F12 → Console)
- [ ] Sign in works
- [ ] Profile switching works

### 2. Public Profiles
- [ ] Visit `/u/your-username`
- [ ] Public profile loads
- [ ] Metadata displays (member since, profile type)
- [ ] No console errors

### 3. Account Management
- [ ] Settings → Account Management visible
- [ ] Change email shows rate limit message (if tested quickly)
- [ ] Delete account button works (TEST WITH TEST ACCOUNT!)

### 4. Cloudflare Pages Functions
- [ ] `/u/:username` routes work (not 404)
- [ ] Check response headers for `X-Protocol-Memory-Username`

---

## 🔍 Troubleshooting

### "Build failed" in Cloudflare

**Check the build logs:**
1. Go to Deployments tab
2. Click the failed deployment
3. View build logs

**Common issues:**
- Missing `package.json` → Check repo structure
- `npm install` fails → Check dependencies in package.json
- `npm run build` fails → Test locally first

### App loads but is blank

**Likely cause:** Build output directory is wrong

**Fix:**
1. Check dist/ has files after build
2. Verify build output directory is set to `dist` (not `/` or `./dist/`)
3. Check browser console for 404 errors

### Public profiles 404

**Likely cause:** Functions directory not copied

**Fix:**
1. Check `dist/functions/` exists after build
2. Verify vite.config.js copy-functions plugin is working
3. Rebuild: `rm -rf dist && npm run build`

### Can't find build settings

**Note:** Cloudflare defaults to Workers view

**Fix:**
1. Make sure you're in the Pages project (not Workers)
2. If you don't see "Builds & deployments", you're in the wrong section
3. Navigate: Workers & Pages → Your Project → Settings

---

## 📝 Verification Commands

Run these locally to verify everything is correct:

```bash
# Clean build
rm -rf dist/ && npm run build

# Check dist structure
ls -lah dist/
ls -lah dist/functions/

# Test preview
npm run preview
# Visit http://localhost:4173

# Test public profile route (if functions work locally)
# Visit http://localhost:4173/u/phill
```

---

## 🎯 Success Criteria

Deployment is successful when:

- ✅ Cloudflare build completes without errors
- ✅ Main app loads at your-project.pages.dev
- ✅ No console errors
- ✅ Authentication works
- ✅ Public profiles load at `/u/:username`
- ✅ All features functional (profiles, contexts, seeds)

---

## 🚀 Next Steps After Successful Deployment

1. Test all features thoroughly
2. Run through TESTING_SESSION_21K.md
3. Set custom domain (optional)
4. Continue with Session 22: Phill's Site Integration

---

## ⚠️ If Something Goes Wrong

### Rollback Option

If deployment breaks something:

```bash
# Revert the build config commit
git revert 3e2083e

# Push to trigger rollback deployment
git push
```

### Get Help

1. Check Cloudflare build logs
2. Check browser console
3. Check Supabase Edge Function logs
4. Review CLOUDFLARE_SETUP.md troubleshooting section

---

**Ready to deploy! Update the Cloudflare build settings and watch it deploy.** 🚀
