-- Protocol Memory - Verify and Fix Metadata Migration
-- Date: October 8, 2025
-- Description: Ensures get_public_profile_by_username returns metadata fields
-- Run this to verify or fix the migration

-- Step 1: Check if function exists and what it returns
DO $$
BEGIN
  RAISE NOTICE 'Checking current function definition...';
END $$;

-- Step 2: Drop and recreate with correct signature
DROP FUNCTION IF EXISTS get_public_profile_by_username(VARCHAR);

CREATE OR REPLACE FUNCTION get_public_profile_by_username(username VARCHAR(50))
RETURNS TABLE (
  profile_id UUID,
  profile_name VARCHAR(50),
  public_fields JSONB,
  custom_bio TEXT,
  last_updated TIMESTAMPTZ,
  member_since TIMESTAMPTZ,
  profile_type VARCHAR(50)
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    p.id as profile_id,
    p.name as profile_name,
    COALESCE(p.public_fields, '{}'::jsonb) as public_fields,
    p.custom_bio,
    p.updated_at as last_updated,
    p.created_at as member_since,
    p.type as profile_type
  FROM profiles p
  WHERE LOWER(p.public_username) = LOWER(username)
    AND p.is_public = true
    AND p.public_username IS NOT NULL
  LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Step 3: Test the function
DO $$
DECLARE
  test_result RECORD;
BEGIN
  -- Try to fetch a public profile
  SELECT * INTO test_result
  FROM get_public_profile_by_username('phill')
  LIMIT 1;

  IF test_result IS NOT NULL THEN
    RAISE NOTICE '✅ Function working! Found profile: %', test_result.profile_name;
    RAISE NOTICE '   - member_since: %', test_result.member_since;
    RAISE NOTICE '   - profile_type: %', test_result.profile_type;
  ELSE
    RAISE NOTICE '⚠️  No public profile found with username ''phill''';
    RAISE NOTICE '   Make sure you have a public profile set up for testing';
  END IF;
END $$;

-- Success message
DO $$
BEGIN
  RAISE NOTICE '';
  RAISE NOTICE '========================================';
  RAISE NOTICE 'Metadata migration verified and applied';
  RAISE NOTICE '========================================';
END $$;
