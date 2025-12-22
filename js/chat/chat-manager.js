/**
 * ChatManager - Core chat state and orchestration
 *
 * Phase 6B-A: Skeleton only. Phase B implements actual chat functionality.
 * Pattern: ES6 export + window global + bound methods
 */

export class ChatManager {
  constructor() {
    // Hero mode state
    this.mode = 'generate'; // 'generate' | 'chat'

    // Provider state
    this.currentProvider = null;
    this.currentModel = null;
    this.providers = new Map();

    // Conversation state
    this.conversationId = null;
    this.messages = [];
    this.isStreaming = false;

    // Bind methods for event handlers
    this.setMode = this.setMode.bind(this);
    this.getMode = this.getMode.bind(this);
    this.handleModeChange = this.handleModeChange.bind(this);

    // Listen for mode change events from hero toggle
    document.addEventListener('pm:modechange', this.handleModeChange);

    console.log('💬 ChatManager initialized (Phase 6B-A skeleton)');
  }

  // =========================================================================
  // Mode Management (working in Phase A)
  // =========================================================================

  /**
   * Get current hero mode
   * @returns {'generate' | 'chat'}
   */
  getMode() {
    return this.mode;
  }

  /**
   * Set hero mode and notify UI
   * @param {'generate' | 'chat'} mode
   */
  setMode(mode) {
    if (mode !== 'generate' && mode !== 'chat') {
      console.warn('💬 Invalid mode:', mode);
      return;
    }

    if (mode === this.mode) {
      return; // No change
    }

    const previousMode = this.mode;
    this.mode = mode;

    // Dispatch event for UI updates
    document.dispatchEvent(new CustomEvent('pm:modechange', {
      detail: { mode, previousMode }
    }));

    console.log(`💬 Mode changed: ${previousMode} → ${mode}`);
  }

  /**
   * Handle mode change events (from hero toggle or programmatic)
   * @param {CustomEvent} event
   */
  handleModeChange(event) {
    const { mode } = event.detail || {};
    if (mode && mode !== this.mode) {
      this.mode = mode;
    }
  }

  // =========================================================================
  // Provider Management (skeleton - Phase B implements)
  // =========================================================================

  /**
   * Load a provider by ID
   * @param {string} providerId - 'claude', 'openai', 'gemini'
   * @returns {Promise<ProviderBase|null>}
   */
  async loadProvider(providerId) {
    console.log(`💬 loadProvider('${providerId}') - Not implemented (Phase B)`);

    // Check cache first
    if (this.providers.has(providerId)) {
      return this.providers.get(providerId);
    }

    // Phase B: Dynamic import based on provider ID
    try {
      let provider = null;

      switch (providerId) {
        case 'claude':
          const { ClaudeProvider } = await import('../providers/claude-provider.js');
          provider = new ClaudeProvider();
          break;
        case 'openai':
          console.log('💬 OpenAI provider not implemented (Phase C)');
          return null;
        case 'gemini':
          console.log('💬 Gemini provider not implemented (Phase C)');
          return null;
        default:
          console.warn('💬 Unknown provider:', providerId);
          return null;
      }

      if (provider) {
        this.providers.set(providerId, provider);
      }

      return provider;
    } catch (e) {
      console.error(`💬 Failed to load provider ${providerId}:`, e);
      return null;
    }
  }

  /**
   * Set the current provider
   * @param {string} providerId
   * @returns {Promise<boolean>}
   */
  async setProvider(providerId) {
    console.log(`💬 setProvider('${providerId}') - Not implemented (Phase B)`);

    const provider = await this.loadProvider(providerId);
    if (!provider) {
      return false;
    }

    this.currentProvider = provider;
    this.currentModel = provider.getDefaultModel();

    console.log(`💬 Provider set: ${provider.getName()}, model: ${this.currentModel}`);
    return true;
  }

  /**
   * Get list of available providers
   * @returns {Array<{id: string, name: string, hasKey: boolean}>}
   */
  getAvailableProviders() {
    // Phase B: Check which providers have keys configured
    return [
      { id: 'claude', name: 'Claude', hasKey: false },
      { id: 'openai', name: 'ChatGPT', hasKey: false },
      { id: 'gemini', name: 'Gemini', hasKey: false }
    ];
  }

  // =========================================================================
  // Conversation Management (skeleton - Phase B implements)
  // =========================================================================

  /**
   * Start a new conversation
   * @returns {string} - New conversation ID
   */
  startConversation() {
    console.log('💬 startConversation() - Not implemented (Phase B)');
    this.conversationId = `conv_${Date.now()}`;
    this.messages = [];
    return this.conversationId;
  }

  /**
   * Load an existing conversation
   * @param {string} conversationId
   * @returns {Promise<boolean>}
   */
  async loadConversation(conversationId) {
    console.log(`💬 loadConversation('${conversationId}') - Not implemented (Phase B)`);
    return false;
  }

  /**
   * Send a message in the current conversation
   * @param {string} content - User message content
   * @param {Object} [options] - Send options
   * @returns {Promise<{success: boolean, response?: string, error?: string}>}
   */
  async sendMessage(content, options = {}) {
    console.log('💬 sendMessage() - Not implemented (Phase B)', {
      content: content?.substring(0, 50) + '...',
      options
    });

    return {
      success: false,
      error: 'Not implemented (Phase B)'
    };
  }

  /**
   * Cancel ongoing streaming response
   */
  cancelStreaming() {
    console.log('💬 cancelStreaming() - Not implemented (Phase B)');
    this.isStreaming = false;
  }

  // =========================================================================
  // Context Integration (skeleton - Phase D implements)
  // =========================================================================

  /**
   * Get Protocol Memory context for system prompt
   * @returns {Promise<string>}
   */
  async getContextPrompt() {
    console.log('💬 getContextPrompt() - Not implemented (Phase D)');
    // Phase D: Use PromptEngine to generate context
    return '';
  }

  /**
   * Process [!command] in user message
   * @param {string} content - Raw user message
   * @returns {Promise<string>} - Processed message with commands expanded
   */
  async processCommands(content) {
    console.log('💬 processCommands() - Not implemented (Phase D)');
    // Phase D: Expand [!commands] using context system
    return content;
  }

  // =========================================================================
  // Cleanup
  // =========================================================================

  /**
   * Clean up event listeners
   */
  destroy() {
    document.removeEventListener('pm:modechange', this.handleModeChange);
    console.log('💬 ChatManager destroyed');
  }
}

// Global access for compatibility
window.ChatManager = ChatManager;

console.log('💬 ChatManager module loaded (Phase 6B-A skeleton)');
