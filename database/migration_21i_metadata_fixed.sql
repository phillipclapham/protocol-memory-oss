-- Protocol Memory - Session 21i Database Migration (FIXED)
-- Date: October 7, 2025
-- Description: Update get_public_profile_by_username RPC to include member_since and profile_type
-- Fix: DROP function first to avoid return type conflict

-- Drop the existing function
DROP FUNCTION IF EXISTS get_public_profile_by_username(VARCHAR);

-- Recreate with new return columns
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

-- Success message
DO $$
BEGIN
  RAISE NOTICE 'Migration 21i complete: RPC function updated with member_since and profile_type';
END $$;
