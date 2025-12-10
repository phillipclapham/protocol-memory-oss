// Protocol Memory - Public Profile API
// Session 21c: API & UI Integration
// Returns public profile data for a given username

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// CORS headers
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Gravatar URL generator
async function getGravatarUrl(email: string, size = 256): Promise<string> {
  if (!email) return '';

  // Normalize email (lowercase, trimmed)
  const normalized = email.toLowerCase().trim();

  // Generate SHA-256 hash
  const msgBuffer = new TextEncoder().encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

  // Return Gravatar URL with identicon fallback
  return `https://www.gravatar.com/avatar/${hash}?s=${size}&d=identicon`;
}

// Rate limiting (simple in-memory, ephemeral)
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();
const RATE_LIMIT_ANON = 100; // requests per hour for anonymous
const RATE_LIMIT_AUTH = 1000; // requests per hour for authenticated

function checkRateLimit(ip: string, isAuthenticated: boolean): boolean {
  const now = Date.now();
  const limit = isAuthenticated ? RATE_LIMIT_AUTH : RATE_LIMIT_ANON;
  const resetTime = now + (60 * 60 * 1000); // 1 hour from now

  const entry = rateLimitMap.get(ip);

  if (!entry || entry.resetTime < now) {
    // New entry or expired
    rateLimitMap.set(ip, { count: 1, resetTime });
    return true;
  }

  if (entry.count >= limit) {
    return false; // Rate limit exceeded
  }

  entry.count++;
  return true;
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Extract username from URL
    const url = new URL(req.url);
    const pathParts = url.pathname.split('/');
    const username = pathParts[pathParts.length - 1];

    if (!username) {
      return new Response(
        JSON.stringify({ error: 'Username required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Rate limiting
    const ip = req.headers.get('x-forwarded-for') || 'unknown';
    const authHeader = req.headers.get('authorization');
    const isAuthenticated = !!authHeader;

    if (!checkRateLimit(ip, isAuthenticated)) {
      return new Response(
        JSON.stringify({ error: 'Rate limit exceeded. Try again later.' }),
        {
          status: 429,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
            'Retry-After': '3600' // 1 hour
          }
        }
      );
    }

    // Initialize Supabase client with service_role key for auth.admin access
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Fetch public profile with seeds and contexts using database function
    const normalizedUsername = username.toLowerCase();
    console.log('🔍 Fetching profile for username:', normalizedUsername);

    const { data, error } = await supabase
      .rpc('get_public_profile_with_content', { username: normalizedUsername });

    console.log('📊 RPC Response:', { data, error, dataLength: data?.length });

    if (error) {
      console.error('❌ Database error:', error);
      return new Response(
        JSON.stringify({ error: 'Profile not found', debug: error.message }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!data || data.length === 0) {
      console.log('⚠️ No profile found for username:', normalizedUsername);
      return new Response(
        JSON.stringify({ error: 'Profile not found or not public' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('✅ Profile found:', { username: normalizedUsername, profileName: data[0].profile_name });

    const profile = data[0];
    console.log('📋 Profile data:', JSON.stringify(profile, null, 2));

    // Generate Gravatar URL from user's email
    let avatarUrl = '';
    const userId = profile.user_id; // Use user_id (auth.users ID), NOT profile_id

    console.log('🔍 User ID extracted:', userId);
    console.log('🔍 User ID type:', typeof userId);
    console.log('🔍 User ID is truthy?:', !!userId);

    if (userId) {
      console.log('🔑 Attempting auth.admin.getUserById with userId:', userId);

      try {
        const { data: userData, error: userError } = await supabase.auth.admin.getUserById(userId);

        console.log('👤 Auth lookup complete:', {
          hasData: !!userData,
          hasUser: !!userData?.user,
          hasEmail: !!userData?.user?.email,
          email: userData?.user?.email ? '***@' + userData.user.email.split('@')[1] : 'none',
          errorMessage: userError?.message,
          errorDetails: userError
        });

        if (!userError && userData?.user?.email) {
          console.log('📧 Email found, generating Gravatar...');
          avatarUrl = await getGravatarUrl(userData.user.email, 256);
          console.log('🖼️ Gravatar URL generated:', avatarUrl);
        } else if (userError) {
          console.error('❌ Auth error:', JSON.stringify(userError, null, 2));
        } else {
          console.error('❌ No email found for user');
        }
      } catch (error) {
        console.error('💥 Exception during auth lookup:', error);
      }
    } else {
      console.error('❌ No profile_id in profile data');
    }

    // Phase C: Read visibility flags (default to true for backwards compatibility)
    const publicFields = profile.public_fields || {};
    const visibility = publicFields.visibility || {};

    // Default all visibility flags to true if not explicitly set
    // This ensures existing profiles continue working (backwards compat)
    const showCurrentState = visibility.show_current_state !== false;
    const showAbout = visibility.show_about !== false;
    const showSeeds = visibility.show_seeds !== false;
    const showContexts = visibility.show_contexts !== false;

    // Build filtered fields object based on visibility flags
    const filteredFields: Record<string, unknown> = {};

    if (showCurrentState && publicFields.current_state) {
      filteredFields.current_state = publicFields.current_state;
    }

    // show_about controls BOTH identity and about sections (merged UX, separate data)
    if (showAbout) {
      if (publicFields.identity) filteredFields.identity = publicFields.identity;
      if (publicFields.about) filteredFields.about = publicFields.about;
    }

    // Return only visible public fields, seeds, and contexts
    const response = {
      username: profile.profile_name, // Use profile name, not username (PII)
      avatar_url: showAbout ? avatarUrl : '',  // Only show avatar when About is visible
      fields: filteredFields,
      custom_bio: profile.custom_bio || '',
      last_updated: profile.last_updated,
      seeds: showSeeds ? (profile.seeds || []) : [],
      contexts: showContexts ? (profile.contexts || []) : []
    };

    return new Response(
      JSON.stringify(response),
      {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=30', // SEEDS SYNC BUG FIX: Cache for 30 seconds (was 5 min) - faster updates for website
        }
      }
    );

  } catch (error) {
    console.error('Unexpected error:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
