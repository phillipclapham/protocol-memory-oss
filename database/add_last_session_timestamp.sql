-- Protocol Memory - Add last_session_timestamp column
-- Special Session Part 5: UX Consistency & Remaining Polish
-- Date: December 2, 2025
--
-- Purpose: Track when [!wrap] was last parsed for this profile
-- Rationale: Separate from updated_at because manual edits to relationship
--            fields (collaboration_notes, Edit buttons) would cause updated_at
--            to diverge from actual last session time.

-- Add the column (nullable, no default - shows "--" until first [!wrap])
ALTER TABLE relationship_memory
ADD COLUMN IF NOT EXISTS last_session_timestamp TIMESTAMPTZ DEFAULT NULL;

-- Verify the column was added
-- SELECT column_name, data_type, is_nullable
-- FROM information_schema.columns
-- WHERE table_name = 'relationship_memory' AND column_name = 'last_session_timestamp';
