-- Protocol Memory - Pending Wrap Tracking
-- Phase 6B D-Wrap-3: Session Protection
-- Date: December 29, 2025
--
-- Purpose: Track conversations with unapplied [!wrap] blocks
--
-- Problem: When user loads a conversation with an unapplied wrap, the action UI
-- doesn't reappear. This column enables:
-- 1. Restoring wrap action UI on conversation load
-- 2. Showing badge in history for conversations with pending wraps
-- 3. Toast notification on app load if pending wrap exists
-- 4. Cross-device recovery (flag syncs via Supabase)

-- ============================================================================
-- STEP 1: Add has_pending_wrap column to conversations
-- ============================================================================

ALTER TABLE conversations
ADD COLUMN IF NOT EXISTS has_pending_wrap BOOLEAN DEFAULT FALSE;

-- Add comment for documentation
COMMENT ON COLUMN conversations.has_pending_wrap IS
  'True when conversation contains a [!wrap] block that has not been applied to the profile yet. Set on wrap detection, cleared on apply or dismiss.';

-- ============================================================================
-- STEP 2: Create partial index for efficient pending wrap queries
-- ============================================================================

-- This partial index only includes rows where has_pending_wrap = TRUE
-- Since most conversations won't have pending wraps, this index stays tiny
-- Query pattern: SELECT * FROM conversations WHERE profile_id = $1 AND has_pending_wrap = TRUE

CREATE INDEX IF NOT EXISTS idx_conversations_pending_wrap
  ON conversations(profile_id)
  WHERE has_pending_wrap = TRUE;

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================

-- After running migration, verify with these queries:

-- 1. Check column was added
-- SELECT column_name, data_type, column_default
-- FROM information_schema.columns
-- WHERE table_name = 'conversations' AND column_name = 'has_pending_wrap';

-- 2. Check index was created
-- SELECT indexname, indexdef FROM pg_indexes
-- WHERE indexname = 'idx_conversations_pending_wrap';

-- 3. Verify all existing conversations have FALSE (default)
-- SELECT COUNT(*) as total, COUNT(*) FILTER (WHERE has_pending_wrap = TRUE) as pending
-- FROM conversations;

-- ============================================================================
-- COMPLETE: Pending Wrap Tracking Ready!
-- ============================================================================

-- Usage from JS:
--
-- On wrap detection:
--   UPDATE conversations SET has_pending_wrap = TRUE WHERE id = $conversation_id
--
-- On wrap apply or dismiss:
--   UPDATE conversations SET has_pending_wrap = FALSE WHERE id = $conversation_id
--
-- Check for pending wraps on app load:
--   SELECT id, title FROM conversations
--   WHERE profile_id = $profile_id AND has_pending_wrap = TRUE
--   ORDER BY updated_at DESC LIMIT 1
