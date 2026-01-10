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

  supportsTools() {
    return true; // Claude supports function calling
  }

  // =========================================================================
  // Settings Schema (Phase 6B-E: Provider-Specific Settings UI)
  // =========================================================================

  /**
   * Get the settings schema for Claude models.
   * Claude-specific: Extended thinking, effort (Opus only), prompt caching.
   * @param {string} modelId - The model ID
   * @returns {Array} Array of setting definitions
   */
  static getSettingsSchema(modelId) {
    const isOpus = modelId?.toLowerCase().includes('opus');

    const schema = [
      {
        id: 'temperature',
        type: 'slider',
        label: 'Temperature',
        hint: 'Controls randomness (0=focused, 1=creative)',
        min: 0,
        max: 1,
        step: 0.1,
        default: 1.0,
        disabled: (s) => s.thinkingEnabled
      },
      {
        id: 'maxTokens',
        type: 'slider',
        label: 'Max Tokens',
        hint: 'Maximum response length',
        min: 256,
        max: 64000,
        step: 256,
        default: 4096
      },
      {
        id: 'thinkingEnabled',
        type: 'toggle',
        label: 'Extended Thinking',
        hint: 'Enable step-by-step reasoning (disables temperature)',
        default: false
      },
      {
        id: 'budgetTokens',
        type: 'slider',
        label: 'Thinking Budget',
        hint: 'Max tokens for internal reasoning',
        min: 1024,
        max: 32000,
        step: 1024,
        default: 10000,
        visible: (s) => s.thinkingEnabled
      }
    ];

    // Add effort setting for Opus models only
    if (isOpus) {
      schema.push({
        id: 'effort',
        type: 'select',
        label: 'Effort',
        hint: 'How much compute to use (Opus only)',
        options: [
          { value: 'high', label: 'High (default)' },
          { value: 'medium', label: 'Medium' },
          { value: 'low', label: 'Low' }
        ],
        default: 'high'
      });
    }

    // Add advanced settings
    schema.push({
      id: 'topP',
      type: 'slider',
      label: 'Top P',
      hint: 'Nucleus sampling (alternative to temperature)',
      min: 0.95,
      max: 1.0,
      step: 0.01,
      default: 1.0,
      advanced: true,
      disabled: (s) => s.thinkingEnabled
    });

    return schema;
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
   * Send a message with tool support
   *
   * This method handles the complete tool loop:
   * 1. Send message with tools available
   * 2. If Claude responds with tool_use, execute the tools
   * 3. Send tool results back to Claude
   * 4. Repeat until Claude responds without tool_use (or max iterations)
   *
   * @param {Object} params
   * @param {string} params.model - Model ID to use
   * @param {Array} params.messages - Conversation history
   * @param {string} [params.systemPrompt] - System prompt
   * @param {Array} [params.tools] - Tool definitions (Claude format)
   * @param {function} [params.onChunk] - Callback for streaming text chunks
   * @param {function} [params.onToolStatus] - Callback for tool execution status
   * @param {AbortSignal} [params.signal] - Abort signal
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
        error: 'No API key configured. Please add your Claude API key in Settings.'
      };
    }

    // Get tool executor
    const toolExecutor = window.toolExecutor;
    if (!toolExecutor) {
      console.error('💬 [Claude] Tool executor not available');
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

    console.log('💬 [Claude] Starting tool-enabled conversation:', {
      model,
      toolCount: tools.length,
      toolNames: tools.map(t => t.name)
    });

    try {
      while (iterations < MAX_ITERATIONS) {
        iterations++;

        // Build request (non-streaming for tool responses, streaming for final)
        // Note: We disable streaming during tool loops because we need the full response
        // to detect and extract tool calls. Streaming will be enabled for the final response.
        const isToolLoop = iterations > 1;

        const apiSettings = window.modelSettings?.getApiSettings(model) || { max_tokens: 4096 };
        const aiName = window.modelSettings?.getAiName() || 'Claude';

        let finalSystemPrompt = systemPrompt;
        if (aiName && aiName !== 'Claude' && systemPrompt) {
          finalSystemPrompt = `Your name is ${aiName}. Address yourself as ${aiName} when appropriate.\n\n${systemPrompt}`;
        }

        // Add tool guidance when tools are available
        if (tools && tools.length > 0) {
          const toolGuidance = `\n\n## Available Tools - CRITICAL INSTRUCTIONS\n\nYou have access to the following tools and MUST use them appropriately:\n\n` +
            `- **web_search**: Search the web for current information. You MUST use this tool for ANY question about:\n` +
            `  - Current prices (stocks, crypto, commodities)\n` +
            `  - Recent news or events\n` +
            `  - Information that may have changed since your training cutoff\n` +
            `  - Any query containing words like "current", "today", "latest", "now", "recent"\n\n` +
            `- **fetch_url**: Read the content of a specific URL.\n\n` +
            `CRITICAL: Your training data is outdated. When asked about current information, you MUST use web_search FIRST before responding. Do NOT guess or use outdated information. Do NOT say you cannot access real-time data - USE THE TOOL.`;
          finalSystemPrompt = (finalSystemPrompt || '') + toolGuidance;
          console.log('💬 [Claude] Tool guidance added to system prompt');
        }

        const system = finalSystemPrompt ? this.buildSystemPrompt(finalSystemPrompt) : undefined;

        const requestBody = {
          model,
          messages: currentMessages,
          apiKey,
          tools, // Include tools
          stream: false, // Don't stream during tool loop (need full response for parsing)
          max_tokens: apiSettings.max_tokens || 4096,
        };

        // Force tool use on first iteration to prevent Claude from hallucinating tool results
        // BUT: Can't force tool_choice when thinking is enabled (API limitation)
        // On subsequent iterations, Claude can decide (might not need tools for final response)
        if (iterations === 1 && tools && tools.length > 0 && !apiSettings.thinking) {
          requestBody.tool_choice = { type: 'any' };
          console.log('💬 [Claude] Forcing tool use on first iteration (thinking disabled)');
        } else if (iterations === 1 && tools && tools.length > 0 && apiSettings.thinking) {
          console.log('💬 [Claude] Tool use NOT forced (thinking enabled - API limitation). Relying on prompting.');
        }

        if (apiSettings.temperature !== undefined && !apiSettings.thinking) {
          requestBody.temperature = apiSettings.temperature;
        }
        if (apiSettings.top_p !== undefined && apiSettings.temperature === undefined && !apiSettings.thinking) {
          requestBody.top_p = apiSettings.top_p;
        }
        if (apiSettings.thinking) {
          requestBody.thinking = apiSettings.thinking;
        }
        if (apiSettings.effort) {
          requestBody.effort = apiSettings.effort;
        }
        if (system) {
          requestBody.system = system;
        }

        console.log(`💬 [Claude] Tool loop iteration ${iterations}:`, {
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
          console.error('💬 [Claude] API error in tool loop:', response.status, errorData);
          return {
            success: false,
            error: errorData.error || `API error: ${response.status}`,
            content: fullContent // Return any accumulated content
          };
        }

        const result = await response.json();

        // Accumulate usage
        if (result.usage) {
          totalUsage.input_tokens += result.usage.input_tokens || 0;
          totalUsage.output_tokens += result.usage.output_tokens || 0;
        }

        // Check for tool calls
        if (this.hasToolCalls(result)) {
          // Extract any text content (Claude might say "Let me search for that...")
          const textContent = this.extractTextContent(result);
          if (textContent) {
            fullContent += textContent;
            onChunk?.(textContent);
          }

          // Extract and execute tool calls
          const toolCalls = this.extractToolCalls(result);
          console.log(`💬 [Claude] Tool calls detected:`, toolCalls.map(t => t.name));

          // Execute tools (in parallel)
          const toolResults = await Promise.all(
            toolCalls.map(async (call) => {
              // Notify UI of tool execution
              onToolStatus?.({
                type: call.name,
                status: 'executing',
                input: call.input
              });

              // Execute tool
              const toolResult = await toolExecutor.execute(call.name, call.input);

              // Notify UI of completion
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
          currentMessages = this.appendToolResults(currentMessages, result, toolResults);

        } else {
          // No tool calls - this is the final response
          console.log('💬 [Claude] No tool calls in response - Claude answered directly');
          const finalContent = this.extractTextContent(result) ||
                               result.content?.[0]?.text ||
                               '';
          fullContent += finalContent;
          onChunk?.(finalContent);

          console.log('💬 [Claude] Tool loop complete:', {
            iterations,
            contentLength: fullContent.length,
            totalUsage
          });

          return {
            success: true,
            content: fullContent,
            usage: totalUsage,
            stopReason: result.stop_reason
          };
        }
      }

      // Max iterations reached
      console.warn('💬 [Claude] Max tool iterations reached');
      return {
        success: true, // Partial success - we have content
        content: fullContent + '\n\n[Tool loop limit reached]',
        usage: totalUsage,
        stopReason: 'max_iterations'
      };

    } catch (e) {
      if (e.name === 'AbortError') {
        console.log('💬 [Claude] Tool request aborted');
        return { success: false, error: 'Request cancelled', aborted: true, content: fullContent };
      }

      console.error('💬 [Claude] Tool loop error:', e);
      return {
        success: false,
        error: e.message || 'Tool execution error',
        content: fullContent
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

  // =========================================================================
  // Tool Support (Tool Infrastructure Session)
  // =========================================================================

  /**
   * Check if response contains tool calls
   * @param {Object} response - Claude API response
   * @returns {boolean}
   */
  hasToolCalls(response) {
    if (!response?.content || !Array.isArray(response.content)) {
      return false;
    }
    return response.content.some(block => block.type === 'tool_use');
  }

  /**
   * Extract tool calls from response
   * @param {Object} response - Claude API response
   * @returns {Array<{id: string, name: string, input: Object}>}
   */
  extractToolCalls(response) {
    if (!response?.content || !Array.isArray(response.content)) {
      return [];
    }

    return response.content
      .filter(block => block.type === 'tool_use')
      .map(block => ({
        id: block.id,
        name: block.name,
        input: block.input
      }));
  }

  /**
   * Extract text content from response (for display while tools execute)
   * @param {Object} response - Claude API response
   * @returns {string}
   */
  extractTextContent(response) {
    if (!response?.content || !Array.isArray(response.content)) {
      return '';
    }

    return response.content
      .filter(block => block.type === 'text')
      .map(block => block.text)
      .join('');
  }

  /**
   * Format tool results for Claude API
   * @param {Array<{id: string, name: string, result: Object}>} toolResults
   * @returns {Array} - Claude tool_result format
   */
  formatToolResults(toolResults) {
    return toolResults.map(result => ({
      type: 'tool_result',
      tool_use_id: result.id,
      content: typeof result.result === 'string'
        ? result.result
        : JSON.stringify(result.result)
    }));
  }

  /**
   * Build messages array with tool results appended
   * This creates the continuation messages for the tool loop.
   *
   * Claude's tool flow:
   * 1. User message → Claude responds with tool_use
   * 2. We execute the tool
   * 3. We send: [original messages] + [assistant's tool_use response] + [user message with tool_result]
   * 4. Claude responds with final answer (or more tool calls)
   *
   * @param {Array} messages - Original message history
   * @param {Object} assistantResponse - Claude's response containing tool_use
   * @param {Array<{id: string, name: string, result: Object}>} toolResults
   * @returns {Array} - Messages ready for next API call
   */
  appendToolResults(messages, assistantResponse, toolResults) {
    // Clone messages to avoid mutation
    const newMessages = [...messages];

    // Add assistant's response (which contained the tool_use blocks)
    // Note: response.content is an array that may contain both text and tool_use blocks
    newMessages.push({
      role: 'assistant',
      content: assistantResponse.content
    });

    // Add tool results as a user message
    newMessages.push({
      role: 'user',
      content: this.formatToolResults(toolResults)
    });

    return newMessages;
  }
}

// Global access for compatibility
window.ClaudeProvider = ClaudeProvider;

console.log('💬 ClaudeProvider loaded (Phase 6B-B1 + Tool Infrastructure)');
