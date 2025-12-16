-- Protocol Memory - Profile History Table
-- Rollback UI Phase 2: Supabase Persistence
-- Date: December 15, 2025
--
-- Purpose: Persistent storage for relationship snapshots (time travel feature)
-- Architecture: Follows relationship_memory pattern (profile-level, separate table)
-- Rationale: localStorage is ephemeral; Supabase provides cross-device persistence

-- ============================================================================
-- STEP 1: Create profile_history table
-- ============================================================================

CREATE TABLE IF NOT EXISTS profile_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,

  -- Snapshot content (relationship object at point-in-time)
  snapshot JSONB NOT NULL,

  -- Metadata for UI/queries
  session_label TEXT DEFAULT '',      -- Extracted from "This Session:" in recent_work
  source TEXT DEFAULT 'parse',        -- 'parse' or 'restore' (for restore-before-restore snapshots)

  -- Timestamps
  client_timestamp TIMESTAMPTZ NOT NULL,  -- Client-generated timestamp (for deduplication with localStorage)
  created_at TIMESTAMPTZ DEFAULT NOW()    -- Server timestamp (when record was inserted)

  -- Note: No version tracking needed - snapshots are immutable once created
  -- Note: No unique constraint - many snapshots per profile allowed
);

-- ============================================================================
-- STEP 2: Create indexes for performance
-- ============================================================================

-- Primary query: Get history for profile, newest first
CREATE INDEX IF NOT EXISTS idx_profile_history_profile_date
  ON profile_history(profile_id, created_at DESC);

-- Secondary: Filter by source type (e.g., only show 'parse' snapshots)
CREATE INDEX IF NOT EXISTS idx_profile_history_source
  ON profile_history(profile_id, source, created_at DESC);

-- ============================================================================
-- STEP 3: Enable Row Level Security
-- ============================================================================

ALTER TABLE profile_history ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- STEP 4: Create RLS policies (following relationship_memory pattern)
-- ============================================================================

-- Users can view history for their own profiles
CREATE POLICY "Users can view their own profile history"
  ON profile_history FOR SELECT
  USING (profile_id IN (
    SELECT id FROM profiles WHERE user_id = auth.uid()
  ));

-- Users can insert history for their own profiles
CREATE POLICY "Users can insert their own profile history"
  ON profile_history FOR INSERT
  WITH CHECK (profile_id IN (
    SELECT id FROM profiles WHERE user_id = auth.uid()
  ));

-- Users can delete history for their own profiles (for cleanup/retention)
CREATE POLICY "Users can delete their own profile history"
  ON profile_history FOR DELETE
  USING (profile_id IN (
    SELECT id FROM profiles WHERE user_id = auth.uid()
  ));

-- Note: No UPDATE policy - snapshots are immutable

-- ============================================================================
-- STEP 5: Grant permissions (following contexts pattern)
-- ============================================================================

-- Grant access to authenticated users (RLS policies handle access control)
GRANT SELECT, INSERT, DELETE ON profile_history TO authenticated;

-- ============================================================================
-- STORAGE ESTIMATION
-- ============================================================================

-- Each snapshot ~50KB (relationship object is typically 10-50KB of text)
-- Per-profile estimate: 50 snapshots × 50KB = 2.5MB per profile
--
-- At scale:
-- | Users  | Snapshots/User | Storage  |
-- |--------|----------------|----------|
-- | 1,000  | 50             | ~250 MB  |
-- | 10,000 | 50             | ~2.5 GB  |
--
-- Supabase Pro: ~$0.125/GB/month → negligible cost

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================

-- After running migration, verify with these queries:

-- 1. Check table was created
-- SELECT * FROM profile_history LIMIT 5;

-- 2. Verify table is empty initially
-- SELECT COUNT(*) FROM profile_history;

-- 3. Verify RLS policies exist
-- SELECT * FROM pg_policies WHERE tablename = 'profile_history';

-- 4. Test insert (use your actual profile_id)
-- INSERT INTO profile_history (profile_id, snapshot, session_label, source)
-- VALUES ('<your-profile-id>', '{"test": true}'::jsonb, 'Test session', 'parse');

-- 5. Test retrieval (newest first)
-- SELECT * FROM profile_history
-- WHERE profile_id = '<your-profile-id>'
-- ORDER BY created_at DESC;

-- ============================================================================
-- FUTURE: Retention Policy (optional)
-- ============================================================================

-- For Pro tier: Keep unlimited history
-- For Free tier: Consider retention policy (e.g., 30 days, 50 snapshots max)
--
-- Example retention cleanup (run periodically):
-- DELETE FROM profile_history
-- WHERE profile_id IN (
--   SELECT p.id FROM profiles p
--   JOIN auth.users u ON p.user_id = u.id
--   WHERE u.raw_app_meta_data->>'subscription_tier' = 'free'
-- )
-- AND created_at < NOW() - INTERVAL '30 days';

-- ============================================================================
-- COMPLETE: Profile History Table Ready!
-- ============================================================================

-- Next steps (Phase 2):
-- 1. Add saveSnapshotToCloud() to storage-manager.js
-- 2. Add getCloudHistory() to storage-manager.js
-- 3. Update app.js snapshotBeforeParse() for dual-write
-- 4. Update UI with cloud indicators and "Load more" option
