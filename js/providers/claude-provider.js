/**
 * ClaudeProvider - Anthropic Claude API integration
 *
 * Phase 6B-B1: Full implementation with SSE streaming and prompt caching
 * Pattern: ES6 import from provider-base + window global
 */

import { ProviderBase } from './provider-base.js';

// Edge Function endpoint (CORS proxy to Claude API)
const SUPABASE_URL = 'https://urfuxifxphtqsrkuoifn.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVyZnV4aWZ4cGh0cXNya3VvaWZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTgwNTY5NzUsImV4cCI6MjA3MzYzMjk3NX0.i_OioOUbgn6BN-38-ps26siSY4_iRH6Ac3boAHywPng';
const EDGE_FUNCTION_URL = `${SUPABASE_URL}/functions/v1/chat-completion`;

export class ClaudeProvider extends ProviderBase {
  constructor() {
    super();
    this.edgeFunctionUrl = EDGE_FUNCTION_URL;
  }

  // =========================================================================
  // Provider Identity
  // =========================================================================

  getId() {
    return 'claude';
  }

  getName() {
    return 'Claude';
  }

  getModels() {
    // December 2025: Using versioned IDs for production reliability
    // See: https://docs.anthropic.com/en/docs/about-claude/models
    return [
      {
        id: 'claude-sonnet-4-5-20250929',
        name: 'Claude Sonnet 4.5',
        description: 'Best balance of intelligence and speed (recommended)'
      },
      {
        id: 'claude-opus-4-5-20251101',
        name: 'Claude Opus 4.5',
        description: 'Most capable, highest quality'
      },
      {
        id: 'claude-haiku-4-5-20251001',
        name: 'Claude Haiku 4.5',
        description: 'Fastest, most economical'
      }
    ];
  }

  getDefaultModel() {
    return 'claude-sonnet-4-5-20250929';
  }

  // =========================================================================
  // Provider Capabilities
  // =========================================================================

  supportsStreaming() {
    return true;
  }

  supportsCaching() {
    return true; // Claude supports prompt caching
  }

  supportsFileUpload() {
    return true; // Claude supports images
  }

  // =========================================================================
  // API Methods
  // =========================================================================

  /**
   * Validate an API key by making a minimal request
   * @param {string} key - The API key to validate
   * @returns {Promise<{valid: boolean, error?: string}>}
   */
  async validateApiKey(key) {
    // First check format
    if (!key || !key.startsWith('sk-ant-')) {
      return { valid: false, error: 'Invalid key format. Claude keys start with sk-ant-' };
    }

    // Make a minimal API call to verify the key works
    try {
      const response = await fetch(this.edgeFunctionUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify({
          model: this.getDefaultModel(),
          messages: [{ role: 'user', content: 'Hi' }],
          apiKey: key,
          max_tokens: 1, // Minimize token usage
          stream: false,
        }),
      });

      if (response.ok) {
        console.log('💬 [Claude] API key validated successfully');
        return { valid: true };
      }

      // Parse error
      const error = await response.json();
      if (response.status === 401) {
        return { valid: false, error: 'Invalid API key. Please check your key and try again.' };
      }
      return { valid: false, error: error.error || 'API key validation failed' };
    } catch (e) {
      console.error('💬 [Claude] Key validation error:', e);
      return { valid: false, error: 'Network error. Please check your connection.' };
    }
  }

  /**
   * Send a message to Claude API via Edge Function
   * @param {Object} params
   * @param {string} params.model - Model ID to use
   * @param {Array<{role: string, content: string}>} params.messages - Conversation history
   * @param {string} [params.systemPrompt] - System prompt (Protocol Memory context)
   * @param {function} [params.onChunk] - Callback for streaming chunks
   * @param {AbortSignal} [params.signal] - Abort signal for cancellation
   * @returns {Promise<{success: boolean, content?: string, error?: string, usage?: Object}>}
   */
  async sendMessage(params) {
    const {
      model = this.getDefaultModel(),
      messages,
      systemPrompt,
      onChunk,
      signal
    } = params;

    // Get API key
    const apiKey = this.loadApiKey();
    if (!apiKey) {
      return {
        success: false,
        error: 'No API key configured. Please add your Claude API key in Settings.'
      };
    }

    // Get model settings (Model Settings Session)
    const apiSettings = window.modelSettings?.getApiSettings(model) || { max_tokens: 4096 };
    const aiName = window.modelSettings?.getAiName() || 'Claude';

    // Build system prompt with cache_control if provided
    // Include AI name personalization if set and different from default
    let finalSystemPrompt = systemPrompt;
    if (aiName && aiName !== 'Claude' && systemPrompt) {
      finalSystemPrompt = `Your name is ${aiName}. Address yourself as ${aiName} when appropriate.\n\n${systemPrompt}`;
    }
    const system = finalSystemPrompt ? this.buildSystemPrompt(finalSystemPrompt) : undefined;

    // Build request with model settings
    const requestBody = {
      model,
      messages: this.formatMessages(messages),
      apiKey,
      stream: !!onChunk, // Stream if callback provided
      max_tokens: apiSettings.max_tokens || 4096,
    };

    // Add temperature if set (not compatible with thinking)
    if (apiSettings.temperature !== undefined) {
      requestBody.temperature = apiSettings.temperature;
    }

    // Add top_p if set (not compatible with temperature)
    if (apiSettings.top_p !== undefined) {
      requestBody.top_p = apiSettings.top_p;
    }

    // Add extended thinking if enabled
    if (apiSettings.thinking) {
      requestBody.thinking = apiSettings.thinking;
    }

    // Add effort for Opus 4.5 (requires beta header in edge function)
    if (apiSettings.effort) {
      requestBody.effort = apiSettings.effort;
    }

    if (system) {
      requestBody.system = system;
    }

    console.log('💬 [Claude] Sending message:', {
      model,
      messageCount: messages?.length || 0,
      hasSystem: !!system,
      streaming: !!onChunk,
      settings: {
        maxTokens: requestBody.max_tokens,
        temperature: requestBody.temperature,
        thinking: !!requestBody.thinking,
        effort: requestBody.effort
      }
    });

    try {
      const response = await fetch(this.edgeFunctionUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify(requestBody),
        signal,
      });

      // Handle non-OK responses with user-friendly messages
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('💬 [Claude] API error:', response.status, errorData);

        // User-friendly error messages
        let userMessage = errorData.error || `API error: ${response.status}`;
        if (response.status === 401) {
          userMessage = 'Invalid API key. Please check your key in Settings.';
        } else if (response.status === 429) {
          userMessage = 'Rate limit reached. Please wait a moment and try again.';
        } else if (response.status === 500) {
          userMessage = 'Server error. Claude may be experiencing issues.';
        } else if (response.status === 503) {
          userMessage = 'Service unavailable. Claude may be overloaded.';
        }

        return {
          success: false,
          error: userMessage,
          status: response.status
        };
      }

      // Streaming response
      if (onChunk && response.headers.get('content-type')?.includes('text/event-stream')) {
        return await this.handleStreamingResponse(response, onChunk, signal);
      }

      // Non-streaming response
      const result = await response.json();
      const content = result.content?.[0]?.text || '';

      return {
        success: true,
        content,
        usage: result.usage,
        stopReason: result.stop_reason
      };

    } catch (e) {
      // Handle abort
      if (e.name === 'AbortError') {
        console.log('💬 [Claude] Request aborted');
        return { success: false, error: 'Request cancelled', aborted: true };
      }

      console.error('💬 [Claude] Request error:', e);

      // User-friendly network error messages
      let errorMessage = 'Network error. Please check your connection.';
      if (!navigator.onLine) {
        errorMessage = 'You appear to be offline. Please check your internet connection.';
      } else if (e.message?.includes('Failed to fetch')) {
        errorMessage = 'Unable to connect to Claude. Please try again.';
      } else if (e.message) {
        errorMessage = e.message;
      }

      return {
        success: false,
        error: errorMessage
      };
    }
  }

  /**
   * Handle SSE streaming response
   * @param {Response} response - Fetch response with SSE body
   * @param {function} onChunk - Callback for each text chunk
   * @param {AbortSignal} signal - Abort signal
   * @returns {Promise<{success: boolean, content?: string, usage?: Object}>}
   */
  async handleStreamingResponse(response, onChunk, signal) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    let fullContent = '';
    let usage = null;
    let stopReason = null;
    let buffer = '';

    try {
      while (true) {
        // Check for abort
        if (signal?.aborted) {
          reader.cancel();
          return { success: false, error: 'Request cancelled', aborted: true };
        }

        const { done, value } = await reader.read();

        if (done) {
          break;
        }

        // Decode chunk and add to buffer
        buffer += decoder.decode(value, { stream: true });

        // Process complete SSE events in buffer
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // Keep incomplete line in buffer

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);

            // Skip [DONE] marker
            if (data === '[DONE]') {
              continue;
            }

            try {
              const event = JSON.parse(data);

              // Handle different event types
              if (event.type === 'content_block_delta') {
                const text = event.delta?.text || '';
                if (text) {
                  fullContent += text;
                  onChunk(text);
                }
              } else if (event.type === 'message_delta') {
                // Contains stop_reason and output token usage
                stopReason = event.delta?.stop_reason;
                if (event.usage) {
                  usage = { ...usage, ...event.usage };
                }
              } else if (event.type === 'message_start') {
                // Contains input token usage
                if (event.message?.usage) {
                  usage = { ...usage, ...event.message.usage };
                }
              }
            } catch (parseError) {
              // Skip malformed JSON (shouldn't happen in practice)
              console.warn('💬 [Claude] SSE parse error:', parseError, data);
            }
          }
        }
      }

      console.log('💬 [Claude] Stream complete:', {
        contentLength: fullContent.length,
        stopReason,
        usage
      });

      return {
        success: true,
        content: fullContent,
        usage,
        stopReason
      };

    } catch (e) {
      if (e.name === 'AbortError') {
        return { success: false, error: 'Request cancelled', aborted: true };
      }
      console.error('💬 [Claude] Stream error:', e);
      return {
        success: false,
        error: e.message || 'Streaming error',
        content: fullContent // Return partial content
      };
    }
  }

  /**
   * Count tokens using rough estimation
   * @param {string} text - Text to count tokens for
   * @returns {Promise<{count: number}>}
   */
  async countTokens(text) {
    // Rough estimate: ~4 chars per token for English
    // More accurate would require Claude's tokenizer
    return { count: Math.ceil(text.length / 4) };
  }

  // =========================================================================
  // Claude-specific helpers
  // =========================================================================

  /**
   * Format messages for Anthropic API format
   * Messages are already in the correct format (role: user/assistant, content: string)
   * @param {Array} messages - Standard message format
   * @returns {Array} - Anthropic-formatted messages
   */
  formatMessages(messages) {
    if (!messages || !Array.isArray(messages)) {
      return [];
    }

    // Ensure messages alternate between user and assistant
    // Claude requires this pattern
    return messages.map(msg => ({
      role: msg.role,
      content: msg.content
    }));
  }

  /**
   * Build system prompt with prompt caching markers
   *
   * Claude's prompt caching:
   * - Add cache_control: { type: 'ephemeral' } to cache the content
   * - Minimum 1024 tokens for Sonnet/Opus, 2048 for Haiku
   * - 5-minute TTL (ephemeral)
   * - First request: 1.25x write cost
   * - Subsequent: 0.1x read cost (90% savings!)
   *
   * @param {string} basePrompt - The Protocol Memory context
   * @returns {Array} - System blocks with cache_control
   */
  buildSystemPrompt(basePrompt) {
    if (!basePrompt) {
      return undefined;
    }

    // Return as array format with cache_control for prompt caching
    return [
      {
        type: 'text',
        text: basePrompt,
        cache_control: { type: 'ephemeral' }
      }
    ];
  }
}

// Global access for compatibility
window.ClaudeProvider = ClaudeProvider;

console.log('💬 ClaudeProvider loaded (Phase 6B-B1 implementation)');
