// Protocol Memory - OpenAI Chat Completion API Proxy
// Phase 6B-C2: Edge Function for OpenAI API with SSE passthrough
// Pattern: BYOK (Bring Your Own Key) - user's API key sent per-request

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

// CORS headers - match existing edge functions
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// OpenAI Chat Completion API endpoint
const OPENAI_API_URL = 'https://api.openai.com/v1/chat/completions';

// Request body interface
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
  // GPT-5/o-series reasoning parameters
  reasoning_effort?: 'xhigh' | 'high' | 'medium' | 'low' | 'minimal' | 'none';
  verbosity?: 'high' | 'medium' | 'low';
  // Tool support
  tools?: Array<{
    type: 'function';
    function: {
      name: string;
      description: string;
      parameters: Record<string, unknown>;
    };
  }>;
  tool_choice?: 'auto' | 'none' | { type: 'function'; function: { name: string } };
}

// Validate OpenAI API key format
function isValidOpenAIKey(key: string): boolean {
  // OpenAI keys start with sk- (project keys start with sk-proj-)
  return typeof key === 'string' && key.startsWith('sk-');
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

    if (!isValidOpenAIKey(body.apiKey)) {
      return new Response(
        JSON.stringify({ error: 'Invalid API key format. OpenAI keys start with sk-' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Build OpenAI API request
    const openaiRequest: Record<string, unknown> = {
      model: body.model,
      messages: body.messages,
      stream: body.stream !== false, // Default to streaming
    };

    // Add max_completion_tokens if specified
    // Note: GPT-5+ models use max_completion_tokens, not max_tokens
    // We accept max_tokens from client for universal naming, translate here
    if (body.max_tokens !== undefined) {
      openaiRequest.max_completion_tokens = body.max_tokens;
    }

    // Add temperature if specified
    if (body.temperature !== undefined) {
      openaiRequest.temperature = body.temperature;
    }

    // Add top_p if specified
    if (body.top_p !== undefined) {
      openaiRequest.top_p = body.top_p;
    }

    // Add frequency_penalty if specified
    if (body.frequency_penalty !== undefined) {
      openaiRequest.frequency_penalty = body.frequency_penalty;
    }

    // Add presence_penalty if specified
    if (body.presence_penalty !== undefined) {
      openaiRequest.presence_penalty = body.presence_penalty;
    }

    // Add reasoning_effort if specified (GPT-5/o-series)
    // OpenAI API uses 'reasoning.effort' for GPT-5 models
    if (body.reasoning_effort !== undefined) {
      openaiRequest.reasoning = { effort: body.reasoning_effort };
    }

    // Add verbosity if specified (GPT-5 only)
    if (body.verbosity !== undefined) {
      openaiRequest.verbosity = body.verbosity;
    }

    // Add tools if provided
    if (body.tools && body.tools.length > 0) {
      openaiRequest.tools = body.tools;
    }

    // Add tool_choice if provided
    if (body.tool_choice) {
      openaiRequest.tool_choice = body.tool_choice;
    }

    console.log('📤 Calling OpenAI API:', {
      model: body.model,
      messageCount: body.messages.length,
      stream: openaiRequest.stream,
      max_completion_tokens: openaiRequest.max_completion_tokens,
      temperature: openaiRequest.temperature,
      toolCount: body.tools?.length || 0,
      toolChoice: body.tool_choice || 'auto'
    });

    // Make request to OpenAI API
    const openaiResponse = await fetch(OPENAI_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${body.apiKey}`,
      },
      body: JSON.stringify(openaiRequest),
    });

    // Check for OpenAI API errors
    if (!openaiResponse.ok) {
      const errorText = await openaiResponse.text();
      console.error('❌ OpenAI API error:', openaiResponse.status, errorText);

      // Parse error if JSON
      let errorMessage = errorText;
      try {
        const errorJson = JSON.parse(errorText);
        errorMessage = errorJson.error?.message || errorText;
      } catch {
        // Keep original error text
      }

      // Map OpenAI error codes to user-friendly messages
      let userMessage = errorMessage;
      if (openaiResponse.status === 401) {
        userMessage = 'Invalid API key. Please check your OpenAI API key in Settings.';
      } else if (openaiResponse.status === 429) {
        userMessage = 'Rate limit exceeded. Please wait a moment and try again.';
      } else if (openaiResponse.status === 400) {
        userMessage = `Request error: ${errorMessage}`;
      } else if (openaiResponse.status === 500 || openaiResponse.status === 503) {
        userMessage = 'OpenAI is temporarily unavailable. Please try again in a few moments.';
      } else if (openaiResponse.status === 404) {
        userMessage = `Model not found: ${body.model}. Please check the model name.`;
      }

      return new Response(
        JSON.stringify({
          error: userMessage,
          status: openaiResponse.status,
          details: errorMessage
        }),
        {
          status: openaiResponse.status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      );
    }

    // For streaming responses, pass through the SSE stream directly
    if (openaiRequest.stream) {
      console.log('✅ Streaming response from OpenAI');

      // Pass through the response body as-is (SSE passthrough)
      return new Response(openaiResponse.body, {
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
    const result = await openaiResponse.json();
    console.log('✅ Non-streaming response from OpenAI:', {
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
