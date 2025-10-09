-- Seed context categories with proper UUIDs
INSERT INTO context_categories (id, slug, name, icon, display_order) VALUES
  ('550e8400-e29b-41d4-a716-446655440001', 'professional', 'Professional', '💼', 1),
  ('550e8400-e29b-41d4-a716-446655440002', 'creative', 'Creative', '🎨', 2),
  ('550e8400-e29b-41d4-a716-446655440003', 'technical', 'Technical', '⚙️', 3),
  ('550e8400-e29b-41d4-a716-446655440004', 'personal', 'Personal', '👤', 4),
  ('550e8400-e29b-41d4-a716-446655440005', 'cognitive', 'Cognitive', '🧠', 5)
ON CONFLICT (id) DO NOTHING;