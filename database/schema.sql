-- Protocol Memory Database Schema
-- Run this in your Supabase SQL Editor to create the database structure

-- Create the main protocol_memory table
CREATE TABLE protocol_memory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  base_data JSONB DEFAULT '{}',
  custom_contexts JSONB DEFAULT '[]',
  metadata JSONB DEFAULT '{}',
  profile_type TEXT DEFAULT 'default',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security
ALTER TABLE protocol_memory ENABLE ROW LEVEL SECURITY;

-- Create policy for users to access only their own data
CREATE POLICY "Users can CRUD own protocol_memory"
  ON protocol_memory FOR ALL
  USING (auth.uid() = user_id);

-- Create indexes for performance
CREATE INDEX idx_protocol_memory_user_id ON protocol_memory(user_id);
CREATE INDEX idx_protocol_memory_profile_type ON protocol_memory(profile_type);
CREATE INDEX idx_protocol_memory_updated_at ON protocol_memory(updated_at);

-- Function to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Trigger to call the function on update
CREATE TRIGGER update_protocol_memory_updated_at
  BEFORE UPDATE ON protocol_memory
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Grant permissions
GRANT ALL ON protocol_memory TO authenticated;
GRANT ALL ON protocol_memory TO service_role;