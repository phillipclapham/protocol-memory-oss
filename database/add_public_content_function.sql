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
  user_id UUID,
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
    p.user_id as user_id,
    p.name as profile_name,
    COALESCE(p.public_fields, '{}'::jsonb) as public_fields,
    p.custom_bio,
    p.updated_at as last_updated,
    p.created_at as member_since,
    p.type as profile_type,
    -- Extract conversation seeds using LATERAL JOIN (Session 22E FIX #2)
    COALESCE(seeds_agg.seeds, '[]'::jsonb) as seeds,
    -- Extract contexts using LATERAL JOIN (Session 22E FIX #2)
    COALESCE(contexts_agg.contexts, '[]'::jsonb) as contexts
  FROM profiles p
  LEFT JOIN protocol_memory pm ON pm.profile_id = p.id
  -- LATERAL JOIN for seeds: allows referencing pm.base_data from outer query
  LEFT JOIN LATERAL (
    SELECT jsonb_agg(value) as seeds
    FROM (
      SELECT value
      FROM jsonb_array_elements(
        COALESCE(pm.base_data->'workspace'->'conversation_seeds', '[]'::jsonb)
      ) AS value
      ORDER BY
        (value->>'priority') DESC NULLS LAST,
        (value->>'created_at') DESC NULLS LAST
      LIMIT 10  -- Show top 10 most relevant seeds
    ) top_seeds
  ) seeds_agg ON true
  -- LATERAL JOIN for contexts: allows referencing p.id from outer query
  LEFT JOIN LATERAL (
    SELECT jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'type', c.type,
        'content', c.content,
        'tags', c.tags,
        'command_syntax', c.command_syntax,
        'command_definition', c.command_definition
      )
    ) as contexts
    FROM profile_contexts pc
    JOIN contexts c ON c.id = pc.context_id
    WHERE pc.profile_id = p.id
      AND pc.is_included = true
  ) contexts_agg ON true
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
-- COMPLETE: Session 22E FIX #3 - Correct column aliasing for jsonb_array_elements
-- ============================================================================

-- Session 22E Fix History:
-- ❌ Attempt 1: Scalar subquery without LATERAL (failed - "column pm does not exist")
-- ❌ Attempt 2: LATERAL with wrong aliasing (failed - "column seed_data does not exist")
-- ✅ Attempt 3: LATERAL with correct column alias (working)

-- PostgreSQL jsonb_array_elements() behavior:
-- - Returns a SET of JSONB values (one column, multiple rows)
-- - WRONG: SELECT * FROM jsonb_array_elements(...) seed_data
--   → aliases the FUNCTION, not the column it returns
-- - RIGHT: SELECT value FROM jsonb_array_elements(...) AS value
--   → names the COLUMN that the function returns
--
-- The fix:
-- - Changed: SELECT * FROM jsonb_array_elements(...) seed_data
-- - To:      SELECT value FROM jsonb_array_elements(...) AS value
-- - Now:     (value->>'priority') correctly references the column

-- Database Schema:
-- - protocol_memory is a SEPARATE TABLE (not a column on profiles)
-- - protocol_memory table has: id, user_id, profile_id, base_data, custom_contexts, metadata
-- - Seeds stored in: base_data->'workspace'->'conversation_seeds'
-- - Contexts: JOIN profile_contexts + contexts tables
-- - Ordering: Seeds by priority DESC, created_at DESC
-- - Filtering: Only included contexts (is_included = true)

-- Verified with production data (username: phill):
-- ✅ Seeds path: base_data->'workspace'->'conversation_seeds' (correct)
-- ✅ Test seed: {"text": "test", "priority": "medium", "status": "active"}
-- ✅ Contexts: 1 context with is_included = true
-- ✅ SQL syntax: Tested with actual production schema

-- PostgreSQL Set-Returning Functions Reference:
-- https://www.postgresql.org/docs/current/functions-srf.html

-- Deploy: Copy this file to Supabase SQL Editor and execute
