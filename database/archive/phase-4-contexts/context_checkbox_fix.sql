-- Fix for context checkbox state per profile
-- Session 17a hotfix: Ensure checkbox state is saved per-profile
-- Updated Session 17f: Include category_id in return

-- Drop existing function if changing return type
DROP FUNCTION IF EXISTS get_all_user_contexts_with_profile_state(UUID, UUID);

-- Function to get ALL user contexts with profile-specific inclusion state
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
  is_included BOOLEAN,  -- Will be NULL if not linked to profile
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
    pc.is_included,  -- From junction table, NULL if not linked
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

-- Grant permissions
GRANT EXECUTE ON FUNCTION get_all_user_contexts_with_profile_state(UUID, UUID) TO authenticated;