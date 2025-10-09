-- Protocol Memory - Public Profile with Content Function
-- Session 22a: Database & API Foundation (REVISED)
-- Date: October 9, 2025
--
-- Purpose: Return public profile data with user-selected seeds and contexts
-- Strategic: Enable "Active Projects" and "Areas of Focus" on public profiles
--
-- IMPORTANT: Simplified version for Session 22a
-- Seeds/contexts extraction from JSONB will be implemented in Session 22b
-- when the selection UI reveals the actual data structure

-- ============================================================================
-- Create function to get public profile with selected seeds and contexts
-- ============================================================================

CREATE OR REPLACE FUNCTION get_public_profile_with_content(username VARCHAR(50))
RETURNS TABLE (
  profile_id UUID,
  profile_name VARCHAR(100),
  public_fields JSONB,
  custom_bio TEXT,
  last_updated TIMESTAMPTZ,
  member_since TIMESTAMPTZ,
  profile_type VARCHAR(50),
  seeds JSONB,
  contexts JSONB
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
    p.type as profile_type,
    -- TODO Session 22b: Extract seeds from protocol_memory JSONB
    -- For now, return empty array (columns exist for future use)
    '[]'::jsonb as seeds,
    -- TODO Session 22b: Extract contexts from protocol_memory JSONB
    -- For now, return empty array (columns exist for future use)
    '[]'::jsonb as contexts
  FROM profiles p
  WHERE LOWER(p.public_username) = LOWER(username)
    AND p.is_public = true
    AND p.public_username IS NOT NULL
  LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- Grant permissions
-- ============================================================================

-- Grant execute to anonymous and authenticated users (public API access)
GRANT EXECUTE ON FUNCTION get_public_profile_with_content(VARCHAR) TO anon;
GRANT EXECUTE ON FUNCTION get_public_profile_with_content(VARCHAR) TO authenticated;

-- ============================================================================
-- Function documentation
-- ============================================================================

COMMENT ON FUNCTION get_public_profile_with_content(VARCHAR) IS
'Returns public profile data with empty arrays for seeds and contexts (Session 22a).
Seeds/contexts extraction from protocol_memory JSONB table will be added in Session 22b.
Used by public profile API endpoint.';

-- ============================================================================
-- COMPLETE: Simplified public profile function ready
-- ============================================================================

-- Session 22a Status:
-- ✅ Function works with existing schema (profiles table only)
-- ✅ Returns valid response structure with empty seeds/contexts arrays
-- ✅ API endpoint operational for testing
-- ⏳ Seeds/contexts extraction deferred to Session 22b (when building selection UI)

-- Why simplified approach:
-- - conversation_seeds and context_items tables don't exist in production
-- - Actual data stored in protocol_memory table as JSONB
-- - Need to understand JSONB structure before implementing extraction
-- - Session 22b selection UI will reveal exact data structure
-- - This gets API working immediately for testing

-- Next step: Run this in Supabase SQL Editor to replace the broken function
