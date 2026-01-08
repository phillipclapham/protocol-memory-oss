// Protocol Memory - Google Gemini Chat Completion API Proxy
// Phase 6B-C3: Edge Function for Gemini API with SSE passthrough
// Pattern: BYOK (Bring Your Own Key) - user's API key sent per-request

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

// CORS headers - match existing edge functions
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// Gemini API base URL
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

// Request body interface
interface ChatRequest {
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string | Array<unknown> }>;
  model: string;
  apiKey: string;
  systemPrompt?: string;
  max_tokens?: number;
  stream?: boolean;
  temperature?: number;
  top_p?: number;
  top_k?: number;  // Gemini-specific
  // Tool support
  tools?: Array<{
    functionDeclarations: Array<{
      name: string;
      description: string;
      parameters: Record<string, unknown>;
    }>;
  }>;
  tool_choice?: 'auto' | 'none';
}

// Gemini content format
interface GeminiContent {
  role: 'user' | 'model';
  parts: Array<{
    text?: string;
    functionCall?: unknown;
    functionResponse?: unknown;
    inlineData?: { mimeType: string; data: string };
  }>;
}

// Validate Gemini API key format
// Gemini keys typically start with 'AIza' (39 chars total)
function isValidGeminiKey(key: string): boolean {
  return typeof key === 'string' && key.startsWith('AIza') && key.length >= 30;
}

// Convert PM message format to Gemini contents format
function convertToGeminiContents(messages: ChatRequest['messages']): GeminiContent[] {
  const contents: GeminiContent[] = [];

  for (const msg of messages) {
    // Skip system messages - Gemini handles these separately via systemInstruction
    if (msg.role === 'system') {
      continue;
    }

    // Convert role: assistant → model (Gemini terminology)
    const role = msg.role === 'assistant' ? 'model' : 'user';

    // Handle content (string or array)
    let parts: GeminiContent['parts'];

    if (typeof msg.content === 'string') {
      parts = [{ text: msg.content }];
    } else if (Array.isArray(msg.content)) {
      // Handle complex content (files, tool results, etc.)
      parts = msg.content.map((block: Record<string, unknown>) => {
        if (block.type === 'text') {
          return { text: block.text as string };
        }
        if (block.type === 'tool_result' || block.type === 'functionResponse') {
          return {
            functionResponse: {
              name: block.name || block.tool_use_id,
              response: { result: block.content || block.result }
            }
          };
        }
        // Handle Claude-format images
        if (block.type === 'image' && block.source) {
          const source = block.source as Record<string, unknown>;
          if (source.type === 'base64') {
            return {
              inlineData: {
                mimeType: source.media_type as string,
                data: source.data as string
              }
            };
          }
        }
        // Handle documents (PDFs) - Gemini supports PDF via inlineData
        if (block.type === 'document' && block.source) {
          const source = block.source as Record<string, unknown>;
          if (source.type === 'base64') {
            return {
              inlineData: {
                mimeType: source.media_type as string,  // application/pdf
                data: source.data as string
              }
            };
          }
        }
        // Unknown type - provide text description
        return { text: `[${block.type} content]` };
      });
    } else {
      parts = [{ text: String(msg.content) }];
    }

    contents.push({ role, parts });
  }

  return contents;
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

    if (!isValidGeminiKey(body.apiKey)) {
      return new Response(
        JSON.stringify({ error: 'Invalid API key format. Gemini keys start with AIza' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Convert messages to Gemini format
    const contents = convertToGeminiContents(body.messages);

    // Build Gemini API request
    const geminiRequest: Record<string, unknown> = {
      contents,
    };

    // Add system instruction if provided
    if (body.systemPrompt) {
      geminiRequest.systemInstruction = {
        parts: [{ text: body.systemPrompt }]
      };
    }

    // Build generationConfig
    const generationConfig: Record<string, unknown> = {};

    if (body.max_tokens !== undefined) {
      generationConfig.maxOutputTokens = body.max_tokens;
    }
    if (body.temperature !== undefined) {
      generationConfig.temperature = body.temperature;
    }
    if (body.top_p !== undefined) {
      generationConfig.topP = body.top_p;
    }
    if (body.top_k !== undefined) {
      generationConfig.topK = body.top_k;
    }

    if (Object.keys(generationConfig).length > 0) {
      geminiRequest.generationConfig = generationConfig;
    }

    // Add tools if provided
    if (body.tools && body.tools.length > 0) {
      geminiRequest.tools = body.tools;
    }

    // Determine endpoint (streaming vs non-streaming)
    const useStreaming = body.stream !== false;
    const endpoint = useStreaming ? 'streamGenerateContent' : 'generateContent';
    const streamParam = useStreaming ? '&alt=sse' : '';

    // Build URL with API key in query param (Gemini pattern)
    const apiUrl = `${GEMINI_API_BASE}/${body.model}:${endpoint}?key=${body.apiKey}${streamParam}`;

    console.log('📤 Calling Gemini API:', {
      model: body.model,
      contentCount: contents.length,
      stream: useStreaming,
      maxOutputTokens: generationConfig.maxOutputTokens,
      temperature: generationConfig.temperature,
      toolCount: body.tools?.[0]?.functionDeclarations?.length || 0
    });

    // Make request to Gemini API
    const geminiResponse = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(geminiRequest),
    });

    // Check for Gemini API errors
    if (!geminiResponse.ok) {
      const errorText = await geminiResponse.text();
      console.error('❌ Gemini API error:', geminiResponse.status, errorText);

      // Parse error if JSON
      let errorMessage = errorText;
      try {
        const errorJson = JSON.parse(errorText);
        errorMessage = errorJson.error?.message || errorText;
      } catch {
        // Keep original error text
      }

      // Map Gemini error codes to user-friendly messages
      let userMessage = errorMessage;
      if (geminiResponse.status === 400) {
        if (errorMessage.includes('API key')) {
          userMessage = 'Invalid API key. Please check your Gemini API key in Settings.';
        } else {
          userMessage = `Request error: ${errorMessage}`;
        }
      } else if (geminiResponse.status === 401 || geminiResponse.status === 403) {
        userMessage = 'Invalid or unauthorized API key. Please check your Gemini API key.';
      } else if (geminiResponse.status === 429) {
        userMessage = 'Rate limit exceeded. Please wait a moment and try again.';
      } else if (geminiResponse.status === 500 || geminiResponse.status === 503) {
        userMessage = 'Gemini is temporarily unavailable. Please try again in a few moments.';
      } else if (geminiResponse.status === 404) {
        userMessage = `Model not found: ${body.model}. Please check the model name.`;
      }

      return new Response(
        JSON.stringify({
          error: userMessage,
          status: geminiResponse.status,
          details: errorMessage
        }),
        {
          status: geminiResponse.status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      );
    }

    // For streaming responses, pass through the SSE stream directly
    if (useStreaming) {
      console.log('✅ Streaming response from Gemini');

      // Pass through the response body as-is (SSE passthrough)
      return new Response(geminiResponse.body, {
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
    const result = await geminiResponse.json();
    console.log('✅ Non-streaming response from Gemini:', {
      finishReason: result.candidates?.[0]?.finishReason,
      promptTokens: result.usageMetadata?.promptTokenCount,
      candidatesTokens: result.usageMetadata?.candidatesTokenCount,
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
