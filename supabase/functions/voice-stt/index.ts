// Protocol Memory - Voice STT (Whisper API Proxy)
// Voice I/O B: Edge function for speech-to-text via OpenAI Whisper
// Pattern: BYOK - user's OpenAI API key sent per-request

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

// CORS headers - match existing edge functions
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// OpenAI Whisper API endpoint
const WHISPER_API_URL = 'https://api.openai.com/v1/audio/transcriptions';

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
    // Parse multipart form data
    const formData = await req.formData();

    // Get API key from form data
    const apiKey = formData.get('apiKey') as string;
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: 'OpenAI API key is required. Add one in Settings → Account Settings → Chat API Keys.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!isValidOpenAIKey(apiKey)) {
      return new Response(
        JSON.stringify({ error: 'Invalid API key format. OpenAI keys start with sk-' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get audio file from form data
    const audioFile = formData.get('file') as File | null;
    if (!audioFile) {
      return new Response(
        JSON.stringify({ error: 'Audio file is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Validate file size (25MB limit for Whisper)
    const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB
    if (audioFile.size > MAX_FILE_SIZE) {
      return new Response(
        JSON.stringify({ error: 'Audio file too large. Maximum size is 25MB.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('🎤 Whisper transcription request:', {
      fileName: audioFile.name,
      fileSize: audioFile.size,
      fileType: audioFile.type
    });

    // Build form data for Whisper API
    const whisperFormData = new FormData();
    whisperFormData.append('file', audioFile);
    whisperFormData.append('model', 'whisper-1');

    // Optional: language hint (auto-detect if not specified)
    const language = formData.get('language') as string;
    if (language) {
      whisperFormData.append('language', language);
    }

    // Call Whisper API
    const whisperResponse = await fetch(WHISPER_API_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
      },
      body: whisperFormData
    });

    // Handle Whisper API errors
    if (!whisperResponse.ok) {
      const errorText = await whisperResponse.text();
      console.error('❌ Whisper API error:', whisperResponse.status, errorText);

      // Map error codes to user-friendly messages
      if (whisperResponse.status === 401) {
        return new Response(
          JSON.stringify({ error: 'Invalid OpenAI API key. Please check your key in Settings.' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (whisperResponse.status === 429) {
        return new Response(
          JSON.stringify({ error: 'OpenAI rate limit reached. Please wait a moment and try again.' }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (whisperResponse.status === 400) {
        // Parse error for more specific message
        try {
          const errorJson = JSON.parse(errorText);
          const message = errorJson.error?.message || 'Invalid audio format or request';
          return new Response(
            JSON.stringify({ error: message }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        } catch {
          // Fall through to generic error
        }
      }

      return new Response(
        JSON.stringify({ error: 'Transcription failed. Please try again.' }),
        { status: whisperResponse.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Parse successful response
    const data = await whisperResponse.json();

    console.log('✅ Whisper transcription complete:', {
      textLength: data.text?.length || 0
    });

    // Return transcription
    return new Response(
      JSON.stringify({ text: data.text || '' }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('💥 voice-stt error:', error);

    return new Response(
      JSON.stringify({ error: 'Internal error during transcription' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
