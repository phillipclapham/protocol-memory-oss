/**
 * OpenRouterProvider - OpenRouter API integration (100+ models via unified API)
 *
 * Phase 6B-C4: Full implementation with SSE streaming and tool support
 * Note: OpenRouter uses OpenAI-compatible API format, so this is similar to OpenAIProvider
 * Pattern: ES6 import from provider-base + window global
 */

import { ProviderBase } from './provider-base.js';

// Edge Function endpoint (CORS proxy to OpenRouter API)
const SUPABASE_URL = 'https://urfuxifxphtqsrkuoifn.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVyZnV4aWZ4cGh0cXNya3VvaWZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTgwNTY5NzUsImV4cCI6MjA3MzYzMjk3NX0.i_OioOUbgn6BN-38-ps26siSY4_iRH6Ac3boAHywPng';
const EDGE_FUNCTION_URL = `${SUPABASE_URL}/functions/v1/chat-completion-openrouter`;

export class OpenRouterProvider extends ProviderBase {
  constructor() {
    super();
    this.edgeFunctionUrl = EDGE_FUNCTION_URL;
  }

  // =========================================================================
  // Provider Identity
  // =========================================================================

  getId() {
    return 'openrouter';
  }

  getName() {
    return 'OpenRouter';
  }

  getModels() {
    // January 2026: Curated list of top models available via OpenRouter
    // OpenRouter offers 100+ models - this is a curated selection of the best
    // See: https://openrouter.ai/models
    // Tool support notes: OpenRouter uses OpenAI-compatible API, most models support function calling
    return [
      // Llama 4 Family (Meta, April 2025) - 10M context
      {
        id: 'meta-llama/llama-4-maverick',
        name: 'Llama 4 Maverick',
        description: 'Meta flagship (400B MoE, 10M context)',
        supportsTools: true
      },
      {
        id: 'meta-llama/llama-4-scout',
        name: 'Llama 4 Scout',
        description: 'Meta efficient (109B MoE, 16 experts)',
        supportsTools: true
      },
      // Llama 3.3 (proven, fast)
      {
        id: 'meta-llama/llama-3.3-70b-instruct',
        name: 'Llama 3.3 70B',
        description: 'Proven, fast, multilingual',
        supportsTools: true
      },
      // Mistral Family - strong function calling
      {
        id: 'mistralai/mistral-medium-3',
        name: 'Mistral Medium 3',
        description: 'Mistral flagship enterprise',
        supportsTools: true
      },
      {
        id: 'mistralai/mistral-small-3.1-24b-instruct',
        name: 'Mistral Small 3.1',
        description: 'Efficient 24B, function calling optimized',
        supportsTools: true
      },
      {
        id: 'mistralai/devstral-small',
        name: 'Devstral',
        description: 'Agentic coding specialist (256K context)',
        supportsTools: true
      },
      // DeepSeek Family - excellent tool use
      {
        id: 'deepseek/deepseek-v3.2',
        name: 'DeepSeek V3.2',
        description: 'GPT-5 class reasoning, tool integration',
        supportsTools: true
      },
      {
        id: 'deepseek/deepseek-v3.2-speciale',
        name: 'DeepSeek V3.2 Speciale',
        description: 'High-compute, designed for tool use',
        supportsTools: true
      },
      {
        id: 'deepseek/deepseek-chat',
        name: 'DeepSeek V3',
        description: 'Fast, efficient',
        supportsTools: true
      },
      // Other notable models
      {
        id: 'qwen/qwen-2.5-72b-instruct',
        name: 'Qwen 2.5 72B',
        description: 'Alibaba flagship',
        supportsTools: true
      },
      // Free tier options (for experimentation)
      {
        id: 'meta-llama/llama-4-maverick:free',
        name: 'Llama 4 Maverick (Free)',
        description: 'Free tier with rate limits',
        supportsTools: true
      },
      {
        id: 'mistralai/mistral-7b-instruct:free',
        name: 'Mistral 7B (Free)',
        description: 'Free tier for testing',
        supportsTools: false  // Limited capability
      }
    ];
  }

  getDefaultModel() {
    return 'meta-llama/llama-4-maverick';
  }

  // =========================================================================
  // Provider Capabilities
  // =========================================================================

  supportsStreaming() {
    return true;
  }

  supportsCaching() {
    return false; // OpenRouter doesn't have Claude-style prompt caching
  }

  supportsFileUpload() {
    return true; // Many OpenRouter models support vision
  }

  supportsTools() {
    return true; // Most OpenRouter models support function calling
  }

  // =========================================================================
  // Settings Schema (Phase 6B-E: Provider-Specific Settings UI)
  // =========================================================================

  /**
   * Get the settings schema for OpenRouter models.
   * OpenRouter uses OpenAI-compatible format - provides generic settings
   * that work across most models (passthrough to underlying providers).
   * @param {string} modelId - The model ID
   * @returns {Array} Array of setting definitions
   */
  static getSettingsSchema(modelId) {
    // OpenRouter passes through to underlying providers
    // Use generic OpenAI-compatible settings that work with most models
    return [
      {
        id: 'temperature',
        type: 'slider',
        label: 'Temperature',
        hint: 'Controls randomness (model-dependent range)',
        min: 0,
        max: 2,
        step: 0.1,
        default: 1.0
      },
      {
        id: 'maxTokens',
        type: 'slider',
        label: 'Max Tokens',
        hint: 'Maximum response length',
        min: 256,
        max: 128000,
        step: 256,
        default: 4096
      },
      {
        id: 'topP',
        type: 'slider',
        label: 'Top P',
        hint: 'Nucleus sampling',
        min: 0,
        max: 1,
        step: 0.01,
        default: 1.0,
        advanced: true
      },
      {
        id: 'frequencyPenalty',
        type: 'slider',
        label: 'Frequency Penalty',
        hint: 'May not be supported by all models',
        min: -2,
        max: 2,
        step: 0.1,
        default: 0,
        advanced: true
      },
      {
        id: 'presencePenalty',
        type: 'slider',
        label: 'Presence Penalty',
        hint: 'May not be supported by all models',
        min: -2,
        max: 2,
        step: 0.1,
        default: 0,
        advanced: true
      }
    ];
  }

  // =========================================================================
  // API Key Management
  // Note: Storage now handled by ApiKeyManager (Session 13c)
  // Legacy 'openrouter_api_key' is migrated to user-scoped storage on auth
  // =========================================================================

  /**
   * Check if a model supports streaming (most do, but some may not)
   * @param {string} modelId
   * @returns {boolean}
   */
  modelSupportsStreaming(modelId) {
    // Most OpenRouter models support streaming
    // Add exceptions here if discovered
    return true;
  }

  /**
   * Check if a model supports tools
   * @param {string} modelId
   * @returns {boolean}
   */
  modelSupportsTools(modelId) {
    // Most modern models support function calling
    // Older/smaller models may not - add exceptions if discovered
    const noToolsModels = [
      'mistralai/mistral-7b-instruct:free',
    ];
    return !noToolsModels.includes(modelId);
  }

  /**
   * Check if a model supports system prompts
   * @param {string} modelId
   * @returns {boolean}
   */
  modelSupportsSystemPrompt(modelId) {
    // All modern instruction-tuned models support system prompts
    return true;
  }

  // =========================================================================
  // API Methods
  // =========================================================================

  /**
   * Validate an API key by checking format
   * @param {string} key - The API key to validate
   * @returns {Promise<{valid: boolean, error?: string}>}
   */
  async validateApiKey(key) {
    // Check format first
    if (!key || !key.startsWith('sk-or-')) {
      return { valid: false, error: 'Invalid key format. OpenRouter keys start with sk-or-' };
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
          model: 'mistralai/mistral-7b-instruct:free', // Use free model for validation
          messages: [{ role: 'user', content: 'Hi' }],
          apiKey: key,
          max_tokens: 1,
          stream: false,
        }),
      });

      if (response.ok) {
        console.log('💬 [OpenRouter] API key validated successfully');
        return { valid: true };
      }

      // Parse error
      const error = await response.json();
      if (response.status === 401) {
        return { valid: false, error: 'Invalid API key. Please check your key and try again.' };
      }
      if (response.status === 402) {
        return { valid: false, error: 'Insufficient credits. Please add credits to your OpenRouter account.' };
      }
      return { valid: false, error: error.error || 'API key validation failed' };
    } catch (e) {
      console.error('💬 [OpenRouter] Key validation error:', e);
      return { valid: false, error: 'Network error. Please check your connection.' };
    }
  }

  /**
   * Send a message to OpenRouter API via Edge Function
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
        error: 'No API key configured. Please add your OpenRouter API key in Settings.'
      };
    }

    // Get model settings
    const apiSettings = window.modelSettings?.getApiSettings(model) || { max_tokens: 4096 };
    const aiName = window.modelSettings?.getAiName() || 'Assistant';

    // Build messages array (OpenAI format: system as first message)
    const formattedMessages = this.formatMessages(messages, systemPrompt, aiName, model);

    // Check model capabilities
    const canStream = this.modelSupportsStreaming(model);

    // Build request
    const requestBody = {
      model,
      messages: formattedMessages,
      apiKey,
      stream: canStream && !!onChunk,
      max_tokens: apiSettings.max_tokens || 4096,
    };

    // Add temperature if set
    if (apiSettings.temperature !== undefined) {
      requestBody.temperature = apiSettings.temperature;
    }

    // Add top_p if set
    if (apiSettings.top_p !== undefined) {
      requestBody.top_p = apiSettings.top_p;
    }

    // OpenAI-compatible parameters
    if (apiSettings.frequencyPenalty !== undefined) {
      requestBody.frequency_penalty = apiSettings.frequencyPenalty;
    }
    if (apiSettings.presencePenalty !== undefined) {
      requestBody.presence_penalty = apiSettings.presencePenalty;
    }

    console.log('💬 [OpenRouter] Sending message:', {
      model,
      messageCount: formattedMessages.length,
      hasSystem: formattedMessages[0]?.role === 'system',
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
        console.error('💬 [OpenRouter] API error:', response.status, errorData);

        let userMessage = errorData.error || `API error: ${response.status}`;
        if (response.status === 401) {
          userMessage = 'Invalid API key. Please check your key in Settings.';
        } else if (response.status === 402) {
          userMessage = 'Insufficient credits. Please add credits to your OpenRouter account.';
        } else if (response.status === 429) {
          userMessage = 'Rate limit reached. Please wait a moment and try again.';
        } else if (response.status === 500 || response.status === 503) {
          userMessage = 'OpenRouter service error. Please try again later.';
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
      const content = result.choices?.[0]?.message?.content || '';

      return {
        success: true,
        content,
        usage: result.usage ? {
          input_tokens: result.usage.prompt_tokens,
          output_tokens: result.usage.completion_tokens
        } : undefined,
        stopReason: result.choices?.[0]?.finish_reason
      };

    } catch (e) {
      if (e.name === 'AbortError') {
        console.log('💬 [OpenRouter] Request aborted');
        return { success: false, error: 'Request cancelled', aborted: true };
      }

      console.error('💬 [OpenRouter] Request error:', e);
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

    // Check if model supports tools
    if (!this.modelSupportsTools(model)) {
      console.log(`💬 [OpenRouter] Model ${model} doesn't support tools, falling back to sendMessage`);
      return this.sendMessage({ model, messages, systemPrompt, onChunk, signal });
    }

    // If no tools provided, fall back to regular sendMessage
    if (!tools || tools.length === 0) {
      return this.sendMessage({ model, messages, systemPrompt, onChunk, signal });
    }

    // Get API key
    const apiKey = this.loadApiKey();
    if (!apiKey) {
      return {
        success: false,
        error: 'No API key configured. Please add your OpenRouter API key in Settings.'
      };
    }

    // Get tool executor
    const toolExecutor = window.toolExecutor;
    if (!toolExecutor) {
      console.error('💬 [OpenRouter] Tool executor not available');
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

    console.log('💬 [OpenRouter] Starting tool-enabled conversation:', {
      model,
      toolCount: tools.length,
      toolNames: tools.map(t => t.function?.name || t.name)
    });

    try {
      while (iterations < MAX_ITERATIONS) {
        iterations++;

        const apiSettings = window.modelSettings?.getApiSettings(model) || { max_tokens: 4096 };
        const aiName = window.modelSettings?.getAiName() || 'Assistant';

        // Build messages array
        const formattedMessages = this.formatMessages(currentMessages, systemPrompt, aiName, model);

        // Add tool guidance to system message
        if (tools && tools.length > 0 && formattedMessages[0]?.role === 'system') {
          const toolGuidance = `\n\n## Available Tools\nYou have access to tools for searching the web and fetching URLs. Use them when asked about current information, prices, news, or anything that might have changed since your training.`;
          formattedMessages[0].content += toolGuidance;
        }

        const requestBody = {
          model,
          messages: formattedMessages,
          apiKey,
          tools,
          stream: false, // Don't stream during tool loop
          max_tokens: apiSettings.max_tokens || 4096,
        };

        if (apiSettings.temperature !== undefined) {
          requestBody.temperature = apiSettings.temperature;
        }

        // Add top_p if set
        if (apiSettings.top_p !== undefined) {
          requestBody.top_p = apiSettings.top_p;
        }

        // Let the model decide when to use tools
        if (iterations === 1 && tools.length > 0) {
          requestBody.tool_choice = 'auto';
        }

        console.log(`💬 [OpenRouter] Tool loop iteration ${iterations}:`, {
          messageCount: formattedMessages.length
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
          console.error('💬 [OpenRouter] API error in tool loop:', response.status, errorData);
          return {
            success: false,
            error: errorData.error || `API error: ${response.status}`,
            content: fullContent
          };
        }

        const result = await response.json();

        // Accumulate usage
        if (result.usage) {
          totalUsage.input_tokens += result.usage.prompt_tokens || 0;
          totalUsage.output_tokens += result.usage.completion_tokens || 0;
        }

        const choice = result.choices?.[0];
        const message = choice?.message;

        // Check for tool calls (OpenAI format)
        if (this.hasToolCalls(result)) {
          // Extract any text content
          const textContent = message?.content || '';
          if (textContent) {
            fullContent += textContent;
            onChunk?.(textContent);
          }

          // Extract and execute tool calls
          const toolCalls = this.extractToolCalls(result);
          console.log(`💬 [OpenRouter] Tool calls detected:`, toolCalls.map(t => t.name));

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
                id: call.id,
                name: call.name,
                result: toolResult
              };
            })
          );

          // Build messages with tool results for next iteration
          currentMessages = this.appendToolResults(currentMessages, message, toolResults);

        } else {
          // No tool calls - this is the final response
          console.log('💬 [OpenRouter] No tool calls in response - final answer');
          const finalContent = message?.content || '';
          fullContent += finalContent;
          onChunk?.(finalContent);

          console.log('💬 [OpenRouter] Tool loop complete:', {
            iterations,
            contentLength: fullContent.length,
            totalUsage
          });

          return {
            success: true,
            content: fullContent,
            usage: totalUsage,
            stopReason: choice?.finish_reason
          };
        }
      }

      // Max iterations reached
      console.warn('💬 [OpenRouter] Max tool iterations reached');
      return {
        success: true,
        content: fullContent + '\n\n[Tool loop limit reached]',
        usage: totalUsage,
        stopReason: 'max_iterations'
      };

    } catch (e) {
      if (e.name === 'AbortError') {
        console.log('💬 [OpenRouter] Tool request aborted');
        return { success: false, error: 'Request cancelled', aborted: true, content: fullContent };
      }

      console.error('💬 [OpenRouter] Tool loop error:', e);
      return {
        success: false,
        error: e.message || 'Tool execution error',
        content: fullContent
      };
    }
  }

  /**
   * Handle SSE streaming response (OpenAI format)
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

            // Skip [DONE] marker
            if (data === '[DONE]') {
              continue;
            }

            try {
              const event = JSON.parse(data);

              // OpenAI format: choices[0].delta.content
              const delta = event.choices?.[0]?.delta;
              if (delta?.content) {
                fullContent += delta.content;
                onChunk(delta.content);
              }

              // Check for finish reason
              const finishReason = event.choices?.[0]?.finish_reason;
              if (finishReason) {
                stopReason = finishReason;
              }

              // Some responses include usage in final event
              if (event.usage) {
                usage = {
                  input_tokens: event.usage.prompt_tokens,
                  output_tokens: event.usage.completion_tokens
                };
              }
            } catch (parseError) {
              console.warn('💬 [OpenRouter] SSE parse error:', parseError, data);
            }
          }
        }
      }

      console.log('💬 [OpenRouter] Stream complete:', {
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
      console.error('💬 [OpenRouter] Stream error:', e);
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
  // OpenRouter-specific helpers
  // =========================================================================

  /**
   * Format messages for OpenRouter API (OpenAI-compatible)
   * @param {Array} messages - Conversation messages
   * @param {string} systemPrompt - System prompt
   * @param {string} aiName - AI name for personalization
   * @param {string} model - Model ID (for capability checking)
   * @returns {Array}
   */
  formatMessages(messages, systemPrompt, aiName, model) {
    const formatted = [];

    // Add system prompt as first message (if model supports it)
    if (systemPrompt && this.modelSupportsSystemPrompt(model)) {
      let system = systemPrompt;
      if (aiName && aiName !== 'Assistant') {
        system = `Your name is ${aiName}. Address yourself as ${aiName} when appropriate.\n\n${systemPrompt}`;
      }
      formatted.push({ role: 'system', content: system });
    }

    // Add conversation messages
    if (messages && Array.isArray(messages)) {
      for (const msg of messages) {
        const formattedMsg = {
          role: msg.role,
          content: this.transformContent(msg.content)
        };

        // Preserve tool_calls for assistant messages (required for tool loop)
        if (msg.tool_calls) {
          formattedMsg.tool_calls = msg.tool_calls;
        }

        // Preserve tool_call_id for tool result messages
        if (msg.tool_call_id) {
          formattedMsg.tool_call_id = msg.tool_call_id;
        }

        formatted.push(formattedMsg);
      }
    }

    return formatted;
  }

  /**
   * Transform message content from Claude format to OpenAI-compatible format
   * (OpenRouter uses OpenAI-compatible API)
   * @param {string|Array} content - Message content (string or Claude content array)
   * @returns {string|Array} - OpenAI-compatible content
   */
  transformContent(content) {
    // String content passes through unchanged
    if (typeof content === 'string') {
      return content;
    }

    // Not an array - pass through
    if (!Array.isArray(content)) {
      return content;
    }

    // Transform Claude content blocks to OpenAI format
    const transformed = [];

    for (const block of content) {
      if (block.type === 'text') {
        // Text blocks are the same format
        transformed.push({ type: 'text', text: block.text });
      } else if (block.type === 'image' && block.source?.type === 'base64') {
        // Transform Claude image to OpenAI image_url
        const mediaType = block.source.media_type;
        const base64Data = block.source.data;
        transformed.push({
          type: 'image_url',
          image_url: {
            url: `data:${mediaType};base64,${base64Data}`
          }
        });
      } else if (block.type === 'document') {
        // OpenRouter uses OpenAI-compatible format which has no document type
        // Be honest - don't pretend we processed it
        transformed.push({
          type: 'text',
          text: '[PDF attached but not processed - This model does not support PDF documents. For PDF analysis, start a new conversation with Claude or Gemini.]'
        });
      } else {
        // Unknown block type
        console.warn('💬 [OpenRouter] Unknown content block type:', block.type);
      }
    }

    // If only one text block, return as string for simpler API call
    if (transformed.length === 1 && transformed[0].type === 'text') {
      return transformed[0].text;
    }

    return transformed.length > 0 ? transformed : content;
  }

  // =========================================================================
  // Tool Support (OpenAI-compatible format)
  // =========================================================================

  /**
   * Check if response contains tool calls
   * @param {Object} response - API response
   * @returns {boolean}
   */
  hasToolCalls(response) {
    const toolCalls = response?.choices?.[0]?.message?.tool_calls;
    return Array.isArray(toolCalls) && toolCalls.length > 0;
  }

  /**
   * Extract tool calls from response
   * @param {Object} response
   * @returns {Array<{id: string, name: string, input: Object}>}
   */
  extractToolCalls(response) {
    const toolCalls = response?.choices?.[0]?.message?.tool_calls;
    if (!Array.isArray(toolCalls)) {
      return [];
    }

    return toolCalls.map(call => {
      let input = {};
      try {
        input = JSON.parse(call.function?.arguments || '{}');
      } catch (e) {
        console.warn('💬 [OpenRouter] Failed to parse tool arguments:', e);
      }

      return {
        id: call.id,
        name: call.function?.name,
        input
      };
    });
  }

  /**
   * Build messages array with tool results appended
   * OpenAI format: Add assistant message with tool_calls, then tool result messages
   * @param {Array} messages - Original message history
   * @param {Object} assistantMessage - Assistant's message with tool_calls
   * @param {Array<{id: string, name: string, result: Object}>} toolResults
   * @returns {Array}
   */
  appendToolResults(messages, assistantMessage, toolResults) {
    const newMessages = [...messages];

    // Add assistant's response (contains tool_calls)
    // Note: Use empty string instead of null for content - some API versions reject null
    newMessages.push({
      role: 'assistant',
      content: assistantMessage.content || '',
      tool_calls: assistantMessage.tool_calls
    });

    // Add tool results
    for (const result of toolResults) {
      newMessages.push({
        role: 'tool',
        tool_call_id: result.id,
        content: typeof result.result === 'string'
          ? result.result
          : JSON.stringify(result.result)
      });
    }

    return newMessages;
  }
}

// Global access for compatibility
window.OpenRouterProvider = OpenRouterProvider;

console.log('💬 OpenRouterProvider loaded (Phase 6B-C4)');
