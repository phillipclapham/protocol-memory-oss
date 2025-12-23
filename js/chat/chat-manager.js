/**
 * ChatManager - Core chat state and orchestration
 *
 * Phase 6B-B1: Working implementation with Claude provider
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
    this.abortController = null;

    // Cached system prompt (for prompt caching efficiency)
    this.cachedSystemPrompt = null;

    // Bind methods for event handlers
    this.setMode = this.setMode.bind(this);
    this.getMode = this.getMode.bind(this);
    this.handleModeChange = this.handleModeChange.bind(this);
    this.sendMessage = this.sendMessage.bind(this);

    // Listen for mode change events from hero toggle
    document.addEventListener('pm:modechange', this.handleModeChange);

    console.log('💬 ChatManager initialized (Phase 6B-B1)');
  }

  // =========================================================================
  // Mode Management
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
  // Provider Management
  // =========================================================================

  /**
   * Load a provider by ID (dynamic import)
   * @param {string} providerId - 'claude', 'openai', 'gemini'
   * @returns {Promise<ProviderBase|null>}
   */
  async loadProvider(providerId) {
    // Check cache first
    if (this.providers.has(providerId)) {
      return this.providers.get(providerId);
    }

    // Dynamic import based on provider ID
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
        console.log(`💬 Provider loaded: ${provider.getName()}`);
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
   * Set the current model
   * @param {string} modelId
   */
  setModel(modelId) {
    if (this.currentProvider) {
      const models = this.currentProvider.getModels();
      const validModel = models.find(m => m.id === modelId);
      if (validModel) {
        this.currentModel = modelId;
        console.log(`💬 Model set: ${modelId}`);
      } else {
        console.warn(`💬 Invalid model ID: ${modelId}`);
      }
    }
  }

  /**
   * Get list of available providers with key status
   * @returns {Array<{id: string, name: string, hasKey: boolean}>}
   */
  getAvailableProviders() {
    // Check which providers have keys configured
    const checkKey = (providerId) => {
      const key = localStorage.getItem(`pm-api-key-${providerId}`);
      return !!key;
    };

    return [
      { id: 'claude', name: 'Claude', hasKey: checkKey('claude') },
      { id: 'openai', name: 'ChatGPT', hasKey: checkKey('openai') },
      { id: 'gemini', name: 'Gemini', hasKey: checkKey('gemini') }
    ];
  }

  // =========================================================================
  // Conversation Management
  // =========================================================================

  /**
   * Start a new conversation
   * @returns {string} - New conversation ID
   */
  startConversation() {
    this.conversationId = `conv_${Date.now()}`;
    this.messages = [];
    this.cachedSystemPrompt = null; // Clear cached prompt for fresh context

    console.log(`💬 New conversation started: ${this.conversationId}`);
    return this.conversationId;
  }

  /**
   * Load an existing conversation
   * @param {string} conversationId
   * @returns {Promise<boolean>}
   */
  async loadConversation(conversationId) {
    // Phase B3 will implement database persistence
    console.log(`💬 loadConversation('${conversationId}') - Database persistence (Phase B3)`);
    return false;
  }

  /**
   * Send a message in the current conversation
   * @param {string} content - User message content
   * @param {Object} [options] - Send options
   * @param {function} [options.onChunk] - Callback for streaming chunks
   * @param {string} [options.model] - Override model for this message
   * @returns {Promise<{success: boolean, response?: string, error?: string, usage?: Object}>}
   */
  async sendMessage(content, options = {}) {
    // Ensure we have a provider
    if (!this.currentProvider) {
      // Default to Claude
      const loaded = await this.setProvider('claude');
      if (!loaded) {
        return {
          success: false,
          error: 'Failed to load chat provider'
        };
      }
    }

    // Ensure we have an API key
    if (!this.currentProvider.hasApiKey()) {
      return {
        success: false,
        error: 'No API key configured. Please add your Claude API key in Settings.'
      };
    }

    // Start conversation if needed
    if (!this.conversationId) {
      this.startConversation();
    }

    // Add user message to history
    const userMessage = { role: 'user', content };
    this.messages.push(userMessage);

    // Get system prompt (cached for prompt caching efficiency)
    const systemPrompt = await this.getContextPrompt();

    // Create abort controller for this request
    this.abortController = new AbortController();
    this.isStreaming = true;

    console.log('💬 Sending message:', {
      conversationId: this.conversationId,
      messageCount: this.messages.length,
      model: options.model || this.currentModel,
      hasSystemPrompt: !!systemPrompt,
      streaming: !!options.onChunk
    });

    try {
      // Call provider
      const result = await this.currentProvider.sendMessage({
        model: options.model || this.currentModel,
        messages: this.messages,
        systemPrompt,
        onChunk: options.onChunk,
        signal: this.abortController.signal
      });

      this.isStreaming = false;
      this.abortController = null;

      if (result.success) {
        // Add assistant response to history
        const assistantMessage = { role: 'assistant', content: result.content };
        this.messages.push(assistantMessage);

        console.log('💬 Message sent successfully:', {
          responseLength: result.content?.length,
          usage: result.usage
        });

        return {
          success: true,
          response: result.content,
          usage: result.usage,
          stopReason: result.stopReason
        };
      } else {
        // Remove the user message since the request failed
        this.messages.pop();

        return {
          success: false,
          error: result.error,
          aborted: result.aborted
        };
      }

    } catch (e) {
      this.isStreaming = false;
      this.abortController = null;

      // Remove the user message since the request failed
      this.messages.pop();

      console.error('💬 sendMessage error:', e);
      return {
        success: false,
        error: e.message || 'Unknown error occurred'
      };
    }
  }

  /**
   * Cancel ongoing streaming response
   */
  cancelStreaming() {
    if (this.abortController && this.isStreaming) {
      this.abortController.abort();
      this.isStreaming = false;
      console.log('💬 Streaming cancelled');
    }
  }

  // =========================================================================
  // Context Integration
  // =========================================================================

  /**
   * Get Protocol Memory context for system prompt
   * Uses caching for prompt caching efficiency
   * @param {boolean} forceRefresh - Force regeneration of prompt
   * @returns {Promise<string>}
   */
  async getContextPrompt(forceRefresh = false) {
    // Return cached prompt if available and not forcing refresh
    // This helps with prompt caching - same system prompt = cache hit
    if (this.cachedSystemPrompt && !forceRefresh) {
      return this.cachedSystemPrompt;
    }

    // Get PromptEngine instance
    const promptEngine = window.ProtocolMemoryApp?.promptEngine;
    if (!promptEngine) {
      console.warn('💬 PromptEngine not available');
      return '';
    }

    // Generate system prompt using the new side-effect-free method
    try {
      const platform = this.currentProvider?.getId() || 'claude';
      this.cachedSystemPrompt = promptEngine.getSystemPromptForChat(platform);

      console.log('💬 System prompt generated:', {
        platform,
        length: this.cachedSystemPrompt?.length || 0,
        estimatedTokens: Math.ceil((this.cachedSystemPrompt?.length || 0) / 4)
      });

      return this.cachedSystemPrompt;
    } catch (e) {
      console.error('💬 Failed to generate system prompt:', e);
      return '';
    }
  }

  /**
   * Clear the cached system prompt
   * Call this when user updates their PM profile
   */
  clearContextCache() {
    this.cachedSystemPrompt = null;
    console.log('💬 Context cache cleared');
  }

  /**
   * Process [!command] in user message
   * @param {string} content - Raw user message
   * @returns {Promise<string>} - Processed message with commands expanded
   */
  async processCommands(content) {
    // Phase D: Expand [!commands] using context system
    // For now, pass through unchanged
    return content;
  }

  // =========================================================================
  // Utility Methods
  // =========================================================================

  /**
   * Get current conversation messages
   * @returns {Array<{role: string, content: string}>}
   */
  getMessages() {
    return [...this.messages];
  }

  /**
   * Clear current conversation
   */
  clearConversation() {
    this.conversationId = null;
    this.messages = [];
    this.cachedSystemPrompt = null;
    console.log('💬 Conversation cleared');
  }

  // =========================================================================
  // Cleanup
  // =========================================================================

  /**
   * Clean up event listeners and abort any pending requests
   */
  destroy() {
    document.removeEventListener('pm:modechange', this.handleModeChange);
    this.cancelStreaming();
    console.log('💬 ChatManager destroyed');
  }
}

// Global access for compatibility
window.ChatManager = ChatManager;

console.log('💬 ChatManager module loaded (Phase 6B-B1)');
