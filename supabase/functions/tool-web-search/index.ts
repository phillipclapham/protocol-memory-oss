// Protocol Memory - Tool: Web Search (Tavily API Proxy)
// Tool Infrastructure Part B: Edge function for web search via Tavily
// Pattern: BYOK - user's Tavily API key sent per-request

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

// CORS headers - match existing edge functions
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// Tavily API endpoint
const TAVILY_API_URL = 'https://api.tavily.com/search';

// Request interface
interface SearchRequest {
  query: string;
  apiKey: string;           // User's Tavily key (BYOK)
  maxResults?: number;      // Default: 5
  searchDepth?: 'basic' | 'advanced';  // Default: 'basic'
}

// Tavily response types
interface TavilyResult {
  title: string;
  url: string;
  content: string;
  score: number;
}

interface TavilyResponse {
  answer?: string;
  results: TavilyResult[];
}

// Validate Tavily API key format
function isValidTavilyKey(key: string): boolean {
  return typeof key === 'string' && key.startsWith('tvly-');
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  // Only allow POST
  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: 'Method not allowed' }),
      { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  try {
    // Parse request body
    const body: SearchRequest = await req.json();

    // Validate required fields
    if (!body.query || typeof body.query !== 'string' || body.query.trim() === '') {
      return new Response(
        JSON.stringify({ error: 'query is required and must be a non-empty string' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!body.apiKey) {
      return new Response(
        JSON.stringify({ error: 'Tavily API key is required. Add one in Settings → Account Settings → Chat API Keys.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!isValidTavilyKey(body.apiKey)) {
      return new Response(
        JSON.stringify({ error: 'Invalid API key format. Tavily keys start with tvly-' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Set defaults
    const maxResults = body.maxResults || 5;
    const searchDepth = body.searchDepth || 'basic';

    console.log('🔍 Tavily search request:', {
      query: body.query.substring(0, 50) + (body.query.length > 50 ? '...' : ''),
      maxResults,
      searchDepth
    });

    // Call Tavily API
    const tavilyResponse = await fetch(TAVILY_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        api_key: body.apiKey,
        query: body.query,
        search_depth: searchDepth,
        include_answer: true,
        include_raw_content: false,
        max_results: maxResults
      })
    });

    // Handle Tavily API errors
    if (!tavilyResponse.ok) {
      const errorText = await tavilyResponse.text();
      console.error('❌ Tavily API error:', tavilyResponse.status, errorText);

      // Map Tavily error codes to user-friendly messages
      if (tavilyResponse.status === 401) {
        return new Response(
          JSON.stringify({ error: 'Invalid Tavily API key. Please check your key in Settings.' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (tavilyResponse.status === 429) {
        return new Response(
          JSON.stringify({ error: 'Tavily rate limit reached. Please wait a moment and try again.' }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({ error: 'Search failed. Please try again.' }),
        { status: tavilyResponse.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Parse successful response
    const data: TavilyResponse = await tavilyResponse.json();

    console.log('✅ Tavily search complete:', {
      hasAnswer: !!data.answer,
      resultCount: data.results?.length || 0
    });

    // Format response for the AI
    const response = {
      answer: data.answer || null,
      results: (data.results || []).map((r: TavilyResult) => ({
        title: r.title,
        url: r.url,
        content: r.content,
        score: r.score
      }))
    };

    return new Response(
      JSON.stringify(response),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('💥 tool-web-search error:', error);

    // Handle JSON parse errors
    if (error instanceof SyntaxError) {
      return new Response(
        JSON.stringify({ error: 'Invalid request body. Expected JSON.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ error: 'Internal error during search' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
