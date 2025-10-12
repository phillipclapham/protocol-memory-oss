-- SESSION 22D Part 3: Add Version Checking to protocol_memory table
-- Prevents sync race conditions where multiple devices overwrite each other's changes

-- Add version column (increments on every save)
ALTER TABLE protocol_memory
ADD COLUMN IF NOT EXISTS version INTEGER DEFAULT 1;

-- Add last_modified_at timestamp (tracks when data was last modified)
ALTER TABLE protocol_memory
ADD COLUMN IF NOT EXISTS last_modified_at TIMESTAMPTZ DEFAULT NOW();

-- Add index on version for faster queries
CREATE INDEX IF NOT EXISTS idx_protocol_memory_version
ON protocol_memory(user_id, profile_id, version);

-- Update existing rows to have version = 1 and last_modified_at = updated_at
UPDATE protocol_memory
SET
    version = 1,
    last_modified_at = updated_at
WHERE version IS NULL;
