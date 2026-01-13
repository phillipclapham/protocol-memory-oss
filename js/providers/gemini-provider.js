/**
 * GeminiProvider - Google Gemini API integration
 *
 * Phase 6B-C3: Full implementation with SSE streaming and tool support
 * Pattern: ES6 import from provider-base + window global
 */

import { ProviderBase } from './provider-base.js';

// Edge Function endpoint (CORS proxy to Gemini API)
const SUPABASE_URL = 'https://urfuxifxphtqsrkuoifn.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVyZnV4aWZ4cGh0cXNya3VvaWZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTgwNTY5NzUsImV4cCI6MjA3MzYzMjk3NX0.i_OioOUbgn6BN-38-ps26siSY4_iRH6Ac3boAHywPng';
const EDGE_FUNCTION_URL = `${SUPABASE_URL}/functions/v1/chat-completion-gemini`;

export class GeminiProvider extends ProviderBase {
  constructor() {
    super();
    this.edgeFunctionUrl = EDGE_FUNCTION_URL;
  }

  // =========================================================================
  // Provider Identity
  // =========================================================================

  getId() {
    return 'gemini';
  }

  getName() {
    return 'Gemini';
  }

  getModels() {
    // January 2026: Current Gemini models
    // See: https://ai.google.dev/gemini-api/docs/models
    // Note: Gemini 1.5 is RETIRED (404 errors) - use 2.0+ only
    return [
      {
        id: 'gemini-2.5-flash',
        name: 'Gemini 2.5 Flash',
        description: 'Best price-performance (recommended)'
      },
      {
        id: 'gemini-2.5-pro',
        name: 'Gemini 2.5 Pro',
        description: 'Advanced reasoning capabilities'
      },
      {
        id: 'gemini-2.5-flash-lite',
        name: 'Gemini 2.5 Flash Lite',
        description: 'Ultra-fast, cost-efficient'
      },
      {
        id: 'gemini-3-flash-preview',
        name: 'Gemini 3 Flash (Preview)',
        description: 'Latest generation, fast'
      },
      {
        id: 'gemini-3-pro-preview',
        name: 'Gemini 3 Pro (Preview)',
        description: 'Most intelligent model'
      },
      {
        id: 'gemini-2.0-flash',
        name: 'Gemini 2.0 Flash (Legacy)',
        description: 'Previous generation'
      }
    ];
  }

  getDefaultModel() {
    return 'gemini-2.5-flash';
  }

  // =========================================================================
  // Provider Capabilities
  // =========================================================================

  supportsStreaming() {
    return true;
  }

  supportsCaching() {
    return false; // Gemini has context caching but different from Claude
  }

  supportsFileUpload() {
    return true; // Gemini supports images
  }

  supportsTools() {
    return true; // Gemini supports function calling
  }

  // =========================================================================
  // Settings Schema (Phase 6B-E: Provider-Specific Settings UI)
  // =========================================================================

  /**
   * Get the settings schema for Gemini models.
   * Gemini 3 has thinkingLevel; Gemini 2.x has basic settings only.
   * Note: Gemini 2.5 deprecates Summer 2026 - focus on Gemini 3.
   * @param {string} modelId - The model ID
   * @returns {Array} Array of setting definitions
   */
  static getSettingsSchema(modelId) {
    const isGemini3 = /gemini-3/.test(modelId);
    const isGemini3Pro = /gemini-3-pro/.test(modelId);

    const schema = [
      {
        id: 'temperature',
        type: 'slider',
        label: 'Temperature',
        hint: isGemini3 ? 'Keep at 1.0 for Gemini 3 (recommended)' : 'Controls randomness (0-2)',
        min: 0,
        max: 2,
        step: 0.1,
        default: 1.0
      },
      {
        id: 'maxTokens',
        type: 'slider',
        label: 'Max Output Tokens',
        hint: 'Maximum response length',
        min: 256,
        max: 65536,
        step: 256,
        default: 4096
      },
      {
        id: 'topK',
        type: 'slider',
        label: 'Top K',
        hint: 'Number of top tokens to consider',
        min: 1,
        max: 40,
        step: 1,
        default: 40
      },
      {
        id: 'topP',
        type: 'slider',
        label: 'Top P',
        hint: 'Cumulative probability threshold',
        min: 0,
        max: 1,
        step: 0.01,
        default: 0.95,
        advanced: true
      }
    ];

    // Gemini 3: Add thinkingLevel setting
    if (isGemini3) {
      // Gemini 3 Pro only supports low/high
      // Gemini 3 Flash supports all four levels
      const thinkingOptions = isGemini3Pro
        ? [
            { value: 'high', label: 'High (default)' },
            { value: 'low', label: 'Low' }
          ]
        : [
            { value: 'high', label: 'High (default)' },
            { value: 'medium', label: 'Medium' },
            { value: 'low', label: 'Low' },
            { value: 'minimal', label: 'Minimal' }
          ];

      schema.push({
        id: 'thinkingLevel',
        type: 'select',
        label: 'Thinking Level',
        hint: 'Depth of reasoning before responding',
        options: thinkingOptions,
        default: 'high'
      });
    }
    // Gemini 2.x: No thinking settings (deprecating Summer 2026)
    // Users on 2.x get basic settings only; encourage upgrade to 3.x

    return schema;
  }

  // =========================================================================
  // API Key Management
  // Note: Storage now handled by ApiKeyManager (Session 13c)
  // Legacy 'pm-api-key-gemini' is migrated to user-scoped storage on auth
  // =========================================================================

  // =========================================================================
  // API Methods
  // =========================================================================

  /**
   * Validate an API key by checking format
   * @param {string} key - The API key to validate
   * @returns {Promise<{valid: boolean, error?: string}>}
   */
  async validateApiKey(key) {
    // Check format first - Gemini keys start with AIza
    if (!key || !key.startsWith('AIza') || key.length < 30) {
      return { valid: false, error: 'Invalid key format. Gemini keys start with AIza' };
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
          model: 'gemini-2.5-flash',
          messages: [{ role: 'user', content: 'Hi' }],
          apiKey: key,
          max_tokens: 1,
          stream: false,
        }),
      });

      if (response.ok) {
        console.log('💬 [Gemini] API key validated successfully');
        return { valid: true };
      }

      // Parse error
      const error = await response.json();
      if (response.status === 401 || response.status === 403) {
        return { valid: false, error: 'Invalid API key. Please check your key and try again.' };
      }
      return { valid: false, error: error.error || 'API key validation failed' };
    } catch (e) {
      console.error('💬 [Gemini] Key validation error:', e);
      return { valid: false, error: 'Network error. Please check your connection.' };
    }
  }

  /**
   * Send a message to Gemini API via Edge Function
   * @param {Object} params
   * @param {string} params.model - Model ID to use
   * @param {Array} params.messages - Conversation history
   * @param {string} [params.systemPrompt] - System prompt
   * @param {function} [params.onChunk] - Callback for streaming chunks
   * @param {AbortSignal} [params.signal] - Abort signal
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
        error: 'No API key configured. Please add your Gemini API key in Settings.'
      };
    }

    // Get model settings
    const apiSettings = window.modelSettings?.getApiSettings(model) || { max_tokens: 4096 };
    const aiName = window.modelSettings?.getAiName() || 'Assistant';

    // Build system prompt with AI name
    let finalSystemPrompt = systemPrompt;
    if (aiName && aiName !== 'Assistant' && systemPrompt) {
      finalSystemPrompt = `Your name is ${aiName}. Address yourself as ${aiName} when appropriate.\n\n${systemPrompt}`;
    }

    // Build request
    const requestBody = {
      model,
      messages: this.formatMessages(messages),
      apiKey,
      stream: !!onChunk,
      max_tokens: apiSettings.max_tokens || 4096,
    };

    // Add system prompt
    if (finalSystemPrompt) {
      requestBody.systemPrompt = finalSystemPrompt;
    }

    // Add temperature if set
    if (apiSettings.temperature !== undefined) {
      requestBody.temperature = apiSettings.temperature;
    }

    // Add top_p if set
    if (apiSettings.top_p !== undefined) {
      requestBody.top_p = apiSettings.top_p;
    }

    // Gemini-specific: topK
    if (apiSettings.topK !== undefined) {
      requestBody.top_k = apiSettings.topK;
    }

    console.log('💬 [Gemini] Sending message:', {
      model,
      messageCount: messages?.length || 0,
      hasSystem: !!finalSystemPrompt,
      streaming: requestBody.stream,
      settings: {
        maxTokens: requestBody.max_tokens,
        temperature: requestBody.temperature,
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

      // Handle non-OK responses
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('💬 [Gemini] API error:', response.status, errorData);

        let userMessage = errorData.error || `API error: ${response.status}`;
        if (response.status === 401 || response.status === 403) {
          userMessage = 'Invalid API key. Please check your key in Settings.';
        } else if (response.status === 429) {
          userMessage = 'Rate limit reached. Please wait a moment and try again.';
        } else if (response.status === 500 || response.status === 503) {
          userMessage = 'Gemini service error. Please try again later.';
        }

        return {
          success: false,
          error: userMessage,
          status: response.status
        };
      }

      // Streaming response
      if (requestBody.stream && response.headers.get('content-type')?.includes('text/event-stream')) {
        return await this.handleStreamingResponse(response, onChunk, signal);
      }

      // Non-streaming response
      const result = await response.json();
      const content = this.extractTextFromResponse(result);

      return {
        success: true,
        content,
        usage: result.usageMetadata ? {
          input_tokens: result.usageMetadata.promptTokenCount,
          output_tokens: result.usageMetadata.candidatesTokenCount
        } : undefined,
        stopReason: result.candidates?.[0]?.finishReason
      };

    } catch (e) {
      if (e.name === 'AbortError') {
        console.log('💬 [Gemini] Request aborted');
        return { success: false, error: 'Request cancelled', aborted: true };
      }

      console.error('💬 [Gemini] Request error:', e);
      return {
        success: false,
        error: e.message || 'Network error. Please check your connection.'
      };
    }
  }

  /**
   * Send a message with tool support
   * @param {Object} params
   * @returns {Promise<{success: boolean, content?: string, error?: string, usage?: Object}>}
   */
  async sendMessageWithTools(params) {
    const {
      model = this.getDefaultModel(),
      messages,
      systemPrompt,
      tools,
      onChunk,
      onToolStatus,
      signal
    } = params;

    // If no tools provided, fall back to regular sendMessage
    if (!tools || tools.length === 0) {
      return this.sendMessage({ model, messages, systemPrompt, onChunk, signal });
    }

    // Get API key
    const apiKey = this.loadApiKey();
    if (!apiKey) {
      return {
        success: false,
        error: 'No API key configured. Please add your Gemini API key in Settings.'
      };
    }

    // Get tool executor
    const toolExecutor = window.toolExecutor;
    if (!toolExecutor) {
      console.error('💬 [Gemini] Tool executor not available');
      return {
        success: false,
        error: 'Tool system not initialized. Please refresh the page.'
      };
    }

    const MAX_ITERATIONS = 10;
    let currentMessages = [...messages];
    let iterations = 0;
    let fullContent = '';
    let totalUsage = { input_tokens: 0, output_tokens: 0 };

    console.log('💬 [Gemini] Starting tool-enabled conversation:', {
      model,
      toolCount: tools[0]?.functionDeclarations?.length || 0,
      toolNames: tools[0]?.functionDeclarations?.map(t => t.name) || []
    });

    try {
      while (iterations < MAX_ITERATIONS) {
        iterations++;

        const apiSettings = window.modelSettings?.getApiSettings(model) || { max_tokens: 4096 };
        const aiName = window.modelSettings?.getAiName() || 'Assistant';

        let finalSystemPrompt = systemPrompt;
        if (aiName && aiName !== 'Assistant' && systemPrompt) {
          finalSystemPrompt = `Your name is ${aiName}. Address yourself as ${aiName} when appropriate.\n\n${systemPrompt}`;
        }

        // Add tool guidance to system prompt
        if (tools && tools.length > 0) {
          const toolGuidance = `\n\n## Available Tools\nYou have access to tools for searching the web and fetching URLs. Use them when asked about current information, prices, news, or anything that might have changed since your training.`;
          finalSystemPrompt = (finalSystemPrompt || '') + toolGuidance;
        }

        const requestBody = {
          model,
          messages: this.formatMessages(currentMessages),
          apiKey,
          tools,
          stream: false, // Don't stream during tool loop
          max_tokens: apiSettings.max_tokens || 4096,
        };

        if (finalSystemPrompt) {
          requestBody.systemPrompt = finalSystemPrompt;
        }

        if (apiSettings.temperature !== undefined) {
          requestBody.temperature = apiSettings.temperature;
        }

        // Add top_p if set
        if (apiSettings.top_p !== undefined) {
          requestBody.top_p = apiSettings.top_p;
        }

        // Gemini-specific: topK
        if (apiSettings.topK !== undefined) {
          requestBody.top_k = apiSettings.topK;
        }

        console.log(`💬 [Gemini] Tool loop iteration ${iterations}:`, {
          messageCount: currentMessages.length
        });

        // Make API call
        const response = await fetch(this.edgeFunctionUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
          },
          body: JSON.stringify(requestBody),
          signal,
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          console.error('💬 [Gemini] API error in tool loop:', response.status, errorData);
          return {
            success: false,
            error: errorData.error || `API error: ${response.status}`,
            content: fullContent
          };
        }

        const result = await response.json();

        // Accumulate usage
        if (result.usageMetadata) {
          totalUsage.input_tokens += result.usageMetadata.promptTokenCount || 0;
          totalUsage.output_tokens += result.usageMetadata.candidatesTokenCount || 0;
        }

        // Check for function calls
        if (this.hasToolCalls(result)) {
          // Extract any text content
          const textContent = this.extractTextFromResponse(result);
          if (textContent) {
            fullContent += textContent;
            onChunk?.(textContent);
          }

          // Extract and execute function calls
          const toolCalls = this.extractToolCalls(result);
          console.log(`💬 [Gemini] Function calls detected:`, toolCalls.map(t => t.name));

          // Execute tools
          const toolResults = await Promise.all(
            toolCalls.map(async (call) => {
              onToolStatus?.({
                type: call.name,
                status: 'executing',
                input: call.input
              });

              const toolResult = await toolExecutor.execute(call.name, call.input);

              onToolStatus?.({
                type: call.name,
                status: 'complete',
                result: toolResult
              });

              return {
                name: call.name,
                result: toolResult
              };
            })
          );

          // Build messages with function responses for next iteration
          currentMessages = this.appendToolResults(currentMessages, result, toolResults);

        } else {
          // No function calls - this is the final response
          console.log('💬 [Gemini] No function calls in response - final answer');
          const finalContent = this.extractTextFromResponse(result);
          fullContent += finalContent;
          onChunk?.(finalContent);

          console.log('💬 [Gemini] Tool loop complete:', {
            iterations,
            contentLength: fullContent.length,
            totalUsage
          });

          return {
            success: true,
            content: fullContent,
            usage: totalUsage,
            stopReason: result.candidates?.[0]?.finishReason
          };
        }
      }

      // Max iterations reached
      console.warn('💬 [Gemini] Max tool iterations reached');
      return {
        success: true,
        content: fullContent + '\n\n[Tool loop limit reached]',
        usage: totalUsage,
        stopReason: 'max_iterations'
      };

    } catch (e) {
      if (e.name === 'AbortError') {
        console.log('💬 [Gemini] Tool request aborted');
        return { success: false, error: 'Request cancelled', aborted: true, content: fullContent };
      }

      console.error('💬 [Gemini] Tool loop error:', e);
      return {
        success: false,
        error: e.message || 'Tool execution error',
        content: fullContent
      };
    }
  }

  /**
   * Handle SSE streaming response (Gemini format)
   * @param {Response} response
   * @param {function} onChunk
   * @param {AbortSignal} signal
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

        // Process complete SSE events
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);

            // Skip empty data
            if (!data || data === '[DONE]') {
              continue;
            }

            try {
              const event = JSON.parse(data);

              // Gemini format: candidates[0].content.parts[0].text
              const text = this.extractTextFromResponse(event);
              if (text) {
                fullContent += text;
                onChunk(text);
              }

              // Check for finish reason
              const finishReason = event.candidates?.[0]?.finishReason;
              if (finishReason) {
                stopReason = finishReason;
              }

              // Extract usage metadata
              if (event.usageMetadata) {
                usage = {
                  input_tokens: event.usageMetadata.promptTokenCount,
                  output_tokens: event.usageMetadata.candidatesTokenCount
                };
              }
            } catch (parseError) {
              console.warn('💬 [Gemini] SSE parse error:', parseError, data);
            }
          }
        }
      }

      console.log('💬 [Gemini] Stream complete:', {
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
      console.error('💬 [Gemini] Stream error:', e);
      return {
        success: false,
        error: e.message || 'Streaming error',
        content: fullContent
      };
    }
  }

  /**
   * Count tokens using rough estimation
   * @param {string} text
   * @returns {Promise<{count: number}>}
   */
  async countTokens(text) {
    // Rough estimate: ~4 chars per token
    return { count: Math.ceil(text.length / 4) };
  }

  // =========================================================================
  // Gemini-specific helpers
  // =========================================================================

  /**
   * Format messages for edge function (PM standard format)
   * Edge function handles conversion to Gemini contents format
   * @param {Array} messages - Conversation messages
   * @returns {Array}
   */
  formatMessages(messages) {
    if (!messages || !Array.isArray(messages)) {
      return [];
    }

    return messages.map(msg => ({
      role: msg.role,
      content: msg.content
    }));
  }

  /**
   * Extract text content from Gemini response
   * @param {Object} response
   * @returns {string}
   */
  extractTextFromResponse(response) {
    const parts = response?.candidates?.[0]?.content?.parts;
    if (!Array.isArray(parts)) {
      return '';
    }

    return parts
      .filter(part => part.text)
      .map(part => part.text)
      .join('');
  }

  // =========================================================================
  // Tool Support
  // =========================================================================

  /**
   * Check if response contains function calls
   * @param {Object} response - Gemini API response
   * @returns {boolean}
   */
  hasToolCalls(response) {
    const parts = response?.candidates?.[0]?.content?.parts;
    if (!Array.isArray(parts)) {
      return false;
    }
    return parts.some(part => part.functionCall);
  }

  /**
   * Extract function calls from response
   * @param {Object} response
   * @returns {Array<{name: string, input: Object}>}
   */
  extractToolCalls(response) {
    const parts = response?.candidates?.[0]?.content?.parts;
    if (!Array.isArray(parts)) {
      return [];
    }

    return parts
      .filter(part => part.functionCall)
      .map(part => ({
        name: part.functionCall.name,
        input: part.functionCall.args || {}
      }));
  }

  /**
   * Build messages array with function responses appended
   * Gemini format: Add model response, then user message with functionResponse parts
   * @param {Array} messages - Original message history
   * @param {Object} modelResponse - Model's response containing functionCall
   * @param {Array<{name: string, result: Object}>} toolResults
   * @returns {Array}
   */
  appendToolResults(messages, modelResponse, toolResults) {
    const newMessages = [...messages];

    // Add model's response (contains functionCall parts)
    const modelContent = modelResponse.candidates?.[0]?.content;
    if (modelContent) {
      newMessages.push({
        role: 'assistant',
        content: modelContent.parts
      });
    }

    // Add function responses as user message
    // Gemini expects functionResponse in parts array
    const functionResponseParts = toolResults.map(result => ({
      type: 'functionResponse',
      name: result.name,
      result: result.result
    }));

    newMessages.push({
      role: 'user',
      content: functionResponseParts
    });

    return newMessages;
  }
}

// Global access for compatibility
window.GeminiProvider = GeminiProvider;

console.log('💬 GeminiProvider loaded (Phase 6B-C3)');
