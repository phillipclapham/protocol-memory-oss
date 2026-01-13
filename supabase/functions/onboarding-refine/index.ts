// Protocol Memory - Onboarding Refinement API
// Session 13b: AI polish for user onboarding answers
// Pattern: PM-paid (uses our API key, not user's)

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

// Use Haiku for cost efficiency (~$0.0003 per refinement)
const MODEL = 'claude-3-5-haiku-20241022';

// Request body interface
interface RefineRequest {
  displayName: string;
  currentRole: string;
  voice: string;
  challengeLevel: string;
  currentFocus?: string;
  philosophy?: string;
}

// Response interface
interface RefineResponse {
  identity: string;
  currentFocus?: string;
  philosophy?: string;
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
    // Get PM's API key from environment
    const apiKey = Deno.env.get('CLAUDE_API_KEY');
    if (!apiKey) {
      console.error('CLAUDE_API_KEY not configured in environment');
      return new Response(
        JSON.stringify({ error: 'Service temporarily unavailable' }),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Parse request body
    const body: RefineRequest = await req.json();

    // Validate required fields
    if (!body.displayName || !body.currentRole) {
      return new Response(
        JSON.stringify({ error: 'displayName and currentRole are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Build the prompt
    const prompt = buildPrompt(body);

    // Call Claude API (non-streaming)
    const claudeResponse = await fetch(CLAUDE_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': CLAUDE_API_VERSION,
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 500,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!claudeResponse.ok) {
      const errorText = await claudeResponse.text();
      console.error('Claude API error:', claudeResponse.status, errorText);
      return new Response(
        JSON.stringify({ error: 'AI service error' }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const claudeResult = await claudeResponse.json();

    // Extract text content from Claude's response
    const textContent = claudeResult.content?.find((c: { type: string }) => c.type === 'text');
    if (!textContent?.text) {
      console.error('No text in Claude response:', claudeResult);
      return new Response(
        JSON.stringify({ error: 'Invalid AI response' }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Parse JSON from Claude's response
    const polished = parsePolishedResponse(textContent.text, body);

    return new Response(
      JSON.stringify(polished),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Onboarding refine error:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

/**
 * Build the prompt for Claude to polish user answers
 */
function buildPrompt(input: RefineRequest): string {
  const { displayName, currentRole, voice, challengeLevel, currentFocus, philosophy } = input;

  // Map voice and challenge to human-readable descriptions
  const voiceMap: Record<string, string> = {
    'professional_clarity': 'professional and clear',
    'casual_friendly': 'casual and friendly',
    'irreverent_straight_talk': 'direct and straight-talking',
    'creative_flair': 'creative and playful'
  };

  const challengeMap: Record<string, string> = {
    'supportive': 'supportive (builds on ideas)',
    'balanced': 'balanced (supports good ideas, questions weak ones)',
    'adversarial': 'challenging (stress-tests thinking)'
  };

  const voiceDesc = voiceMap[voice] || voice;
  const challengeDesc = challengeMap[challengeLevel] || challengeLevel;

  let prompt = `You are helping a user set up their AI protocol. They've provided brief answers about themselves. Expand these into coherent, professional descriptions suitable for an AI context prompt.

User provided:
- Name: ${displayName}
- Role: ${currentRole}
- Communication style: ${voiceDesc}
- Challenge preference: ${challengeDesc}`;

  if (currentFocus) {
    prompt += `\n- Current focus: ${currentFocus}`;
  }
  if (philosophy) {
    prompt += `\n- Philosophy/principles: ${philosophy}`;
  }

  prompt += `

Return a JSON object with these fields:
- "identity": 2-3 sentences describing who they are professionally. Incorporate their role and personality naturally.`;

  if (currentFocus) {
    prompt += `\n- "currentFocus": Their current focus, slightly expanded (1-2 sentences).`;
  }
  if (philosophy) {
    prompt += `\n- "philosophy": Their principles, formatted cleanly. Can use arrows (→) or line breaks for multiple principles.`;
  }

  prompt += `

Keep their voice and personality. Don't add things they didn't mention. Be concise - this goes in a protocol, not a bio.

Return ONLY the JSON object, no markdown code blocks or explanation.`;

  return prompt;
}

/**
 * Parse Claude's response, with fallback to original input
 */
function parsePolishedResponse(text: string, original: RefineRequest): RefineResponse {
  try {
    // Try to extract JSON from the response (handle potential markdown wrapping)
    let jsonStr = text.trim();

    // Remove markdown code blocks if present
    if (jsonStr.startsWith('```')) {
      jsonStr = jsonStr.replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '');
    }

    const parsed = JSON.parse(jsonStr);

    // Validate required field
    if (!parsed.identity || typeof parsed.identity !== 'string') {
      throw new Error('Missing identity field');
    }

    return {
      identity: parsed.identity,
      currentFocus: parsed.currentFocus || undefined,
      philosophy: parsed.philosophy || undefined,
    };
  } catch (e) {
    console.error('Failed to parse Claude response:', e, 'Raw text:', text);

    // Fallback: return a basic polished version using the original input
    const fallbackIdentity = `${original.displayName}, ${original.currentRole}.`;
    return {
      identity: fallbackIdentity,
      currentFocus: original.currentFocus || undefined,
      philosophy: original.philosophy || undefined,
    };
  }
}
