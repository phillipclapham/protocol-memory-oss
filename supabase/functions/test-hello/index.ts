// Test Hello Function - Bug #1 Investigation
// Session 21M: Verify Supabase Edge Functions platform works

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

serve(async (req) => {
  console.log('🚀 Test function invoked');

  return new Response(
    JSON.stringify({
      message: 'Hello World',
      timestamp: new Date().toISOString(),
      hasAuth: !!req.headers.get('authorization')
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      }
    }
  );
});
