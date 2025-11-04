-- Protocol Memory - Relationship Memory Table
-- Session 22J.1: Core Workflow Validation
-- Date: November 4, 2025
--
-- Purpose: Create separate table for relationship fields (continuity system)
-- Architecture: Follows contexts table pattern (profile-level data, separate from base_data)
-- Rationale: Better performance, cleaner separation, enables future history/features

-- ============================================================================
-- STEP 1: Create relationship_memory table
-- ============================================================================

CREATE TABLE IF NOT EXISTS relationship_memory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,

  -- Core relationship fields (AI-managed via [!wrap])
  ai_observations TEXT DEFAULT '',
  recent_work TEXT DEFAULT '',
  learned_principles TEXT DEFAULT '',

  -- User space (user-managed, not parser-populated)
  collaboration_notes TEXT DEFAULT '',

  -- Context monitoring metadata (optional, JSON)
  last_context_usage TEXT DEFAULT NULL,  -- JSON: {percentage: 78, tokens_remaining: 2800, timestamp: "..."}

  -- Version tracking (optimistic locking for cloud sync)
  version INTEGER DEFAULT 1,

  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),

  -- Ensure one relationship_memory record per profile
  CONSTRAINT relationship_memory_profile_unique UNIQUE(profile_id)
);

-- ============================================================================
-- STEP 2: Create indexes for performance
-- ============================================================================

-- Index for fast profile lookups (most common query)
CREATE INDEX IF NOT EXISTS idx_relationship_memory_profile
  ON relationship_memory(profile_id);

-- Index for version checking queries (cloud sync)
CREATE INDEX IF NOT EXISTS idx_relationship_memory_version
  ON relationship_memory(profile_id, version);

-- ============================================================================
-- STEP 3: Create update trigger for updated_at
-- ============================================================================

-- Note: update_updated_at_column() function already exists from profiles schema
CREATE TRIGGER update_relationship_memory_updated_at
  BEFORE UPDATE ON relationship_memory
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- STEP 4: Enable Row Level Security
-- ============================================================================

ALTER TABLE relationship_memory ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- STEP 5: Create RLS policies (following contexts pattern)
-- ============================================================================

-- Users can view relationship memory for their own profiles
CREATE POLICY "Users can view their own relationship memory"
  ON relationship_memory FOR SELECT
  USING (profile_id IN (
    SELECT id FROM profiles WHERE user_id = auth.uid()
  ));

-- Users can insert relationship memory for their own profiles
CREATE POLICY "Users can insert their own relationship memory"
  ON relationship_memory FOR INSERT
  WITH CHECK (profile_id IN (
    SELECT id FROM profiles WHERE user_id = auth.uid()
  ));

-- Users can update relationship memory for their own profiles
CREATE POLICY "Users can update their own relationship memory"
  ON relationship_memory FOR UPDATE
  USING (profile_id IN (
    SELECT id FROM profiles WHERE user_id = auth.uid()
  ))
  WITH CHECK (profile_id IN (
    SELECT id FROM profiles WHERE user_id = auth.uid()
  ));

-- Users can delete relationship memory for their own profiles
CREATE POLICY "Users can delete their own relationship memory"
  ON relationship_memory FOR DELETE
  USING (profile_id IN (
    SELECT id FROM profiles WHERE user_id = auth.uid()
  ));

-- ============================================================================
-- STEP 6: Migration (SKIPPED - No existing data to migrate)
-- ============================================================================

-- Note: Parser has never been used in production (Session 22J is first validation)
-- Therefore, no existing relationship data exists in base_data.relationship
-- Table will be populated naturally as parser processes [!wrap] responses

-- For reference, if migration were needed in future:
-- INSERT INTO relationship_memory (profile_id, ai_observations, collaboration_notes, version)
-- SELECT p.id, COALESCE(pm.base_data->'relationship'->>'ai_perspective', ''), ...
-- FROM profiles p LEFT JOIN protocol_memory pm ON pm.profile_id = p.id
-- WHERE pm.base_data->'relationship' IS NOT NULL
-- ON CONFLICT (profile_id) DO NOTHING;

-- ============================================================================
-- STEP 7: Grant permissions (following contexts pattern)
-- ============================================================================

-- Grant access to authenticated users (RLS policies handle access control)
GRANT SELECT, INSERT, UPDATE, DELETE ON relationship_memory TO authenticated;

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================

-- After running migration, verify with these queries:

-- 1. Check table was created
-- SELECT * FROM relationship_memory LIMIT 5;

-- 2. Check table is empty (expected - no data to migrate)
-- SELECT COUNT(*) FROM relationship_memory;

-- 3. Verify RLS policies exist
-- SELECT * FROM pg_policies WHERE tablename = 'relationship_memory';

-- 4. Test insert + version incrementing (use your actual profile_id)
-- INSERT INTO relationship_memory (profile_id, ai_observations)
-- VALUES ('<your-profile-id>', 'Test observation');
-- SELECT * FROM relationship_memory WHERE profile_id = '<your-profile-id>';

-- 5. Test update increments version
-- UPDATE relationship_memory SET ai_observations = 'Updated observation'
-- WHERE profile_id = '<your-profile-id>';
-- SELECT version FROM relationship_memory WHERE profile_id = '<your-profile-id>';
-- -- Should show version = 2 after update

-- ============================================================================
-- COMPLETE: Relationship Memory Table Ready!
-- ============================================================================

-- Next steps (Session 22J.1):
-- 1. Update js/storage-manager.js with relationship methods
-- 2. Update js/parser.js to populate relationship fields
-- 3. Update js/prompt-engine.js to include relationship in prompts
-- 4. Test end-to-end cycle: Generate → Parse → Save → Load → Generate

-- Architecture Decision Log:
-- - Separate table chosen over JSONB for better performance + scalability
-- - Follows contexts table pattern (proven architecture)
-- - Enables future enhancements: history table, compression, analytics
-- - Clean separation: profile config ≠ relationship memory
-- - Version tracking for optimistic locking (cloud sync compatibility)
