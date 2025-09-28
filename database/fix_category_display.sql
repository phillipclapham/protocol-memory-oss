-- Fix Category Display Issue - Session 17f Hotfix
-- Run this in Supabase SQL Editor to fix contexts showing as Uncategorized

-- Drop the existing function first (required when changing return type)
DROP FUNCTION IF EXISTS get_all_user_contexts_with_profile_state(UUID, UUID);

-- Recreate the function with category_id included in the return
CREATE OR REPLACE FUNCTION get_all_user_contexts_with_profile_state(
  user_id_param UUID,
  profile_id_param UUID
)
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
  last_used TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE,
  category_id UUID  -- Add category_id to return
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
    pc.is_included,
    COALESCE(pc.order_position, 999) as order_position,
    c.tags,
    c.usage_count,
    c.last_used,
    c.created_at,
    c.updated_at,
    c.category_id  -- Include category_id in select
  FROM contexts c
  LEFT JOIN profile_contexts pc
    ON c.id = pc.context_id
    AND pc.profile_id = profile_id_param
  WHERE c.user_id = user_id_param
  ORDER BY
    COALESCE(pc.order_position, 999),
    c.name;
END;
$$ LANGUAGE plpgsql;

-- Re-grant permissions after recreating the function
GRANT EXECUTE ON FUNCTION get_all_user_contexts_with_profile_state(UUID, UUID) TO authenticated;

-- Success message
DO $$
BEGIN
  RAISE NOTICE 'Category display fix applied successfully!';
  RAISE NOTICE 'Contexts will now display in their proper categories.';
END $$;