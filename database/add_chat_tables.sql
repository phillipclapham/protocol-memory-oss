-- Protocol Memory - Chat Tables
-- Phase 6B-B3: Conversation Persistence
-- Date: December 23, 2025
--
-- Purpose: Store chat conversations and messages
-- Architecture: Follows relationship_memory pattern (profile ownership, RLS)
-- Decision: Cloud-only storage (no localStorage cache for chat)

-- ============================================================================
-- STEP 1: Create conversations table
-- ============================================================================

CREATE TABLE IF NOT EXISTS conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,

  -- Provider/model info
  provider TEXT NOT NULL DEFAULT 'claude',
  model TEXT NOT NULL DEFAULT 'claude-sonnet-4-5-20250929',

  -- Conversation metadata
  title TEXT DEFAULT NULL,  -- Auto-generated from first message (first 50 chars)

  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- STEP 2: Create messages table
-- ============================================================================

CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID REFERENCES conversations(id) ON DELETE CASCADE NOT NULL,

  -- Message content
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,

  -- Token usage (for analytics/billing)
  tokens_in INTEGER DEFAULT 0,
  tokens_out INTEGER DEFAULT 0,

  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- STEP 3: Create indexes for performance
-- ============================================================================

-- Conversations: Fast profile lookups (most common query)
CREATE INDEX IF NOT EXISTS idx_conversations_profile
  ON conversations(profile_id);

-- Conversations: Order by updated (for recent list)
CREATE INDEX IF NOT EXISTS idx_conversations_profile_updated
  ON conversations(profile_id, updated_at DESC);

-- Messages: Fast conversation lookups
CREATE INDEX IF NOT EXISTS idx_messages_conversation
  ON messages(conversation_id);

-- Messages: Order by created (for message history)
CREATE INDEX IF NOT EXISTS idx_messages_conversation_created
  ON messages(conversation_id, created_at ASC);

-- ============================================================================
-- STEP 4: Create update trigger for updated_at
-- ============================================================================

-- Note: update_updated_at_column() function already exists from profiles schema
CREATE TRIGGER update_conversations_updated_at
  BEFORE UPDATE ON conversations
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- STEP 5: Enable Row Level Security
-- ============================================================================

ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- STEP 6: Create RLS policies for conversations
-- ============================================================================

-- Users can view conversations for their own profiles
CREATE POLICY "Users can view their own conversations"
  ON conversations FOR SELECT
  USING (profile_id IN (
    SELECT id FROM profiles WHERE user_id = auth.uid()
  ));

-- Users can insert conversations for their own profiles
CREATE POLICY "Users can insert their own conversations"
  ON conversations FOR INSERT
  WITH CHECK (profile_id IN (
    SELECT id FROM profiles WHERE user_id = auth.uid()
  ));

-- Users can update conversations for their own profiles
CREATE POLICY "Users can update their own conversations"
  ON conversations FOR UPDATE
  USING (profile_id IN (
    SELECT id FROM profiles WHERE user_id = auth.uid()
  ))
  WITH CHECK (profile_id IN (
    SELECT id FROM profiles WHERE user_id = auth.uid()
  ));

-- Users can delete conversations for their own profiles
CREATE POLICY "Users can delete their own conversations"
  ON conversations FOR DELETE
  USING (profile_id IN (
    SELECT id FROM profiles WHERE user_id = auth.uid()
  ));

-- ============================================================================
-- STEP 7: Create RLS policies for messages
-- ============================================================================

-- Messages inherit access through conversation ownership
-- Users can view messages for conversations they own
CREATE POLICY "Users can view messages in their conversations"
  ON messages FOR SELECT
  USING (conversation_id IN (
    SELECT c.id FROM conversations c
    JOIN profiles p ON c.profile_id = p.id
    WHERE p.user_id = auth.uid()
  ));

-- Users can insert messages into their conversations
CREATE POLICY "Users can insert messages in their conversations"
  ON messages FOR INSERT
  WITH CHECK (conversation_id IN (
    SELECT c.id FROM conversations c
    JOIN profiles p ON c.profile_id = p.id
    WHERE p.user_id = auth.uid()
  ));

-- Users can update messages in their conversations
CREATE POLICY "Users can update messages in their conversations"
  ON messages FOR UPDATE
  USING (conversation_id IN (
    SELECT c.id FROM conversations c
    JOIN profiles p ON c.profile_id = p.id
    WHERE p.user_id = auth.uid()
  ))
  WITH CHECK (conversation_id IN (
    SELECT c.id FROM conversations c
    JOIN profiles p ON c.profile_id = p.id
    WHERE p.user_id = auth.uid()
  ));

-- Users can delete messages in their conversations
CREATE POLICY "Users can delete messages in their conversations"
  ON messages FOR DELETE
  USING (conversation_id IN (
    SELECT c.id FROM conversations c
    JOIN profiles p ON c.profile_id = p.id
    WHERE p.user_id = auth.uid()
  ));

-- ============================================================================
-- STEP 8: Grant permissions
-- ============================================================================

-- Grant access to authenticated users (RLS policies handle access control)
GRANT SELECT, INSERT, UPDATE, DELETE ON conversations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON messages TO authenticated;

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================

-- After running migration, verify with these queries:

-- 1. Check tables were created
-- SELECT table_name FROM information_schema.tables
-- WHERE table_schema = 'public' AND table_name IN ('conversations', 'messages');

-- 2. Verify RLS policies exist
-- SELECT tablename, policyname FROM pg_policies
-- WHERE tablename IN ('conversations', 'messages');

-- 3. Check indexes exist
-- SELECT indexname FROM pg_indexes
-- WHERE tablename IN ('conversations', 'messages');

-- 4. Test conversation creation (use your actual profile_id)
-- INSERT INTO conversations (profile_id, title)
-- VALUES ('<your-profile-id>', 'Test conversation');

-- 5. Test message creation
-- INSERT INTO messages (conversation_id, role, content)
-- VALUES ('<conversation-id>', 'user', 'Hello!');

-- ============================================================================
-- COMPLETE: Chat Tables Ready!
-- ============================================================================

-- Next steps:
-- 1. Run this migration in Supabase SQL Editor
-- 2. Implement storage methods in js/chat/chat-manager.js
-- 3. Wire up UI for conversation list
-- 4. Test end-to-end: Create → Send → Save → Load
