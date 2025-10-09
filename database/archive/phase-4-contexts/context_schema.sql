-- Protocol Memory - Context System Schema
-- Phase 4: Simplified context system for user-defined snippets
-- Session 14a: Database foundation
-- Run this in Supabase SQL Editor to add context system to existing profile system

-- ============================================================================
-- STEP 1: Create contexts table (user-level)
-- ============================================================================

CREATE TABLE IF NOT EXISTS contexts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name VARCHAR(100) NOT NULL,
  type VARCHAR(20) DEFAULT 'reference' CHECK (type IN ('reference', 'command')),
  content TEXT NOT NULL,

  -- Command-specific fields (null for reference contexts)
  command_syntax VARCHAR(50), -- e.g., "audit", "company", "research"
  command_definition TEXT, -- description of how command modifies AI behavior

  -- Management fields
  is_active BOOLEAN DEFAULT true,
  tags TEXT[] DEFAULT '{}',
  usage_count INTEGER DEFAULT 0,
  last_used TIMESTAMP WITH TIME ZONE,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- Constraints
  CONSTRAINT contexts_user_name_unique UNIQUE(user_id, name),
  CONSTRAINT contexts_command_syntax_check CHECK (
    (type = 'command' AND command_syntax IS NOT NULL) OR
    (type = 'reference' AND command_syntax IS NULL)
  )
);

-- ============================================================================
-- STEP 2: Create profile_contexts junction table
-- ============================================================================

CREATE TABLE IF NOT EXISTS profile_contexts (
  profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  context_id UUID REFERENCES contexts(id) ON DELETE CASCADE NOT NULL,
  is_included BOOLEAN DEFAULT false,
  order_position INTEGER DEFAULT 0,

  -- Timestamps for tracking when contexts were added to profiles
  added_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  PRIMARY KEY (profile_id, context_id)
);

-- ============================================================================
-- STEP 3: Create indexes for performance
-- ============================================================================

-- Contexts indexes
CREATE INDEX IF NOT EXISTS idx_contexts_user_id ON contexts(user_id);
CREATE INDEX IF NOT EXISTS idx_contexts_type ON contexts(type);
CREATE INDEX IF NOT EXISTS idx_contexts_is_active ON contexts(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_contexts_command_syntax ON contexts(command_syntax) WHERE command_syntax IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_contexts_tags ON contexts USING gin(tags);
CREATE INDEX IF NOT EXISTS idx_contexts_usage ON contexts(usage_count DESC, last_used DESC NULLS LAST);

-- Profile-contexts junction indexes
CREATE INDEX IF NOT EXISTS idx_profile_contexts_profile_id ON profile_contexts(profile_id);
CREATE INDEX IF NOT EXISTS idx_profile_contexts_context_id ON profile_contexts(context_id);
CREATE INDEX IF NOT EXISTS idx_profile_contexts_included ON profile_contexts(profile_id, is_included) WHERE is_included = true;
CREATE INDEX IF NOT EXISTS idx_profile_contexts_order ON profile_contexts(profile_id, order_position);

-- ============================================================================
-- STEP 4: Create update triggers
-- ============================================================================

-- Create trigger for contexts table
CREATE TRIGGER update_contexts_updated_at
  BEFORE UPDATE ON contexts
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- STEP 5: Enable Row Level Security
-- ============================================================================

-- Enable RLS on contexts table
ALTER TABLE contexts ENABLE ROW LEVEL SECURITY;

-- Enable RLS on profile_contexts table
ALTER TABLE profile_contexts ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- STEP 6: Create RLS policies for contexts
-- ============================================================================

-- Users can only view their own contexts
CREATE POLICY "Users can view own contexts" ON contexts
  FOR SELECT
  USING (auth.uid() = user_id);

-- Users can only insert their own contexts
CREATE POLICY "Users can insert own contexts" ON contexts
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Users can only update their own contexts
CREATE POLICY "Users can update own contexts" ON contexts
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Users can only delete their own contexts
CREATE POLICY "Users can delete own contexts" ON contexts
  FOR DELETE
  USING (auth.uid() = user_id);

-- ============================================================================
-- STEP 7: Create RLS policies for profile_contexts
-- ============================================================================

-- Users can only view profile-context relationships for their own profiles
CREATE POLICY "Users can view own profile contexts" ON profile_contexts
  FOR SELECT
  USING (
    profile_id IN (
      SELECT id FROM profiles WHERE user_id = auth.uid()
    )
  );

-- Users can only insert profile-context relationships for their own profiles
CREATE POLICY "Users can insert own profile contexts" ON profile_contexts
  FOR INSERT
  WITH CHECK (
    profile_id IN (
      SELECT id FROM profiles WHERE user_id = auth.uid()
    )
  );

-- Users can only update profile-context relationships for their own profiles
CREATE POLICY "Users can update own profile contexts" ON profile_contexts
  FOR UPDATE
  USING (
    profile_id IN (
      SELECT id FROM profiles WHERE user_id = auth.uid()
    )
  )
  WITH CHECK (
    profile_id IN (
      SELECT id FROM profiles WHERE user_id = auth.uid()
    )
  );

-- Users can only delete profile-context relationships for their own profiles
CREATE POLICY "Users can delete own profile contexts" ON profile_contexts
  FOR DELETE
  USING (
    profile_id IN (
      SELECT id FROM profiles WHERE user_id = auth.uid()
    )
  );

-- ============================================================================
-- STEP 8: Create helper views for easier querying
-- ============================================================================

-- View for contexts with profile inclusion status
CREATE OR REPLACE VIEW profile_contexts_expanded AS
SELECT
  pc.profile_id,
  pc.context_id,
  pc.is_included,
  pc.order_position,
  pc.added_at,
  c.name,
  c.type,
  c.content,
  c.command_syntax,
  c.command_definition,
  c.is_active,
  c.tags,
  c.usage_count,
  c.last_used,
  c.created_at,
  c.updated_at,
  p.name as profile_name
FROM profile_contexts pc
JOIN contexts c ON pc.context_id = c.id
JOIN profiles p ON pc.profile_id = p.id;

-- ============================================================================
-- STEP 9: Create functions for context operations
-- ============================================================================

-- Function to increment usage count and update last_used
CREATE OR REPLACE FUNCTION increment_context_usage(context_id_param UUID)
RETURNS void AS $$
BEGIN
  UPDATE contexts
  SET
    usage_count = usage_count + 1,
    last_used = NOW()
  WHERE id = context_id_param;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get contexts for a specific profile
CREATE OR REPLACE FUNCTION get_profile_contexts(profile_id_param UUID)
RETURNS TABLE (
  id UUID,
  name VARCHAR(100),
  type VARCHAR(20),
  content TEXT,
  command_syntax VARCHAR(50),
  command_definition TEXT,
  is_active BOOLEAN,
  is_included BOOLEAN,
  order_position INTEGER,
  tags TEXT[],
  usage_count INTEGER,
  last_used TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    c.id,
    c.name,
    c.type,
    c.content,
    c.command_syntax,
    c.command_definition,
    c.is_active,
    COALESCE(pc.is_included, false) as is_included,
    COALESCE(pc.order_position, 999) as order_position,
    c.tags,
    c.usage_count,
    c.last_used
  FROM contexts c
  LEFT JOIN profile_contexts pc ON c.id = pc.context_id AND pc.profile_id = profile_id_param
  WHERE c.user_id = auth.uid()
  ORDER BY COALESCE(pc.order_position, 999), c.name;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- MIGRATION NOTES
-- ============================================================================
-- This schema creates the foundation for the context system
-- It is designed to work alongside the existing profile system
--
-- Key decisions:
-- 1. Contexts are user-level (not profile-level) to enable sharing
-- 2. Profile-context relationships managed via junction table
-- 3. Only two context types initially (reference and command)
-- 4. Usage tracking built-in for future analytics
-- 5. RLS policies ensure data isolation between users
--
-- Next steps (Session 14b):
-- - Create js/context-manager.js for CRUD operations
-- - Implement profile-specific context selection
-- - Add context command parsing