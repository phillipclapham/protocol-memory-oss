// Protocol Memory - OpenRouter Chat Completion API Proxy
// Phase 6B-C4: Edge Function for OpenRouter API with SSE passthrough
// Pattern: BYOK (Bring Your Own Key) - user's API key sent per-request
// Note: OpenRouter uses OpenAI-compatible API format

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

// CORS headers - match existing edge functions
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// OpenRouter Chat Completion API endpoint
const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';

// Request body interface (OpenAI-compatible)
interface ChatRequest {
  messages: Array<{ role: 'system' | 'user' | 'assistant' | 'tool'; content: string | Array<unknown>; tool_call_id?: string }>;
  model: string;
  apiKey: string;
  max_tokens?: number;
  stream?: boolean;
  temperature?: number;
  top_p?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  // Tool support (OpenAI format)
  tools?: Array<{
    type: 'function';
    function: {
      name: string;
      description: string;
      parameters: Record<string, unknown>;
    };
  }>;
  tool_choice?: 'auto' | 'none' | 'required' | { type: 'function'; function: { name: string } };
}

// Validate OpenRouter API key format
function isValidOpenRouterKey(key: string): boolean {
  // OpenRouter keys start with sk-or- (typically sk-or-v1-)
  return typeof key === 'string' && key.startsWith('sk-or-');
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

    if (!isValidOpenRouterKey(body.apiKey)) {
      return new Response(
        JSON.stringify({ error: 'Invalid API key format. OpenRouter keys start with sk-or-' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Build OpenRouter API request (OpenAI-compatible format)
    const openrouterRequest: Record<string, unknown> = {
      model: body.model,
      messages: body.messages,
      stream: body.stream !== false, // Default to streaming
    };

    // Add max_tokens if specified
    // Note: OpenRouter accepts both max_tokens and max_completion_tokens
    if (body.max_tokens !== undefined) {
      openrouterRequest.max_tokens = body.max_tokens;
    }

    // Add temperature if specified
    if (body.temperature !== undefined) {
      openrouterRequest.temperature = body.temperature;
    }

    // Add top_p if specified
    if (body.top_p !== undefined) {
      openrouterRequest.top_p = body.top_p;
    }

    // Add frequency_penalty if specified
    if (body.frequency_penalty !== undefined) {
      openrouterRequest.frequency_penalty = body.frequency_penalty;
    }

    // Add presence_penalty if specified
    if (body.presence_penalty !== undefined) {
      openrouterRequest.presence_penalty = body.presence_penalty;
    }

    // Add tools if provided
    if (body.tools && body.tools.length > 0) {
      openrouterRequest.tools = body.tools;
    }

    // Add tool_choice if provided
    if (body.tool_choice) {
      openrouterRequest.tool_choice = body.tool_choice;
    }

    console.log('📤 Calling OpenRouter API:', {
      model: body.model,
      messageCount: body.messages.length,
      stream: openrouterRequest.stream,
      max_tokens: openrouterRequest.max_tokens,
      temperature: openrouterRequest.temperature,
      toolCount: body.tools?.length || 0,
      toolChoice: body.tool_choice || 'auto'
    });

    // Make request to OpenRouter API
    // Include optional headers for app identification
    const openrouterResponse = await fetch(OPENROUTER_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${body.apiKey}`,
        'HTTP-Referer': 'https://protocolmemory.com',
        'X-Title': 'Protocol Memory',
      },
      body: JSON.stringify(openrouterRequest),
    });

    // Check for OpenRouter API errors
    if (!openrouterResponse.ok) {
      const errorText = await openrouterResponse.text();
      console.error('❌ OpenRouter API error:', openrouterResponse.status, errorText);

      // Parse error if JSON
      let errorMessage = errorText;
      try {
        const errorJson = JSON.parse(errorText);
        errorMessage = errorJson.error?.message || errorJson.error || errorText;
      } catch {
        // Keep original error text
      }

      // Map OpenRouter error codes to user-friendly messages
      let userMessage = errorMessage;
      if (openrouterResponse.status === 401) {
        userMessage = 'Invalid API key. Please check your OpenRouter API key in Settings.';
      } else if (openrouterResponse.status === 402) {
        userMessage = 'Insufficient credits. Please add credits to your OpenRouter account.';
      } else if (openrouterResponse.status === 429) {
        userMessage = 'Rate limit exceeded. Please wait a moment and try again.';
      } else if (openrouterResponse.status === 400) {
        userMessage = `Request error: ${errorMessage}`;
      } else if (openrouterResponse.status === 500 || openrouterResponse.status === 503) {
        userMessage = 'OpenRouter is temporarily unavailable. Please try again in a few moments.';
      } else if (openrouterResponse.status === 404) {
        userMessage = `Model not found: ${body.model}. Please check the model name.`;
      }

      return new Response(
        JSON.stringify({
          error: userMessage,
          status: openrouterResponse.status,
          details: errorMessage
        }),
        {
          status: openrouterResponse.status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      );
    }

    // For streaming responses, pass through the SSE stream directly
    if (openrouterRequest.stream) {
      console.log('✅ Streaming response from OpenRouter');

      // Pass through the response body as-is (SSE passthrough)
      return new Response(openrouterResponse.body, {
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
    const result = await openrouterResponse.json();
    console.log('✅ Non-streaming response from OpenRouter:', {
      model: result.model,
      finishReason: result.choices?.[0]?.finish_reason,
      promptTokens: result.usage?.prompt_tokens,
      completionTokens: result.usage?.completion_tokens,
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
