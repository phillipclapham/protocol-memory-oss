-- Protocol Memory - Session 21g Migration
-- Username Management & Public Profile Fixes
-- Date: October 7, 2025
--
-- Purpose: Fix username squatting and public profile 404 issues
-- CRITICAL: Run this in Supabase SQL Editor

-- ============================================================================
-- Fix 1: Update is_username_available() to filter by is_public
-- ============================================================================

CREATE OR REPLACE FUNCTION is_username_available(
  username VARCHAR(50),
  excluding_profile_id UUID DEFAULT NULL
)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE public_username = username
    AND public_username IS NOT NULL
    AND is_public = true  -- CRITICAL: Only check public profiles
    AND (excluding_profile_id IS NULL OR id != excluding_profile_id)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- Fix 2: Update get_public_profile_by_username() for case-insensitive search
-- ============================================================================

CREATE OR REPLACE FUNCTION get_public_profile_by_username(username VARCHAR(50))
RETURNS TABLE (
  profile_id UUID,
  profile_name VARCHAR(50),
  public_fields JSONB,
  custom_bio TEXT,
  last_updated TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    p.id as profile_id,
    p.name as profile_name,
    COALESCE(p.public_fields, '{}'::jsonb) as public_fields,  -- Handle empty gracefully
    p.custom_bio,
    p.updated_at as last_updated
  FROM profiles p
  WHERE LOWER(p.public_username) = LOWER(username)  -- Case-insensitive search
    AND p.is_public = true
    AND p.public_username IS NOT NULL
  LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- DEPLOYMENT INSTRUCTIONS
-- ============================================================================

-- 1. Open Supabase Dashboard → SQL Editor
-- 2. Copy and paste this entire file
-- 3. Click "Run" to execute
-- 4. Verify success (both functions should show "Success. No rows returned")
-- 5. Test with: SELECT is_username_available('testuser');
-- 6. Test with: SELECT * FROM get_public_profile_by_username('phillip');

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================

-- Verify is_username_available() now filters by is_public
-- Should return TRUE even if username exists on private profile
-- SELECT is_username_available('some_username_on_private_profile');

-- Verify get_public_profile_by_username() works case-insensitively
-- SELECT * FROM get_public_profile_by_username('PHILLIP');  -- uppercase
-- SELECT * FROM get_public_profile_by_username('phillip');  -- lowercase
-- Both should return same result if profile exists

-- ============================================================================
-- COMPLETE: Session 21g Database Fixes Ready!
-- ============================================================================
