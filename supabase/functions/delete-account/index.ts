// Protocol Memory - Delete Account Edge Function
// Session 21k: Account Management
// Handles complete account deletion with proper cleanup
// Session 21M: Fixed - converted to serve() syntax to resolve timeout issue

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

/**
 * Delete Account Edge Function
 *
 * Security:
 * - Verifies user is deleting their own account
 * - Uses service_role key (server-side only)
 * - Cascades deletion to all related data
 *
 * Steps:
 * 1. Verify authentication
 * 2. Verify user is deleting their own account
 * 3. Delete user's profiles (CASCADE handles contexts/seeds)
 * 4. Delete user from auth.users
 */
serve(async (req: Request) => {
  console.log('🚀 Delete account function invoked');

  // CORS headers
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    console.log('✅ CORS preflight handled');
    return new Response('ok', { headers: corsHeaders });
  }

  console.log('📝 Processing DELETE request');

  try {
    console.log('🔑 Getting environment variables');
    // Get Supabase environment variables
    // SUPABASE_URL and SUPABASE_ANON_KEY are provided automatically by Supabase
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

    // SERVICE_ROLE_KEY must be set manually (without SUPABASE_ prefix)
    const supabaseServiceKey = Deno.env.get('SERVICE_ROLE_KEY')!;

    console.log('✅ Environment variables loaded', {
      hasUrl: !!supabaseUrl,
      hasAnonKey: !!supabaseAnonKey,
      hasServiceKey: !!supabaseServiceKey
    });

    // Create client for verifying auth token
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: { Authorization: req.headers.get('Authorization')! },
      },
    });

    // Verify user is authenticated
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      );
    }

    const userId = user.id;

    console.log(`🗑️ Deleting account for user: ${userId}`);

    // Create admin client with service_role key
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    // Step 1: Delete all user's profiles
    // CASCADE will automatically delete:
    // - context_items (via profile_id FK)
    // - conversation_seeds (via profile_id FK)
    const { error: profilesError } = await supabaseAdmin
      .from('profiles')
      .delete()
      .eq('user_id', userId);

    if (profilesError) {
      console.error('Failed to delete profiles:', profilesError);
      return new Response(
        JSON.stringify({
          error: 'Failed to delete user data',
          details: profilesError.message
        }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      );
    }

    console.log(`✅ Deleted profiles for user: ${userId}`);

    // Step 2: Delete user from auth.users
    // This also triggers CASCADE for any remaining FK relationships
    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(
      userId
    );

    if (deleteError) {
      console.error('Failed to delete auth user:', deleteError);
      return new Response(
        JSON.stringify({
          error: 'Failed to delete account',
          details: deleteError.message
        }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      );
    }

    console.log(`✅ Successfully deleted account: ${userId}`);

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Account deleted successfully'
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );

  } catch (error) {
    console.error('Delete account error:', error);
    return new Response(
      JSON.stringify({
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error'
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});
