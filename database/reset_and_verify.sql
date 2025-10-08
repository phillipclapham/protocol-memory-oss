-- Protocol Memory - Complete Database Reset & Verification
-- Session 21k: Pre-launch critical fixes
-- Date: October 8, 2025
--
-- CAUTION: This script will DROP and recreate all tables and functions
-- Run this ONLY if you want to reset your database to a clean state
--
-- Usage:
--   1. Backup your data first if needed
--   2. Run in Supabase SQL Editor
--   3. Verify all migrations completed successfully

-- ============================================
-- STEP 1: DROP EXISTING OBJECTS
-- ============================================

DO $$
BEGIN
  RAISE NOTICE '========================================';
  RAISE NOTICE 'Protocol Memory Database Reset';
  RAISE NOTICE '========================================';
  RAISE NOTICE '';
  RAISE NOTICE 'Step 1: Dropping existing objects...';
END $$;

-- Drop functions
DROP FUNCTION IF EXISTS get_public_profile_by_username(VARCHAR);
DROP FUNCTION IF EXISTS check_username_availability(VARCHAR);

-- Drop tables (CASCADE will drop all dependent objects)
DROP TABLE IF EXISTS conversation_seeds CASCADE;
DROP TABLE IF EXISTS context_items CASCADE;
DROP TABLE IF EXISTS profiles CASCADE;

DO $$
BEGIN
  RAISE NOTICE '✅ Existing objects dropped';
  RAISE NOTICE '';
END $$;

-- ============================================
-- STEP 2: CREATE TABLES
-- ============================================

DO $$
BEGIN
  RAISE NOTICE 'Step 2: Creating tables...';
END $$;

-- Profiles table
CREATE TABLE profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  type VARCHAR(50) DEFAULT 'personal',
  icon VARCHAR(50) DEFAULT 'user',
  color VARCHAR(50) DEFAULT 'blue',
  is_current BOOLEAN DEFAULT false,
  profile_data JSONB DEFAULT '{}'::jsonb,
  cognitive_mode VARCHAR(50) DEFAULT 'balanced',
  cognitive_preferences JSONB DEFAULT '{}'::jsonb,

  -- Public profile fields (Session 21a)
  is_public BOOLEAN DEFAULT false,
  public_username VARCHAR(50) UNIQUE,
  public_fields JSONB DEFAULT '{}'::jsonb,
  custom_bio TEXT,

  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),

  -- Constraints
  CONSTRAINT unique_user_profile_name UNIQUE(user_id, name),
  CONSTRAINT one_current_profile_per_user UNIQUE(user_id, is_current) WHERE is_current = true
);

-- Context items table
CREATE TABLE context_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  command_name VARCHAR(100) NOT NULL,
  content TEXT NOT NULL,
  category VARCHAR(50) DEFAULT 'custom',
  description TEXT,
  is_default BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),

  CONSTRAINT unique_command_per_profile UNIQUE(profile_id, command_name)
);

-- Conversation seeds table
CREATE TABLE conversation_seeds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  type VARCHAR(20) DEFAULT 'general',
  energy_level VARCHAR(10) DEFAULT 'medium',
  is_completed BOOLEAN DEFAULT false,
  is_priority BOOLEAN DEFAULT false,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes
CREATE INDEX idx_profiles_user_id ON profiles(user_id);
CREATE INDEX idx_profiles_public_username ON profiles(public_username) WHERE is_public = true;
CREATE INDEX idx_context_items_profile_id ON context_items(profile_id);
CREATE INDEX idx_context_items_user_id ON context_items(user_id);
CREATE INDEX idx_conversation_seeds_profile_id ON conversation_seeds(profile_id);
CREATE INDEX idx_conversation_seeds_user_id ON conversation_seeds(user_id);

DO $$
BEGIN
  RAISE NOTICE '✅ Tables created';
  RAISE NOTICE '';
END $$;

-- ============================================
-- STEP 3: ENABLE ROW LEVEL SECURITY
-- ============================================

DO $$
BEGIN
  RAISE NOTICE 'Step 3: Enabling Row Level Security...';
END $$;

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE context_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversation_seeds ENABLE ROW LEVEL SECURITY;

-- RLS Policies for profiles
CREATE POLICY "Users can view own profiles"
  ON profiles FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own profiles"
  ON profiles FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own profiles"
  ON profiles FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own profiles"
  ON profiles FOR DELETE
  USING (auth.uid() = user_id);

-- Public profiles are readable by anyone
CREATE POLICY "Public profiles are viewable by anyone"
  ON profiles FOR SELECT
  USING (is_public = true);

-- RLS Policies for context_items
CREATE POLICY "Users can view own context items"
  ON context_items FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own context items"
  ON context_items FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own context items"
  ON context_items FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own context items"
  ON context_items FOR DELETE
  USING (auth.uid() = user_id);

-- RLS Policies for conversation_seeds
CREATE POLICY "Users can view own seeds"
  ON conversation_seeds FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own seeds"
  ON conversation_seeds FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own seeds"
  ON conversation_seeds FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own seeds"
  ON conversation_seeds FOR DELETE
  USING (auth.uid() = user_id);

DO $$
BEGIN
  RAISE NOTICE '✅ RLS enabled and policies created';
  RAISE NOTICE '';
END $$;

-- ============================================
-- STEP 4: CREATE FUNCTIONS
-- ============================================

DO $$
BEGIN
  RAISE NOTICE 'Step 4: Creating database functions...';
END $$;

-- Function: Check username availability
CREATE OR REPLACE FUNCTION check_username_availability(username VARCHAR(50))
RETURNS BOOLEAN AS $$
BEGIN
  RETURN NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE LOWER(public_username) = LOWER(username)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Get public profile by username (with metadata)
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

DO $$
BEGIN
  RAISE NOTICE '✅ Functions created';
  RAISE NOTICE '';
END $$;

-- ============================================
-- STEP 5: VERIFY SETUP
-- ============================================

DO $$
DECLARE
  tables_count INTEGER;
  functions_count INTEGER;
  policies_count INTEGER;
BEGIN
  RAISE NOTICE 'Step 5: Verifying setup...';
  RAISE NOTICE '';

  -- Count tables
  SELECT COUNT(*) INTO tables_count
  FROM information_schema.tables
  WHERE table_schema = 'public'
    AND table_name IN ('profiles', 'context_items', 'conversation_seeds');

  -- Count functions
  SELECT COUNT(*) INTO functions_count
  FROM pg_proc
  WHERE proname IN ('check_username_availability', 'get_public_profile_by_username');

  -- Count policies
  SELECT COUNT(*) INTO policies_count
  FROM pg_policies
  WHERE tablename IN ('profiles', 'context_items', 'conversation_seeds');

  RAISE NOTICE 'Verification Results:';
  RAISE NOTICE '  - Tables: % (expected: 3)', tables_count;
  RAISE NOTICE '  - Functions: % (expected: 2)', functions_count;
  RAISE NOTICE '  - RLS Policies: % (expected: 13)', policies_count;
  RAISE NOTICE '';

  IF tables_count = 3 AND functions_count = 2 AND policies_count >= 13 THEN
    RAISE NOTICE '✅ ALL CHECKS PASSED';
  ELSE
    RAISE WARNING '⚠️  Some checks failed - review output above';
  END IF;
END $$;

-- ============================================
-- COMPLETION MESSAGE
-- ============================================

DO $$
BEGIN
  RAISE NOTICE '';
  RAISE NOTICE '========================================';
  RAISE NOTICE 'Database Reset Complete';
  RAISE NOTICE '========================================';
  RAISE NOTICE '';
  RAISE NOTICE 'Next steps:';
  RAISE NOTICE '  1. Test authentication';
  RAISE NOTICE '  2. Create a profile';
  RAISE NOTICE '  3. Make it public with a username';
  RAISE NOTICE '  4. Test public profile viewer';
  RAISE NOTICE '';
END $$;
