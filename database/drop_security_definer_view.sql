-- ============================================================================
-- Session 19n: Security Fix - Drop SECURITY DEFINER View
-- ============================================================================
--
-- Issue: Supabase security advisory flagged profile_contexts_expanded view
-- Risk: View uses SECURITY DEFINER, enforcing creator's permissions instead
--       of querying user's RLS policies (bypasses Row Level Security)
--
-- Solution: Drop the view entirely
-- Rationale:
--   - View is a convenience wrapper, not essential
--   - Application code uses get_profile_contexts() function instead
--   - Function properly uses SECURITY INVOKER (respects RLS)
--   - Simpler to remove than fix and maintain
--
-- ============================================================================

-- Drop the insecure view
DROP VIEW IF EXISTS profile_contexts_expanded;

-- Note: Application uses get_profile_contexts() function which properly
-- respects RLS policies via SECURITY INVOKER. No code changes needed.
