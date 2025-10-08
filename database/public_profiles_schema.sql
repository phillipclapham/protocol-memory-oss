-- Protocol Memory - Public Profiles Schema
-- Session 21a: Database & Backend Core
-- Date: October 6, 2025
--
-- Purpose: Enable public profile sharing with field-level privacy controls
-- Strategic: Creates dogfooding proof for launch (Phill's site integration)

-- ============================================================================
-- STEP 1: Add public profile columns to profiles table
-- ============================================================================

-- Add public profile fields
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_public BOOLEAN DEFAULT false;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS public_fields JSONB DEFAULT '{}';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS public_username VARCHAR(50);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS custom_bio TEXT;

-- ============================================================================
-- STEP 2: Add constraints
-- ============================================================================

-- Ensure public usernames are unique across all users
CREATE UNIQUE INDEX IF NOT EXISTS idx_public_username_unique
ON profiles (public_username)
WHERE public_username IS NOT NULL;

-- Enforce one public profile per user (database-level constraint)
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_public_profile_per_user
ON profiles (user_id)
WHERE is_public = true;

-- ============================================================================
-- STEP 3: Create public_profiles view for API
-- ============================================================================

-- Drop existing view if it exists
DROP VIEW IF EXISTS public_profiles;

-- Create view that exposes only public profiles with safe fields
CREATE VIEW public_profiles AS
SELECT
  p.id,
  p.user_id,
  p.public_username,
  p.name as profile_name,
  p.public_fields,
  p.custom_bio,
  p.updated_at,
  p.created_at
FROM profiles p
WHERE p.is_public = true
  AND p.public_username IS NOT NULL;

-- ============================================================================
-- STEP 4: Add RLS policies for public read access
-- ============================================================================

-- Drop policy if it exists (PostgreSQL doesn't support IF NOT EXISTS for policies)
DROP POLICY IF EXISTS "Public profiles are viewable by anyone" ON profiles;

-- Policy: Anyone can read public profiles (no auth required)
CREATE POLICY "Public profiles are viewable by anyone"
  ON profiles FOR SELECT
  USING (is_public = true);

-- Note: Existing "Users can CRUD own profiles" policy handles updates
-- Only profile owner can modify public settings (enforced by existing policy)

-- ============================================================================
-- STEP 5: Create helper function for public profile validation
-- ============================================================================

-- Function to check if username is available
-- Updated in Session 21e to support excluding current profile (for edit scenarios)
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

-- Function to get public profile by username (safe)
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
    COALESCE(p.public_fields, '{}'::jsonb) as public_fields,  -- Handle empty gracefully
    p.custom_bio,
    p.updated_at as last_updated,
    p.created_at as member_since,
    p.type as profile_type
  FROM profiles p
  WHERE LOWER(p.public_username) = LOWER(username)  -- Case-insensitive search
    AND p.is_public = true
    AND p.public_username IS NOT NULL
  LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- STEP 6: Grant permissions
-- ============================================================================

-- Grant read access to public_profiles view (anonymous + authenticated)
GRANT SELECT ON public_profiles TO anon;
GRANT SELECT ON public_profiles TO authenticated;

-- Grant execute on helper functions
GRANT EXECUTE ON FUNCTION is_username_available(VARCHAR) TO authenticated;
GRANT EXECUTE ON FUNCTION get_public_profile_by_username(VARCHAR) TO anon;
GRANT EXECUTE ON FUNCTION get_public_profile_by_username(VARCHAR) TO authenticated;

-- ============================================================================
-- STEP 7: Add indexes for performance
-- ============================================================================

-- Index for public profile lookups (used by API)
CREATE INDEX IF NOT EXISTS idx_profiles_public_username
ON profiles(public_username)
WHERE is_public = true AND public_username IS NOT NULL;

-- Index for public profile queries
CREATE INDEX IF NOT EXISTS idx_profiles_is_public
ON profiles(is_public)
WHERE is_public = true;

-- ============================================================================
-- COMPLETE: Public Profiles Database Layer Ready!
-- ============================================================================

-- Next steps:
-- 1. Create js/public-profiles-manager.js (backend class)
-- 2. Integrate with app.js and profile-manager.js
-- 3. Test basic operations (Session 21a)
-- 4. Build UI and API endpoint (Session 21b)

-- Privacy Model:
-- - Binary public/private toggle per profile
-- - Only ONE profile can be public per user (DB-enforced)
-- - Field-level controls via public_fields JSONB
-- - Username must be unique across all users
-- - Only profile owner can modify settings (existing RLS)
-- - Public profiles readable by anyone (new policy)

-- Public Fields Structure (JSONB):
-- {
--   "current_state": {
--     "focus": "Session 21a - Database & Backend Core",
--     "energy": { "physical": "m", "mental": "l", "social": "l", "display": "M/L/L ↓→↓" },
--     "location": "home",
--     "availability": "After Oct 4"
--   },
--   "about": {
--     "tagline": "building the missing layer between humans and ai",
--     "current_work": "[!Protocol_Memory] - launching soon",
--     "role": "Senior Solutions Architect at Pressable"
--   },
--   "recent_activity": {
--     "last_updated": "2025-10-06T...",
--     "active_projects": ["Protocol Memory - Session 21a Complete"]
--   }
-- }
