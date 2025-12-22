/**
 * ProviderBase - Abstract interface for AI providers
 *
 * Phase 6B-A: Skeleton only. Phase B implements actual API calls.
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

  // =========================================================================
  // API Key Management (localStorage)
  // =========================================================================

  /**
   * Storage key for this provider's API key
   * @returns {string}
   */
  getStorageKey() {
    return `pm-api-key-${this.getId()}`;
  }

  /**
   * Load API key from localStorage
   * @returns {string|null}
   */
  loadApiKey() {
    try {
      return localStorage.getItem(this.getStorageKey());
    } catch (e) {
      console.error(`Failed to load API key for ${this.getId()}:`, e);
      return null;
    }
  }

  /**
   * Save API key to localStorage
   * @param {string} key - The API key to save
   */
  saveApiKey(key) {
    try {
      if (key) {
        localStorage.setItem(this.getStorageKey(), key);
        console.log(`💬 API key saved for ${this.getId()}`);
      } else {
        this.removeApiKey();
      }
    } catch (e) {
      console.error(`Failed to save API key for ${this.getId()}:`, e);
    }
  }

  /**
   * Remove API key from localStorage
   */
  removeApiKey() {
    try {
      localStorage.removeItem(this.getStorageKey());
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
    console.log(`💬 [${this.getId()}] sendMessage() - Not implemented (Phase B)`, params);
    return {
      success: false,
      error: 'Not implemented (Phase B)'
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
