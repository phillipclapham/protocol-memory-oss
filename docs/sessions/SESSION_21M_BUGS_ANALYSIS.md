# Session 21M - Bugs Analysis & Triage

**Date**: October 8, 2025
**Status**: In Progress
**Found During**: Session 21L testing

---

## Bug Overview

| # | Bug | Severity | Priority | Session |
|---|-----|----------|----------|---------|
| 1 | Account Deletion Edge Function timeout | CRITICAL | P0 | 21M |
| 2 | Public Profile Viewer "Profile not found" | HIGH | P1 | 21M |
| 3 | Email Change UX Confusion | MEDIUM | P2 | 21N |
| 4 | Logged-Out Save Error (invalid profile) | MEDIUM | P2 | 21N |

---

## Bug #1: Account Deletion Edge Function Timeout

**Status**: ❌ BLOCKING
**Priority**: P0 - Must fix before Session 22
**Estimated Time**: 30-60 min

### Symptoms
- Edge Function deploys successfully
- Function times out when invoked (no response after 5+ seconds)
- Logs show ZERO execution (not even first console.log)
- curl requests hang indefinitely

### Root Cause
Import configuration issue - function code never executes

### Investigation Plan
See `SESSION_21M_SPECIFICATION.md` for complete plan

### Fix Strategy
1. Deploy minimal "hello world" function to verify platform
2. Simplify delete-account to static response
3. Add back functionality incrementally
4. If platform broken, use RPC function alternative

---

## Bug #2: Public Profile Viewer "Profile not found"

**Status**: ⚠️ NEEDS INVESTIGATION
**Priority**: P1 - High (affects public profiles feature)
**Estimated Time**: 15-30 min

### Symptoms
```
RPC error: null
Failed to load profile: Error: Profile not found
```

### Console Error
```javascript
public-profile-Dwxv2rC8.js:1 RPC error: null
loadProfile @ public-profile-Dwxv2rC8.js:1

public-profile-Dwxv2rC8.js:1 Failed to load profile: Error: Profile not found
    at y.loadProfile (public-profile-Dwxv2rC8.js:1:866)
    at async y.init (public-profile-Dwxv2rC8.js:1:500)
```

### Possible Root Causes

#### Hypothesis 1: No Public Profile Exists Yet
**Test**: Check if user has created a public profile
```sql
-- Run in Supabase SQL Editor:
SELECT
  id,
  name,
  is_public,
  public_username
FROM profiles
WHERE user_id = 'cfa51e0a-983f-4b5f-adbf-156ff4159bf8';
```

**Expected**: At least one profile with `is_public = true` and `public_username` set

**If TRUE**: Not a bug - user needs to:
1. Go to Settings > Public Profile
2. Toggle "Make this profile public"
3. Set a username
4. Click "Save"

#### Hypothesis 2: RPC Function Not Deployed
**Test**: Check if RPC function exists
```sql
-- Run in Supabase SQL Editor:
SELECT routine_name
FROM information_schema.routines
WHERE routine_name = 'get_public_profile_by_username';
```

**Expected**: Function exists

**If FALSE**: Run migration:
```bash
# Apply public profiles schema
psql $DATABASE_URL < database/public_profiles_schema.sql
```

#### Hypothesis 3: Username Mismatch
**Test**: Check what username the URL is requesting
- URL: `https://protocolmemory.com/u/phill`
- Username from URL: `phill`
- Database username: ???

**Expected**: Database has profile with `public_username = 'phill'` (lowercase)

**If FALSE**: Either:
- User hasn't set username yet
- Username in URL is wrong
- Username in database is different

#### Hypothesis 4: RPC Function Returns Wrong Format
**Test**: Call RPC function directly
```sql
SELECT * FROM get_public_profile_by_username('phill');
```

**Expected**: Returns array with one object containing:
- `profile_name` (username)
- `public_fields` (JSONB)
- `custom_bio` (text)
- `last_updated` (timestamp)
- `member_since` (timestamp)
- `profile_type` (text)

**If FALSE**: RPC function needs updating

#### Hypothesis 5: CORS Issue
**Test**: Check browser Network tab
- Request to RPC endpoint shows in Network tab?
- Response status code?
- Response headers include CORS?

**Expected**:
- Status: 200 OK
- Headers: `Access-Control-Allow-Origin: *`

**If FALSE**: Supabase CORS configuration issue

### Debug Steps

1. **Check Supabase Dashboard**:
   - Go to: Table Editor > profiles
   - Look for profiles with `is_public = true`
   - Note the `public_username` value

2. **Test RPC function directly**:
   ```sql
   -- In Supabase SQL Editor:
   SELECT * FROM get_public_profile_by_username('phill');
   ```

3. **Check browser console**:
   - More detailed error message?
   - Network tab shows request/response?

4. **Test with known username**:
   - If you know a public username exists, try that URL
   - Example: `https://protocolmemory.com/u/testuser`

### Likely Fix

**Most probable**: User hasn't created a public profile yet.

**Action**:
1. Log in to protocolmemory.com
2. Go to Settings tab
3. Click "Public Profile" section
4. Toggle "Make this profile public" ON
5. Enter username (e.g., "phill")
6. Click "Save Public Profile"
7. Visit `https://protocolmemory.com/u/phill`

**If still broken after creating public profile**:
- RPC function issue (check Hypothesis 2 & 4)
- Database schema issue (re-run migrations)

---

## Bug #3: Email Change UX Confusion

**Status**: ✅ WORKING (but confusing UX)
**Priority**: P2 - Medium (UX improvement)
**Session**: 21N (not blocking)

### Symptoms
- Email change throws rate limit error in console
- BUT confirmation emails still sent to BOTH addresses
- Email actually changes once both confirmations clicked
- Users confused by error message when it's actually working

### Current Behavior
1. User clicks "Save Email"
2. Console shows: "429 rate limit error"
3. Emails sent to old AND new address
4. User must confirm BOTH emails
5. Email changes successfully

### User Confusion Points
- Error message makes them think it failed
- Don't understand they need to confirm BOTH emails
- Don't know the workflow is: old email → new email → confirm both

### Proposed Fix (Session 21N)

**Better UX Flow**:

1. **Click "Save Email"**:
   - Show loading state
   - Hide error messages

2. **On Success**:
   - Show informative modal:
   ```
   ✉️ Email Change Confirmation

   We've sent confirmation links to:
   • Your current email: p***@gmail.com
   • Your new email: new***@gmail.com

   Please check BOTH inboxes and click the confirmation links.
   Your email will be updated once both are confirmed.

   Why both? This security measure prevents unauthorized email changes.

   [Got it]
   ```

3. **On Rate Limit Error**:
   - Don't show error at all (emails already sent)
   - Show same success modal
   - OR: Show timer: "Please wait 60 seconds before trying again"

4. **Add Help Text**:
   - Below email input: "You'll need to confirm via both your current and new email"
   - Icon tooltip explaining the 2-step process

### Implementation (Session 21N)

**Files to modify**:
- `js/app.js` - Update email change handler (line ~1218)
- `index.html` - Add confirmation modal HTML
- `css/confirmation-modal.css` - Style the modal

**Estimated time**: 20 minutes

---

## Bug #4: Logged-Out Save Error (Invalid Profile)

**Status**: ❌ NOT WORKING
**Priority**: P2 - Medium (UX improvement, not critical)
**Session**: 21N (not blocking)

### Symptoms
- User logs out
- User tries to save public profile settings
- Expected: "Public profiles require a free account" + sign-in modal
- Actual: "Invalid profile" error

### Test Steps to Reproduce
1. Log in to protocolmemory.com
2. Go to Settings > Public Profile
3. Log out (or open incognito window)
4. Click "Save Public Profile"
5. Error: "Invalid profile" instead of upsell CTA

### Root Cause Analysis

#### Where the Check Should Happen

**File**: `js/public-profile-ui.js`
**Function**: `savePublicProfile()` (line ~240)
**Line**: 274 - `togglePublic()` call

**Current code**:
```javascript
const toggleResult = await this.publicProfilesManager.togglePublic(profileId, isPublic);
if (!toggleResult.success) {
    // Handle auth requirement specially
    if (toggleResult.error === 'REQUIRES_AUTH') {
        this.app.updateStatus('❌ ' + toggleResult.message);
        // Show sign-in modal
        setTimeout(() => {
            if (this.app.showSignInModal) {
                this.app.showSignInModal();
            }
        }, 1500);
        return;
    }
    throw new Error(toggleResult.error);
}
```

**This code is correct!** So why isn't it working?

#### Hypothesis 1: Check Happens Before togglePublic()

**File**: `js/public-profile-ui.js`
**Lines**: 258-267

```javascript
// DEFENSIVE: Validate profile ID before database operations
if (!profileId || profileId === 'demo-profile') {
    throw new Error('Invalid profile. Please refresh the page and try again.');
}

// Additional validation: Must be a UUID
const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
if (!uuidRegex.test(profileId)) {
    console.error('❌ Invalid profile ID:', profileId);
    throw new Error('Invalid profile ID format. Please refresh the page.');
}
```

**FOUND IT!** 🎯

When logged out:
1. `this.currentProfile.id` is probably `'demo-profile'`
2. Line 259 throws "Invalid profile" error
3. Code never reaches the `REQUIRES_AUTH` check at line 277

**The problem**: Defensive validation happens BEFORE authentication check!

### Fix (Session 21N)

**Move the auth check BEFORE validation**:

```javascript
async savePublicProfile() {
    // Show loading state
    const btnText = this.saveBtn?.querySelector('.btn-text');
    const btnLoading = this.saveBtn?.querySelector('.btn-loading');
    if (btnText) btnText.style.display = 'none';
    if (btnLoading) btnLoading.style.display = 'inline';
    this.saveBtn.disabled = true;

    try {
        const profileId = this.currentProfile.id;
        const isPublic = this.publicToggle?.checked || false;

        // CHECK AUTHENTICATION FIRST (before validation)
        if (!this.app.authManager?.isAuthenticated()) {
            this.app.updateStatus('❌ Public profiles require a free account. Sign in to share your profile publicly.');
            setTimeout(() => {
                if (this.app.showSignInModal) {
                    this.app.showSignInModal();
                }
            }, 1500);
            return;
        }

        // THEN validate profile ID
        if (!profileId || profileId === 'demo-profile') {
            throw new Error('Invalid profile. Please refresh the page and try again.');
        }

        // Rest of function...
```

**Estimated time**: 10 minutes

---

## Session Triage

### Session 21M (MUST FIX - blocking Session 22)
**Duration**: 60-90 minutes

**Must fix**:
- ❌ Bug #1: Account Deletion Edge Function (P0)
- ⚠️ Bug #2: Public Profile Viewer (P1) - IF actually broken

**Success criteria**:
- Account deletion works (Edge Function responds < 2s)
- Public profiles viewable (or confirmed user just hasn't created one yet)

### Session 21N (SHOULD FIX - not blocking)
**Duration**: 30 minutes

**Should fix**:
- ✅ Bug #3: Email Change UX (P2) - Add confirmation modal
- ❌ Bug #4: Logged-Out Save Error (P2) - Move auth check before validation

**Success criteria**:
- Email change shows helpful modal
- Logged-out users see sign-in prompt (not "invalid profile")

### Can Defer
None - these are all real bugs that should be fixed.

---

## Testing Checklist (Post-Fixes)

### After Session 21M
- [ ] Account deletion works end-to-end
- [ ] Test account fully deleted from database
- [ ] Public profile viewer loads without errors
- [ ] Public profile displays correct data
- [ ] No console errors on public profile page

### After Session 21N
- [ ] Email change shows confirmation modal
- [ ] Modal explains 2-email workflow clearly
- [ ] Logged-out users see sign-in prompt when saving public profile
- [ ] No "invalid profile" errors

---

## Decision: Bug #2 Investigation Needed

**Before starting Session 21M**, we need to determine if Bug #2 is:

**A) User error**: No public profile created yet
- Fix: Just create a public profile
- Time: 2 minutes
- No code changes needed

**B) Real bug**: RPC function broken
- Fix: Debug RPC function, update schema, or fix viewer code
- Time: 15-30 minutes
- Code changes required

**Action**: Run these SQL queries in Supabase SQL Editor:

```sql
-- 1. Check if user has any profiles
SELECT id, name, is_public, public_username
FROM profiles
WHERE user_id = 'cfa51e0a-983f-4b5f-adbf-156ff4159bf8';

-- 2. Check if RPC function exists
SELECT routine_name
FROM information_schema.routines
WHERE routine_name = 'get_public_profile_by_username';

-- 3. If RPC exists, test it directly
SELECT * FROM get_public_profile_by_username('phill');
```

**Then report back with results** so we can determine if this is Bug #2 or expected behavior.

---

**Next**: Investigate Bug #2, then execute Session 21M
