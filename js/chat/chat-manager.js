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
    this.pendingModel = null; // Stores user's model selection before provider is ready
    this.providers = new Map();

    // Conversation state
    this.conversationId = null;
    this.messages = [];
    this.isStreaming = false;
    this.abortController = null;

    // Cached system prompt (for prompt caching efficiency)
    this.cachedSystemPrompt = null;

    // Profile tracking (Phase 6B-B4)
    // Tracks which profile the current conversation belongs to
    this.chatProfile = null; // { id: string, name: string } | null

    // Bind methods for event handlers
    this.setMode = this.setMode.bind(this);
    this.getMode = this.getMode.bind(this);
    this.handleModeChange = this.handleModeChange.bind(this);
    this.sendMessage = this.sendMessage.bind(this);

    // Listen for mode change events from hero toggle
    document.addEventListener('pm:modechange', this.handleModeChange);

    // Safety net: save on page hide/close (Dec 25, 2025 bug fix)
    // Uses visibilitychange which is more reliable than beforeunload for async ops
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && this.messages.length > 0) {
        // Use sendBeacon pattern via keepalive fetch for reliability
        this.saveConversation().catch(() => {});
      }
    });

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
          const { OpenAIProvider } = await import('../providers/openai-provider.js');
          provider = new OpenAIProvider();
          break;
        case 'gemini':
          const { GeminiProvider } = await import('../providers/gemini-provider.js');
          provider = new GeminiProvider();
          break;
        case 'openrouter':
          const { OpenRouterProvider } = await import('../providers/openrouter-provider.js');
          provider = new OpenRouterProvider();
          break;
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

    // Emit event for UI to update model selector
    window.dispatchEvent(new CustomEvent('provider-changed', {
      detail: { provider, providerId }
    }));

    // Apply any pending model selection (user selected before provider was ready)
    // This fixes the race condition where model selector changes were lost
    if (this.pendingModel) {
      const pending = this.pendingModel;
      this.pendingModel = null; // Clear before calling setModel to avoid any edge cases
      this.setModel(pending); // setModel validates against provider's model list
      console.log(`💬 Applied pending model selection: ${pending}`);
    }

    return true;
  }

  /**
   * Set the current model
   * @param {string} modelId
   * BUG FIX (Dec 25, 2025): Now persists to database for model stickiness
   */
  setModel(modelId) {
    if (this.currentProvider) {
      const models = this.currentProvider.getModels();
      const validModel = models.find(m => m.id === modelId);
      if (validModel) {
        this.currentModel = modelId;
        this.pendingModel = null; // Clear pending since we're now active
        console.log(`💬 Model set: ${modelId}`);

        // Persist to database if we have an active conversation
        if (this.conversationId) {
          this.persistModelChange(modelId);
        }
      } else {
        console.warn(`💬 Invalid model ID: ${modelId}`);
      }
    } else {
      // Provider not ready yet - store intent for when it is
      // This handles the race condition where user selects model before first message
      this.pendingModel = modelId;
      console.log(`💬 Model queued (provider not ready): ${modelId}`);
    }
  }

  /**
   * Persist model change to database
   * @param {string} modelId
   */
  async persistModelChange(modelId) {
    const supabase = this.getSupabase();
    if (!supabase || !this.conversationId) return;

    try {
      const { error } = await supabase
        .from('conversations')
        .update({ model: modelId })
        .eq('id', this.conversationId);

      if (error) {
        console.warn('💬 Failed to persist model change:', error);
      } else {
        console.log(`💬 Model persisted to conversation: ${modelId}`);
      }
    } catch (e) {
      console.warn('💬 Error persisting model change:', e);
    }
  }

  /**
   * Get list of available providers with key status
   * @returns {Array<{id: string, name: string, hasKey: boolean}>}
   */
  getAvailableProviders() {
    // Check which providers have keys configured
    // Note: Different providers may use different storage key patterns
    const checkKey = (providerId) => {
      // Special cases for providers with non-standard storage keys
      if (providerId === 'openai') {
        return !!localStorage.getItem('openai_api_key'); // Shared with Voice I/O
      }
      if (providerId === 'openrouter') {
        return !!localStorage.getItem('openrouter_api_key');
      }
      // Standard pattern for other providers
      return !!localStorage.getItem(`pm-api-key-${providerId}`);
    };

    return [
      { id: 'claude', name: 'Claude', hasKey: checkKey('claude') },
      { id: 'openai', name: 'ChatGPT', hasKey: checkKey('openai') },
      { id: 'gemini', name: 'Gemini', hasKey: checkKey('gemini') },
      { id: 'openrouter', name: 'OpenRouter', hasKey: checkKey('openrouter') }
    ];
  }

  /**
   * Get models for a specific provider
   * Loads the provider if not already loaded
   * @param {string} providerId - The provider ID
   * @returns {Promise<Array>} Array of model objects with id, name, description
   */
  async getModelsForProvider(providerId) {
    const provider = await this.loadProvider(providerId);
    if (!provider) {
      console.warn(`💬 Could not load provider ${providerId} for models`);
      return [];
    }
    return provider.getModels();
  }

  /**
   * Get default model for a specific provider
   * Loads the provider if not already loaded
   * @param {string} providerId - The provider ID
   * @returns {Promise<string>} The default model ID
   */
  async getDefaultModelForProvider(providerId) {
    const provider = await this.loadProvider(providerId);
    if (!provider) {
      console.warn(`💬 Could not load provider ${providerId} for default model`);
      return 'claude-sonnet-4-5-20250929'; // Fallback to Claude default
    }
    return provider.getDefaultModel();
  }

  /**
   * Get the current model ID
   * @returns {string|null} The current model ID
   */
  getCurrentModel() {
    return this.currentModel;
  }

  /**
   * Get available tools formatted for current provider
   * Tools are only included if their required API keys are configured
   * @returns {Array|null} - Tools in provider-specific format, or null if no tools available
   */
  getAvailableTools() {
    // Get tool registry and executor
    const toolRegistry = window.toolRegistry;
    const toolExecutor = window.toolExecutor;

    if (!toolRegistry || !toolExecutor) {
      return null;
    }

    // Check which tools have their required keys
    const availability = toolExecutor.getToolAvailability();
    const availableToolNames = Object.entries(availability)
      .filter(([, info]) => info.available)
      .map(([name]) => name);

    if (availableToolNames.length === 0) {
      return null;
    }

    // Get provider ID
    const providerId = this.currentProvider?.getId() || 'claude';

    // Get tools formatted for this provider (only available ones)
    const allTools = toolRegistry.getForProvider(providerId);

    // Filter to only available tools
    // Handle different provider formats:
    // - Claude: [{ name, description, input_schema }]
    // - OpenAI/OpenRouter: [{ type: 'function', function: { name, ... } }]
    // - Gemini: [{ functionDeclarations: [{ name, ... }] }]
    let availableTools;

    if (providerId === 'gemini' && allTools[0]?.functionDeclarations) {
      // Gemini format: filter the functionDeclarations array inside
      const filteredDeclarations = allTools[0].functionDeclarations.filter(
        decl => availableToolNames.includes(decl.name)
      );
      availableTools = filteredDeclarations.length > 0
        ? [{ functionDeclarations: filteredDeclarations }]
        : [];
    } else {
      // Claude/OpenAI/OpenRouter formats
      availableTools = allTools.filter(tool => {
        const toolName = tool.name || tool.function?.name;
        return availableToolNames.includes(toolName);
      });
    }

    console.log('💬 Tools available:', {
      providerId,
      available: availableToolNames,
      total: toolRegistry.count()
    });

    return availableTools.length > 0 ? availableTools : null;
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

    // Set chatProfile to current profile (Phase 6B-B4)
    const currentProfileId = this.getCurrentProfileId();
    this.chatProfile = this.getProfileInfo(currentProfileId);

    console.log(`💬 New conversation started: ${this.conversationId}`,
      this.chatProfile ? `for profile: ${this.chatProfile.name}` : '');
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
   * @param {File[]} [options.files] - File attachments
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

    // Build message content (File Support Session)
    // If files are attached, build content array; otherwise use string
    let messageContent;
    const files = options.files || [];

    if (files.length > 0) {
      // Build content array with files and text
      messageContent = await this.buildContentWithFiles(content, files);
    } else {
      // Simple text content
      messageContent = content;
    }

    // Add user message to history
    const userMessage = { role: 'user', content: messageContent };
    this.messages.push(userMessage);

    // Get system prompt (cached for prompt caching efficiency)
    const systemPrompt = await this.getContextPrompt();

    // Create abort controller for this request
    this.abortController = new AbortController();
    this.isStreaming = true;

    // Get tools if available (Tool Infrastructure)
    const tools = this.getAvailableTools();

    console.log('💬 Sending message:', {
      conversationId: this.conversationId,
      messageCount: this.messages.length,
      model: options.model || this.currentModel,
      hasSystemPrompt: !!systemPrompt,
      streaming: !!options.onChunk,
      toolCount: tools?.length || 0
    });

    try {
      // Call provider with tools if available
      // Use sendMessageWithTools for tool-enabled conversations
      const sendMethod = tools && tools.length > 0 && this.currentProvider.sendMessageWithTools
        ? 'sendMessageWithTools'
        : 'sendMessage';

      const result = await this.currentProvider[sendMethod]({
        model: options.model || this.currentModel,
        messages: this.messages,
        systemPrompt,
        tools, // Pass tools (sendMessageWithTools will use them, sendMessage will ignore)
        onChunk: options.onChunk,
        onToolStatus: options.onToolStatus, // UI callback for tool status (Part C)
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

        // Auto-save conversation to database (BLOCKING to prevent data loss on refresh)
        // BUG FIX (Dec 25, 2025): Non-blocking save caused message loss on page refresh
        const saveResult = await this.saveConversation();
        if (!saveResult.success) {
          console.warn('💬 Auto-save failed:', saveResult.error);
          // Continue anyway - message is in UI, will try again on next message
        }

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
    // Phase 6B-B4: Profile mismatch protection
    // If chat belongs to a different profile than currently selected,
    // we MUST use the cached prompt - never regenerate from wrong profile
    const currentProfileId = this.getCurrentProfileId();
    const isMismatch = this.isProfileMismatch(currentProfileId);

    if (isMismatch && this.messages.length > 0) {
      if (this.cachedSystemPrompt) {
        console.log('💬 Using cached prompt (profile mismatch protection)');
        return this.cachedSystemPrompt;
      } else {
        // Critical error: mismatch with no cache means we'd use wrong profile's context
        console.error('💬 CRITICAL: Profile mismatch but no cached prompt!',
          'Chat profile:', this.chatProfile?.name,
          'Current profile:', currentProfileId);
        // Fall through to regenerate, but this indicates a bug elsewhere
      }
    }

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
   * Note: Protected during profile mismatch to prevent wrong context loading
   */
  clearContextCache() {
    // Phase 6B-B4: Don't clear cache during profile mismatch
    // This protects against accidentally loading wrong profile's context
    const currentProfileId = this.getCurrentProfileId();
    if (this.isProfileMismatch(currentProfileId) && this.messages.length > 0) {
      console.warn('💬 Refusing to clear context cache during profile mismatch');
      return;
    }

    this.cachedSystemPrompt = null;
    console.log('💬 Context cache cleared');
  }

  // =========================================================================
  // Delta Injection (D-Wrap-1-Cleanup - Dec 25, 2025)
  // =========================================================================

  /**
   * Inject a delta message to inform AI of mid-conversation PM changes
   *
   * Problem: AI's context is frozen from conversation start. When user changes
   * PM data (seeds, energy, etc.) via UI, AI doesn't see it until next conversation.
   *
   * Solution: Inject a system-style message into the conversation history that
   * informs the AI of the change. AI reads this on next turn and understands
   * the current state has changed.
   *
   * @param {string} deltaType - Type of change: 'seed_created', 'seed_deleted', 'seed_updated', 'energy_changed'
   * @param {Object} detail - Details about the change
   * @param {string} [detail.text] - Seed text (for seed changes)
   * @param {string} [detail.oldValue] - Previous value (for updates)
   * @param {string} [detail.newValue] - New value (for updates)
   */
  injectDeltaMessage(deltaType, detail = {}) {
    // Only inject if we have an active conversation with messages
    if (!this.conversationId || this.messages.length === 0) {
      console.log('💬 No active conversation, skipping delta injection');
      return;
    }

    // Don't inject during profile mismatch
    const currentProfileId = this.getCurrentProfileId();
    if (this.isProfileMismatch(currentProfileId)) {
      console.log('💬 Profile mismatch, skipping delta injection');
      return;
    }

    // Generate human-readable delta message
    let message = '';

    switch (deltaType) {
      case 'seed_created':
        message = `[PM Sync] New seed added: "${this.truncate(detail.text, 60)}"`;
        break;
      case 'seed_deleted':
        message = `[PM Sync] Seed removed: "${this.truncate(detail.text, 60)}"`;
        break;
      case 'seed_updated':
        if (detail.changes) {
          message = `[PM Sync] Seed updated: "${this.truncate(detail.text, 40)}" → ${detail.changes}`;
        } else {
          message = `[PM Sync] Seed updated: "${this.truncate(detail.text, 60)}"`;
        }
        break;
      case 'energy_changed':
        const energyLabels = { l: 'Low', m: 'Medium', h: 'High' };
        const oldLabel = energyLabels[detail.oldValue] || detail.oldValue;
        const newLabel = energyLabels[detail.newValue] || detail.newValue;
        message = `[PM Sync] Energy updated: ${oldLabel} → ${newLabel}`;
        break;
      case 'context_created':
        message = `[PM Sync] New context created: "${detail.name}"`;
        break;
      default:
        message = `[PM Sync] Profile data updated`;
    }

    // Add as a user message with system-note formatting
    // The [PM Sync] prefix tells AI this is a system notification, not user speech
    this.messages.push({
      role: 'user',
      content: message
    });

    console.log('💬 Delta injected:', message);

    // Auto-save to persist the delta message
    this.saveConversation().catch(e => {
      console.warn('💬 Failed to save delta message (non-critical):', e);
    });
  }

  /**
   * Truncate text for delta messages
   * @param {string} text
   * @param {number} maxLength
   * @returns {string}
   */
  truncate(text, maxLength = 50) {
    if (!text) return '';
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength - 3) + '...';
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
  // Database Persistence (Phase 6B-B3)
  // =========================================================================

  /**
   * Get Supabase client
   * @returns {Object|null}
   */
  getSupabase() {
    return window.supabase || null;
  }

  /**
   * Get current profile ID from app state
   * @returns {string|null}
   */
  getCurrentProfileId() {
    return window.ProtocolMemoryApp?.storage?.currentProfileId || null;
  }

  // =========================================================================
  // Profile Tracking (Phase 6B-B4)
  // =========================================================================

  /**
   * Get profile info from ProfileManager
   * @param {string} profileId
   * @returns {{id: string, name: string}|null}
   */
  getProfileInfo(profileId) {
    if (!profileId) return null;
    const profiles = window.ProtocolMemoryApp?.profileManager?.profiles || [];
    const profile = profiles.find(p => p.id === profileId);
    if (!profile) return null;
    return { id: profile.id, name: profile.name };
  }

  /**
   * Get the chat's profile ID
   * @returns {string|null}
   */
  getChatProfileId() {
    return this.chatProfile?.id || null;
  }

  /**
   * Get the chat's profile name
   * @returns {string|null}
   */
  getChatProfileName() {
    return this.chatProfile?.name || null;
  }

  /**
   * Check if there's a profile mismatch
   * @param {string} currentProfileId - The currently selected profile ID
   * @returns {boolean}
   */
  isProfileMismatch(currentProfileId) {
    // Mismatch only if we have a chat profile AND it differs from current
    return this.chatProfile?.id && this.chatProfile.id !== currentProfileId;
  }

  /**
   * Adopt the current profile for a new conversation
   * Saves current conversation (if any), clears state, sets new profile
   * @returns {Promise<void>}
   */
  async adoptCurrentProfile() {
    // Save current conversation if it has messages
    if (this.messages.length > 0) {
      await this.saveConversation();
    }

    // Clear conversation state
    this.conversationId = null;
    this.messages = [];
    this.cachedSystemPrompt = null;

    // Set chatProfile to current profile
    const currentProfileId = this.getCurrentProfileId();
    this.chatProfile = this.getProfileInfo(currentProfileId);

    console.log('💬 Adopted current profile:', this.chatProfile?.name);
  }

  /**
   * Generate conversation title from first user message
   * @param {string|Array} content - First message content (string or content array)
   * @returns {string} - Title (first 50 chars)
   */
  generateTitle(content) {
    if (!content) return 'New conversation';

    // Handle array content (files, tool results)
    // Extract text from content blocks
    let textContent = content;
    if (Array.isArray(content)) {
      // Find text blocks in content array
      const textBlocks = content
        .filter(block => block.type === 'text')
        .map(block => block.text)
        .join(' ');
      textContent = textBlocks || 'Conversation with attachments';
    }

    const cleaned = textContent.replace(/\s+/g, ' ').trim();
    if (cleaned.length <= 50) return cleaned;
    return cleaned.substring(0, 47) + '...';
  }

  /**
   * Save current conversation to database
   * Creates new conversation if none exists, updates if exists
   * @returns {Promise<{success: boolean, conversationId?: string, error?: string}>}
   */
  async saveConversation() {
    const supabase = this.getSupabase();
    if (!supabase) {
      console.warn('💬 Supabase not available, skipping save');
      return { success: false, error: 'Database not available' };
    }

    const profileId = this.getCurrentProfileId();
    if (!profileId) {
      console.warn('💬 No profile ID, skipping save');
      return { success: false, error: 'No profile selected' };
    }

    // Need at least one message to save
    if (this.messages.length === 0) {
      return { success: false, error: 'No messages to save' };
    }

    try {
      // Check if this is a new conversation (temp ID) or existing (UUID)
      const isNewConversation = !this.conversationId || this.conversationId.startsWith('conv_');

      let conversationId = this.conversationId;

      if (isNewConversation) {
        // Create new conversation
        const firstUserMsg = this.messages.find(m => m.role === 'user');
        const title = this.generateTitle(firstUserMsg?.content);

        const { data: convData, error: convError } = await supabase
          .from('conversations')
          .insert({
            profile_id: profileId,
            provider: this.currentProvider?.getId() || 'claude',
            model: this.currentModel || 'claude-sonnet-4-5-20250929',
            title
          })
          .select()
          .single();

        if (convError) {
          console.error('💬 Failed to create conversation:', convError);
          return { success: false, error: convError.message };
        }

        conversationId = convData.id;
        this.conversationId = conversationId;
        console.log('💬 Created conversation:', conversationId);

        // D-Wrap-3 FIX (Dec 29, 2025): Update pending wrap with real UUID
        // When wrap is detected BEFORE conversation is saved, localStorage has stale conv_xxx ID
        // This ensures: 1) localStorage has correct UUID for toast View button
        //               2) Database has has_pending_wrap flag for history badge
        try {
          const pendingData = localStorage.getItem('pm-pending-wrap');
          if (pendingData) {
            const parsed = JSON.parse(pendingData);
            if (parsed.conversationId && parsed.conversationId.startsWith('conv_')) {
              // Update localStorage with real UUID
              parsed.conversationId = conversationId;
              localStorage.setItem('pm-pending-wrap', JSON.stringify(parsed));
              console.log('💾 Updated pending wrap with real conversationId:', conversationId);

              // Set has_pending_wrap flag in database
              await supabase
                .from('conversations')
                .update({ has_pending_wrap: true })
                .eq('id', conversationId);
              console.log('💾 Set has_pending_wrap flag on new conversation');
            }
          }
        } catch (e) {
          console.warn('💾 Failed to update pending wrap data:', e);
        }
      } else {
        // Update existing conversation's updated_at
        const { error: updateError } = await supabase
          .from('conversations')
          .update({ updated_at: new Date().toISOString() })
          .eq('id', conversationId);

        if (updateError) {
          console.warn('💬 Failed to update conversation timestamp:', updateError);
        }
      }

      // Delete existing messages and re-insert all
      // (Simpler than tracking which messages are new)
      if (!isNewConversation) {
        await supabase
          .from('messages')
          .delete()
          .eq('conversation_id', conversationId);
      }

      // Insert all messages with sequence for reliable ordering
      // BUG FIX (Dec 28, 2025): Messages were loading out of order because
      // delete-and-reinsert gave all messages the same created_at timestamp
      // BUG FIX (Jan 8, 2026): Serialize array content to JSON string
      // Tool use and file messages have array content, TEXT column needs string
      const messagesToInsert = this.messages.map((msg, idx) => ({
        conversation_id: conversationId,
        role: msg.role,
        content: Array.isArray(msg.content) ? JSON.stringify(msg.content) : msg.content,
        tokens_in: msg.tokensIn || 0,
        tokens_out: msg.tokensOut || 0,
        sequence: idx  // Explicit ordering - fixes out-of-order bug
      }));

      const { error: msgError } = await supabase
        .from('messages')
        .insert(messagesToInsert);

      if (msgError) {
        console.error('💬 Failed to save messages:', msgError);
        return { success: false, error: msgError.message };
      }

      console.log('💬 Conversation saved:', { conversationId, messageCount: this.messages.length });
      return { success: true, conversationId };

    } catch (e) {
      console.error('💬 saveConversation error:', e);
      return { success: false, error: e.message };
    }
  }

  /**
   * Load a conversation and its messages from database
   * @param {string} conversationId - UUID of conversation
   * @returns {Promise<{success: boolean, conversation?: Object, error?: string}>}
   */
  async loadConversation(conversationId) {
    const supabase = this.getSupabase();
    if (!supabase) {
      return { success: false, error: 'Database not available' };
    }

    try {
      // Load conversation
      const { data: conv, error: convError } = await supabase
        .from('conversations')
        .select('*')
        .eq('id', conversationId)
        .single();

      if (convError) {
        console.error('💬 Failed to load conversation:', convError);
        return { success: false, error: convError.message };
      }

      // Load messages - order by sequence (with created_at fallback for old messages)
      // BUG FIX (Dec 28, 2025): Order by sequence first, then created_at
      // Old messages without sequence will sort by created_at (nulls go last in sequence sort)
      const { data: msgs, error: msgError } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('sequence', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: true });

      if (msgError) {
        console.error('💬 Failed to load messages:', msgError);
        return { success: false, error: msgError.message };
      }

      // Update local state
      this.conversationId = conv.id;
      // BUG FIX (Jan 8, 2026): Deserialize JSON content back to arrays
      // Tool use and file messages were serialized as JSON strings on save
      this.messages = msgs.map(m => ({
        role: m.role,
        content: this.parseMessageContent(m.content),
        tokensIn: m.tokens_in,
        tokensOut: m.tokens_out
      }));
      this.cachedSystemPrompt = null; // Clear cache to refresh context

      // Set provider/model if available
      if (conv.provider) {
        await this.setProvider(conv.provider);
      }
      // Override with saved model (setProvider resets to default)
      if (conv.model) {
        this.currentModel = conv.model;
      }

      // Set chatProfile from loaded conversation (Phase 6B-B4)
      this.chatProfile = this.getProfileInfo(conv.profile_id);

      console.log('💬 Loaded conversation:', {
        id: conv.id,
        title: conv.title,
        messageCount: msgs.length,
        profile: this.chatProfile?.name,
        hasPendingWrap: conv.has_pending_wrap || false
      });
      return {
        success: true,
        conversation: {
          id: conv.id,
          title: conv.title,
          provider: conv.provider,
          model: conv.model,
          profileId: conv.profile_id,
          profileName: this.chatProfile?.name,
          createdAt: conv.created_at,
          updatedAt: conv.updated_at,
          hasPendingWrap: conv.has_pending_wrap || false,
          messages: this.messages
        }
      };

    } catch (e) {
      console.error('💬 loadConversation error:', e);
      return { success: false, error: e.message };
    }
  }

  /**
   * List recent conversations for current profile
   * @param {number} limit - Max conversations to return (default 20)
   * @param {number} offset - Offset for pagination (default 0)
   * @returns {Promise<{success: boolean, conversations?: Array, error?: string}>}
   */
  async listConversations(limit = 20, offset = 0) {
    const supabase = this.getSupabase();
    if (!supabase) {
      return { success: false, error: 'Database not available' };
    }

    const profileId = this.getCurrentProfileId();
    if (!profileId) {
      return { success: false, error: 'No profile selected' };
    }

    try {
      const { data, error } = await supabase
        .from('conversations')
        .select('id, title, provider, model, created_at, updated_at, has_pending_wrap')
        .eq('profile_id', profileId)
        .order('updated_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) {
        console.error('💬 Failed to list conversations:', error);
        return { success: false, error: error.message };
      }

      console.log(`💬 Listed conversations: ${data?.length || 0} (offset: ${offset})`);
      return { success: true, conversations: data || [] };

    } catch (e) {
      console.error('💬 listConversations error:', e);
      return { success: false, error: e.message };
    }
  }

  /**
   * Delete a conversation (messages cascade-delete)
   * @param {string} conversationId - UUID of conversation
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async deleteConversation(conversationId) {
    const supabase = this.getSupabase();
    if (!supabase) {
      return { success: false, error: 'Database not available' };
    }

    try {
      const { error } = await supabase
        .from('conversations')
        .delete()
        .eq('id', conversationId);

      if (error) {
        console.error('💬 Failed to delete conversation:', error);
        return { success: false, error: error.message };
      }

      // Clear local state if deleting current conversation
      if (this.conversationId === conversationId) {
        this.clearConversation();
      }

      console.log('💬 Deleted conversation:', conversationId);
      return { success: true };

    } catch (e) {
      console.error('💬 deleteConversation error:', e);
      return { success: false, error: e.message };
    }
  }

  // =========================================================================
  // Pending Wrap Tracking (Phase 6B D-Wrap-3)
  // =========================================================================

  /**
   * Set pending wrap flag on a conversation
   * Called when [!wrap] block is detected in AI response
   * @param {string} [conversationId] - Conversation ID (defaults to current)
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async setPendingWrap(conversationId = null) {
    const supabase = this.getSupabase();
    if (!supabase) {
      console.warn('💾 Supabase not available, skipping setPendingWrap');
      return { success: false, error: 'Database not available' };
    }

    const targetId = conversationId || this.conversationId;
    if (!targetId || targetId.startsWith('conv_')) {
      // Conversation not yet persisted - will be set when saved
      console.log('💾 Conversation not persisted yet, pending wrap will be set on save');
      return { success: false, error: 'Conversation not persisted' };
    }

    try {
      const { error } = await supabase
        .from('conversations')
        .update({ has_pending_wrap: true })
        .eq('id', targetId);

      if (error) {
        console.error('💾 Failed to set pending wrap:', error);
        return { success: false, error: error.message };
      }

      console.log('💾 Pending wrap flag set for conversation:', targetId);
      return { success: true };

    } catch (e) {
      console.error('💾 setPendingWrap error:', e);
      return { success: false, error: e.message };
    }
  }

  /**
   * Clear pending wrap flag on a conversation
   * Called when wrap is applied or dismissed
   * @param {string} [conversationId] - Conversation ID (defaults to current)
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async clearPendingWrap(conversationId = null) {
    const supabase = this.getSupabase();
    if (!supabase) {
      console.warn('💾 Supabase not available, skipping clearPendingWrap');
      return { success: false, error: 'Database not available' };
    }

    const targetId = conversationId || this.conversationId;
    if (!targetId || targetId.startsWith('conv_')) {
      return { success: false, error: 'Conversation not persisted' };
    }

    try {
      const { error } = await supabase
        .from('conversations')
        .update({ has_pending_wrap: false })
        .eq('id', targetId);

      if (error) {
        console.error('💾 Failed to clear pending wrap:', error);
        return { success: false, error: error.message };
      }

      console.log('💾 Pending wrap flag cleared for conversation:', targetId);
      return { success: true };

    } catch (e) {
      console.error('💾 clearPendingWrap error:', e);
      return { success: false, error: e.message };
    }
  }

  /**
   * Get conversations with pending wraps for current profile
   * Used on app init to check for unapplied wraps
   * @returns {Promise<{success: boolean, conversations?: Array, error?: string}>}
   */
  async getPendingWrapConversations() {
    const supabase = this.getSupabase();
    if (!supabase) {
      return { success: false, error: 'Database not available' };
    }

    const profileId = this.getCurrentProfileId();
    if (!profileId) {
      return { success: false, error: 'No profile selected' };
    }

    try {
      const { data, error } = await supabase
        .from('conversations')
        .select('id, title, updated_at')
        .eq('profile_id', profileId)
        .eq('has_pending_wrap', true)
        .order('updated_at', { ascending: false });

      if (error) {
        console.error('💾 Failed to get pending wrap conversations:', error);
        return { success: false, error: error.message };
      }

      console.log('💾 Found pending wrap conversations:', data?.length || 0);
      return { success: true, conversations: data || [] };

    } catch (e) {
      console.error('💾 getPendingWrapConversations error:', e);
      return { success: false, error: e.message };
    }
  }

  // =========================================================================
  // File Processing (File Support Session)
  // =========================================================================

  /**
   * Build content array with files for Claude API
   * Converts files to appropriate format (base64 for images/PDFs, text for code)
   * @param {string} textContent - Text content from user
   * @param {File[]} files - Array of File objects
   * @returns {Promise<Array>} - Content array for Claude API
   */
  async buildContentWithFiles(textContent, files) {
    const contentArray = [];

    // Process each file
    for (const file of files) {
      try {
        const fileContent = await this.processFileForApi(file);
        if (fileContent) {
          contentArray.push(fileContent);
        }
      } catch (e) {
        console.error(`💬 Failed to process file ${file.name}:`, e);
        // Add error notice as text
        contentArray.push({
          type: 'text',
          text: `[Failed to attach file: ${file.name}]`
        });
      }
    }

    // Add text content if present
    if (textContent) {
      contentArray.push({
        type: 'text',
        text: textContent
      });
    } else if (contentArray.length === 0) {
      // Edge case: no files processed and no text
      contentArray.push({
        type: 'text',
        text: 'Please analyze the attached files.'
      });
    }

    console.log('💬 Built content array:', {
      fileCount: files.length,
      contentBlocks: contentArray.length,
      types: contentArray.map(c => c.type)
    });

    return contentArray;
  }

  /**
   * Process a single file for the Claude API
   * @param {File} file
   * @returns {Promise<Object>} - Content block for API
   */
  async processFileForApi(file) {
    const type = file.type;
    const ext = file.name.split('.').pop()?.toLowerCase();

    // Image files
    const imageTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (imageTypes.includes(type)) {
      const base64 = await this.fileToBase64(file);
      return {
        type: 'image',
        source: {
          type: 'base64',
          media_type: type,
          data: base64
        }
      };
    }

    // PDF files
    if (type === 'application/pdf') {
      const base64 = await this.fileToBase64(file);
      return {
        type: 'document',
        source: {
          type: 'base64',
          media_type: 'application/pdf',
          data: base64
        }
      };
    }

    // Text/code files - read as text and include inline
    const textExtensions = ['md', 'txt', 'js', 'ts', 'jsx', 'tsx', 'py', 'css', 'html', 'json', 'yaml', 'yml', 'xml', 'sh', 'sql', 'csv'];
    if (textExtensions.includes(ext) || type.startsWith('text/') || type.includes('javascript') || type.includes('json')) {
      const text = await this.fileToText(file);
      // Format with filename header
      return {
        type: 'text',
        text: `# File: ${file.name}\n\n\`\`\`${ext || ''}\n${text}\n\`\`\``
      };
    }

    // Unknown type - try to read as text
    console.warn(`💬 Unknown file type: ${type}, attempting text read`);
    try {
      const text = await this.fileToText(file);
      return {
        type: 'text',
        text: `# File: ${file.name}\n\n${text}`
      };
    } catch (e) {
      throw new Error(`Unsupported file type: ${type}`);
    }
  }

  /**
   * Convert File to base64 string (without data URL prefix)
   * @param {File} file
   * @returns {Promise<string>}
   */
  fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        // Remove data URL prefix (e.g., "data:image/png;base64,")
        const base64 = reader.result.split(',')[1];
        resolve(base64);
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  /**
   * Read File as text
   * @param {File} file
   * @returns {Promise<string>}
   */
  fileToText(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file);
    });
  }

  // =========================================================================
  // Utility Methods
  // =========================================================================

  /**
   * Parse message content from database
   * Deserializes JSON array strings back to arrays
   * BUG FIX (Jan 8, 2026): Tool/file messages are stored as JSON strings
   * @param {string} content - Content from database
   * @returns {string|Array} - Parsed content
   */
  parseMessageContent(content) {
    if (!content) return content;

    // Check if content looks like a JSON array (starts with '[')
    if (typeof content === 'string' && content.startsWith('[')) {
      try {
        const parsed = JSON.parse(content);
        // Verify it's actually an array of content blocks
        if (Array.isArray(parsed)) {
          return parsed;
        }
      } catch (e) {
        // Not valid JSON, return as string
        console.warn('💬 Failed to parse content as JSON:', e.message);
      }
    }

    return content;
  }

  /**
   * Get current conversation messages
   * @returns {Array<{role: string, content: string}>}
   */
  getMessages() {
    return [...this.messages];
  }

  /**
   * Get current conversation ID
   * @returns {string|null}
   */
  getConversationId() {
    return this.conversationId;
  }

  /**
   * Check if current conversation is persisted
   * @returns {boolean}
   */
  isPersistedConversation() {
    return this.conversationId && !this.conversationId.startsWith('conv_');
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
  // Message Editing (Session 11)
  // =========================================================================

  /**
   * Edit a user message and remove all subsequent messages
   * One timeline - editing creates a new branch point
   * @param {number} messageIndex - Index of the message to edit
   * @param {string} newContent - New content for the message
   * @returns {boolean} - Success
   */
  editMessage(messageIndex, newContent) {
    if (messageIndex < 0 || messageIndex >= this.messages.length) {
      console.error('✏️ Invalid message index:', messageIndex);
      return false;
    }

    const message = this.messages[messageIndex];
    if (message.role !== 'user') {
      console.error('✏️ Can only edit user messages');
      return false;
    }

    console.log('✏️ Editing message at index:', messageIndex);
    console.log('✏️ Removing', this.messages.length - messageIndex - 1, 'subsequent messages');

    // Update the message content
    this.messages[messageIndex].content = newContent;

    // Remove all messages after the edited one
    this.messages = this.messages.slice(0, messageIndex + 1);

    console.log('✏️ Messages after edit:', this.messages.length);

    return true;
  }

  /**
   * Regenerate AI response after editing a message
   * Uses the last user message to get a fresh response
   * @param {Object} options
   * @param {function} [options.onChunk] - Streaming callback
   * @param {function} [options.onToolStatus] - Tool status callback
   * @returns {Promise<{success: boolean, content?: string, error?: string}>}
   */
  async regenerateFromEdit(options = {}) {
    const { onChunk, onToolStatus } = options;

    // Get the last message (should be the edited user message)
    const lastMessage = this.messages[this.messages.length - 1];
    if (!lastMessage || lastMessage.role !== 'user') {
      console.error('✏️ Last message is not a user message');
      return { success: false, error: 'No user message to regenerate from' };
    }

    const userContent = lastMessage.content;
    console.log('✏️ Regenerating response for:', userContent.substring(0, 50) + '...');

    // Ensure provider is ready
    if (!this.currentProvider) {
      await this.setProvider('claude');
    }

    // Get tools if available
    const tools = this.getAvailableTools();
    const hasTools = tools && tools.length > 0;

    // Build conversation context (all messages except the last user message - we'll add it back with proper formatting)
    const conversationHistory = this.messages.slice(0, -1);

    // Get system prompt (same as sendMessage flow)
    const systemPrompt = await this.getContextPrompt();

    // Prepare for response
    this.isStreaming = true;
    this.abortController = new AbortController();

    try {
      let result;

      if (hasTools && this.currentProvider.supportsTools()) {
        // Use tool-enabled path
        result = await this.currentProvider.sendMessageWithTools({
          model: this.currentModel,
          messages: [...conversationHistory, { role: 'user', content: userContent }],
          systemPrompt,
          tools,
          onChunk,
          onToolStatus,
          signal: this.abortController.signal
        });
      } else {
        // Standard path
        result = await this.currentProvider.sendMessage({
          model: this.currentModel,
          messages: [...conversationHistory, { role: 'user', content: userContent }],
          systemPrompt,
          onChunk,
          signal: this.abortController.signal
        });
      }

      this.isStreaming = false;
      this.abortController = null;

      if (result.success && result.content) {
        // Add assistant response to messages
        this.messages.push({
          role: 'assistant',
          content: result.content,
          tokensIn: result.usage?.input_tokens || 0,
          tokensOut: result.usage?.output_tokens || 0
        });

        // Save conversation
        await this.saveConversation();

        console.log('✏️ Response regenerated successfully');
        return result;
      } else {
        return result;
      }

    } catch (e) {
      this.isStreaming = false;
      this.abortController = null;

      if (e.name === 'AbortError') {
        return { success: false, error: 'Request cancelled', aborted: true };
      }

      console.error('✏️ Regeneration error:', e);
      return { success: false, error: e.message || 'Failed to regenerate' };
    }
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

console.log('💬 ChatManager module loaded (Bug Fix #4 - tool/file content serialization)');
