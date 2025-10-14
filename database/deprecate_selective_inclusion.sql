-- Protocol Memory - Selective Inclusion Feature Deprecation
-- Session 22D.5: Remove Selective Inclusion Feature (YAGNI)
-- Date: October 13, 2025
--
-- Decision: Simplified to profile-level public control only
-- All seeds/contexts in public profile are public (not selective inclusion per item)

-- ============================================================================
-- DEPRECATED COLUMNS (do not use)
-- ============================================================================

-- These columns were added in Session 22a but are no longer used:
-- - profiles.public_seeds (UUID[] array)
-- - profiles.public_contexts (UUID[] array)

-- These columns are deprecated and should NOT be used by the application.
-- They remain in the database schema for historical reference but are not
-- read or written by the application code.

-- ============================================================================
-- Reasoning for Deprecation (YAGNI Analysis)
-- ============================================================================

-- 1. Product Philosophy Alignment:
--    - Protocol Memory's core value: Multiple specialized profiles
--    - Users creating dedicated public profiles REINFORCES this value
--    - Checkbox approach fights against product design

-- 2. Simpler Mental Model:
--    - Profile = public boundary (clear, simple)
--    - Not "profile with selective content" (confusing)
--    - Dedicated public profile is safer and more organized

-- 3. Better UX & Security:
--    - Selective inclusion risk: Forget to uncheck → leaked private data
--    - Dedicated profile: Only what you add is public (clear boundary)
--    - Most users will create dedicated profiles anyway (safer workflow)

-- 4. Pro Users Have Unlimited Profiles:
--    - Users can create as many profiles as needed
--    - "Work", "Personal", "Public" profiles - natural workflow
--    - Feature supports this use case natively

-- ============================================================================
-- Current Implementation (Session 22D.5)
-- ============================================================================

-- Application Behavior:
-- - Profile-level is_public flag controls entire profile visibility
-- - When is_public = true, ALL seeds and contexts are public
-- - No filtering based on public_seeds or public_contexts arrays
-- - Public profile API returns all seeds/contexts for public profiles

-- User Workflow:
-- 1. Create dedicated public profile (e.g., "Public")
-- 2. Add only the seeds/contexts you want public to this profile
-- 3. Toggle profile public via is_public flag
-- 4. Result: Clean separation, no accidental data leaks

-- ============================================================================
-- Future Cleanup (Optional)
-- ============================================================================

-- If desired in a future cleanup session, these columns can be safely dropped:
--
-- ALTER TABLE profiles DROP COLUMN IF EXISTS public_seeds;
-- ALTER TABLE profiles DROP COLUMN IF EXISTS public_contexts;
-- DROP INDEX IF EXISTS idx_profiles_public_seeds;
-- DROP INDEX IF EXISTS idx_profiles_public_contexts;
--
-- However, this is not urgent - leaving them as-is causes no harm.
-- The indexes are small and the columns will remain NULL/empty.

-- ============================================================================
-- COMPLETE: Selective inclusion feature deprecated
-- ============================================================================

-- See: project_memory/SESSION_22D5_SIMPLIFICATION.md for complete analysis
-- See: project_memory/decisions.md for YAGNI decision entry
