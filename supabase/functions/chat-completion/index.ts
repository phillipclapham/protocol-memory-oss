// Protocol Memory - Chat Completion API Proxy
// Phase 6B-B1: Edge Function for Claude API with SSE passthrough
// Pattern: BYOK (Bring Your Own Key) - user's API key sent per-request

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

// CORS headers - allow browser requests
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// Claude API endpoint
const CLAUDE_API_URL = 'https://api.anthropic.com/v1/messages';
const CLAUDE_API_VERSION = '2023-06-01';

// Request body interface
interface ChatRequest {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  model: string;
  apiKey: string;
  system?: Array<{ type: 'text'; text: string; cache_control?: { type: 'ephemeral' } }> | string;
  max_tokens?: number;
  stream?: boolean;
}

// Validate API key format
function isValidClaudeKey(key: string): boolean {
  // Claude keys start with sk-ant-api03- or sk-ant-
  return typeof key === 'string' && key.startsWith('sk-ant-');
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
    const body: ChatRequest = await req.json();

    // Validate required fields
    if (!body.messages || !Array.isArray(body.messages) || body.messages.length === 0) {
      return new Response(
        JSON.stringify({ error: 'messages array is required and must not be empty' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!body.model || typeof body.model !== 'string') {
      return new Response(
        JSON.stringify({ error: 'model is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!body.apiKey) {
      return new Response(
        JSON.stringify({ error: 'apiKey is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!isValidClaudeKey(body.apiKey)) {
      return new Response(
        JSON.stringify({ error: 'Invalid API key format. Claude keys start with sk-ant-' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Build Claude API request
    const claudeRequest: Record<string, unknown> = {
      model: body.model,
      messages: body.messages,
      max_tokens: body.max_tokens || 4096,
      stream: body.stream !== false, // Default to streaming
    };

    // Add system prompt if provided
    // Can be string (simple) or array with cache_control (for prompt caching)
    if (body.system) {
      claudeRequest.system = body.system;
    }

    console.log('📤 Calling Claude API:', {
      model: body.model,
      messageCount: body.messages.length,
      hasSystem: !!body.system,
      stream: claudeRequest.stream,
      max_tokens: claudeRequest.max_tokens
    });

    // Make request to Claude API
    const claudeResponse = await fetch(CLAUDE_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': body.apiKey,
        'anthropic-version': CLAUDE_API_VERSION,
      },
      body: JSON.stringify(claudeRequest),
    });

    // Check for Claude API errors
    if (!claudeResponse.ok) {
      const errorText = await claudeResponse.text();
      console.error('❌ Claude API error:', claudeResponse.status, errorText);

      // Parse error if JSON
      let errorMessage = errorText;
      try {
        const errorJson = JSON.parse(errorText);
        errorMessage = errorJson.error?.message || errorText;
      } catch {
        // Keep original error text
      }

      // Map Claude error codes to user-friendly messages
      let userMessage = errorMessage;
      if (claudeResponse.status === 401) {
        userMessage = 'Invalid API key. Please check your Claude API key in Settings.';
      } else if (claudeResponse.status === 429) {
        userMessage = 'Rate limit exceeded. Please wait a moment and try again.';
      } else if (claudeResponse.status === 400) {
        userMessage = `Request error: ${errorMessage}`;
      } else if (claudeResponse.status === 529) {
        userMessage = 'Claude API is temporarily overloaded. Please try again in a few moments.';
      }

      return new Response(
        JSON.stringify({
          error: userMessage,
          status: claudeResponse.status,
          details: errorMessage
        }),
        {
          status: claudeResponse.status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      );
    }

    // For streaming responses, pass through the SSE stream directly
    if (claudeRequest.stream) {
      console.log('✅ Streaming response from Claude');

      // Pass through the response body as-is (SSE passthrough)
      return new Response(claudeResponse.body, {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
        }
      });
    }

    // For non-streaming responses, return JSON
    const result = await claudeResponse.json();
    console.log('✅ Non-streaming response from Claude:', {
      stopReason: result.stop_reason,
      inputTokens: result.usage?.input_tokens,
      outputTokens: result.usage?.output_tokens,
    });

    return new Response(
      JSON.stringify(result),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );

  } catch (error) {
    console.error('💥 Unexpected error:', error);

    return new Response(
      JSON.stringify({
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error'
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
