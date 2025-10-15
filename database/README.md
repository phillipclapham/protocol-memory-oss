# Database Migrations

**Active migrations for Protocol Memory**

---

## Active Migrations

These migrations are currently in use and should NOT be deleted:

### 1. public_profiles_schema.sql
**Created**: October 7, 2025 (Session 21a)
**Purpose**: Public Profiles feature schema
**Contains**:
- `is_public`, `public_username`, `custom_bio`, `public_fields` columns
- RPC functions: `is_username_available()`, `get_public_profile_by_username()`
- RLS policies for public profile access
- Username uniqueness constraint

**Status**: ✅ Active in production

### 2. drop_security_definer_view.sql
**Created**: October 5, 2025 (Session 19n)
**Purpose**: Security fix - removes `profile_contexts_expanded` SECURITY DEFINER view
**Contains**:
- Drops `profile_contexts_expanded` view (security risk)
- View bypassed RLS policies
- Code uses functions instead (safer)

**Status**: ✅ Active in production

### 2b. drop_public_profiles_view.sql
**Created**: October 14, 2025 (Post-Session 22E security fix)
**Purpose**: Security fix - removes unused `public_profiles` view (Supabase advisory)
**Contains**:
- Drops `public_profiles` view (unused, security risk)
- View was created but never referenced in codebase
- Application uses `get_public_profile_by_username()` and `get_public_profile_with_content()` functions

**Status**: ✅ Active in production

### 3. verify_and_fix_metadata.sql
**Created**: October 8, 2025 (Session 21L)
**Purpose**: Metadata display fix for public profiles
**Contains**:
- Ensures `member_since` and `profile_type` are returned
- Updates `get_public_profile_by_username()` function
- Verification queries

**Status**: ✅ Active in production

### 4. reset_and_verify.sql
**Created**: October 8, 2025 (Session 21M)
**Purpose**: Diagnostic migration for Bug #2 investigation
**Contains**:
- RPC function verification queries
- Metadata field checks
- Test queries for public profiles

**Status**: ⚠️ Diagnostic only (can be archived)

---

## Archived Migrations

Older migrations have been archived in `database/archive/` by phase:

### Phase 3: Profiles
- `profile_migration.sql` - Original profile schema (Sep 2025)
- `profile_schema_fresh.sql` - Fresh profile implementation

### Phase 4: Contexts
- `context_schema.sql` - Contexts system schema
- `context_categories.sql` - Context categories
- `context_checkbox_fix.sql` - Checkbox state fix
- `fix_category_display.sql` - Category display fix

### Phase 5: Seeds
- `seed_categories.sql` - Seed categories implementation

### Obsolete
- `schema.sql` - Original schema (Sep 17, 2025)
- `migration_21g_username_fixes.sql` - Consolidated into public_profiles_schema.sql
- `migration_21i_metadata.sql` - Failed migration (fixed version is verify_and_fix_metadata.sql)
- `migration_21i_metadata_fixed.sql` - Consolidated into verify_and_fix_metadata.sql

---

## Running Migrations

### In Supabase SQL Editor

```sql
-- Run migration
\i database/public_profiles_schema.sql

-- Or copy/paste contents directly
```

### Verification

After running a migration:

1. Check for errors in SQL Editor output
2. Verify tables/columns exist:
   ```sql
   \d profiles
   ```
3. Verify functions exist:
   ```sql
   \df get_public_profile_by_username
   ```
4. Test RLS policies:
   ```sql
   SELECT * FROM profiles WHERE is_public = true LIMIT 5;
   ```

---

## Migration Best Practices

**Before running:**
- ✅ Read migration file completely
- ✅ Understand what it does
- ✅ Check if already applied
- ✅ Backup database (if production)

**During:**
- ✅ Run in transaction if possible
- ✅ Watch for errors
- ✅ Verify output matches expectations

**After:**
- ✅ Test affected features
- ✅ Verify RLS policies work
- ✅ Check application still works
- ✅ Document any issues

---

## Current Schema Summary

### Tables
- `auth.users` (Supabase managed)
- `profiles` (user profiles with RLS)
- `context_items` (user contexts)
- `conversation_seeds` (user seeds/tasks)

### Key Columns (profiles table)
- `id` UUID PRIMARY KEY
- `user_id` UUID REFERENCES auth.users
- `profile_name` TEXT
- `is_public` BOOLEAN
- `public_username` VARCHAR(50) UNIQUE
- `custom_bio` TEXT
- `public_fields` JSONB
- `display_name` TEXT
- `profile_type` TEXT
- `created_at` TIMESTAMP (serves as member_since)

### RPC Functions
- `is_username_available(text) → boolean`
- `get_public_profile_by_username(text) → record`

### RLS Policies
- Public profiles viewable by everyone
- Users can manage their own profiles
- Context/seeds readable by owner only

---

## Archive Structure

```
database/
├── README.md (this file)
├── public_profiles_schema.sql (active)
├── drop_security_definer_view.sql (active)
├── drop_public_profiles_view.sql (active - security fix)
├── verify_and_fix_metadata.sql (active)
├── reset_and_verify.sql (diagnostic)
└── archive/
    ├── phase-3-profiles/
    │   ├── profile_migration.sql
    │   └── profile_schema_fresh.sql
    ├── phase-4-contexts/
    │   ├── context_schema.sql
    │   ├── context_categories.sql
    │   ├── context_checkbox_fix.sql
    │   └── fix_category_display.sql
    ├── phase-5-seeds/
    │   └── seed_categories.sql
    └── obsolete/
        ├── schema.sql
        ├── migration_21g_username_fixes.sql
        ├── migration_21i_metadata.sql
        └── migration_21i_metadata_fixed.sql
```

---

## Important Notes

**Security:**
- Never commit database dumps with real user data
- Service role keys in Edge Functions only
- RLS policies required on all user tables

**Performance:**
- Add indexes for frequently queried columns
- `public_username` is indexed (UNIQUE constraint)
- Use EXPLAIN ANALYZE to check query performance

**Data Integrity:**
- CASCADE foreign keys for automatic cleanup
- Unique constraints on usernames
- NOT NULL constraints on critical fields

---

**Last updated**: Session 22E+ Security Fix (October 14, 2025)
