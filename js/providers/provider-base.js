/**
 * ProviderBase - Abstract interface for AI providers
 *
 * Phase 6B-A: Initial skeleton
 * Phase 6B-C: Added supportsTools() and sendMessageWithTools() for multi-provider tool support
 *
 * Pattern: ES6 export + window global (matches auth.js)
 */

export class ProviderBase {
  constructor() {
    if (new.target === ProviderBase) {
      throw new Error('ProviderBase is abstract and cannot be instantiated directly');
    }
  }

  // =========================================================================
  // Provider Identity (must override)
  // =========================================================================

  /**
   * Unique identifier for this provider
   * @returns {string} e.g., 'claude', 'openai', 'gemini'
   */
  getId() {
    throw new Error('getId() must be implemented by subclass');
  }

  /**
   * Display name for UI
   * @returns {string} e.g., 'Claude', 'ChatGPT', 'Gemini'
   */
  getName() {
    throw new Error('getName() must be implemented by subclass');
  }

  /**
   * Available models for this provider
   * @returns {Array<{id: string, name: string, description: string}>}
   */
  getModels() {
    throw new Error('getModels() must be implemented by subclass');
  }

  /**
   * Default model ID
   * @returns {string}
   */
  getDefaultModel() {
    throw new Error('getDefaultModel() must be implemented by subclass');
  }

  // =========================================================================
  // Provider Capabilities
  // =========================================================================

  /**
   * Whether this provider supports streaming responses
   * @returns {boolean}
   */
  supportsStreaming() {
    return true; // Most providers do
  }

  /**
   * Whether this provider supports prompt caching
   * @returns {boolean}
   */
  supportsCaching() {
    return false; // Override in providers that support it
  }

  /**
   * Whether this provider supports file uploads
   * @returns {boolean}
   */
  supportsFileUpload() {
    return false; // Override in providers that support it
  }

  /**
   * Whether this provider supports tool/function calling
   * @returns {boolean}
   */
  supportsTools() {
    return false; // Override in providers that support it
  }

  // =========================================================================
  // Settings Schema (Phase 6B-E: Provider-Specific Settings UI)
  // =========================================================================

  /**
   * Get the settings schema for this provider and model.
   * Returns an array of setting definitions that the UI renders dynamically.
   *
   * Schema format:
   * {
   *   id: string,           // Storage key (e.g., 'temperature')
   *   type: 'slider' | 'toggle' | 'select',
   *   label: string,        // Display label
   *   hint?: string,        // Tooltip/help text
   *   min?: number,         // For sliders
   *   max?: number,
   *   step?: number,
   *   default: any,
   *   options?: Array<{ value: string, label: string }>,  // For selects
   *   visible?: (settings, modelId) => boolean,           // Conditional rendering
   *   disabled?: (settings, modelId) => boolean,          // Conditional disabled
   *   advanced?: boolean,   // Put in collapsible "Advanced" section
   * }
   *
   * @param {string} modelId - The model ID to get schema for
   * @returns {Array} Array of setting definitions
   */
  static getSettingsSchema(modelId) {
    // Default: minimal settings for unknown providers
    return [
      {
        id: 'temperature',
        type: 'slider',
        label: 'Temperature',
        hint: 'Controls randomness (0=focused, 1=creative)',
        min: 0,
        max: 1,
        step: 0.1,
        default: 1.0
      },
      {
        id: 'maxTokens',
        type: 'slider',
        label: 'Max Tokens',
        hint: 'Maximum response length',
        min: 256,
        max: 4096,
        step: 256,
        default: 4096
      }
    ];
  }

  // =========================================================================
  // API Key Management (localStorage)
  // =========================================================================

  /**
   * Load API key from user-scoped storage (Session 13c)
   * Uses ApiKeyManager for security - keys are scoped to user ID
   * @returns {string|null}
   */
  loadApiKey() {
    // Use ApiKeyManager if available (preferred)
    if (window.ApiKeyManager) {
      return window.ApiKeyManager.getKey(this.getId());
    }
    // Fallback to legacy storage (during initialization)
    try {
      return localStorage.getItem(`pm-api-key-${this.getId()}`);
    } catch (e) {
      console.error(`Failed to load API key for ${this.getId()}:`, e);
      return null;
    }
  }

  /**
   * Save API key to user-scoped storage (Session 13c)
   * @param {string} key - The API key to save
   */
  saveApiKey(key) {
    // Use ApiKeyManager if available (preferred)
    if (window.ApiKeyManager) {
      window.ApiKeyManager.setKey(this.getId(), key);
      return;
    }
    // Fallback to legacy storage
    try {
      if (key) {
        localStorage.setItem(`pm-api-key-${this.getId()}`, key);
        console.log(`💬 API key saved for ${this.getId()}`);
      } else {
        this.removeApiKey();
      }
    } catch (e) {
      console.error(`Failed to save API key for ${this.getId()}:`, e);
    }
  }

  /**
   * Remove API key from storage
   */
  removeApiKey() {
    if (window.ApiKeyManager) {
      window.ApiKeyManager.removeKey(this.getId());
      return;
    }
    try {
      localStorage.removeItem(`pm-api-key-${this.getId()}`);
      console.log(`💬 API key removed for ${this.getId()}`);
    } catch (e) {
      console.error(`Failed to remove API key for ${this.getId()}:`, e);
    }
  }

  /**
   * Check if API key is configured
   * @returns {boolean}
   */
  hasApiKey() {
    return !!this.loadApiKey();
  }

  // =========================================================================
  // API Methods (skeleton - Phase B implements)
  // =========================================================================

  /**
   * Validate an API key
   * @param {string} key - The API key to validate
   * @returns {Promise<{valid: boolean, error?: string}>}
   */
  async validateApiKey(key) {
    console.log(`💬 [${this.getId()}] validateApiKey() - Not implemented (Phase B)`);
    return { valid: false, error: 'Not implemented (Phase B)' };
  }

  /**
   * Send a message and get a response (streaming or non-streaming)
   * @param {Object} params
   * @param {string} params.model - Model ID to use
   * @param {Array<{role: string, content: string}>} params.messages - Conversation history
   * @param {string} [params.systemPrompt] - System prompt (Protocol Memory context)
   * @param {function} [params.onChunk] - Callback for streaming chunks
   * @param {AbortSignal} [params.signal] - Abort signal for cancellation
   * @returns {Promise<{success: boolean, content?: string, error?: string, usage?: Object}>}
   */
  async sendMessage(params) {
    console.log(`💬 [${this.getId()}] sendMessage() - Not implemented`, params);
    return {
      success: false,
      error: 'Not implemented'
    };
  }

  /**
   * Send a message with tool/function calling support
   *
   * Handles the complete tool loop:
   * 1. Send message with tools available
   * 2. If AI responds with tool calls, execute them
   * 3. Send tool results back to AI
   * 4. Repeat until AI responds without tool calls (or max iterations)
   *
   * @param {Object} params
   * @param {string} params.model - Model ID to use
   * @param {Array} params.messages - Conversation history
   * @param {string} [params.systemPrompt] - System prompt
   * @param {Array} [params.tools] - Tool definitions (provider-specific format)
   * @param {function} [params.onChunk] - Callback for streaming text chunks
   * @param {function} [params.onToolStatus] - Callback for tool execution status
   * @param {AbortSignal} [params.signal] - Abort signal
   * @returns {Promise<{success: boolean, content?: string, error?: string, usage?: Object}>}
   */
  async sendMessageWithTools(params) {
    // Default: fall back to sendMessage if tools not supported
    if (!this.supportsTools()) {
      console.log(`💬 [${this.getId()}] Tools not supported, falling back to sendMessage`);
      return this.sendMessage(params);
    }

    console.log(`💬 [${this.getId()}] sendMessageWithTools() - Not implemented`, params);
    return {
      success: false,
      error: 'Tool support not implemented for this provider'
    };
  }

  /**
   * Count tokens for a message (for context window management)
   * @param {string} text - Text to count tokens for
   * @returns {Promise<{count: number, error?: string}>}
   */
  async countTokens(text) {
    console.log(`💬 [${this.getId()}] countTokens() - Not implemented (Phase B)`);
    // Rough estimate: ~4 chars per token (conservative)
    return { count: Math.ceil(text.length / 4) };
  }
}

// Global access for compatibility with non-ES6 modules
window.ProviderBase = ProviderBase;

console.log('💬 ProviderBase loaded (Phase 6B-A skeleton)');
