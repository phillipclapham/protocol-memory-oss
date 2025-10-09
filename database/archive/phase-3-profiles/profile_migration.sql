-- Profile Database Schema Migration
-- Session 10a: Profile Database Architecture
-- This migration enables multiple AI profiles per user

-- ============================================================================
-- STEP 1: Create profiles table
-- ============================================================================

CREATE TABLE profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  name VARCHAR(50) NOT NULL,
  type VARCHAR(20) DEFAULT 'custom', -- personal, work, creative, custom
  avatar_color VARCHAR(7) DEFAULT '#6366f1',
  avatar_icon VARCHAR(20) DEFAULT 'user',
  is_default BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),

  -- Ensure unique profile names per user
  CONSTRAINT profiles_user_name_unique UNIQUE(user_id, name),

  -- Ensure each user has only one default profile
  CONSTRAINT profiles_one_default_per_user EXCLUDE (user_id WITH =) WHERE (is_default = true)
);

-- ============================================================================
-- STEP 2: Create profile_limits table for tier enforcement
-- ============================================================================

CREATE TABLE profile_limits (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  tier VARCHAR(20) DEFAULT 'free', -- free, starter, pro, team
  max_profiles INTEGER DEFAULT 1,
  features JSONB DEFAULT '{"contexts": false, "ai_memory": false, "collaboration": false}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- STEP 3: Modify protocol_memory table for profile support
-- ============================================================================

-- First, add the profile_id column (nullable initially for migration)
ALTER TABLE protocol_memory
ADD COLUMN profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE;

-- Remove the unique constraint on user_id (we'll replace it with user_id + profile_id)
ALTER TABLE protocol_memory
DROP CONSTRAINT protocol_memory_user_id_key;

-- ============================================================================
-- STEP 4: Data migration - Create default profiles for existing users
-- ============================================================================

-- Create default "Personal" profile for each existing user
INSERT INTO profiles (user_id, name, type, is_default)
SELECT DISTINCT user_id, 'Personal', 'personal', true
FROM protocol_memory
WHERE user_id IS NOT NULL;

-- Update existing protocol_memory records to reference the default profile
UPDATE protocol_memory
SET profile_id = profiles.id
FROM profiles
WHERE protocol_memory.user_id = profiles.user_id
  AND profiles.is_default = true;

-- Initialize profile_limits for existing users (free tier)
INSERT INTO profile_limits (user_id, tier, max_profiles)
SELECT DISTINCT user_id, 'free', 1
FROM protocol_memory
WHERE user_id IS NOT NULL
ON CONFLICT (user_id) DO NOTHING;

-- ============================================================================
-- STEP 5: Add constraints after migration
-- ============================================================================

-- Make profile_id NOT NULL now that all records have been migrated
ALTER TABLE protocol_memory
ALTER COLUMN profile_id SET NOT NULL;

-- Add unique constraint on user_id + profile_id combination
ALTER TABLE protocol_memory
ADD CONSTRAINT protocol_memory_user_profile_unique UNIQUE (user_id, profile_id);

-- ============================================================================
-- STEP 6: Create indexes for performance
-- ============================================================================

CREATE INDEX idx_profiles_user_id ON profiles(user_id);
CREATE INDEX idx_profiles_type ON profiles(type);
CREATE INDEX idx_profiles_is_default ON profiles(is_default) WHERE is_default = true;
CREATE INDEX idx_protocol_memory_profile_id ON protocol_memory(profile_id);
CREATE INDEX idx_profile_limits_tier ON profile_limits(tier);

-- ============================================================================
-- STEP 7: Enable Row Level Security and update policies
-- ============================================================================

-- Enable RLS on new tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE profile_limits ENABLE ROW LEVEL SECURITY;

-- Profiles policy: users can CRUD their own profiles
CREATE POLICY "Users can CRUD own profiles"
  ON profiles FOR ALL
  USING (auth.uid() = user_id);

-- Profile limits policy: users can read their own limits
CREATE POLICY "Users can read own profile limits"
  ON profile_limits FOR SELECT
  USING (auth.uid() = user_id);

-- Update protocol_memory policy to work with profiles
DROP POLICY "Users can CRUD own protocol_memory" ON protocol_memory;

CREATE POLICY "Users can CRUD own protocol_memory via profiles"
  ON protocol_memory FOR ALL
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = protocol_memory.profile_id
      AND profiles.user_id = auth.uid()
    )
  );

-- ============================================================================
-- STEP 8: Add updated_at triggers
-- ============================================================================

-- Trigger for profiles table
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Trigger for profile_limits table
CREATE TRIGGER update_profile_limits_updated_at
  BEFORE UPDATE ON profile_limits
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- STEP 9: Grant permissions
-- ============================================================================

GRANT ALL ON profiles TO authenticated;
GRANT ALL ON profiles TO service_role;
GRANT ALL ON profile_limits TO authenticated;
GRANT ALL ON profile_limits TO service_role;

-- ============================================================================
-- STEP 10: Create helper functions
-- ============================================================================

-- Function to check if user can create more profiles
CREATE OR REPLACE FUNCTION can_create_profile(user_uuid UUID)
RETURNS BOOLEAN AS $$
DECLARE
  current_count INTEGER;
  max_allowed INTEGER;
BEGIN
  -- Get current profile count
  SELECT COUNT(*) INTO current_count
  FROM profiles
  WHERE user_id = user_uuid;

  -- Get max allowed profiles for user's tier
  SELECT max_profiles INTO max_allowed
  FROM profile_limits
  WHERE user_id = user_uuid;

  -- Default to free tier if no limits record exists
  IF max_allowed IS NULL THEN
    max_allowed := 1;
  END IF;

  RETURN current_count < max_allowed;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get user's default profile
CREATE OR REPLACE FUNCTION get_default_profile(user_uuid UUID)
RETURNS UUID AS $$
DECLARE
  profile_uuid UUID;
BEGIN
  SELECT id INTO profile_uuid
  FROM profiles
  WHERE user_id = user_uuid AND is_default = true
  LIMIT 1;

  RETURN profile_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permissions on functions
GRANT EXECUTE ON FUNCTION can_create_profile(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_default_profile(UUID) TO authenticated;