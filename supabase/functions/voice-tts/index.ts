// Protocol Memory - Voice TTS (OpenAI TTS API Proxy)
// Voice I/O B: Edge function for text-to-speech via OpenAI
// Pattern: BYOK - user's OpenAI API key sent per-request

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

// CORS headers - match existing edge functions
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// OpenAI TTS API endpoint
const TTS_API_URL = 'https://api.openai.com/v1/audio/speech';

// Valid voices
const VALID_VOICES = ['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'];

// Valid models
const VALID_MODELS = ['tts-1', 'tts-1-hd'];

// Request interface
interface TTSRequest {
  apiKey: string;         // User's OpenAI key (BYOK)
  text: string;           // Text to synthesize
  voice?: string;         // Voice selection (default: 'alloy')
  model?: string;         // Model (default: 'tts-1')
  speed?: number;         // Speed 0.25-4.0 (default: 1.0)
}

// Validate OpenAI API key format
function isValidOpenAIKey(key: string): boolean {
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
    const body: TTSRequest = await req.json();

    // Validate API key
    if (!body.apiKey) {
      return new Response(
        JSON.stringify({ error: 'OpenAI API key is required. Add one in Settings → Account Settings → Chat API Keys.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!isValidOpenAIKey(body.apiKey)) {
      return new Response(
        JSON.stringify({ error: 'Invalid API key format. OpenAI keys start with sk-' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Validate text
    if (!body.text || typeof body.text !== 'string' || body.text.trim() === '') {
      return new Response(
        JSON.stringify({ error: 'Text is required and must be a non-empty string' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Validate text length (OpenAI limit is 4096 characters)
    if (body.text.length > 4096) {
      return new Response(
        JSON.stringify({ error: 'Text too long. Maximum length is 4096 characters.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Set defaults and validate options
    const voice = body.voice || 'alloy';
    if (!VALID_VOICES.includes(voice)) {
      return new Response(
        JSON.stringify({ error: `Invalid voice. Valid options: ${VALID_VOICES.join(', ')}` }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const model = body.model || 'tts-1';
    if (!VALID_MODELS.includes(model)) {
      return new Response(
        JSON.stringify({ error: `Invalid model. Valid options: ${VALID_MODELS.join(', ')}` }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Validate speed (0.25 - 4.0)
    const speed = body.speed || 1.0;
    if (speed < 0.25 || speed > 4.0) {
      return new Response(
        JSON.stringify({ error: 'Speed must be between 0.25 and 4.0' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('🔊 TTS request:', {
      textLength: body.text.length,
      voice,
      model,
      speed
    });

    // Call OpenAI TTS API
    const ttsResponse = await fetch(TTS_API_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${body.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        input: body.text,
        voice,
        speed,
        response_format: 'mp3'
      })
    });

    // Handle TTS API errors
    if (!ttsResponse.ok) {
      const errorText = await ttsResponse.text();
      console.error('❌ TTS API error:', ttsResponse.status, errorText);

      // Map error codes to user-friendly messages
      if (ttsResponse.status === 401) {
        return new Response(
          JSON.stringify({ error: 'Invalid OpenAI API key. Please check your key in Settings.' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (ttsResponse.status === 429) {
        return new Response(
          JSON.stringify({ error: 'OpenAI rate limit reached. Please wait a moment and try again.' }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({ error: 'Text-to-speech failed. Please try again.' }),
        { status: ttsResponse.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Return audio as binary
    const audioData = await ttsResponse.arrayBuffer();

    console.log('✅ TTS complete:', {
      audioBytes: audioData.byteLength
    });

    return new Response(audioData, {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'audio/mpeg',
        'Content-Length': audioData.byteLength.toString()
      }
    });

  } catch (error) {
    console.error('💥 voice-tts error:', error);

    // Handle JSON parse errors
    if (error instanceof SyntaxError) {
      return new Response(
        JSON.stringify({ error: 'Invalid request body. Expected JSON.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ error: 'Internal error during speech synthesis' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
