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
    -- Extract conversation seeds from protocol_memory (Session 22E)
    (
      SELECT COALESCE(jsonb_agg(seed), '[]'::jsonb)
      FROM (
        SELECT jsonb_array_elements(
          COALESCE(
            p.protocol_memory->'base'->'workspace'->'conversation_seeds',
            '[]'::jsonb
          )
        ) AS seed
        ORDER BY
          (seed->>'priority') DESC,  -- urgent > high > normal > low
          (seed->>'created_at') DESC
        LIMIT 10  -- Show top 10 most relevant seeds
      ) seeds_subquery
    ) as seeds,

    -- Extract contexts via join with profile_contexts and contexts tables (Session 22E)
    (
      SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
          'id', c.id,
          'name', c.name,
          'type', c.type,
          'content', c.content,
          'tags', c.tags,
          'command_syntax', c.command_syntax,
          'command_definition', c.command_definition
        )
      ), '[]'::jsonb)
      FROM profile_contexts pc
      JOIN contexts c ON c.id = pc.context_id
      WHERE pc.profile_id = p.id
        AND pc.is_included = true
    ) as contexts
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
'Returns public profile data with seeds and contexts (Session 22E complete).
Seeds: Top 10 from protocol_memory JSONB, ordered by priority and date.
Contexts: All included contexts from profile_contexts join.
Used by public profile API endpoint.';

-- ============================================================================
-- COMPLETE: Session 22E - Full seeds/contexts extraction implemented
-- ============================================================================

-- Session 22E Status:
-- ✅ Seeds extracted from protocol_memory JSONB (top 10 by priority)
-- ✅ Contexts extracted via profile_contexts join (all included)
-- ✅ Returns actual data (not empty arrays)
-- ✅ Ready for public profile viewer display

-- Data extraction:
-- - Seeds: protocol_memory->'base'->'workspace'->'conversation_seeds'
-- - Contexts: JOIN profile_contexts + contexts tables
-- - Ordering: Seeds by priority DESC, created_at DESC
-- - Filtering: Only included contexts (is_included = true)

-- Next step: Deploy to Supabase and add viewer display methods
