-- Protocol Memory - Public Content Selection Columns
-- Session 22a: Database & API Foundation
-- Date: October 9, 2025
--
-- ⚠️ DEPRECATED: Session 22D.5 (October 13, 2025)
-- These columns are no longer used. Profile-level public control only.
-- See: database/deprecate_selective_inclusion.sql for details.
--
-- Purpose: Allow users to select which seeds and contexts appear on their public profile
-- Strategic: Transform public profiles from status widget → content repository

-- ============================================================================
-- Add public content selection columns
-- ============================================================================

-- Add public_seeds column: Array of conversation_seed UUIDs to show publicly
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS public_seeds UUID[] DEFAULT '{}';

-- Add public_contexts column: Array of context UUIDs to show publicly
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS public_contexts UUID[] DEFAULT '{}';

-- Add comments for documentation
COMMENT ON COLUMN profiles.public_seeds IS 'Array of conversation_seed IDs to include in public profile (user-selected)';
COMMENT ON COLUMN profiles.public_contexts IS 'Array of context IDs to include in public profile (user-selected)';

-- ============================================================================
-- Add indexes for performance
-- ============================================================================

-- Index for public_seeds array lookups (used when fetching public profile content)
-- GIN index allows efficient containment queries on array columns
CREATE INDEX IF NOT EXISTS idx_profiles_public_seeds
ON profiles USING GIN (public_seeds);

-- Index for public_contexts array lookups
CREATE INDEX IF NOT EXISTS idx_profiles_public_contexts
ON profiles USING GIN (public_contexts);

-- ============================================================================
-- COMPLETE: Profiles table ready for public content selection
-- ============================================================================

-- Next step: Create get_public_profile_with_content() function
-- to fetch profile data with selected seeds and contexts

-- Privacy Model:
-- - Empty arrays by default (no seeds/contexts shared)
-- - User explicitly selects items via checkboxes in UI (Session 22b)
-- - Only items in these arrays will be returned by public API
-- - Private data (Thinking Style, Settings) never exposed
