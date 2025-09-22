# Session 11j Testing Plan

## Test Scenarios

### 1. Login Flow Test ✅
- [ ] Open app in demo mode
- [ ] Click "Sign In"
- [ ] Complete authentication
- [ ] **Verify**: Profile dropdown appears immediately after login
- [ ] **Verify**: Profile button shows current profile name

### 2. Profile Switching Test
- [ ] Click profile dropdown button
- [ ] Create a new profile (e.g., "Work")
- [ ] Switch to the new profile
- [ ] **Verify**: New profile name shows in button
- [ ] **Verify**: Forms are populated with new profile's data
- [ ] Add some test data to the Work profile
- [ ] Switch back to Personal profile
- [ ] **Verify**: Personal profile data loads correctly

### 3. Logout Flow Test
- [ ] While in an authenticated profile (e.g., Personal or Work)
- [ ] Add some unique test data
- [ ] Click logout
- [ ] **Verify**: Demo data loads on screen (not the authenticated profile data)
- [ ] **Verify**: Check localStorage - `protocolMemory-demo` should contain demo data

### 4. Login Again Test (No Contamination)
- [ ] After logout, sign in again
- [ ] **Verify**: Personal profile loads with its original data
- [ ] **Verify**: No contamination from previous session
- [ ] Switch to Work profile
- [ ] **Verify**: Work profile has its correct data

### 5. New Profile Creation Test
- [ ] Create a completely new profile (e.g., "Creative")
- [ ] **Verify**: Profile starts with clean/default data
- [ ] **Verify**: No data contamination from other profiles

## Expected Results
- Profile dropdown works immediately after login ✅
- Profile switching loads correct data for each profile
- Logout loads demo data (prevents contamination)
- Re-login preserves all profile data correctly
- New profiles start with clean data

## Console Commands for Debugging
```javascript
// Check current profile
localStorage.getItem('protocolMemory-currentProfile')

// Check demo data
JSON.parse(localStorage.getItem('protocolMemory-demo'))

// Check Personal profile data
JSON.parse(localStorage.getItem('protocolMemory-[personal-profile-id]'))

// Check all localStorage keys
Object.keys(localStorage).filter(k => k.startsWith('protocolMemory'))
```