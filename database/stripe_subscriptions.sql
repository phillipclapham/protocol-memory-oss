-- Stripe Subscriptions Schema
-- Session 23: Stripe Integration
-- Date: December 5, 2025
--
-- Prerequisites: profile_limits table must exist (created in Phase 3)
--
-- This migration creates:
--   1. subscriptions table for Stripe data
--   2. Trigger to sync subscription status → profile_limits
--   3. Helper function is_pro_user()
--
-- Usage: Run in Supabase SQL Editor

-- ============================================
-- STEP 1: Create subscriptions table
-- ============================================

CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_customer_id VARCHAR(255) NOT NULL,
  stripe_subscription_id VARCHAR(255) UNIQUE,
  stripe_price_id VARCHAR(255),
  status VARCHAR(50) NOT NULL DEFAULT 'incomplete',
  -- Possible statuses: active, canceled, incomplete, incomplete_expired,
  -- past_due, trialing, unpaid, paused
  current_period_start TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),

  -- One subscription per user
  CONSTRAINT subscriptions_user_unique UNIQUE(user_id)
);

-- ============================================
-- STEP 2: Create indexes
-- ============================================

CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id
  ON subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_stripe_customer_id
  ON subscriptions(stripe_customer_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status
  ON subscriptions(status);

-- ============================================
-- STEP 3: Enable RLS
-- ============================================

ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;

-- Users can read their own subscription (for UI display)
CREATE POLICY "Users can read own subscription"
  ON subscriptions FOR SELECT
  USING (auth.uid() = user_id);

-- No INSERT/UPDATE/DELETE policies for authenticated users
-- Only service_role (webhooks) can write - bypasses RLS automatically

-- ============================================
-- STEP 4: Updated_at trigger
-- ============================================

-- Use existing update_updated_at_column() function if it exists
-- Otherwise create it
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_subscriptions_updated_at
  BEFORE UPDATE ON subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- STEP 5: Sync trigger - subscriptions → profile_limits
-- ============================================

-- When subscription changes, update profile_limits to match
CREATE OR REPLACE FUNCTION sync_subscription_to_profile_limits()
RETURNS TRIGGER AS $$
DECLARE
  new_tier VARCHAR(20);
  new_max_profiles INTEGER;
BEGIN
  -- Determine tier based on subscription status
  IF NEW.status = 'active' OR NEW.status = 'trialing' THEN
    new_tier := 'pro';
    new_max_profiles := 999; -- Effectively unlimited
  ELSE
    new_tier := 'free';
    new_max_profiles := 1;
  END IF;

  -- Upsert into profile_limits
  INSERT INTO profile_limits (user_id, tier, max_profiles, updated_at)
  VALUES (NEW.user_id, new_tier, new_max_profiles, NOW())
  ON CONFLICT (user_id) DO UPDATE SET
    tier = new_tier,
    max_profiles = new_max_profiles,
    updated_at = NOW();

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger on INSERT and UPDATE
CREATE TRIGGER sync_subscription_tier
  AFTER INSERT OR UPDATE ON subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION sync_subscription_to_profile_limits();

-- ============================================
-- STEP 6: Helper function
-- ============================================

-- Quick check if user has active Pro subscription
CREATE OR REPLACE FUNCTION is_pro_user(user_uuid UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM subscriptions
    WHERE user_id = user_uuid
    AND (status = 'active' OR status = 'trialing')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute to authenticated users
GRANT EXECUTE ON FUNCTION is_pro_user(UUID) TO authenticated;

-- ============================================
-- STEP 7: Grant permissions
-- ============================================

GRANT SELECT ON subscriptions TO authenticated;
GRANT ALL ON subscriptions TO service_role;

-- ============================================
-- VERIFICATION
-- ============================================

DO $$
BEGIN
  RAISE NOTICE '========================================';
  RAISE NOTICE 'Stripe Subscriptions Schema Complete';
  RAISE NOTICE '========================================';
  RAISE NOTICE '';
  RAISE NOTICE 'Created:';
  RAISE NOTICE '  - subscriptions table';
  RAISE NOTICE '  - sync_subscription_to_profile_limits() trigger';
  RAISE NOTICE '  - is_pro_user() helper function';
  RAISE NOTICE '';
  RAISE NOTICE 'Next steps:';
  RAISE NOTICE '  1. Deploy Edge Functions';
  RAISE NOTICE '  2. Set Stripe secrets via supabase secrets set';
  RAISE NOTICE '  3. Configure webhook in Stripe Dashboard';
END $$;
