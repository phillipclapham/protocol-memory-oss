-- Protocol Memory: Automatic History Cleanup for Free Tier Users
-- Created: Dec 22, 2025
-- Purpose: Delete profile history older than 90 days for Free tier users
-- Pro tier users retain unlimited history

-- NOTE: This requires pg_cron extension to be enabled in Supabase
-- Dashboard > Project Settings > Database > Extensions > pg_cron

-- Enable pg_cron if not already enabled (run in SQL editor with admin privileges)
-- CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Create the cleanup function
CREATE OR REPLACE FUNCTION cleanup_old_profile_history()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    deleted_count INTEGER;
    cutoff_date TIMESTAMPTZ := NOW() - INTERVAL '90 days';
BEGIN
    -- Delete old history for Free tier users only
    -- Pro users (subscription_tier = 'pro' or 'premium') keep unlimited history
    DELETE FROM profile_history
    WHERE created_at < cutoff_date
    AND profile_id IN (
        SELECT p.id
        FROM profiles p
        JOIN auth.users u ON p.user_id = u.id
        WHERE COALESCE(u.raw_app_meta_data->>'subscription_tier', 'free') = 'free'
    );

    GET DIAGNOSTICS deleted_count = ROW_COUNT;

    -- Log cleanup (optional - creates a log entry)
    RAISE NOTICE 'Profile history cleanup completed: % snapshots deleted (older than %)',
        deleted_count, cutoff_date;
END;
$$;

-- Grant execute permission to the postgres role (for cron)
GRANT EXECUTE ON FUNCTION cleanup_old_profile_history() TO postgres;

-- Schedule the cleanup job to run weekly (every Sunday at 3:00 AM UTC)
-- Uncomment and run this after enabling pg_cron extension:
/*
SELECT cron.schedule(
    'cleanup-profile-history',           -- job name
    '0 3 * * 0',                          -- cron expression: Sunday 3 AM UTC
    'SELECT cleanup_old_profile_history()'
);
*/

-- To view scheduled jobs:
-- SELECT * FROM cron.job;

-- To unschedule:
-- SELECT cron.unschedule('cleanup-profile-history');

-- Manual execution (for testing):
-- SELECT cleanup_old_profile_history();

-- NOTES:
-- 1. This function only deletes history for FREE tier users
-- 2. Pro/Premium users retain unlimited history (no automatic deletion)
-- 3. Users can still manually delete their history via the UI
-- 4. The 90-day retention aligns with UI messaging in the Manage History panel
-- 5. If pg_cron is not available, this can be run via a Supabase Edge Function
--    on a schedule, or via an external cron service

-- Alternative: Create an Edge Function for cleanup (if pg_cron unavailable)
-- See: supabase/functions/cleanup-history/index.ts
