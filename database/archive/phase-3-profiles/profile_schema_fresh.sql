-- Protocol Memory - Fresh Profile Schema
-- Clean slate setup for profile-centric architecture
-- Run this in Supabase SQL Editor to replace test data with profile system

-- ============================================================================
-- STEP 1: Clean slate - Drop existing structures
-- ============================================================================

-- Drop existing table and related items
DROP TABLE IF EXISTS protocol_memory CASCADE;
DROP FUNCTION IF EXISTS update_updated_at_column() CASCADE;

-- ============================================================================
-- STEP 2: Create updated_at function (used by all tables)
-- ============================================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- STEP 3: Create profiles table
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
-- STEP 4: Create profile_limits table for tier enforcement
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
-- STEP 5: Create new protocol_memory table with profile support
-- ============================================================================

CREATE TABLE protocol_memory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  base_data JSONB DEFAULT '{}',
  custom_contexts JSONB DEFAULT '[]',
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),

  -- Ensure one protocol_memory record per profile
  CONSTRAINT protocol_memory_user_profile_unique UNIQUE (user_id, profile_id)
);

-- ============================================================================
-- STEP 6: Create indexes for performance
-- ============================================================================

-- Profiles indexes
CREATE INDEX idx_profiles_user_id ON profiles(user_id);
CREATE INDEX idx_profiles_type ON profiles(type);
CREATE INDEX idx_profiles_is_default ON profiles(is_default) WHERE is_default = true;

-- Profile limits indexes
CREATE INDEX idx_profile_limits_tier ON profile_limits(tier);

-- Protocol memory indexes
CREATE INDEX idx_protocol_memory_user_id ON protocol_memory(user_id);
CREATE INDEX idx_protocol_memory_profile_id ON protocol_memory(profile_id);
CREATE INDEX idx_protocol_memory_updated_at ON protocol_memory(updated_at);

-- ============================================================================
-- STEP 7: Enable Row Level Security
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE profile_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE protocol_memory ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- STEP 8: Create RLS policies
-- ============================================================================

-- Profiles policy: users can CRUD their own profiles
CREATE POLICY "Users can CRUD own profiles"
  ON profiles FOR ALL
  USING (auth.uid() = user_id);

-- Profile limits policy: users can read their own limits
CREATE POLICY "Users can read own profile limits"
  ON profile_limits FOR SELECT
  USING (auth.uid() = user_id);

-- Protocol memory policy: users can CRUD their own data via owned profiles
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
-- STEP 9: Add updated_at triggers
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

-- Trigger for protocol_memory table
CREATE TRIGGER update_protocol_memory_updated_at
  BEFORE UPDATE ON protocol_memory
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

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

-- Function to create default profile for new user
CREATE OR REPLACE FUNCTION create_default_profile(user_uuid UUID)
RETURNS UUID AS $$
DECLARE
  profile_uuid UUID;
BEGIN
  -- Create default "Personal" profile
  INSERT INTO profiles (user_id, name, type, is_default)
  VALUES (user_uuid, 'Personal', 'personal', true)
  RETURNING id INTO profile_uuid;

  -- Create profile limits record for free tier
  INSERT INTO profile_limits (user_id, tier, max_profiles)
  VALUES (user_uuid, 'free', 1)
  ON CONFLICT (user_id) DO NOTHING;

  -- Create protocol_memory record for this profile
  INSERT INTO protocol_memory (user_id, profile_id, base_data, custom_contexts, metadata)
  VALUES (user_uuid, profile_uuid, '{}', '[]', '{}');

  RETURN profile_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- STEP 11: Grant permissions
-- ============================================================================

GRANT ALL ON profiles TO authenticated;
GRANT ALL ON profiles TO service_role;
GRANT ALL ON profile_limits TO authenticated;
GRANT ALL ON profile_limits TO service_role;
GRANT ALL ON protocol_memory TO authenticated;
GRANT ALL ON protocol_memory TO service_role;

-- Grant execute permissions on functions
GRANT EXECUTE ON FUNCTION can_create_profile(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_default_profile(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION create_default_profile(UUID) TO authenticated;

-- ============================================================================
-- STEP 12: Test data setup (optional - for development)
-- ============================================================================

-- You can uncomment this section if you want some test data created:

/*
-- Create a test user profile (replace with your actual user ID from auth.users)
-- INSERT INTO profiles (user_id, name, type, is_default)
-- VALUES (
--   'your-user-id-here',
--   'Personal',
--   'personal',
--   true
-- );

-- Create profile limits for test user
-- INSERT INTO profile_limits (user_id, tier, max_profiles)
-- VALUES ('your-user-id-here', 'free', 1);

-- Create protocol_memory for test profile
-- INSERT INTO protocol_memory (user_id, profile_id, base_data)
-- VALUES (
--   'your-user-id-here',
--   (SELECT id FROM profiles WHERE user_id = 'your-user-id-here' AND is_default = true),
--   '{}'
-- );
*/

-- ============================================================================
-- COMPLETE: Profile-centric database ready!
-- ============================================================================

-- Next steps:
-- 1. Update application code to use profile_id
-- 2. Implement profile switching in UI
-- 3. Add profile management features
-- 4. Connect to Stripe for tier enforcement