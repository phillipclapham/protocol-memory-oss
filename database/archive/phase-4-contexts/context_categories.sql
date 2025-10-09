-- Protocol Memory - Context Categories Database Migration
-- Session 17b: Add category system to support template organization
-- Run this in Supabase SQL Editor

-- Create categories table for organizing contexts
CREATE TABLE IF NOT EXISTS context_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(100) UNIQUE NOT NULL,
  icon VARCHAR(50),
  description TEXT,
  is_system BOOLEAN DEFAULT true,
  display_order INTEGER,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Insert system categories
INSERT INTO context_categories (name, slug, icon, display_order, description) VALUES
  ('Professional', 'professional', '💼', 1, 'Work-related contexts for productivity and communication'),
  ('Creative', 'creative', '🎨', 2, 'Contexts for ideation, storytelling, and artistic expression'),
  ('Technical', 'technical', '⚙️', 3, 'Development, debugging, and technical analysis contexts'),
  ('Personal', 'personal', '👤', 4, 'Life management, journaling, and personal growth contexts'),
  ('Cognitive', 'cognitive', '🧠', 5, 'Focus, learning, and thinking enhancement contexts')
ON CONFLICT (slug) DO NOTHING;

-- Add category fields to contexts table
ALTER TABLE contexts
  ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES context_categories(id),
  ADD COLUMN IF NOT EXISTS is_template BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS template_source UUID REFERENCES contexts(id);

-- Create index for better query performance
CREATE INDEX IF NOT EXISTS idx_contexts_category ON contexts(category_id);
CREATE INDEX IF NOT EXISTS idx_contexts_is_template ON contexts(is_template);

-- Grant permissions for authenticated users
GRANT ALL ON context_categories TO authenticated;
GRANT SELECT ON context_categories TO anon;

-- Add RLS policies for categories
ALTER TABLE context_categories ENABLE ROW LEVEL SECURITY;

-- Everyone can read categories (they're system-defined)
CREATE POLICY "Categories are viewable by everyone"
  ON context_categories FOR SELECT
  USING (true);

-- Only admins can modify categories (future-proofing)
CREATE POLICY "Only admins can modify categories"
  ON context_categories FOR ALL
  USING (false)
  WITH CHECK (false);

-- Update existing contexts RLS to include category info
-- This ensures category data is included when fetching contexts

-- Success message
DO $$
BEGIN
  RAISE NOTICE 'Context categories structure created successfully!';
  RAISE NOTICE 'Categories added: Professional, Creative, Technical, Personal, Cognitive';
  RAISE NOTICE 'Contexts table updated with category support';
END $$;