# Support SQL Queries

**Purpose**: Common database queries for troubleshooting and user support
**Updated**: October 9, 2025 (Session 21O)

---

## User Account Queries

### Find User by Email

```sql
-- Find user in auth.users
SELECT id, email, created_at, last_sign_in_at
FROM auth.users
WHERE email = 'user@example.com';

-- Find user's profiles
SELECT p.id, p.profile_name, p.is_public, p.public_username
FROM profiles p
JOIN auth.users u ON p.user_id = u.id
WHERE u.email = 'user@example.com';
```

### Check User Profile Count

```sql
SELECT
  u.email,
  COUNT(p.id) as profile_count
FROM auth.users u
LEFT JOIN profiles p ON p.user_id = u.id
WHERE u.email = 'user@example.com'
GROUP BY u.email;
```

### List All Public Profiles

```sql
SELECT
  p.public_username,
  p.profile_name,
  u.email,
  p.created_at as member_since
FROM profiles p
JOIN auth.users u ON p.user_id = u.id
WHERE p.is_public = true
ORDER BY p.created_at DESC;
```

---

## Public Profile Queries

### Check if Username is Taken

```sql
SELECT public_username, profile_name, is_public
FROM profiles
WHERE public_username = 'desired-username';
```

### Find Public Profile by Username

```sql
SELECT * FROM get_public_profile_by_username('username');
```

### List User's Public Profiles

```sql
SELECT
  p.public_username,
  p.profile_name,
  p.is_public
FROM profiles p
JOIN auth.users u ON p.user_id = u.id
WHERE u.email = 'user@example.com'
  AND p.is_public = true;
```

---

## Troubleshooting Queries

### Check RLS Policies

```sql
-- List all policies on profiles table
SELECT
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE tablename = 'profiles';
```

### Verify Profile Visibility

```sql
-- Check why a profile might not be visible
SELECT
  id,
  user_id,
  public_username,
  is_public,
  CASE
    WHEN is_public = false THEN 'Profile is private'
    WHEN public_username IS NULL THEN 'No username set'
    ELSE 'Should be visible'
  END as visibility_status
FROM profiles
WHERE id = 'profile-uuid-here';
```

### Check Profile Metadata

```sql
-- Verify metadata fields are present
SELECT
  id,
  public_username,
  created_at as member_since,
  profile_type,
  CASE
    WHEN created_at IS NULL THEN '❌ Missing member_since'
    WHEN profile_type IS NULL THEN '❌ Missing profile_type'
    ELSE '✅ Metadata complete'
  END as status
FROM profiles
WHERE is_public = true;
```

---

## Data Integrity Queries

### Find Orphaned Profiles

```sql
-- Profiles without users (shouldn't exist due to CASCADE)
SELECT p.*
FROM profiles p
LEFT JOIN auth.users u ON p.user_id = u.id
WHERE u.id IS NULL;
```

### Check Duplicate Usernames

```sql
-- Should return empty (username is unique)
SELECT
  public_username,
  COUNT(*) as count
FROM profiles
WHERE public_username IS NOT NULL
GROUP BY public_username
HAVING COUNT(*) > 1;
```

### Verify Account Deletion Cascade

```sql
-- Check if user's profiles were deleted
SELECT
  u.id as user_id,
  u.email,
  COUNT(p.id) as remaining_profiles
FROM auth.users u
LEFT JOIN profiles p ON p.user_id = u.id
WHERE u.deleted_at IS NOT NULL
GROUP BY u.id, u.email;
```

---

## Analytics Queries

### User Statistics

```sql
-- Total users and profiles
SELECT
  COUNT(DISTINCT u.id) as total_users,
  COUNT(p.id) as total_profiles,
  COUNT(CASE WHEN p.is_public THEN 1 END) as public_profiles
FROM auth.users u
LEFT JOIN profiles p ON p.user_id = u.id;
```

### Profile Type Distribution

```sql
SELECT
  profile_type,
  COUNT(*) as count,
  ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER (), 2) as percentage
FROM profiles
GROUP BY profile_type
ORDER BY count DESC;
```

### Growth Over Time

```sql
-- New users per day (last 30 days)
SELECT
  DATE(created_at) as date,
  COUNT(*) as new_users
FROM auth.users
WHERE created_at >= NOW() - INTERVAL '30 days'
GROUP BY DATE(created_at)
ORDER BY date DESC;
```

### Public Profile Adoption

```sql
-- Percentage of users with public profiles
SELECT
  COUNT(DISTINCT CASE WHEN p.is_public THEN u.id END) as users_with_public,
  COUNT(DISTINCT u.id) as total_users,
  ROUND(
    COUNT(DISTINCT CASE WHEN p.is_public THEN u.id END) * 100.0 /
    COUNT(DISTINCT u.id),
    2
  ) as adoption_percentage
FROM auth.users u
LEFT JOIN profiles p ON p.user_id = u.id;
```

---

## Maintenance Queries

### Clean Up Null Usernames

```sql
-- Find profiles with is_public=true but no username
SELECT
  id,
  profile_name,
  is_public,
  public_username
FROM profiles
WHERE is_public = true
  AND public_username IS NULL;

-- Fix: Set is_public to false (they can't be public without username)
UPDATE profiles
SET is_public = false
WHERE is_public = true
  AND public_username IS NULL;
```

### Reset Failed Migrations

```sql
-- Check migration status
SELECT * FROM schema_migrations
ORDER BY version DESC;

-- Rollback specific migration (if needed)
DELETE FROM schema_migrations
WHERE version = 'migration_version_here';
```

---

## Performance Queries

### Check Index Usage

```sql
-- Verify indexes on profiles table
SELECT
  indexname,
  indexdef
FROM pg_indexes
WHERE tablename = 'profiles'
ORDER BY indexname;
```

### Slow Query Analysis

```sql
-- Find slow queries (requires pg_stat_statements extension)
SELECT
  query,
  calls,
  mean_exec_time,
  max_exec_time
FROM pg_stat_statements
WHERE query LIKE '%profiles%'
ORDER BY mean_exec_time DESC
LIMIT 10;
```

---

## Emergency Operations

### Manually Delete Account (Support)

```sql
-- DANGEROUS: Only use when Edge Function fails
-- This bypasses normal deletion flow

BEGIN;

-- Get user ID
SELECT id FROM auth.users WHERE email = 'user@example.com';

-- Delete profiles (cascade should handle this)
DELETE FROM profiles WHERE user_id = 'user-uuid';

-- Delete user
DELETE FROM auth.users WHERE id = 'user-uuid';

COMMIT; -- or ROLLBACK if something looks wrong
```

### Force Username Change (Support)

```sql
-- When user needs username changed but it's taken
UPDATE profiles
SET public_username = 'new-username'
WHERE id = 'profile-uuid'
  AND is_public = true;
```

### Disable Public Profile (Moderation)

```sql
-- Hide profile from public view
UPDATE profiles
SET is_public = false
WHERE public_username = 'username-to-hide';
```

---

## Testing Queries

### Create Test User

```sql
-- Note: Use Supabase auth.admin.createUser() instead
-- Direct SQL insert doesn't work with auth.users
```

Use Supabase Dashboard → Authentication → Add user manually for testing.

### Verify Test Profile

```sql
SELECT
  p.*,
  u.email
FROM profiles p
JOIN auth.users u ON p.user_id = u.id
WHERE u.email LIKE 'test%@%';
```

---

## Common Patterns

### Safe Update Pattern

```sql
BEGIN;

-- Preview changes
SELECT * FROM profiles WHERE id = 'uuid' FOR UPDATE;

-- Make update
UPDATE profiles SET ... WHERE id = 'uuid';

-- Verify
SELECT * FROM profiles WHERE id = 'uuid';

COMMIT; -- or ROLLBACK
```

### Bulk Update Pattern

```sql
-- Update with verification
WITH updated AS (
  UPDATE profiles
  SET is_public = false
  WHERE some_condition
  RETURNING *
)
SELECT COUNT(*) as updated_count FROM updated;
```

### 📊 When You're Ready to Launch

```sql
--
SQL query to get all opted-in users:
SELECT
  email,
  raw_user_meta_data->>'subscribed_at' as subscribed_at
FROM auth.users
WHERE raw_user_meta_data->>'notify_on_launch' = 'true'
ORDER BY created_at DESC;

```

Draft launch email:
Subject: Protocol Memory is Live!

You reserved your spot for Protocol Memory, and it's finally here...

---

## Important Notes

**Security:**

- Never share query results containing emails publicly
- Always use transactions for manual data changes
- Verify RLS policies are working before trusting public queries

**Performance:**

- Add indexes for frequently queried columns
- Use EXPLAIN ANALYZE to check query performance
- Avoid SELECT * in production queries

**Data Integrity:**

- Always use CASCADE for foreign keys
- Verify constraints before bulk updates
- Test migrations in staging first

---

## Quick Reference

**Find user:** `SELECT * FROM auth.users WHERE email = '...'`

**Check public profile:** `SELECT * FROM get_public_profile_by_username('...')`

**Count profiles:** `SELECT COUNT(*) FROM profiles WHERE user_id = '...'`

**Verify RLS:** `SELECT * FROM pg_policies WHERE tablename = 'profiles'`

**Check username:** `SELECT * FROM profiles WHERE public_username = '...'`

---

**Status**: Production-ready support toolkit.
