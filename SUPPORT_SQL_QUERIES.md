# Support SQL Queries

Database queries for customer support and troubleshooting.

## User Lookup

### Find user by email

```sql
SELECT
  id,
  email,
  created_at,
  email_confirmed_at,
  last_sign_in_at,
  raw_user_meta_data
FROM auth.users
WHERE email ILIKE '%search@example.com%'
ORDER BY created_at DESC;
```

### Find user by ID

```sql
SELECT
  id,
  email,
  created_at,
  email_confirmed_at,
  last_sign_in_at,
  raw_user_meta_data
FROM auth.users
WHERE id = 'user-uuid-here';
```

## Profile Lookup

### Get all profiles for a user

```sql
SELECT
  p.id,
  p.user_id,
  p.name,
  p.profile_type,
  p.is_public,
  p.public_username,
  p.created_at,
  p.updated_at
FROM profiles p
JOIN auth.users u ON u.id = p.user_id
WHERE u.email ILIKE '%search@example.com%'
ORDER BY p.created_at DESC;
```

### Get public profiles by username

```sql
SELECT
  p.id,
  p.user_id,
  p.name,
  p.profile_type,
  p.public_username,
  p.custom_bio,
  p.is_public,
  u.email
FROM profiles p
JOIN auth.users u ON u.id = p.user_id
WHERE p.public_username ILIKE '%username%'
  AND p.is_public = true
ORDER BY p.created_at DESC;
```

## Usage Statistics

### User profile count

```sql
SELECT
  u.email,
  COUNT(p.id) as profile_count,
  u.created_at as user_created_at
FROM auth.users u
LEFT JOIN profiles p ON p.user_id = u.id
WHERE u.email ILIKE '%search@example.com%'
GROUP BY u.id, u.email, u.created_at;
```

### Profile content stats

```sql
SELECT
  u.email,
  p.name as profile_name,
  COUNT(DISTINCT ci.id) as context_count,
  COUNT(DISTINCT cs.id) as seed_count
FROM auth.users u
JOIN profiles p ON p.user_id = u.id
LEFT JOIN context_items ci ON ci.profile_id = p.id
LEFT JOIN conversation_seeds cs ON cs.profile_id = p.id
WHERE u.email ILIKE '%search@example.com%'
GROUP BY u.id, u.email, p.id, p.name
ORDER BY u.created_at DESC;
```

## Recent Activity

### Recent user signups

```sql
SELECT
  id,
  email,
  created_at,
  email_confirmed_at,
  last_sign_in_at
FROM auth.users
ORDER BY created_at DESC
LIMIT 20;
```

### Recent profile creations

```sql
SELECT
  p.id,
  p.name,
  p.profile_type,
  p.is_public,
  p.public_username,
  p.created_at,
  u.email
FROM profiles p
JOIN auth.users u ON u.id = p.user_id
ORDER BY p.created_at DESC
LIMIT 20;
```

### Recent public profile views

```sql
-- Note: This requires adding a public_profile_views table
-- For now, check Edge Function logs in Supabase Dashboard
```

## Troubleshooting

### Users with email issues

```sql
SELECT
  id,
  email,
  created_at,
  email_confirmed_at,
  confirmation_sent_at,
  CASE
    WHEN email_confirmed_at IS NULL THEN 'Unconfirmed'
    ELSE 'Confirmed'
  END as status
FROM auth.users
WHERE email_confirmed_at IS NULL
ORDER BY created_at DESC
LIMIT 50;
```

### Users with multiple profiles

```sql
SELECT
  u.email,
  COUNT(p.id) as profile_count,
  STRING_AGG(p.name, ', ') as profile_names
FROM auth.users u
LEFT JOIN profiles p ON p.user_id = u.id
GROUP BY u.id, u.email
HAVING COUNT(p.id) > 1
ORDER BY profile_count DESC;
```

### Orphaned profiles (user deleted but profiles remain)

```sql
SELECT
  p.id,
  p.user_id,
  p.name,
  p.created_at
FROM profiles p
LEFT JOIN auth.users u ON u.id = p.user_id
WHERE u.id IS NULL;
```

## Data Integrity Checks

### Verify public usernames are unique

```sql
SELECT
  public_username,
  COUNT(*) as count
FROM profiles
WHERE public_username IS NOT NULL
GROUP BY public_username
HAVING COUNT(*) > 1;
```

### Check for invalid public profiles

```sql
-- Public profiles must have username and custom_bio
SELECT
  id,
  name,
  is_public,
  public_username,
  custom_bio
FROM profiles
WHERE is_public = true
  AND (public_username IS NULL OR custom_bio IS NULL);
```

## Admin Actions

### Reset user email confirmation

```sql
-- First, send a new confirmation email from Supabase Dashboard
-- Then update the confirmation_sent_at timestamp
UPDATE auth.users
SET confirmation_sent_at = NOW()
WHERE email = 'user@example.com';
```

### Make profile private (emergency)

```sql
UPDATE profiles
SET
  is_public = false,
  public_username = NULL
WHERE id = 'profile-uuid-here';
```

### Delete all data for a user (manual cleanup)

```sql
-- 1. Delete contexts
DELETE FROM context_items
WHERE profile_id IN (
  SELECT id FROM profiles WHERE user_id = 'user-uuid-here'
);

-- 2. Delete seeds
DELETE FROM conversation_seeds
WHERE profile_id IN (
  SELECT id FROM profiles WHERE user_id = 'user-uuid-here'
);

-- 3. Delete profiles
DELETE FROM profiles WHERE user_id = 'user-uuid-here';

-- 4. Delete auth user (use Supabase Dashboard or admin.deleteUser())
-- Go to: Authentication > Users > [Find User] > Delete User
```

## Safety Notes

⚠️ **IMPORTANT**:
- Always test queries on a development database first
- Never run UPDATE or DELETE queries without WHERE clauses
- Always backup data before running destructive queries
- Use transactions for multi-step operations
- Verify results with SELECT before committing changes

## Access

Run these queries from:
1. Supabase Dashboard > SQL Editor
2. Local development: `psql` with connection string
3. Admin tools with proper authentication

---

Last updated: Session 21L
