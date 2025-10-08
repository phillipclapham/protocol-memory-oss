# Supabase Authentication Configuration

## Magic Link Redirect Fix

**Issue**: Magic links redirect to `localhost:5173` instead of production URL.

**Fix Location**: Supabase Dashboard (cannot be fixed in code)

### Step 1: URL Configuration

1. Navigate to: **Authentication > URL Configuration**
2. Set **Site URL**: `https://protocol-memory.pages.dev`
3. Add **Redirect URLs**:
   ```
   https://protocol-memory.pages.dev
   https://protocol-memory.pages.dev/*
   http://localhost:5173
   http://localhost:5173/*
   ```

### Step 2: Email Templates

1. Navigate to: **Authentication > Email Templates**
2. Edit **Magic Link** template
3. Ensure it uses: `{{ .SiteURL }}` (not hardcoded localhost)
4. Default template should be:
   ```html
   <h2>Magic Link</h2>
   <p>Follow this link to login:</p>
   <p><a href="{{ .ConfirmationURL }}">Log In</a></p>
   ```

5. Edit **Confirm Signup** template similarly
6. Edit **Change Email Address** template similarly

### Step 3: Verify Settings

**Authentication > Settings**:
- ✅ Enable Email provider
- ✅ Enable email confirmations (if desired)
- ✅ Secure email change enabled

### Testing

After configuration:
1. Test magic link from production site
2. Verify redirect goes to `protocol-memory.pages.dev` (not localhost)
3. Test email change flow
4. Verify confirmation emails use correct URLs

### Current Production URL

`https://protocol-memory.pages.dev`

### Development URL

`http://localhost:5173`

---

**Note**: These settings MUST be configured via Supabase Dashboard. They cannot be set via code, migrations, or CLI.
