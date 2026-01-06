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

// Request body interface (Model Settings Session - extended, Tool Infrastructure Session - tools)
interface ChatRequest {
  messages: Array<{ role: 'user' | 'assistant'; content: string | Array<unknown> }>;
  model: string;
  apiKey: string;
  system?: Array<{ type: 'text'; text: string; cache_control?: { type: 'ephemeral' } }> | string;
  max_tokens?: number;
  stream?: boolean;
  // Model Settings Session - new parameters
  temperature?: number;
  top_p?: number;
  thinking?: { type: 'enabled' | 'disabled'; budget_tokens?: number };
  effort?: 'high' | 'medium' | 'low'; // Opus 4.5 only, requires beta header
  // Tool Infrastructure Session - tools parameter
  tools?: Array<{
    name: string;
    description: string;
    input_schema: {
      type: 'object';
      properties: Record<string, unknown>;
      required?: string[];
    };
  }>;
  // Tool Infrastructure Part C - tool_choice parameter
  tool_choice?: { type: 'auto' | 'any' | 'tool'; name?: string };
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

    // Model Settings Session - add temperature (not compatible with thinking)
    if (body.temperature !== undefined && !body.thinking) {
      claudeRequest.temperature = body.temperature;
    }

    // Model Settings Session - add top_p (not compatible with temperature)
    if (body.top_p !== undefined && body.temperature === undefined && !body.thinking) {
      claudeRequest.top_p = body.top_p;
    }

    // Model Settings Session - add extended thinking
    if (body.thinking && body.thinking.type === 'enabled') {
      claudeRequest.thinking = body.thinking;
    }

    // Model Settings Session - add effort (Opus 4.5 only)
    // API structure: output_config: { effort: "high"|"medium"|"low" }
    if (body.effort && body.model.includes('opus')) {
      claudeRequest.output_config = { effort: body.effort };
    }

    // Tool Infrastructure Session - add tools if provided
    if (body.tools && body.tools.length > 0) {
      claudeRequest.tools = body.tools;
    }

    // Tool Infrastructure Part C - add tool_choice if provided
    if (body.tool_choice) {
      claudeRequest.tool_choice = body.tool_choice;
    }

    // Build headers - add beta header if effort is used
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-api-key': body.apiKey,
      'anthropic-version': CLAUDE_API_VERSION,
    };

    // Effort requires beta header (verified Dec 30, 2025)
    if (body.effort && body.model.includes('opus')) {
      headers['anthropic-beta'] = 'effort-2025-11-24';
    }

    console.log('📤 Calling Claude API:', {
      model: body.model,
      messageCount: body.messages.length,
      hasSystem: !!body.system,
      stream: claudeRequest.stream,
      max_tokens: claudeRequest.max_tokens,
      temperature: claudeRequest.temperature,
      thinking: !!claudeRequest.thinking,
      effort: body.effort,
      hasBetaHeader: !!headers['anthropic-beta'],
      toolCount: body.tools?.length || 0,
      toolChoice: body.tool_choice?.type || 'auto'
    });

    // Make request to Claude API
    const claudeResponse = await fetch(CLAUDE_API_URL, {
      method: 'POST',
      headers,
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
