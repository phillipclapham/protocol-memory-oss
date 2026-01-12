/**
 * ChatUI - Chat interface rendering and event handling
 *
 * Phase 6B-D: Wrap Detection & Apply
 * Pattern: ES6 export + window global + bound methods
 *
 * Responsibilities:
 * - Render message list (user + assistant bubbles)
 * - Handle input events (send, Enter key)
 * - Display streaming text progressively
 * - Show/hide API key input
 * - Manage empty state
 * - Auto-scroll behavior
 * - Detect [!wrap] blocks in AI responses (6B-D)
 * - Show inline wrap action UI with Apply button (6B-D)
 * - Apply wraps using existing parser infrastructure (6B-D)
 */

import { marked } from 'marked';

// Configure marked for safe rendering
marked.setOptions({
  breaks: true, // Convert \n to <br>
  gfm: true,    // GitHub Flavored Markdown
});

// Provider info for dynamic API key input (Bug Fix #5)
const PROVIDER_KEY_INFO = {
  claude: {
    name: 'Claude',
    placeholder: 'sk-ant-...',
    hint: 'Get your key at <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">console.anthropic.com</a>',
    prefix: 'sk-ant-'
  },
  openai: {
    name: 'OpenAI',
    placeholder: 'sk-...',
    hint: 'Get your key at <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener">platform.openai.com</a>',
    prefix: 'sk-'
  },
  gemini: {
    name: 'Gemini',
    placeholder: 'AIza...',
    hint: 'Get your key at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com</a>',
    prefix: 'AIza'
  },
  openrouter: {
    name: 'OpenRouter',
    placeholder: 'sk-or-...',
    hint: 'Get your key at <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noopener">openrouter.ai</a>',
    prefix: 'sk-or-'
  }
};

export class ChatUI {
  constructor(chatManager) {
    this.chatManager = chatManager;

    // DOM references (will be set in init())
    this.container = null;
    this.messagesContainer = null;
    this.emptyState = null;
    this.inputArea = null;
    this.input = null;
    this.sendBtn = null;
    this.modelSelector = null;
    this.newBtn = null;
    this.apiKeyInput = null;
    this.apiKeyField = null;
    this.apiKeySaveBtn = null;

    // State
    this.streamingMessageEl = null;
    this.streamingContent = '';
    this.conversationsList = [];  // Cached conversations list
    this.conversationsLimit = 20; // Conversations per page
    this.conversationsOffset = 0; // Current pagination offset
    this.hasMoreConversations = false; // Whether more conversations exist
    this.historyDropdownOpen = false;

    // Profile mismatch state (Phase 6B-B4)
    this.profileBadge = null;
    this.profileBadgeText = null;
    this.mismatchBanner = null;
    this.mismatchBannerText = null;
    this.mismatchCta = null;
    this.mismatchDismiss = null;

    // Wrap detection state (Phase 6B-D)
    this.wrapDetectedMessageEl = null;  // DOM element of message containing wrap
    this.wrapCount = 0;                 // Number of wraps detected in conversation
    this.wrapActionEl = null;           // Current wrap action UI element
    this.pendingWrapContent = null;     // Extracted [!wrap] block content

    // Length-based nudge state (Phase 6B D-Wrap-4)
    this.nudgeEl = null;                // Current nudge UI element
    this.lengthNudgeShown = false;      // Track if nudge was shown/dismissed this session

    // Tool status state (Tool Infrastructure Part C)
    this.toolStatusEl = null;           // Current tool status element inside bubble

    // File support state (File Support Session)
    this.fileInput = null;              // Hidden file input element
    this.attachBtn = null;              // Attachment button
    this.filePreviewsContainer = null;  // Container for file previews
    this.imageModal = null;             // Image lightbox modal
    this.imageModalImg = null;          // Image inside modal
    this.imageModalClose = null;        // Modal close button
    this.pendingFiles = [];             // Files waiting to be sent

    // Message editing state (Session 11)
    this.editingMessageIndex = -1;      // Index of message being edited (-1 = none)
    this.editingOriginalContent = '';   // Original content before editing

    // Bind methods for event handlers
    this.handleSendClick = this.handleSendClick.bind(this);
    this.handleInputKeydown = this.handleInputKeydown.bind(this);
    this.handleInputChange = this.handleInputChange.bind(this);
    this.handleInputFocus = this.handleInputFocus.bind(this);
    this.handleModelChange = this.handleModelChange.bind(this);
    this.handleModelSelectorClick = this.handleModelSelectorClick.bind(this);
    this.handleModelPickerClose = this.handleModelPickerClose.bind(this);
    this.handleNewClick = this.handleNewClick.bind(this);
    this.handleApiKeySave = this.handleApiKeySave.bind(this);
    this.handleApiKeyKeydown = this.handleApiKeyKeydown.bind(this);
    // History handlers (Phase 6B-B3)
    this.handleHistoryBtnClick = this.handleHistoryBtnClick.bind(this);
    this.handleHistoryItemClick = this.handleHistoryItemClick.bind(this);
    this.handleHistoryModalClose = this.handleHistoryModalClose.bind(this);
    this.handleDocumentClick = this.handleDocumentClick.bind(this);

    // Profile mismatch handlers (Phase 6B-B4)
    this.handleProfileChange = this.handleProfileChange.bind(this);
    this.handleStartNewChat = this.handleStartNewChat.bind(this);
    this.hideMismatchBanner = this.hideMismatchBanner.bind(this);

    // Wrap detection handlers (Phase 6B-D)
    this.handleApplyWrap = this.handleApplyWrap.bind(this);
    this.handlePreviewWrap = this.handlePreviewWrap.bind(this);

    // Proactive nudge handlers (Phase 6B D-Wrap-4)
    this.handleWrapUpClick = this.handleWrapUpClick.bind(this);
    this.handleJustCloseClick = this.handleJustCloseClick.bind(this);

    // Tool status handler (Tool Infrastructure Part C)
    this.handleToolStatus = this.handleToolStatus.bind(this);

    // File support handlers (File Support Session)
    this.handleAttachClick = this.handleAttachClick.bind(this);
    this.handleFileSelect = this.handleFileSelect.bind(this);
    this.handleDragOver = this.handleDragOver.bind(this);
    this.handleDragLeave = this.handleDragLeave.bind(this);
    this.handleDrop = this.handleDrop.bind(this);
    this.handleImageModalClose = this.handleImageModalClose.bind(this);

    // Message editing handlers (Session 11)
    this.handleEditClick = this.handleEditClick.bind(this);
    this.handleEditSubmit = this.handleEditSubmit.bind(this);
    this.handleEditCancel = this.handleEditCancel.bind(this);
    this.handleEditKeydown = this.handleEditKeydown.bind(this);

    console.log('💬 ChatUI created (Session 11 - Message Editing)');
  }

  // =========================================================================
  // Initialization
  // =========================================================================

  /**
   * Initialize DOM references and event listeners
   * Call this after DOM is ready
   */
  init() {
    // Get DOM references
    this.container = document.getElementById('chat-container');
    this.messagesContainer = document.getElementById('chat-messages');
    this.emptyState = document.getElementById('chat-empty-state');
    this.inputArea = document.getElementById('chat-input-area');
    this.input = document.getElementById('chat-input');
    this.sendBtn = document.getElementById('chat-send-btn');
    this.modelSelector = document.getElementById('chat-model-selector');
    this.newBtn = document.getElementById('chat-new-btn');
    this.apiKeyInput = document.getElementById('chat-api-key-input');
    this.apiKeyField = document.getElementById('chat-api-key-field');
    this.apiKeySaveBtn = document.getElementById('chat-api-key-save');
    this.apiKeyLabel = document.getElementById('chat-api-key-label');
    this.apiKeyHint = document.getElementById('chat-api-key-hint');

    // History elements (Phase 6B-B3)
    this.historyDropdown = document.getElementById('chat-history-dropdown');
    this.historyBtn = document.getElementById('chat-history-btn');
    this.historyBtnTitle = this.historyBtn?.querySelector('.chat-history-btn__title');
    this.historyMenu = document.getElementById('chat-history-menu');
    this.historyModal = document.getElementById('chat-history-modal');
    this.historyModalList = document.getElementById('chat-history-modal-list');
    this.historyModalClose = document.getElementById('chat-history-modal-close');

    // Delete confirmation modal elements
    this.deleteConfirmModal = document.getElementById('chat-delete-confirmation');
    this.deleteConfirmBtn = document.getElementById('chat-delete-confirm');
    this.deleteCancelBtn = document.getElementById('chat-delete-cancel');
    this.deleteCancelX = document.getElementById('chat-delete-cancel-x');
    this.pendingDeleteId = null; // Track which conversation is pending delete

    // Profile mismatch elements (Phase 6B-B4)
    this.profileBadge = document.getElementById('chat-profile-badge');
    this.profileBadgeText = document.getElementById('chat-profile-badge-text');
    this.mismatchBanner = document.getElementById('chat-mismatch-banner');
    this.mismatchBannerText = document.getElementById('chat-mismatch-banner-text');
    this.mismatchCta = document.getElementById('chat-mismatch-cta');
    this.mismatchDismiss = document.getElementById('chat-mismatch-dismiss');

    // Wrap preview modal elements (Phase 6B D-Wrap-2)
    this.wrapPreviewModal = document.getElementById('chat-wrap-preview-modal');
    this.wrapPreviewBody = document.getElementById('wrap-preview-body');
    this.wrapPreviewIteration = document.getElementById('wrap-preview-iteration');
    this.wrapPreviewClose = document.getElementById('wrap-preview-close');
    this.wrapPreviewCancel = document.getElementById('wrap-preview-cancel');
    this.wrapPreviewApply = document.getElementById('wrap-preview-apply');

    // Copy conversation button (Phase 6B D-Wrap-2)
    this.copyAllBtn = document.getElementById('chat-copy-all-btn');

    // File support elements (File Support Session)
    this.fileInput = document.getElementById('chat-file-input');
    this.attachBtn = document.getElementById('chat-attach-btn');
    this.filePreviewsContainer = document.getElementById('chat-file-previews');
    this.imageModal = document.getElementById('chat-image-modal');
    this.imageModalImg = document.getElementById('chat-image-modal-img');
    this.imageModalClose = document.getElementById('chat-image-modal-close');
    this.inputWrapper = document.querySelector('.chat-input-wrapper');

    // Model picker modal elements (Phase 6B-C5)
    this.modelSelectorName = document.getElementById('chat-model-selector-name');
    this.modelPickerModal = document.getElementById('model-picker-modal');
    this.modelPickerBody = document.getElementById('model-picker-body');
    this.modelPickerClose = document.getElementById('model-picker-close');

    if (!this.container) {
      console.warn('💬 ChatUI: Container not found, chat may not be visible');
      return;
    }

    // Set up event listeners
    this.setupEventListeners();

    // Check if API key is configured
    this.checkApiKey();

    // Update send button state
    this.updateSendButtonState();

    // Load conversation history
    this.loadConversationHistory();

    // Initial profile badge update (Phase 6B-B4)
    this.updateProfileBadge();

    // Initialize provider with stored preferences (Phase 6B-C5)
    // This ensures modal shows correct selection on first open
    this.initializeChatPreferences();

    console.log('💬 ChatUI initialized');
  }

  /**
   * Initialize chat with stored preferences
   * Loads provider/model from localStorage (fast) with API key validation
   * Falls back to Claude if stored provider lacks API key
   */
  async initializeChatPreferences() {
    if (!this.chatManager) return;

    // Load preferences (localStorage for fast init)
    const { provider: storedProvider, model: storedModel } = this.loadChatPreferences();

    // Validate stored provider has API key
    const providers = this.chatManager.getAvailableProviders();
    const providerInfo = providers.find(p => p.id === storedProvider);

    let targetProvider = storedProvider;
    let targetModel = storedModel;

    // Fallback logic if stored provider lacks API key
    if (!providerInfo?.hasKey) {
      console.log(`💬 Stored provider ${storedProvider} has no API key, finding fallback...`);

      // Find first provider with an API key
      const fallbackProvider = providers.find(p => p.hasKey);
      if (fallbackProvider) {
        targetProvider = fallbackProvider.id;
        // Use default model for fallback provider
        targetModel = await this.chatManager.getDefaultModelForProvider(targetProvider);
        console.log(`💬 Falling back to ${targetProvider} with model ${targetModel}`);
      } else {
        // No providers have keys - use Claude anyway (will prompt for key)
        targetProvider = 'claude';
        targetModel = 'claude-sonnet-4-5-20250929';
        console.log('💬 No providers have API keys, defaulting to Claude');
      }
    }

    // Validate model belongs to provider (in case of mismatch from old storage)
    const validModels = await this.chatManager.getModelsForProvider(targetProvider);
    const modelValid = validModels.some(m => m.id === targetModel);
    if (!modelValid) {
      targetModel = await this.chatManager.getDefaultModelForProvider(targetProvider);
      console.log(`💬 Stored model invalid for ${targetProvider}, using default: ${targetModel}`);
    }

    // Initialize provider and model
    try {
      await this.chatManager.setProvider(targetProvider);
      this.chatManager.setModel(targetModel);

      // Update UI to reflect initialized state
      const modelInfo = validModels.find(m => m.id === targetModel);
      const displayName = modelInfo?.name || targetModel;
      this.updateModelSelectorDisplay(targetModel, displayName);
      this.modelSelector.dataset.model = targetModel;

      console.log(`💬 Chat initialized with ${targetProvider}/${targetModel}`);
    } catch (e) {
      console.warn('💬 Failed to initialize chat preferences:', e);
    }
  }

  /**
   * Set up all event listeners
   */
  setupEventListeners() {
    // Send button
    if (this.sendBtn) {
      this.sendBtn.addEventListener('click', this.handleSendClick);
    }

    // Input field
    if (this.input) {
      this.input.addEventListener('keydown', this.handleInputKeydown);
      this.input.addEventListener('input', this.handleInputChange);

      // iOS keyboard scroll fix: scroll input into view when keyboard appears
      // Safari doesn't auto-scroll correctly when position:fixed elements exist
      this.input.addEventListener('focus', this.handleInputFocus);
    }

    // Model selector (opens modal - Phase 6B-C5)
    if (this.modelSelector) {
      this.modelSelector.addEventListener('click', this.handleModelSelectorClick);
    }

    // Model picker modal (Phase 6B-C5)
    if (this.modelPickerClose) {
      this.modelPickerClose.addEventListener('click', this.handleModelPickerClose);
    }
    if (this.modelPickerModal) {
      // Close on backdrop click
      this.modelPickerModal.addEventListener('click', (e) => {
        if (e.target === this.modelPickerModal) {
          this.closeModelPickerModal();
        }
      });
    }

    // New conversation button
    if (this.newBtn) {
      this.newBtn.addEventListener('click', this.handleNewClick);
    }

    // API key save button
    if (this.apiKeySaveBtn) {
      this.apiKeySaveBtn.addEventListener('click', this.handleApiKeySave);
    }

    // API key field (Enter to save)
    if (this.apiKeyField) {
      this.apiKeyField.addEventListener('keydown', this.handleApiKeyKeydown);
    }

    // History dropdown (Phase 6B-B3)
    if (this.historyBtn) {
      this.historyBtn.addEventListener('click', this.handleHistoryBtnClick);
      console.log('💬 History button click handler attached');
    } else {
      console.warn('💬 History button not found in DOM');
    }
    if (this.historyModalClose) {
      this.historyModalClose.addEventListener('click', this.handleHistoryModalClose);
    }
    if (this.historyModal) {
      // Close modal on backdrop click
      this.historyModal.addEventListener('click', (e) => {
        if (e.target === this.historyModal) {
          this.closeHistoryModal();
        }
      });
    }
    // Document click to close dropdown
    document.addEventListener('click', this.handleDocumentClick);

    // Delete confirmation modal
    if (this.deleteConfirmBtn) {
      this.deleteConfirmBtn.addEventListener('click', () => this.confirmDelete());
    }
    if (this.deleteCancelBtn) {
      this.deleteCancelBtn.addEventListener('click', () => this.hideDeleteConfirmation());
    }
    if (this.deleteCancelX) {
      this.deleteCancelX.addEventListener('click', () => this.hideDeleteConfirmation());
    }
    if (this.deleteConfirmModal) {
      // Close on backdrop click
      this.deleteConfirmModal.addEventListener('click', (e) => {
        if (e.target === this.deleteConfirmModal) {
          this.hideDeleteConfirmation();
        }
      });
    }

    // Profile mismatch handlers (Phase 6B-B4)
    window.addEventListener('profile-changed', this.handleProfileChange);
    if (this.mismatchCta) {
      this.mismatchCta.addEventListener('click', this.handleStartNewChat);
    }
    if (this.mismatchDismiss) {
      this.mismatchDismiss.addEventListener('click', this.hideMismatchBanner);
    }

    // Wrap preview modal handlers (Phase 6B D-Wrap-2)
    if (this.wrapPreviewClose) {
      this.wrapPreviewClose.addEventListener('click', () => this.closePreviewModal());
    }
    if (this.wrapPreviewCancel) {
      this.wrapPreviewCancel.addEventListener('click', () => this.closePreviewModal());
    }
    if (this.wrapPreviewApply) {
      this.wrapPreviewApply.addEventListener('click', () => {
        this.closePreviewModal();
        this.handleApplyWrap();
      });
    }
    if (this.wrapPreviewModal) {
      // Close on backdrop click
      this.wrapPreviewModal.addEventListener('click', (e) => {
        if (e.target === this.wrapPreviewModal) {
          this.closePreviewModal();
        }
      });
    }

    // Copy conversation button (Phase 6B D-Wrap-2)
    if (this.copyAllBtn) {
      this.copyAllBtn.addEventListener('click', () => this.copyConversation());
    }

    // File support event listeners (File Support Session)
    if (this.attachBtn) {
      this.attachBtn.addEventListener('click', this.handleAttachClick);
    }
    if (this.fileInput) {
      this.fileInput.addEventListener('change', this.handleFileSelect);
    }
    if (this.inputWrapper) {
      this.inputWrapper.addEventListener('dragover', this.handleDragOver);
      this.inputWrapper.addEventListener('dragleave', this.handleDragLeave);
      this.inputWrapper.addEventListener('drop', this.handleDrop);
    }
    if (this.imageModalClose) {
      this.imageModalClose.addEventListener('click', this.handleImageModalClose);
    }
    if (this.imageModal) {
      // Close modal on backdrop click
      const backdrop = this.imageModal.querySelector('.chat-image-modal__backdrop');
      if (backdrop) {
        backdrop.addEventListener('click', this.handleImageModalClose);
      }
      // Close on Escape key
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.imageModal?.classList.contains('open')) {
          this.handleImageModalClose();
        }
      });
    }

    // Listen for provider changes (Phase 6B-C - Multi-Provider)
    // Updates model selector when provider changes (e.g., Claude → OpenAI)
    window.addEventListener('provider-changed', (e) => {
      this.populateModelSelector(e.detail.provider);
    });
  }

  /**
   * Update model selector button with current model name
   * Called when provider/model changes
   * @param {ProviderBase} provider - The provider instance
   */
  populateModelSelector(provider) {
    if (!this.modelSelectorName || !provider) {
      console.warn('💬 Cannot update model selector: missing element or provider');
      return;
    }

    const models = provider.getModels();
    const currentModel = this.chatManager?.getCurrentModel() || provider.getDefaultModel();

    // Find the current model's display name
    const modelInfo = models.find(m => m.id === currentModel);
    const displayName = modelInfo?.name || currentModel;

    // Update button text and store model ID
    this.modelSelectorName.textContent = displayName;
    this.modelSelector.dataset.model = currentModel;

    // Store current provider for modal rendering
    this.currentProvider = provider;

    // Dispatch custom event so model-settings reloads for the new model
    window.dispatchEvent(new CustomEvent('model-changed', {
      detail: { modelId: currentModel, displayName }
    }));

    console.log(`💬 Model selector updated: ${displayName}`);
  }

  /**
   * Update the model selector button text
   * @param {string} modelId - The model ID
   * @param {string} displayName - The display name
   */
  updateModelSelectorDisplay(modelId, displayName) {
    if (this.modelSelectorName) {
      this.modelSelectorName.textContent = displayName;
    }
  }

  // =========================================================================
  // Model Picker Modal (Phase 6B-C5)
  // =========================================================================

  /**
   * Open the model picker modal
   */
  async openModelPickerModal() {
    await this.renderModelPickerModal();
    this.modelPickerModal?.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  /**
   * Close the model picker modal
   */
  closeModelPickerModal() {
    this.modelPickerModal?.classList.remove('open');
    document.body.style.overflow = '';
  }

  /**
   * Render the model picker modal content
   * Shows all providers with their models in accordion sections
   */
  async renderModelPickerModal() {
    if (!this.modelPickerBody || !this.chatManager) return;

    const providers = this.chatManager.getAvailableProviders();
    const currentModel = this.chatManager.getCurrentModel();
    const currentProviderId = this.chatManager.currentProvider?.getId();

    // Fetch all provider models in parallel for efficiency
    const modelsByProvider = {};
    await Promise.all(
      providers.map(async ({ id }) => {
        modelsByProvider[id] = await this.chatManager.getModelsForProvider(id);
      })
    );

    let html = '';

    for (const providerInfo of providers) {
      const { id, name, hasKey } = providerInfo;
      const isCurrentProvider = id === currentProviderId;
      const isExpanded = isCurrentProvider;

      // Get models from pre-fetched map
      const models = modelsByProvider[id] || [];

      html += `
        <div class="model-picker-section ${isExpanded ? 'expanded' : ''}" data-provider="${id}">
          <button class="model-picker-section__header" type="button">
            <div class="model-picker-section__info">
              <span class="model-picker-section__name">${this.escapeHtml(name)}</span>
              ${!hasKey ? `<span class="model-picker-section__status model-picker-section__status--warning">⚠️ No API key</span>` : ''}
            </div>
            <span class="model-picker-section__chevron">▼</span>
          </button>
          <div class="model-picker-section__body">
            ${!hasKey ? `
              <div class="model-picker-section__configure">
                <span>⚠️</span>
                <span>API key required.</span>
                <a href="#" class="model-picker-section__configure-link" data-provider="${id}">Configure in Settings</a>
              </div>
            ` : ''}
            ${models.map(model => {
              const isSelected = model.id === currentModel;
              return `
                <button class="model-picker-item ${isSelected ? 'model-picker-item--selected' : ''}"
                        data-model="${model.id}"
                        data-provider="${id}"
                        type="button"
                        ${!hasKey ? 'disabled' : ''}>
                  <div class="model-picker-item__radio"></div>
                  <span class="model-picker-item__name">${this.escapeHtml(model.name)}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

    this.modelPickerBody.innerHTML = html;

    // Add event listeners
    this.setupModelPickerEventListeners();
  }

  /**
   * Setup event listeners for model picker modal content
   */
  setupModelPickerEventListeners() {
    if (!this.modelPickerBody) return;

    // Accordion toggle
    this.modelPickerBody.querySelectorAll('.model-picker-section__header').forEach(header => {
      header.addEventListener('click', () => {
        const section = header.closest('.model-picker-section');
        section.classList.toggle('expanded');
      });
    });

    // Model selection
    this.modelPickerBody.querySelectorAll('.model-picker-item:not([disabled])').forEach(item => {
      item.addEventListener('click', () => {
        const modelId = item.dataset.model;
        const providerId = item.dataset.provider;
        this.selectModel(providerId, modelId);
      });
    });

    // Configure link clicks
    this.modelPickerBody.querySelectorAll('.model-picker-section__configure-link').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        this.closeModelPickerModal();
        // Open account settings modal
        const accountSettingsModal = document.getElementById('account-settings-modal');
        accountSettingsModal?.classList.add('visible');
      });
    });
  }

  /**
   * Select a model from the picker
   * @param {string} providerId - The provider ID
   * @param {string} modelId - The model ID
   */
  async selectModel(providerId, modelId) {
    if (!this.chatManager) return;

    // Get model display name
    const models = await this.chatManager.getModelsForProvider(providerId);
    const modelInfo = models.find(m => m.id === modelId);
    const displayName = modelInfo?.name || modelId;

    // Close modal first
    this.closeModelPickerModal();

    // Switch provider if needed (this may trigger populateModelSelector with default)
    const currentProviderId = this.chatManager.currentProvider?.getId();
    if (providerId !== currentProviderId) {
      await this.chatManager.setProvider(providerId);
    }

    // Set the model
    this.chatManager.setModel(modelId);

    // Update button display AFTER provider/model are set (to override any defaults)
    this.updateModelSelectorDisplay(modelId, displayName);
    this.modelSelector.dataset.model = modelId;

    // Persist selection to localStorage (and trigger cloud sync)
    this.saveChatPreferences(providerId, modelId);

    // Dispatch custom event for model-settings
    window.dispatchEvent(new CustomEvent('model-changed', {
      detail: { modelId, displayName }
    }));

    console.log(`💬 Selected model: ${displayName} (${modelId}) from ${providerId}`);
  }

  // =========================================================================
  // Chat Preferences Persistence (Phase 6B-C5)
  // =========================================================================

  /**
   * Save chat preferences (provider + model) to localStorage and trigger cloud sync
   * @param {string} providerId - The provider ID
   * @param {string} modelId - The model ID
   */
  saveChatPreferences(providerId, modelId) {
    // Save to localStorage for fast init on next page load
    localStorage.setItem('pm-chat-provider', providerId);
    localStorage.setItem('pm-chat-model', modelId);
    console.log(`💬 Chat preferences saved: ${providerId}/${modelId}`);

    // Trigger cloud sync if storage manager is available
    this.syncChatPreferencesToCloud(providerId, modelId);
  }

  /**
   * Load chat preferences from localStorage
   * @returns {{provider: string, model: string}} The stored preferences or defaults
   */
  loadChatPreferences() {
    const provider = localStorage.getItem('pm-chat-provider') || 'claude';
    const model = localStorage.getItem('pm-chat-model') || 'claude-sonnet-4-5-20250929';
    return { provider, model };
  }

  /**
   * Sync chat preferences to cloud storage (per-profile)
   * @param {string} providerId - The provider ID
   * @param {string} modelId - The model ID
   */
  async syncChatPreferencesToCloud(providerId, modelId) {
    // Get storage manager from window (set by app.js as ProtocolMemoryApp)
    const storageManager = window.ProtocolMemoryApp?.storage;
    if (!storageManager?.session) {
      console.log('💬 No authenticated session - skipping cloud sync');
      return;
    }

    try {
      // Ensure metadata structure exists
      if (!storageManager.data.metadata) {
        storageManager.data.metadata = {};
      }

      // Store chat preferences
      storageManager.data.metadata.chatPreferences = {
        provider: providerId,
        model: modelId,
        updatedAt: new Date().toISOString()
      };

      // Trigger save to cloud
      await storageManager.save();
      console.log(`💬 Chat preferences synced to cloud: ${providerId}/${modelId}`);
    } catch (e) {
      console.warn('💬 Failed to sync chat preferences to cloud:', e);
    }
  }

  /**
   * Load chat preferences from cloud storage (per-profile)
   * Called on profile change to sync preferences across devices
   * @returns {{provider: string, model: string}|null} Cloud preferences or null if not found
   */
  loadChatPreferencesFromCloud() {
    const storageManager = window.ProtocolMemoryApp?.storage;
    if (!storageManager?.data?.metadata?.chatPreferences) {
      return null;
    }

    const prefs = storageManager.data.metadata.chatPreferences;
    return {
      provider: prefs.provider,
      model: prefs.model
    };
  }

  /**
   * Handle model selector button click - opens modal
   */
  handleModelSelectorClick() {
    this.openModelPickerModal();
  }

  /**
   * Handle model picker modal close button
   */
  handleModelPickerClose() {
    this.closeModelPickerModal();
  }

  // =========================================================================
  // Event Handlers
  // =========================================================================

  /**
   * Handle send button click
   */
  async handleSendClick() {
    const content = this.input?.value.trim();
    const hasFiles = this.pendingFiles?.length > 0;

    // Need either content or files
    if ((!content && !hasFiles) || this.chatManager.isStreaming) {
      return;
    }

    // Capture pending files before clearing
    const filesToSend = hasFiles ? [...this.pendingFiles] : [];

    await this.sendMessage(content || '', filesToSend);
  }

  /**
   * Handle input keydown (Enter to send, Shift+Enter for newline)
   * @param {KeyboardEvent} e
   */
  handleInputKeydown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      this.handleSendClick();
    }
  }

  /**
   * Handle input change (update send button state, auto-resize)
   */
  handleInputChange() {
    this.updateSendButtonState();
    this.autoResizeInput();
  }

  /**
   * Handle input focus - iOS keyboard scroll fix
   * Safari doesn't properly scroll inputs into view when keyboard appears
   * This ensures the input stays visible above the keyboard
   */
  handleInputFocus() {
    // Only apply on iOS/Safari (check for touch + Safari user agent)
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
                  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    if (!isIOS) return;

    // Delay to let keyboard animation start
    setTimeout(() => {
      if (this.input) {
        this.input.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 300);
  }

  /**
   * Handle model selection change
   * @param {Event} e
   */
  handleModelChange(e) {
    const modelId = e.target.value;
    if (modelId && this.chatManager) {
      this.chatManager.setModel(modelId);
      console.log('💬 Model changed to:', modelId);
    }
  }

  /**
   * Handle new conversation button click
   */
  handleNewClick() {
    this.startNewConversation();
  }

  /**
   * Handle API key save button click
   */
  async handleApiKeySave() {
    const key = this.apiKeyField?.value.trim();
    if (!key) {
      this.showApiKeyError('Please enter an API key');
      return;
    }

    // Get provider info for current provider
    const providerId = this.apiKeyProviderId || 'claude';
    const info = PROVIDER_KEY_INFO[providerId] || PROVIDER_KEY_INFO.claude;

    // Validate key format using provider's prefix
    if (!key.startsWith(info.prefix)) {
      this.showApiKeyError(`Invalid key format. ${info.name} keys start with ${info.prefix}`);
      return;
    }

    // Disable button during validation
    if (this.apiKeySaveBtn) {
      this.apiKeySaveBtn.disabled = true;
      this.apiKeySaveBtn.textContent = 'Validating...';
    }

    try {
      // Load provider and validate key
      const provider = await this.chatManager.loadProvider(providerId);
      if (!provider) {
        this.showApiKeyError('Failed to load provider');
        return;
      }

      const validation = await provider.validateApiKey(key);

      if (validation.valid) {
        // Save key and hide input
        provider.saveApiKey(key);
        this.hideApiKeyInput();
        this.showInputArea();
        console.log(`💬 ${info.name} API key saved successfully`);
      } else {
        this.showApiKeyError(validation.error || 'Invalid API key');
      }
    } catch (e) {
      console.error('💬 API key validation error:', e);
      this.showApiKeyError('Network error. Please try again.');
    } finally {
      // Re-enable button
      if (this.apiKeySaveBtn) {
        this.apiKeySaveBtn.disabled = false;
        this.apiKeySaveBtn.textContent = 'Save Key';
      }
    }
  }

  /**
   * Handle API key field Enter key
   * @param {KeyboardEvent} e
   */
  handleApiKeyKeydown(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      this.handleApiKeySave();
    }
  }

  // =========================================================================
  // Message Sending
  // =========================================================================

  /**
   * Send a message with optional file attachments
   * @param {string} content - Message content
   * @param {Array} [files] - Array of pending file objects { file, type, id }
   */
  async sendMessage(content, files = []) {
    // D-Wrap-5: Expand [!wrap] to quality-enhanced directive
    // Shows expanded text to user (teaches prompting), sends to AI
    if (content.trim().toLowerCase() === '[!wrap]') {
      content = 'Please provide a deep, rich [!wrap] summary of our session, ensuring you capture both past and new insights without overcompression.';
      console.log('💬 [!wrap] expanded to quality-enhanced directive');
    }

    // Clear input and pending files
    if (this.input) {
      this.input.value = '';
      this.updateSendButtonState();
      this.autoResizeInput();
    }
    this.clearPendingFiles();

    // Add user message to UI (with file info for display)
    // Session 11: Track message index (will be messages.length after sendMessage adds it)
    const userMessageIndex = this.chatManager.messages.length;
    this.addMessage('user', content, files, userMessageIndex);

    // Show typing indicator
    this.showTypingIndicator();

    // Scroll to bottom
    this.scrollToBottom();

    // Send to ChatManager with streaming and tool status callbacks
    const result = await this.chatManager.sendMessage(content, {
      files: files.map(f => f.file), // Pass raw File objects to manager
      onChunk: (chunk) => this.handleStreamingChunk(chunk),
      onToolStatus: (status) => this.handleToolStatus(status)
    });

    // Remove typing indicator
    this.hideTypingIndicator();

    if (result.success) {
      // Finalize the streaming message with markdown
      this.finalizeStreamingMessage();

      // Phase 6B D-Wrap-4: Check conversation length (after wrap detection)
      // If conversation is long AND no wrap detected, show nudge
      this.checkConversationLength();

      // Log usage for debugging
      if (result.usage) {
        console.log('💬 Token usage:', result.usage);
      }

      // Update profile badge (may change from "New:" to profile name)
      this.updateProfileBadge();

      // Refresh history list (conversation may have been created/updated)
      this.loadConversationHistory();
    } else {
      // Handle error
      if (!result.aborted) {
        this.showError(result.error || 'Failed to get response');
      }
    }
  }

  // =========================================================================
  // Message Rendering
  // =========================================================================

  /**
   * Add a message to the UI
   * @param {'user' | 'assistant'} role
   * @param {string} content
   * @param {Array} [files] - File attachments (for user messages)
   * @param {number} [messageIndex=-1] - Index in conversation for editing (Session 11)
   * @returns {HTMLElement} The message element
   */
  addMessage(role, content, files = [], messageIndex = -1) {
    // Hide empty state
    if (this.emptyState) {
      this.emptyState.style.display = 'none';
    }

    // Create message element
    const messageEl = document.createElement('div');
    messageEl.className = `chat-message chat-message--${role}`;

    // Store message index for editing (Session 11)
    if (messageIndex >= 0) {
      messageEl.dataset.messageIndex = messageIndex;
    }

    const bubbleEl = document.createElement('div');
    bubbleEl.className = 'chat-message__bubble';

    // Add file attachments for user messages (File Support Session)
    if (role === 'user' && files.length > 0) {
      const attachmentsEl = this.createFileAttachments(files);
      bubbleEl.appendChild(attachmentsEl);
    }

    if (role === 'assistant') {
      // Render markdown for assistant messages
      bubbleEl.innerHTML = this.renderMarkdown(content);
    } else {
      // Plain text for user messages (escape HTML)
      // Only add text if there's content
      if (content) {
        const textEl = document.createElement('span');
        textEl.className = 'chat-message__text';
        textEl.textContent = content;
        bubbleEl.appendChild(textEl);
      }
    }

    messageEl.appendChild(bubbleEl);

    // Add message actions (Voice I/O A - play for assistant, copy for all, edit for user)
    const isAssistant = role === 'assistant';
    const isUser = role === 'user';
    const actionsEl = this.createMessageActions(content, isAssistant, isUser ? messageIndex : -1);
    messageEl.appendChild(actionsEl);

    this.messagesContainer?.appendChild(messageEl);

    // Scroll to bottom
    this.scrollToBottom();

    return messageEl;
  }

  /**
   * Create file attachments display for user messages (File Support Session)
   * @param {Array} files - Array of { file, type, id }
   * @returns {HTMLElement}
   */
  createFileAttachments(files) {
    const container = document.createElement('div');
    container.className = 'chat-file-attachments';

    for (const { file, type } of files) {
      const attachmentEl = document.createElement('div');
      attachmentEl.className = `chat-file-attachment chat-file-attachment--${type}`;

      if (type === 'image') {
        // Create thumbnail for images
        const img = document.createElement('img');
        img.className = 'chat-file-thumbnail';
        img.alt = file.name;
        img.src = URL.createObjectURL(file);
        // Click to open in modal
        img.addEventListener('click', () => {
          this.openImageModal(img.src);
        });
        attachmentEl.appendChild(img);
      } else {
        // Icon for non-image files
        const icon = document.createElement('span');
        icon.className = 'chat-file-icon';
        icon.textContent = type === 'pdf' ? '📄' : '📝';
        attachmentEl.appendChild(icon);
      }

      // File name
      const nameEl = document.createElement('span');
      nameEl.className = 'chat-file-name';
      nameEl.textContent = file.name;
      nameEl.title = file.name;
      attachmentEl.appendChild(nameEl);

      container.appendChild(attachmentEl);
    }

    return container;
  }

  /**
   * Create message actions container with copy, play, and edit buttons
   * (Session 11 - added edit button for user messages)
   * @param {string} content - The raw text content
   * @param {boolean} isAssistant - Whether this is an assistant message (adds play button)
   * @param {number} [messageIndex=-1] - Message index for edit button (user messages only)
   * @returns {HTMLElement} The actions container element
   */
  createMessageActions(content, isAssistant = false, messageIndex = -1) {
    const container = document.createElement('div');
    container.className = 'chat-message__actions';

    // Edit button (user messages only, Session 11)
    if (!isAssistant && messageIndex >= 0) {
      const editBtn = this.createEditButton(messageIndex);
      container.appendChild(editBtn);
    }

    // Play button (assistant messages only, Voice I/O A)
    if (isAssistant) {
      const playBtn = this.createPlayButton(content);
      container.appendChild(playBtn);
    }

    // Copy button
    const copyBtn = this.createCopyButton(content);
    container.appendChild(copyBtn);

    return container;
  }

  /**
   * Create a play button for TTS (Voice I/O A session)
   * @param {string} content - The text content to speak
   * @returns {HTMLElement} The play button element
   */
  createPlayButton(content) {
    const btn = document.createElement('button');
    btn.className = 'chat-message__play';
    btn.title = 'Play';
    btn.innerHTML = '▶';

    // Get voice settings to determine visibility
    const voiceEnabled = window.modelSettings?.getVoiceSettings()?.enabled || false;
    btn.style.display = voiceEnabled ? 'inline-flex' : 'none';

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (window.voiceController) {
        window.voiceController.togglePlay(content, btn);
      }
    });

    return btn;
  }

  /**
   * Create a copy button for a message (Phase 6B D-Wrap-2)
   * @param {string} content - The raw text content to copy
   * @returns {HTMLElement} The copy button element
   */
  createCopyButton(content) {
    const btn = document.createElement('button');
    btn.className = 'chat-message__copy';
    btn.title = 'Copy';
    btn.innerHTML = '📋';

    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await this.copyToClipboard(content);

      // Visual feedback
      btn.innerHTML = '✓';
      btn.classList.add('copied');
      setTimeout(() => {
        btn.innerHTML = '📋';
        btn.classList.remove('copied');
      }, 2000);
    });

    return btn;
  }

  /**
   * Create an edit button for user messages (Session 11)
   * @param {number} messageIndex - Index of the message in conversation
   * @returns {HTMLElement} The edit button element
   */
  createEditButton(messageIndex) {
    const btn = document.createElement('button');
    btn.className = 'chat-message__edit';
    btn.title = 'Edit';
    btn.innerHTML = '✏️';
    btn.dataset.messageIndex = messageIndex;

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.handleEditClick(messageIndex);
    });

    return btn;
  }

  /**
   * Copy text to clipboard (Phase 6B D-Wrap-2)
   * @param {string} text - Text to copy
   */
  async copyToClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
      console.log('📋 Copied to clipboard');
    } catch (err) {
      console.error('📋 Failed to copy:', err);
      // Fallback for older browsers
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
  }

  /**
   * Copy entire conversation to clipboard (Phase 6B D-Wrap-2)
   */
  async copyConversation() {
    const messages = this.chatManager.getMessages();
    if (!messages || messages.length === 0) {
      window.ProtocolMemoryApp?.showToast('No messages to copy', 2000);
      return;
    }

    // BUG FIX (Jan 8, 2026): Handle array content from tool/file messages
    const text = messages.map(msg => {
      const role = msg.role === 'user' ? 'You' : 'Assistant';
      const displayContent = this.extractDisplayContent(msg.content);
      return `${role}:\n${displayContent}`;
    }).join('\n\n---\n\n');

    await this.copyToClipboard(text);
    window.ProtocolMemoryApp?.showToast('📋 Conversation copied!', 2000);
  }

  /**
   * Show typing indicator
   */
  showTypingIndicator() {
    // Create typing indicator element
    const typingEl = document.createElement('div');
    typingEl.className = 'chat-typing-indicator';
    typingEl.id = 'chat-typing-indicator';

    for (let i = 0; i < 3; i++) {
      const dot = document.createElement('div');
      dot.className = 'chat-typing-indicator__dot';
      typingEl.appendChild(dot);
    }

    this.messagesContainer?.appendChild(typingEl);
    this.scrollToBottom();
  }

  /**
   * Hide typing indicator
   */
  hideTypingIndicator() {
    const typingEl = document.getElementById('chat-typing-indicator');
    typingEl?.remove();
  }

  /**
   * Handle streaming chunk
   * @param {string} chunk - Text chunk from streaming response
   */
  handleStreamingChunk(chunk) {
    // Hide typing indicator on first chunk
    this.hideTypingIndicator();

    // Tool Infrastructure Part C: Clear tool status when text starts streaming
    // The status served its purpose - now we're getting actual content
    if (this.toolStatusEl) {
      this.clearToolStatus();
    }

    // Create streaming message element if not exists
    if (!this.streamingMessageEl) {
      this.streamingMessageEl = document.createElement('div');
      this.streamingMessageEl.className = 'chat-message chat-message--assistant chat-message--streaming';

      const bubbleEl = document.createElement('div');
      bubbleEl.className = 'chat-message__bubble';
      this.streamingMessageEl.appendChild(bubbleEl);

      // Hide empty state
      if (this.emptyState) {
        this.emptyState.style.display = 'none';
      }

      this.messagesContainer?.appendChild(this.streamingMessageEl);
      this.streamingContent = '';
    }

    // Append chunk to content
    this.streamingContent += chunk;

    // Update display (plain text during streaming)
    const bubbleEl = this.streamingMessageEl.querySelector('.chat-message__bubble');
    if (bubbleEl) {
      bubbleEl.textContent = this.streamingContent;
    }

    // Auto-scroll if near bottom
    this.scrollToBottomIfNear();
  }

  /**
   * Handle tool execution status updates (Tool Infrastructure Part C)
   * Shows tool status inside the AI message bubble
   * @param {{ type: string, status: string, input?: any, result?: any }} statusInfo
   */
  handleToolStatus(statusInfo) {
    const { type, status, input } = statusInfo;
    console.log('🔧 Tool status:', type, status);

    // Map tool types to icons and text
    const toolConfig = {
      web_search: { icon: '🔍', text: 'Searching the web...' },
      fetch_url: { icon: '📄', text: 'Reading article...' }
    };

    const config = toolConfig[type] || { icon: '⚙️', text: `Running ${type}...` };

    if (status === 'executing') {
      // Hide typing indicator - tool execution IS the "thinking"
      this.hideTypingIndicator();

      // Create message bubble if not exists (same as streaming start)
      if (!this.streamingMessageEl) {
        this.streamingMessageEl = document.createElement('div');
        this.streamingMessageEl.className = 'chat-message chat-message--assistant chat-message--streaming';

        const bubbleEl = document.createElement('div');
        bubbleEl.className = 'chat-message__bubble';
        this.streamingMessageEl.appendChild(bubbleEl);

        // Hide empty state
        if (this.emptyState) {
          this.emptyState.style.display = 'none';
        }

        this.messagesContainer?.appendChild(this.streamingMessageEl);
        this.streamingContent = '';
      }

      // Get bubble element
      const bubbleEl = this.streamingMessageEl.querySelector('.chat-message__bubble');
      if (!bubbleEl) return;

      // Remove previous tool status if exists (for tool chaining)
      if (this.toolStatusEl) {
        this.toolStatusEl.remove();
      }

      // Create tool status element inside the bubble
      const statusEl = document.createElement('div');
      statusEl.className = 'chat-tool-status';
      statusEl.dataset.tool = type;
      statusEl.innerHTML = `
        <span class="chat-tool-status__icon">${config.icon}</span>
        <span class="chat-tool-status__text">${config.text}</span>
      `;

      // Add to bubble
      bubbleEl.appendChild(statusEl);
      this.toolStatusEl = statusEl;

      // Scroll to show status
      this.scrollToBottom();

    } else if (status === 'complete') {
      // Mark status as complete (visual feedback)
      if (this.toolStatusEl) {
        this.toolStatusEl.classList.add('chat-tool-status--complete');
      }
      // Don't remove yet - next tool or streaming will handle cleanup
    }
  }

  /**
   * Clear tool status element from bubble (Tool Infrastructure Part C)
   */
  clearToolStatus() {
    if (this.toolStatusEl) {
      this.toolStatusEl.remove();
      this.toolStatusEl = null;
    }
  }

  /**
   * Finalize streaming message with markdown rendering
   * Phase 6B-D: Also detects [!wrap] blocks and shows action UI
   */
  finalizeStreamingMessage() {
    if (this.streamingMessageEl) {
      // Remove streaming class (removes cursor)
      this.streamingMessageEl.classList.remove('chat-message--streaming');

      // Render markdown
      const bubbleEl = this.streamingMessageEl.querySelector('.chat-message__bubble');
      if (bubbleEl) {
        bubbleEl.innerHTML = this.renderMarkdown(this.streamingContent);
      }

      // Voice I/O A: Add message actions (play + copy) to completed message
      const actionsEl = this.createMessageActions(this.streamingContent, true);
      this.streamingMessageEl.appendChild(actionsEl);

      // Voice I/O A: Auto-play if enabled
      if (window.voiceController) {
        window.voiceController.autoPlayIfEnabled(this.streamingContent);
      }

      // Phase 6B-D: Check for [!wrap] block
      // BUG FIX (Dec 25, 2025): Use matchAll to get ALL wraps, then use the LAST one
      // Spec: "Apply always uses last complete wrap" - handles AI refinement within single response
      const wrapMatches = [...this.streamingContent.matchAll(/\[!wrap\]([\s\S]*?)\[\/wrap\]/gi)];
      const wrapMatch = wrapMatches.length > 0 ? wrapMatches[wrapMatches.length - 1] : null;
      if (wrapMatch) {
        if (wrapMatches.length > 1) {
          console.log(`💾 ${wrapMatches.length} wrap blocks detected - using LAST one (AI refinement)`);
        } else {
          console.log('💾 Wrap block detected in AI response');
        }

        // Hide previous wrap action UI if exists (iteration tracking)
        if (this.wrapActionEl) {
          this.hideWrapActionUI();
        }

        // Track this wrap
        this.wrapCount++;
        this.wrapDetectedMessageEl = this.streamingMessageEl;
        this.pendingWrapContent = wrapMatch[0]; // Full [!wrap]...[/wrap] block

        // Show wrap action UI below this message
        this.showWrapActionUI(this.streamingMessageEl);

        // Save pending wrap to localStorage
        this.savePendingWrap();
      }

      // Reset streaming state (but NOT wrap state)
      this.streamingMessageEl = null;
      this.streamingContent = '';

      // Scroll to bottom
      this.scrollToBottom();
    }
  }

  /**
   * Render markdown to HTML
   * @param {string} content - Markdown content
   * @returns {string} - HTML string
   */
  renderMarkdown(content) {
    if (!content) return '';

    try {
      return marked.parse(content);
    } catch (e) {
      console.error('💬 Markdown parse error:', e);
      // Fallback to escaped text
      return this.escapeHtml(content);
    }
  }

  /**
   * Escape HTML special characters
   * @param {string} text
   * @returns {string}
   */
  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // =========================================================================
  // Error Handling
  // =========================================================================

  /**
   * Show an error message in the chat
   * @param {string} message - Error message
   */
  showError(message) {
    const errorEl = document.createElement('div');
    errorEl.className = 'chat-error';

    const messageEl = document.createElement('div');
    messageEl.className = 'chat-error__message';
    messageEl.textContent = message;

    const retryBtn = document.createElement('button');
    retryBtn.className = 'chat-error__retry';
    retryBtn.textContent = 'Retry';
    retryBtn.addEventListener('click', () => {
      errorEl.remove();
      // Get last user message and retry
      const messages = this.chatManager.getMessages();
      const lastUserMsg = messages.filter(m => m.role === 'user').pop();
      if (lastUserMsg) {
        // Remove last user message from history (it will be re-added)
        this.chatManager.messages.pop();
        this.sendMessage(lastUserMsg.content);
      }
    });

    errorEl.appendChild(messageEl);
    errorEl.appendChild(retryBtn);

    this.messagesContainer?.appendChild(errorEl);
    this.scrollToBottom();
  }

  /**
   * Show API key input error
   * @param {string} message
   */
  showApiKeyError(message) {
    // Remove existing error
    const existingError = this.apiKeyInput?.querySelector('.chat-api-key-input__error');
    existingError?.remove();

    // Add error class
    this.apiKeyInput?.classList.add('chat-api-key-input--error');

    // Create error message
    const errorEl = document.createElement('p');
    errorEl.className = 'chat-api-key-input__error';
    errorEl.textContent = message;

    // Insert after the row
    const row = this.apiKeyInput?.querySelector('.chat-api-key-input__row');
    row?.insertAdjacentElement('afterend', errorEl);
  }

  // =========================================================================
  // API Key Management
  // =========================================================================

  /**
   * Check if API key is configured and update UI accordingly
   */
  async checkApiKey() {
    // Get stored provider preference (or default to claude)
    const { provider: storedProviderId } = this.loadChatPreferences();
    const providerId = storedProviderId || 'claude';

    // Load provider to check key
    const provider = await this.chatManager.loadProvider(providerId);
    const hasKey = provider?.hasApiKey();

    if (hasKey) {
      this.hideApiKeyInput();
      this.showInputArea();
    } else {
      this.showApiKeyInput(providerId);
      this.hideInputArea();
    }
  }

  /**
   * Show API key input for a specific provider
   * @param {string} [providerId='claude'] - Provider ID (claude, openai, gemini, openrouter)
   */
  showApiKeyInput(providerId = 'claude') {
    if (this.apiKeyInput) {
      // Get provider info (default to claude if unknown)
      const info = PROVIDER_KEY_INFO[providerId] || PROVIDER_KEY_INFO.claude;

      // Update dynamic elements
      if (this.apiKeyLabel) {
        this.apiKeyLabel.textContent = `Enter your ${info.name} API key to start chatting`;
      }
      if (this.apiKeyField) {
        this.apiKeyField.placeholder = info.placeholder;
      }
      if (this.apiKeyHint) {
        this.apiKeyHint.innerHTML = info.hint;
      }

      // Store current provider for save handler
      this.apiKeyProviderId = providerId;

      this.apiKeyInput.style.display = 'block';
    }
  }

  /**
   * Hide API key input
   */
  hideApiKeyInput() {
    if (this.apiKeyInput) {
      this.apiKeyInput.style.display = 'none';
      this.apiKeyInput.classList.remove('chat-api-key-input--error');

      // Clear error message
      const errorEl = this.apiKeyInput.querySelector('.chat-api-key-input__error');
      errorEl?.remove();

      // Clear field
      if (this.apiKeyField) {
        this.apiKeyField.value = '';
      }
    }
  }

  /**
   * Show input area
   */
  showInputArea() {
    if (this.inputArea) {
      this.inputArea.style.display = 'block';
    }
  }

  /**
   * Hide input area
   */
  hideInputArea() {
    if (this.inputArea) {
      this.inputArea.style.display = 'none';
    }
  }

  // =========================================================================
  // Conversation Management
  // =========================================================================

  /**
   * Start a new conversation
   */
  startNewConversation() {
    // Clear ChatManager state
    this.chatManager.clearConversation();

    // Clear messages from UI
    this.clearMessages();

    // Show empty state
    if (this.emptyState) {
      this.emptyState.style.display = 'flex';
    }

    // Reset history button title
    this.updateHistoryButtonTitle('New chat');

    // Update profile badge and hide any mismatch banner (Phase 6B-B4)
    this.updateProfileBadge();
    this.hideMismatchBanner();

    // Focus input
    this.input?.focus();

    console.log('💬 New conversation started');
  }

  /**
   * Clear all messages from UI
   */
  clearMessages() {
    if (this.messagesContainer) {
      // Remove all messages but keep empty state
      const messages = this.messagesContainer.querySelectorAll('.chat-message, .chat-error, .chat-typing-indicator');
      messages.forEach(el => el.remove());
    }

    // Reset streaming state
    this.streamingMessageEl = null;
    this.streamingContent = '';

    // Reset tool status state (Tool Infrastructure Part C)
    this.toolStatusEl = null;

    // Reset wrap state (Phase 6B-D)
    this.resetWrapState();

    // Reset nudge state (Phase 6B D-Wrap-4)
    this.resetNudgeState();
  }

  /**
   * Render messages from ChatManager (for restoring state)
   */
  renderMessages() {
    const messages = this.chatManager.getMessages();

    // Clear existing
    this.clearMessages();

    // Render each message with index for editing (Session 11)
    // BUG FIX (Jan 8, 2026): Handle array content from tool/file messages
    messages.forEach((msg, index) => {
      const displayContent = this.extractDisplayContent(msg.content);
      this.addMessage(msg.role, displayContent, [], index);
    });

    // Show/hide empty state
    if (messages.length > 0 && this.emptyState) {
      this.emptyState.style.display = 'none';
    }
  }

  /**
   * Extract displayable text from message content
   * Handles both string content and array content (from tool/file messages)
   * BUG FIX (Jan 8, 2026)
   * @param {string|Array} content - Message content
   * @returns {string} - Text content for display
   */
  extractDisplayContent(content) {
    if (!content) return '';

    // String content - return as-is
    if (typeof content === 'string') {
      return content;
    }

    // Array content - extract text from content blocks
    if (Array.isArray(content)) {
      const textParts = [];

      content.forEach(block => {
        if (block.type === 'text' && block.text) {
          textParts.push(block.text);
        } else if (block.type === 'tool_use') {
          // Show tool usage indicator
          textParts.push(`[Using ${block.name}...]`);
        } else if (block.type === 'tool_result') {
          // Tool results are typically not shown to user
          // They're intermediate messages in the conversation
        } else if (block.type === 'image') {
          textParts.push('[Image attached]');
        } else if (block.type === 'document') {
          textParts.push('[Document attached]');
        }
      });

      return textParts.join('\n') || '[Attachment]';
    }

    // Fallback
    return String(content);
  }

  // =========================================================================
  // Message Editing (Session 11)
  // =========================================================================

  /**
   * Handle edit button click - enter edit mode for a message
   * @param {number} messageIndex - Index of the message to edit
   */
  handleEditClick(messageIndex) {
    // Don't allow editing while streaming
    if (this.chatManager.isStreaming) {
      console.log('✏️ Cannot edit while streaming');
      return;
    }

    // Don't allow editing if already editing another message
    if (this.editingMessageIndex >= 0) {
      console.log('✏️ Already editing a message');
      return;
    }

    const messages = this.chatManager.getMessages();
    const message = messages[messageIndex];

    if (!message || message.role !== 'user') {
      console.warn('✏️ Cannot edit non-user message');
      return;
    }

    console.log('✏️ Entering edit mode for message:', messageIndex);
    this.editingMessageIndex = messageIndex;
    this.editingOriginalContent = this.extractDisplayContent(message.content);

    // Find the message element
    const messageEl = this.messagesContainer?.querySelector(
      `[data-message-index="${messageIndex}"]`
    );
    if (!messageEl) {
      console.warn('✏️ Message element not found');
      return;
    }

    // Add editing class
    messageEl.classList.add('chat-message--editing');

    // Replace bubble content with textarea
    const bubbleEl = messageEl.querySelector('.chat-message__bubble');
    if (bubbleEl) {
      // Find the text element and replace it
      const textEl = bubbleEl.querySelector('.chat-message__text');
      if (textEl) {
        // Create edit container
        const editContainer = document.createElement('div');
        editContainer.className = 'chat-message__edit-container';

        // Create textarea
        const textarea = document.createElement('textarea');
        textarea.className = 'chat-message__edit-textarea';
        textarea.value = this.editingOriginalContent;
        textarea.rows = Math.max(3, this.editingOriginalContent.split('\n').length);
        textarea.addEventListener('keydown', this.handleEditKeydown);

        // Create button container
        const btnContainer = document.createElement('div');
        btnContainer.className = 'chat-message__edit-buttons';

        // Cancel button
        const cancelBtn = document.createElement('button');
        cancelBtn.className = 'chat-message__edit-cancel';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.addEventListener('click', this.handleEditCancel);

        // Submit button
        const submitBtn = document.createElement('button');
        submitBtn.className = 'chat-message__edit-submit';
        submitBtn.textContent = 'Save & Regenerate';
        submitBtn.addEventListener('click', this.handleEditSubmit);

        btnContainer.appendChild(cancelBtn);
        btnContainer.appendChild(submitBtn);
        editContainer.appendChild(textarea);
        editContainer.appendChild(btnContainer);

        // Replace text element
        textEl.replaceWith(editContainer);

        // Focus textarea
        setTimeout(() => textarea.focus(), 0);
      }
    }

    // Hide the edit button while editing
    const editBtn = messageEl.querySelector('.chat-message__edit');
    if (editBtn) {
      editBtn.style.display = 'none';
    }
  }

  /**
   * Handle keyboard events in edit textarea
   * @param {KeyboardEvent} e
   */
  handleEditKeydown(e) {
    // Escape - cancel editing
    if (e.key === 'Escape') {
      e.preventDefault();
      this.handleEditCancel();
      return;
    }

    // Cmd/Ctrl + Enter - submit edit
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      this.handleEditSubmit();
      return;
    }
  }

  /**
   * Cancel editing and restore original content
   */
  handleEditCancel() {
    if (this.editingMessageIndex < 0) {
      return;
    }

    console.log('✏️ Canceling edit');

    // Find the message element
    const messageEl = this.messagesContainer?.querySelector(
      `[data-message-index="${this.editingMessageIndex}"]`
    );

    if (messageEl) {
      // Remove editing class
      messageEl.classList.remove('chat-message--editing');

      // Replace edit container with original text
      const editContainer = messageEl.querySelector('.chat-message__edit-container');
      if (editContainer) {
        const textEl = document.createElement('span');
        textEl.className = 'chat-message__text';
        textEl.textContent = this.editingOriginalContent;
        editContainer.replaceWith(textEl);
      }

      // Show the edit button again
      const editBtn = messageEl.querySelector('.chat-message__edit');
      if (editBtn) {
        editBtn.style.display = '';
      }
    }

    // Reset edit state
    this.editingMessageIndex = -1;
    this.editingOriginalContent = '';
  }

  /**
   * Submit the edit - update message, clear subsequent, regenerate response
   */
  async handleEditSubmit() {
    if (this.editingMessageIndex < 0) {
      return;
    }

    // Get the new content from textarea
    const messageEl = this.messagesContainer?.querySelector(
      `[data-message-index="${this.editingMessageIndex}"]`
    );
    const textarea = messageEl?.querySelector('.chat-message__edit-textarea');
    const newContent = textarea?.value?.trim();

    if (!newContent) {
      console.warn('✏️ Cannot submit empty message');
      return;
    }

    console.log('✏️ Submitting edit for message:', this.editingMessageIndex);

    const editedIndex = this.editingMessageIndex;

    // Reset edit state before async operations
    this.editingMessageIndex = -1;
    this.editingOriginalContent = '';

    // Update message in ChatManager and clear subsequent messages
    const success = this.chatManager.editMessage(editedIndex, newContent);
    if (!success) {
      console.error('✏️ Failed to edit message in ChatManager');
      return;
    }

    // Re-render all messages (subsequent are now gone)
    this.renderMessages();

    // Show typing indicator
    this.showTypingIndicator();

    // Regenerate: send the edited message to get a new AI response
    const result = await this.chatManager.regenerateFromEdit({
      onChunk: (chunk) => this.handleStreamingChunk(chunk),
      onToolStatus: (status) => this.handleToolStatus(status)
    });

    // Remove typing indicator
    this.hideTypingIndicator();

    if (result.success) {
      // Finalize the streaming message with markdown
      this.finalizeStreamingMessage();

      // Update profile badge
      this.updateProfileBadge();

      // Refresh history list
      this.loadConversationHistory();

      console.log('✏️ Edit complete, response regenerated');
    } else {
      if (!result.aborted) {
        this.showError(result.error || 'Failed to regenerate response');
      }
    }
  }

  // =========================================================================
  // Profile Mismatch Handling (Phase 6B-B4)
  // =========================================================================

  /**
   * Handle profile change event
   * @param {CustomEvent} e
   */
  handleProfileChange(e) {
    console.log('💬 Profile changed, checking mismatch...');

    // Update badge
    this.updateProfileBadge();

    // Check for mismatch
    this.checkMismatch();
  }

  /**
   * Update the profile badge display
   */
  updateProfileBadge() {
    if (!this.profileBadgeText) return;

    const hasMessages = this.chatManager.messages.length > 0;

    if (hasMessages) {
      // Show chat's profile
      const chatProfileName = this.chatManager.getChatProfileName() || 'Unknown';
      this.profileBadgeText.textContent = chatProfileName;
    } else {
      // Show current profile (what new chat would be)
      const currentProfile = window.ProtocolMemoryApp?.profileManager?.getCurrentProfile();
      const name = currentProfile?.name || 'Profile';
      this.profileBadgeText.textContent = `New: ${name}`;
    }
  }

  /**
   * Check for profile mismatch and show/hide banner
   */
  checkMismatch() {
    const currentProfileId = this.chatManager.getCurrentProfileId();
    const hasMessages = this.chatManager.messages.length > 0;
    const isMismatch = this.chatManager.isProfileMismatch(currentProfileId);

    console.log('💬 Mismatch check:', { hasMessages, isMismatch, currentProfileId });

    if (hasMessages && isMismatch) {
      this.showMismatchBanner();
    } else {
      this.hideMismatchBanner();

      // If empty, silently adopt current profile
      if (!hasMessages) {
        const currentProfile = window.ProtocolMemoryApp?.profileManager?.getCurrentProfile();
        if (currentProfile) {
          this.chatManager.chatProfile = { id: currentProfile.id, name: currentProfile.name };
        }
      }
    }
  }

  /**
   * Show the mismatch banner with current context
   */
  showMismatchBanner() {
    if (!this.mismatchBanner) return;

    const currentProfile = window.ProtocolMemoryApp?.profileManager?.getCurrentProfile();
    const chatProfile = this.chatManager.chatProfile;

    if (!currentProfile || !chatProfile) return;

    // Update banner text
    if (this.mismatchBannerText) {
      this.mismatchBannerText.textContent =
        `You switched to ${currentProfile.name}. This chat stays with ${chatProfile.name}.`;
    }

    // Update CTA button text
    if (this.mismatchCta) {
      this.mismatchCta.textContent = `Start New Chat with ${currentProfile.name}`;
    }

    // Show banner
    this.mismatchBanner.classList.add('visible');
    console.log('💬 Mismatch banner shown');
  }

  /**
   * Hide the mismatch banner
   */
  hideMismatchBanner() {
    if (this.mismatchBanner) {
      this.mismatchBanner.classList.remove('visible');
    }
  }

  /**
   * Handle "Start New Chat with [Profile]" CTA click
   */
  async handleStartNewChat() {
    console.log('💬 Starting new chat with current profile...');

    // Adopt current profile (saves, clears, sets new profile)
    await this.chatManager.adoptCurrentProfile();

    // Clear UI messages
    this.clearMessages();

    // Show empty state
    if (this.emptyState) {
      this.emptyState.style.display = 'flex';
    }

    // Update badge
    this.updateProfileBadge();

    // Hide banner
    this.hideMismatchBanner();

    // Update history button
    this.updateHistoryButtonTitle('New chat');

    // Refresh history list
    this.loadConversationHistory();

    // Focus input
    this.input?.focus();

    console.log('💬 Started new chat with current profile');
  }

  // =========================================================================
  // Wrap Detection & Apply (Phase 6B-D)
  // =========================================================================

  /**
   * Parse wrap content and extract stats for badge display
   * @returns {{seedsCreate: number, seedsEdit: number, hasObservations: boolean, hasPrinciples: boolean, hasEnergy: boolean, energy: string|null}}
   */
  getWrapStats() {
    if (!this.pendingWrapContent) {
      return { seedsCreate: 0, seedsEdit: 0, hasObservations: false, hasPrinciples: false, hasEnergy: false, energy: null };
    }

    const content = this.pendingWrapContent;
    const stats = {
      seedsCreate: 0,
      seedsEdit: 0,
      hasObservations: false,
      hasPrinciples: false,
      hasEnergy: false,
      energy: null
    };

    // Count SEEDS_CREATE entries
    const seedsMatch = content.match(/SEEDS_CREATE:\s*([\s\S]*?)(?=\n[A-Z_]+:|$)/i);
    if (seedsMatch && seedsMatch[1].trim() && seedsMatch[1].trim().toLowerCase() !== 'none') {
      const lines = seedsMatch[1].split('\n').filter(l => /^[-•*]\s/.test(l.trim()) || /^\d+\.\s/.test(l.trim()));
      stats.seedsCreate = lines.length;
    }

    // Count SEEDS_EDIT entries
    const seedsEditMatch = content.match(/SEEDS_EDIT:\s*([\s\S]*?)(?=\n[A-Z_]+:|$)/i);
    if (seedsEditMatch && seedsEditMatch[1].trim() && seedsEditMatch[1].trim().toLowerCase() !== 'none') {
      const lines = seedsEditMatch[1].split('\n').filter(l => l.includes('"') && l.includes(':'));
      stats.seedsEdit = lines.length;
    }

    // Check for OBSERVATIONS
    const obsMatch = content.match(/OBSERVATIONS:\s*(.+?)(?=\n[A-Z_]+:|$)/s);
    stats.hasObservations = obsMatch && obsMatch[1].trim() && obsMatch[1].trim().toLowerCase() !== 'none';

    // Check for PRINCIPLES
    const principlesMatch = content.match(/PRINCIPLES:\s*([\s\S]*?)(?=\n[A-Z_]+:|$)/i);
    stats.hasPrinciples = principlesMatch && principlesMatch[1].trim() && principlesMatch[1].trim().toLowerCase() !== 'none';

    // Check for ENERGY_STATE
    const energyMatch = content.match(/ENERGY_STATE:\s*([lmh]|low|med(?:ium)?|high)/i);
    if (energyMatch) {
      stats.hasEnergy = true;
      const rawEnergy = energyMatch[1].toLowerCase();
      if (rawEnergy === 'l' || rawEnergy === 'low') stats.energy = 'l';
      else if (rawEnergy === 'm' || rawEnergy === 'med' || rawEnergy === 'medium') stats.energy = 'm';
      else if (rawEnergy === 'h' || rawEnergy === 'high') stats.energy = 'h';
    }

    return stats;
  }

  /**
   * Generate badge text from wrap stats
   * @returns {string} Badge text like "3 seeds • Observations • energy: m"
   */
  generateBadgeText() {
    const stats = this.getWrapStats();
    const parts = [];

    if (stats.seedsCreate > 0) {
      parts.push(`+${stats.seedsCreate} seed${stats.seedsCreate > 1 ? 's' : ''}`);
    }
    if (stats.seedsEdit > 0) {
      parts.push(`~${stats.seedsEdit} edited`);
    }
    if (stats.hasObservations) {
      parts.push('Observations');
    }
    if (stats.hasPrinciples) {
      parts.push('Principles');
    }
    if (stats.hasEnergy) {
      parts.push(`energy: ${stats.energy}`);
    }

    return parts.length > 0 ? parts.join(' • ') : 'Session data';
  }

  /**
   * Show wrap action UI below the message
   * @param {HTMLElement} messageEl - The message element containing the wrap
   */
  showWrapActionUI(messageEl) {
    if (!messageEl) return;

    // Create the action UI
    const actionEl = document.createElement('div');
    actionEl.className = 'chat-wrap-action';
    actionEl.id = 'chat-wrap-action';

    // Get stats for badge
    const badgeText = this.generateBadgeText();
    const iterationText = this.wrapCount > 1 ? `Latest of ${this.wrapCount} wraps` : '';

    actionEl.innerHTML = `
      <div class="chat-wrap-action__indicator">
        <span class="chat-wrap-action__icon">💾</span>
        <span class="chat-wrap-action__text">Session wrap detected</span>
        <span class="chat-wrap-action__badge">${this.escapeHtml(badgeText)}</span>
      </div>
      <div class="chat-wrap-action__buttons">
        <button class="chat-wrap-action__preview" id="wrap-preview-btn">Preview</button>
        <button class="chat-wrap-action__apply" id="wrap-apply-btn">Apply to Profile</button>
      </div>
      ${iterationText ? `<span class="chat-wrap-action__iteration">${iterationText}</span>` : ''}
    `;

    // Append to message element (after the bubble)
    messageEl.appendChild(actionEl);
    this.wrapActionEl = actionEl;

    // Add event listeners
    const applyBtn = actionEl.querySelector('#wrap-apply-btn');
    const previewBtn = actionEl.querySelector('#wrap-preview-btn');

    if (applyBtn) {
      applyBtn.addEventListener('click', this.handleApplyWrap);
    }
    if (previewBtn) {
      previewBtn.addEventListener('click', this.handlePreviewWrap);
    }

    console.log('💾 Wrap action UI shown:', badgeText);
  }

  /**
   * Hide and remove wrap action UI
   */
  hideWrapActionUI() {
    if (this.wrapActionEl) {
      // Remove event listeners
      const applyBtn = this.wrapActionEl.querySelector('#wrap-apply-btn');
      const previewBtn = this.wrapActionEl.querySelector('#wrap-preview-btn');
      if (applyBtn) applyBtn.removeEventListener('click', this.handleApplyWrap);
      if (previewBtn) previewBtn.removeEventListener('click', this.handlePreviewWrap);

      // Remove from DOM
      this.wrapActionEl.remove();
      this.wrapActionEl = null;
    }
  }

  /**
   * Apply the pending wrap to the profile
   * Reuses existing parser infrastructure from Generate mode
   */
  async handleApplyWrap() {
    if (!this.pendingWrapContent) {
      console.warn('💾 No pending wrap content to apply');
      return;
    }

    const app = window.ProtocolMemoryApp;
    if (!app) {
      console.error('💾 ProtocolMemoryApp not available');
      return;
    }

    // Get apply button to show loading state
    const applyBtn = this.wrapActionEl?.querySelector('#wrap-apply-btn');
    if (applyBtn) {
      applyBtn.disabled = true;
      applyBtn.textContent = 'Applying...';
    }

    try {
      console.log('💾 Applying wrap from Chat mode...');

      // 1. Snapshot before parse (for rollback capability)
      app.snapshotBeforeParse('parse');

      // 2. Refresh from cloud first (avoid conflicts)
      await app.storage.load();

      // 3. Parse and apply using existing infrastructure
      const result = await app.parser.parseAndApply(this.pendingWrapContent, app.storage);

      // 4. Handle empty result
      if (result.updates?.empty) {
        app.showToast('ℹ️ No valid wrap content found', 4000);
        console.log('💾 Empty wrap result:', result.updates?.reason);

        // Reset button state
        if (applyBtn) {
          applyBtn.disabled = false;
          applyBtn.textContent = 'Apply to Profile';
        }
        return;
      }

      // 5. Handle sync conflict
      if (result.conflict) {
        app.showToast('⚠️ Sync conflict - data refreshed from cloud. Try again.', 5000);

        // Reset button state
        if (applyBtn) {
          applyBtn.disabled = false;
          applyBtn.textContent = 'Apply to Profile';
        }
        return;
      }

      // 5.5 Handle CONTEXT_CREATE (same as manual parse flow)
      // BUG FIX (Dec 25, 2025): Chat wrap apply was missing context creation
      let contextsCreated = 0;
      let contextsFailed = 0;
      if (result.updates?.contextsToCreate?.length > 0) {
        for (const contextData of result.updates.contextsToCreate) {
          const contextResult = await app.handleContextCreate(contextData);
          if (contextResult.success) {
            contextsCreated++;
            // Notify chat of new context so AI knows it exists
            this.chatManager.injectDeltaMessage('context_created', { name: contextResult.name });
          } else if (contextResult.warning) {
            console.warn('⚠️ Context creation skipped:', contextResult.warning);
            contextsFailed++;
          }
        }
        console.log(`📋 Chat: Contexts created: ${contextsCreated}, failed: ${contextsFailed}`);
      }

      // 6. Success! Generate toast message from stats
      const stats = result.updates?.stats || {};
      const lint = result.updates?.lint || { valid: true, issues: [], warnings: [] };
      const parts = [];

      if (stats.seedsCreated > 0) parts.push(`+${stats.seedsCreated} seeds`);
      if (stats.seedsEdited > 0) parts.push(`~${stats.seedsEdited} edited`);
      if (contextsCreated > 0) parts.push(`+${contextsCreated} context${contextsCreated !== 1 ? 's' : ''}`);
      if (contextsFailed > 0) parts.push(`${contextsFailed} context${contextsFailed !== 1 ? 's' : ''} failed`);
      if (result.updates?.relationship?.ai_observations) parts.push('Observations');
      if (result.updates?.relationship?.learned_principles) parts.push('Principles');
      if (result.updates?.relationship?.recent_work) parts.push('Recent work');
      if (result.updates?.base?.current_state?.energy) parts.push(`Energy: ${result.updates.base.current_state.energy}`);
      if (stats.currentStateFields?.length > 0) {
        parts.push(...stats.currentStateFields.map(f => f.charAt(0).toUpperCase() + f.slice(1)));
      }

      // Handle lint issues (warnings)
      if (!lint.valid && lint.issues?.length > 0) {
        const issueList = lint.issues.map(i => `• ${i}`).join('\n');
        app.showToast(
          `⚠️ Session recorded with issues:\n\n${issueList}\n\n💡 Ask your AI to regenerate [!wrap] with these corrections`,
          0,
          'warning'
        );
      } else {
        // Success message
        let message = `✅ Session recorded! ${parts.join(' • ') || 'Profile updated'}`;

        // Add regression warnings if any
        const warnings = lint.warnings || [];
        if (warnings.length > 0) {
          message += '\n\n⚠️ ' + warnings.join('\n⚠️ ');
        }

        app.showToast(message, warnings.length > 0 ? 6000 : 4000);
      }

      // 7. Cleanup wrap state
      this.hideWrapActionUI();
      this.clearPendingWrap();
      this.wrapDetectedMessageEl = null;
      this.pendingWrapContent = null;

      // 8. Regenerate the system prompt with new data
      this.chatManager.clearContextCache();
      app.generatePrompt();

      // 9. Refresh UI elements that need explicit updates after parsing
      // (Parser sets values in storage but UI components need explicit refresh)
      // BUG FIX (Dec 25, 2025): Energy timestamp wasn't updating after wrap apply
      app.updateEnergyTimestamp();

      // Refresh seeds UI (parser updates storage but seedsUI needs explicit refresh)
      if (app.seedsManager) {
        app.seedsManager.clearCache();
      }
      if (app.seedsUI) {
        app.seedsUI.loadSeeds();
      }

      console.log('💾 Wrap applied successfully from Chat mode');

    } catch (error) {
      console.error('💾 Error applying wrap:', error);
      app.showToast(`❌ Apply failed: ${error.message}`, 5000);

      // Reset button state
      if (applyBtn) {
        applyBtn.disabled = false;
        applyBtn.textContent = 'Apply to Profile';
      }
    }
  }

  /**
   * Preview the pending wrap (Phase 6B D-Wrap-2)
   * Shows a modal with formatted sections before applying
   */
  handlePreviewWrap() {
    if (!this.pendingWrapContent) {
      console.warn('💾 No pending wrap content to preview');
      return;
    }

    const app = window.ProtocolMemoryApp;
    if (!app || !app.parser) {
      console.error('💾 ProtocolMemoryApp or parser not available');
      return;
    }

    try {
      // Parse without applying (dry run)
      const result = app.parser.parse(this.pendingWrapContent, app.storage.data);
      console.log('💾 Wrap preview parse result:', result);

      // Render the preview content
      this.renderPreviewContent(result);

      // Update iteration badge
      if (this.wrapPreviewIteration) {
        this.wrapPreviewIteration.textContent = this.wrapCount > 1
          ? `Latest of ${this.wrapCount} wraps`
          : '';
      }

      // Open the modal
      this.openPreviewModal();

    } catch (error) {
      console.error('💾 Error parsing wrap for preview:', error);
      app.showToast(`❌ Preview failed: ${error.message}`, 5000);
    }
  }

  /**
   * Render the preview content in the modal body
   * @param {Object} result - Parser result with updates, stats, lint
   */
  renderPreviewContent(result) {
    if (!this.wrapPreviewBody) return;

    const sections = [];
    const updates = result || {};
    const stats = updates.stats || {};
    const lint = updates.lint || { valid: true, issues: [], warnings: [] };

    // Extract data from updates
    const base = updates.base || {};
    const relationship = updates.relationship || {};
    const currentState = base.current_state || {};
    const seeds = base.workspace?.conversation_seeds || [];
    const contextsToCreate = updates.contextsToCreate || [];

    // Seeds section - D-Wrap-2 Fix: Show ONLY delta (created/edited seeds)
    const deltaSeeds = seeds.filter(s => s._isNew || s._isEdited);
    if (deltaSeeds.length > 0 || stats.seedsCreated > 0 || stats.seedsEdited > 0) {
      const seedItems = deltaSeeds.map(seed => {
        const isEdit = seed._isEdited;
        const icon = isEdit ? '✏️' : '+';
        const iconClass = isEdit ? 'chat-wrap-preview__seed-icon--edit' : 'chat-wrap-preview__seed-icon--create';
        const meta = [];
        if (seed.type) meta.push(seed.type);
        if (seed.status && seed.status !== 'active') meta.push(seed.status);
        if (seed.priority && seed.priority !== 'medium') meta.push(seed.priority);
        if (seed.notes) meta.push('has notes');

        return `
          <li class="chat-wrap-preview__seed-item">
            <span class="chat-wrap-preview__seed-icon ${iconClass}">${icon}</span>
            <span class="chat-wrap-preview__seed-text">${this.escapeHtml(seed.text || '')}</span>
            ${meta.length > 0 ? `<span class="chat-wrap-preview__seed-meta">(${meta.join(', ')})</span>` : ''}
          </li>
        `;
      }).join('');

      const seedCount = deltaSeeds.length || (stats.seedsCreated || 0) + (stats.seedsEdited || 0);
      sections.push(`
        <div class="chat-wrap-preview__section">
          <h4 class="chat-wrap-preview__section-title">Seeds (${seedCount} changed)</h4>
          <ul class="chat-wrap-preview__seeds">
            ${seedItems || '<li class="chat-wrap-preview__seed-item chat-wrap-preview__seed-item--empty">No seed changes in this wrap</li>'}
          </ul>
        </div>
      `);
    }

    // Observations section - D-Wrap-2-Hotfix: Content on same line as div to avoid template whitespace
    if (relationship.ai_observations) {
      const fullText = relationship.ai_observations;
      const isLong = fullText.length > 300;
      const sectionId = `obs-${Date.now()}`;
      sections.push(`
        <div class="chat-wrap-preview__section">
          <h4 class="chat-wrap-preview__section-title">Observations</h4>
          <div class="chat-wrap-preview__section-content ${isLong ? 'chat-wrap-preview__section-content--collapsed' : ''}" id="${sectionId}">${this.escapeHtml(fullText)}</div>
          ${isLong ? `<button class="chat-wrap-preview__expand-btn" onclick="this.previousElementSibling.classList.toggle('chat-wrap-preview__section-content--collapsed'); this.textContent = this.textContent === 'Show more ↓' ? 'Show less ↑' : 'Show more ↓';">Show more ↓</button>` : ''}
        </div>
      `);
    }

    // Principles section - D-Wrap-2-Hotfix: Content on same line as div to avoid template whitespace
    if (relationship.learned_principles) {
      const fullText = relationship.learned_principles;
      const isLong = fullText.length > 300;
      const sectionId = `prin-${Date.now()}`;
      sections.push(`
        <div class="chat-wrap-preview__section">
          <h4 class="chat-wrap-preview__section-title">Principles</h4>
          <div class="chat-wrap-preview__section-content ${isLong ? 'chat-wrap-preview__section-content--collapsed' : ''}" id="${sectionId}">${this.escapeHtml(fullText)}</div>
          ${isLong ? `<button class="chat-wrap-preview__expand-btn" onclick="this.previousElementSibling.classList.toggle('chat-wrap-preview__section-content--collapsed'); this.textContent = this.textContent === 'Show more ↓' ? 'Show less ↑' : 'Show more ↓';">Show more ↓</button>` : ''}
        </div>
      `);
    }

    // Recent Work section - D-Wrap-2-Hotfix: Content on same line as div to avoid template whitespace
    if (relationship.recent_work) {
      const fullText = relationship.recent_work;
      const isLong = fullText.length > 300;
      const sectionId = `work-${Date.now()}`;
      sections.push(`
        <div class="chat-wrap-preview__section">
          <h4 class="chat-wrap-preview__section-title">Recent Work</h4>
          <div class="chat-wrap-preview__section-content ${isLong ? 'chat-wrap-preview__section-content--collapsed' : ''}" id="${sectionId}">${this.escapeHtml(fullText)}</div>
          ${isLong ? `<button class="chat-wrap-preview__expand-btn" onclick="this.previousElementSibling.classList.toggle('chat-wrap-preview__section-content--collapsed'); this.textContent = this.textContent === 'Show more ↓' ? 'Show less ↑' : 'Show more ↓';">Show more ↓</button>` : ''}
        </div>
      `);
    }

    // Energy section
    if (currentState.energy) {
      const energyLabels = { l: 'Low', m: 'Medium', h: 'High' };
      sections.push(`
        <div class="chat-wrap-preview__section">
          <h4 class="chat-wrap-preview__section-title">Energy State</h4>
          <div class="chat-wrap-preview__energy">
            <span class="chat-wrap-preview__energy-label">Energy:</span>
            <span class="chat-wrap-preview__energy-value">${energyLabels[currentState.energy] || currentState.energy}</span>
          </div>
        </div>
      `);
    }

    // Current State fields (location, availability, focus)
    const stateFields = [];
    if (currentState.location) stateFields.push(`Location: ${currentState.location}`);
    if (currentState.availability) stateFields.push(`Availability: ${currentState.availability}`);
    if (currentState.focus) stateFields.push(`Focus: ${currentState.focus}`);

    if (stateFields.length > 0) {
      sections.push(`
        <div class="chat-wrap-preview__section">
          <h4 class="chat-wrap-preview__section-title">State Updates</h4>
          <div class="chat-wrap-preview__section-content">
            ${stateFields.map(f => this.escapeHtml(f)).join('<br>')}
          </div>
        </div>
      `);
    }

    // Contexts to create
    if (contextsToCreate.length > 0) {
      const contextItems = contextsToCreate.map(ctx => `
        <li class="chat-wrap-preview__seed-item">
          <span class="chat-wrap-preview__seed-icon chat-wrap-preview__seed-icon--create">+</span>
          <span class="chat-wrap-preview__seed-text">${this.escapeHtml(ctx.name || 'Unnamed context')}</span>
          ${ctx.command ? `<span class="chat-wrap-preview__seed-meta">(/${ctx.command})</span>` : ''}
        </li>
      `).join('');

      sections.push(`
        <div class="chat-wrap-preview__section">
          <h4 class="chat-wrap-preview__section-title">Contexts (${contextsToCreate.length})</h4>
          <ul class="chat-wrap-preview__seeds">
            ${contextItems}
          </ul>
        </div>
      `);
    }

    // Warnings section
    if (!lint.valid || lint.issues?.length > 0 || lint.warnings?.length > 0) {
      const allWarnings = [...(lint.issues || []), ...(lint.warnings || [])];
      const warningItems = allWarnings.map(w => `
        <div class="chat-wrap-preview__warning-item">
          <span class="chat-wrap-preview__warning-icon">⚠️</span>
          <span>${this.escapeHtml(w)}</span>
        </div>
      `).join('');

      sections.push(`
        <div class="chat-wrap-preview__section">
          <h4 class="chat-wrap-preview__section-title">Warnings</h4>
          <div class="chat-wrap-preview__section-content chat-wrap-preview__warnings">
            ${warningItems}
          </div>
        </div>
      `);
    }

    // Empty state
    if (sections.length === 0) {
      this.wrapPreviewBody.innerHTML = `
        <div class="chat-wrap-preview__empty">
          <div class="chat-wrap-preview__empty-icon">📋</div>
          <p>No extractable content found in this wrap.</p>
          <p>Try asking your AI to regenerate the [!wrap] block.</p>
        </div>
      `;
    } else {
      this.wrapPreviewBody.innerHTML = sections.join('');
    }
  }

  /**
   * Open the preview modal
   */
  openPreviewModal() {
    if (this.wrapPreviewModal) {
      this.wrapPreviewModal.classList.add('open');
      this.wrapPreviewModal.setAttribute('aria-hidden', 'false');
      console.log('💾 Preview modal opened');
    }
  }

  /**
   * Close the preview modal
   */
  closePreviewModal() {
    if (this.wrapPreviewModal) {
      this.wrapPreviewModal.classList.remove('open');
      this.wrapPreviewModal.setAttribute('aria-hidden', 'true');
      console.log('💾 Preview modal closed');
    }
  }

  /**
   * Save pending wrap to localStorage AND Supabase for session protection
   * Phase 6B D-Wrap-3: Dual storage for same-device + cross-device recovery
   */
  savePendingWrap() {
    if (!this.pendingWrapContent) return;

    const conversationId = this.chatManager.getConversationId();
    const pendingData = {
      conversationId,
      profileId: this.chatManager.getChatProfileId(),
      wrapContent: this.pendingWrapContent,
      detectedAt: Date.now()
    };

    // 1. localStorage (instant, offline-capable)
    try {
      localStorage.setItem('pm-pending-wrap', JSON.stringify(pendingData));
      console.log('💾 Pending wrap saved to localStorage');
    } catch (e) {
      console.warn('💾 Failed to save pending wrap to localStorage:', e);
    }

    // 2. Supabase (async, cross-device) + refresh history for badge
    // BUG FIX (Dec 29, 2025): Refresh history after Supabase write to show badge
    // Can't update local list optimistically because new conversations aren't in list yet
    this.chatManager.setPendingWrap().then(() => {
      // Small delay to ensure Supabase write is visible
      setTimeout(() => {
        this.loadConversationHistory();
        console.log('💾 Refreshed history for badge display');
      }, 300);
    }).catch(e => {
      console.warn('💾 Failed to set pending wrap in Supabase:', e);
    });
  }

  /**
   * Clear pending wrap from localStorage AND Supabase
   * Phase 6B D-Wrap-3: Clear both storage locations
   */
  clearPendingWrap() {
    // 1. localStorage (instant)
    try {
      localStorage.removeItem('pm-pending-wrap');
      console.log('💾 Pending wrap cleared from localStorage');
    } catch (e) {
      console.warn('💾 Failed to clear pending wrap from localStorage:', e);
    }

    // 2. Supabase (async, cross-device) + refresh history to remove badge
    this.chatManager.clearPendingWrap().then(() => {
      setTimeout(() => {
        this.loadConversationHistory();
        console.log('💾 Refreshed history after clearing badge');
      }, 300);
    }).catch(e => {
      console.warn('💾 Failed to clear pending wrap in Supabase:', e);
    });
  }

  /**
   * Clear wrap state (for new conversation or conversation switch)
   */
  resetWrapState() {
    this.hideWrapActionUI();
    this.wrapDetectedMessageEl = null;
    this.wrapCount = 0;
    this.pendingWrapContent = null;
    // Don't clear localStorage here - that's handled separately
  }

  /**
   * Restore wrap action UI for a loaded conversation with pending wrap
   * Phase 6B D-Wrap-3: Re-detect wrap from messages and show action UI
   *
   * Flow:
   * 1. Scan assistant messages from end (most recent first)
   * 2. Find last message containing [!wrap]...[/wrap]
   * 3. Extract wrap content
   * 4. Find the rendered message element
   * 5. Show action UI below it
   */
  restorePendingWrapUI() {
    const messages = this.chatManager.getMessages();
    if (!messages || messages.length === 0) {
      console.log('💾 No messages to scan for wrap restoration');
      return;
    }

    // Scan from end to find last assistant message with wrap
    let wrapContent = null;
    let wrapMessageIndex = -1;

    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      if (msg.role === 'assistant') {
        // BUG FIX (Jan 8, 2026): Handle array content from tool messages
        const textContent = this.extractDisplayContent(msg.content);
        const wrapMatches = [...textContent.matchAll(/\[!wrap\]([\s\S]*?)\[\/wrap\]/gi)];
        if (wrapMatches.length > 0) {
          // Use last wrap in this message (handles AI refinement)
          wrapContent = wrapMatches[wrapMatches.length - 1][0];
          wrapMessageIndex = i;
          break;
        }
      }
    }

    if (!wrapContent) {
      console.warn('💾 Conversation marked as pending wrap but no wrap found in messages');
      // Clear the stale flag
      this.chatManager.clearPendingWrap().catch(() => {});
      return;
    }

    // Find the corresponding message element in the DOM
    const messageElements = this.messagesContainer?.querySelectorAll('.chat-message--assistant');
    if (!messageElements || messageElements.length === 0) {
      console.warn('💾 No assistant message elements found in DOM');
      return;
    }

    // Count assistant messages to find the right element
    let assistantIndex = 0;
    for (let i = 0; i <= wrapMessageIndex; i++) {
      if (messages[i].role === 'assistant') {
        assistantIndex++;
      }
    }

    // Get the element (1-indexed to 0-indexed)
    const targetElement = messageElements[assistantIndex - 1];
    if (!targetElement) {
      console.warn('💾 Could not find message element for wrap at index', assistantIndex - 1);
      return;
    }

    // Set up wrap state
    this.pendingWrapContent = wrapContent;
    this.wrapDetectedMessageEl = targetElement;
    this.wrapCount = 1;

    // Show the action UI
    this.showWrapActionUI(targetElement);

    console.log('💾 Restored pending wrap UI for conversation');
  }

  // =========================================================================
  // Length-Based Nudge (Phase 6B D-Wrap-4)
  // =========================================================================

  /**
   * Check if conversation is long enough to warrant a wrap nudge
   * Triggers nudge if: 20+ messages + no wrap detected + not already shown
   *
   * Design rationale: Instead of trying to detect "goodbye" patterns (impossible
   * to cover all natural language variations), we use an objective metric.
   * The AI handles session-end detection via prompt instructions; PM handles
   * length-based safety nudges with actionable UI.
   */
  checkConversationLength() {
    const messageCount = this.chatManager.getMessages().length;
    const isLongConversation = messageCount >= 30;  // ~15 exchanges
    const noWrapDetected = !this.wrapDetectedMessageEl && this.wrapCount === 0;
    const notYetShown = !this.lengthNudgeShown;

    console.log('💬 Length check:', {
      messageCount,
      isLongConversation,
      noWrapDetected,
      notYetShown
    });

    if (isLongConversation && noWrapDetected && notYetShown) {
      this.showLengthNudge();
    }
  }

  /**
   * Show the length-based nudge UI
   * Appears after the last message when conversation is long
   */
  showLengthNudge() {
    // Don't show if already showing
    if (this.nudgeEl) {
      console.log('💬 Nudge already visible');
      return;
    }

    // Create the nudge UI
    const nudgeEl = document.createElement('div');
    nudgeEl.className = 'chat-wrap-nudge';
    nudgeEl.id = 'chat-wrap-nudge';

    nudgeEl.innerHTML = `
      <div class="chat-wrap-nudge__header">
        <span class="chat-wrap-nudge__icon">💾</span>
        <span class="chat-wrap-nudge__text">Long conversation — wrap to save?</span>
      </div>
      <div class="chat-wrap-nudge__buttons">
        <button class="chat-wrap-nudge__wrap" id="nudge-wrap-btn">Wrap Up</button>
        <button class="chat-wrap-nudge__close" id="nudge-close-btn">Not Yet</button>
      </div>
    `;

    // Append to messages container
    this.messagesContainer?.appendChild(nudgeEl);
    this.nudgeEl = nudgeEl;

    // Add event listeners
    const wrapBtn = nudgeEl.querySelector('#nudge-wrap-btn');
    const closeBtn = nudgeEl.querySelector('#nudge-close-btn');

    if (wrapBtn) {
      wrapBtn.addEventListener('click', this.handleWrapUpClick);
    }
    if (closeBtn) {
      closeBtn.addEventListener('click', this.handleJustCloseClick);
    }

    // Scroll to show nudge
    this.scrollToBottom();

    console.log('💬 Length nudge shown');
  }

  /**
   * Hide the length nudge UI
   */
  hideLengthNudge() {
    if (this.nudgeEl) {
      // Remove event listeners
      const wrapBtn = this.nudgeEl.querySelector('#nudge-wrap-btn');
      const closeBtn = this.nudgeEl.querySelector('#nudge-close-btn');
      if (wrapBtn) wrapBtn.removeEventListener('click', this.handleWrapUpClick);
      if (closeBtn) closeBtn.removeEventListener('click', this.handleJustCloseClick);

      // Remove from DOM
      this.nudgeEl.remove();
      this.nudgeEl = null;

      console.log('💬 Length nudge hidden');
    }
  }

  /**
   * Handle "Wrap Up" button click
   * Sends wrap instruction to AI
   */
  handleWrapUpClick() {
    this.hideLengthNudge();
    this.lengthNudgeShown = true;  // Don't show again after wrapping
    this.sendMessage('[!wrap]');   // D-Wrap-5: Expansion handled by sendMessage
    console.log('💬 Wrap Up clicked - sending wrap request');
  }

  /**
   * Handle "Not Yet" button click
   * Dismisses nudge, marks as shown so it won't reappear
   */
  handleJustCloseClick() {
    this.hideLengthNudge();
    this.lengthNudgeShown = true;  // Don't show again this session
    console.log('💬 Not Yet clicked - nudge dismissed, won\'t reappear');
  }

  /**
   * Reset nudge state (for new conversation or conversation switch)
   */
  resetNudgeState() {
    this.hideLengthNudge();
    this.lengthNudgeShown = false;  // Reset for new conversation
  }

  // =========================================================================
  // Conversation History (Phase 6B-B3)
  // =========================================================================

  /**
   * Load conversation history from database (resets pagination)
   */
  async loadConversationHistory() {
    // Early return if no profile yet (prevents race condition on init)
    if (!this.chatManager.getCurrentProfileId()) {
      return;
    }

    // Reset pagination state
    this.conversationsOffset = 0;
    this.hasMoreConversations = false;

    const result = await this.chatManager.listConversations(this.conversationsLimit, 0);

    if (result.success) {
      this.conversationsList = result.conversations || [];
      // If we got exactly the limit, there might be more
      this.hasMoreConversations = this.conversationsList.length === this.conversationsLimit;
      this.conversationsOffset = this.conversationsList.length;
      this.renderHistoryDropdown();
      console.log('💬 Loaded', this.conversationsList.length, 'conversations, hasMore:', this.hasMoreConversations);
    } else {
      console.warn('💬 Failed to load conversation history:', result.error);
    }
  }

  /**
   * Load more conversations (pagination)
   */
  async loadMoreConversations() {
    if (!this.hasMoreConversations) return;

    const result = await this.chatManager.listConversations(
      this.conversationsLimit,
      this.conversationsOffset
    );

    if (result.success) {
      const newConversations = result.conversations || [];
      this.conversationsList = [...this.conversationsList, ...newConversations];
      this.hasMoreConversations = newConversations.length === this.conversationsLimit;
      this.conversationsOffset += newConversations.length;
      this.renderHistoryModal(); // Re-render with new items
      console.log('💬 Loaded more:', newConversations.length, 'total:', this.conversationsList.length);
    } else {
      console.warn('💬 Failed to load more conversations:', result.error);
    }
  }

  /**
   * Render the history dropdown menu
   */
  renderHistoryDropdown() {
    if (!this.historyMenu) return;

    const currentConvId = this.chatManager.getConversationId();
    const conversations = this.conversationsList.slice(0, 5); // Show last 5 in dropdown

    let html = '';

    // "New conversation" option at top
    html += `
      <button class="chat-history-item chat-history-item--new" data-action="new">
        <span class="chat-history-item__title">+ New conversation</span>
      </button>
    `;

    // "Copy conversation" option (moved from header button for mobile)
    html += `
      <button class="chat-history-item chat-history-item--copy" data-action="copy">
        <span class="chat-history-item__title">📋 Copy conversation</span>
      </button>
    `;

    if (conversations.length === 0) {
      html += '<div class="chat-history-empty">No conversations yet</div>';
    } else {
      // Recent conversations
      conversations.forEach(conv => {
        const isActive = conv.id === currentConvId;
        const dateStr = this.formatRelativeDate(conv.updated_at);
        html += `
          <button class="chat-history-item ${isActive ? 'chat-history-item--active' : ''}"
                  data-action="load"
                  data-id="${conv.id}">
            <span class="chat-history-item__title">${this.escapeHtml(conv.title || 'Untitled')}</span>
            <span class="chat-history-item__date">${dateStr}</span>
          </button>
        `;
      });

      // "View all" option - always show when there are conversations (enables delete access)
      if (this.conversationsList.length > 0) {
        html += `
          <button class="chat-history-item chat-history-item--viewall" data-action="viewall">
            View all${this.conversationsList.length > 5 ? ` (${this.conversationsList.length})` : ''}
          </button>
        `;
      }
    }

    this.historyMenu.innerHTML = html;

    // Add click handlers to menu items
    this.historyMenu.querySelectorAll('.chat-history-item').forEach(item => {
      item.addEventListener('click', this.handleHistoryItemClick);
    });
  }

  /**
   * Handle history dropdown button click
   * @param {Event} e
   */
  handleHistoryBtnClick(e) {
    console.log('💬 History button clicked');
    e.stopPropagation();
    this.toggleHistoryDropdown();
  }

  /**
   * Handle document click (close dropdown)
   * @param {Event} e
   */
  handleDocumentClick(e) {
    if (this.historyDropdownOpen && !this.historyDropdown?.contains(e.target)) {
      this.closeHistoryDropdown();
    }
  }

  /**
   * Toggle history dropdown open/closed
   */
  toggleHistoryDropdown() {
    if (this.historyDropdownOpen) {
      this.closeHistoryDropdown();
    } else {
      this.openHistoryDropdown();
    }
  }

  /**
   * Open history dropdown
   */
  openHistoryDropdown() {
    console.log('💬 Opening history dropdown', this.historyDropdown);
    this.historyDropdown?.classList.add('open');
    this.historyDropdownOpen = true;
    // Refresh the list when opening
    this.loadConversationHistory();
  }

  /**
   * Close history dropdown
   */
  closeHistoryDropdown() {
    this.historyDropdown?.classList.remove('open');
    this.historyDropdownOpen = false;
  }

  /**
   * Handle history item click
   * @param {Event} e
   */
  async handleHistoryItemClick(e) {
    const item = e.currentTarget;
    const action = item.dataset.action;
    const id = item.dataset.id;

    this.closeHistoryDropdown();

    switch (action) {
      case 'new':
        this.startNewConversation();
        this.updateHistoryButtonTitle('New chat');
        break;

      case 'copy':
        this.copyConversation();
        break;

      case 'load':
        await this.loadConversation(id);
        break;

      case 'viewall':
        this.openHistoryModal();
        break;
    }
  }

  /**
   * Load a conversation and display it
   * @param {string} conversationId
   */
  async loadConversation(conversationId) {
    const result = await this.chatManager.loadConversation(conversationId);

    if (result.success) {
      // Render messages
      this.renderMessages();
      // Update button title
      this.updateHistoryButtonTitle(result.conversation.title || 'Untitled');
      // Update model selector if conversation has a model
      // Phase 6B-C5: Updated for button-based model selector
      if (result.conversation.model && this.modelSelector) {
        const modelId = result.conversation.model;
        const providerId = this.chatManager.currentProvider?.getId() || 'claude';

        // Get display name from provider's model list
        const models = await this.chatManager.getModelsForProvider(providerId);
        const modelInfo = models.find(m => m.id === modelId);
        const displayName = modelInfo?.name || modelId;

        // Update button display and data attribute
        this.updateModelSelectorDisplay(modelId, displayName);
        this.modelSelector.dataset.model = modelId;

        // Ensure ChatManager model is in sync with UI
        if (this.chatManager.currentModel !== modelId) {
          console.log('💬 Syncing ChatManager model:', this.chatManager.currentModel, '→', modelId);
          this.chatManager.currentModel = modelId;
        }

        // Dispatch model-changed event for model-settings
        window.dispatchEvent(new CustomEvent('model-changed', {
          detail: { modelId, displayName }
        }));

        console.log('💬 Model restored:', displayName);
      }

      // Update profile badge and check for mismatch (Phase 6B-B4)
      this.updateProfileBadge();
      this.checkMismatch();

      // Phase 6B D-Wrap-3: Restore wrap UI if conversation has pending wrap
      if (result.conversation.hasPendingWrap) {
        this.restorePendingWrapUI();
      }

      // Scroll to bottom so user sees latest messages
      // Delay to ensure DOM is fully rendered after mode switch
      setTimeout(() => this.scrollToBottom(), 150);

      console.log('💬 Loaded conversation:', result.conversation.title,
        'profile:', result.conversation.profileName,
        'hasPendingWrap:', result.conversation.hasPendingWrap);
    } else {
      console.error('💬 Failed to load conversation:', result.error);
      this.showError('Failed to load conversation');
    }
  }

  /**
   * Update the history button title
   * Currently we keep "History" static - could show conversation title in future
   * @param {string} title
   */
  updateHistoryButtonTitle(title) {
    // Keep label as "History" for clearer UX
    // Conversation title shown in dropdown instead
    // if (this.historyBtnTitle) {
    //   this.historyBtnTitle.textContent = title;
    // }
  }

  /**
   * Open history modal with full list
   */
  openHistoryModal() {
    this.renderHistoryModal();
    this.historyModal?.classList.add('open');
    document.body.style.overflow = 'hidden'; // Prevent background scroll
  }

  /**
   * Close history modal
   */
  closeHistoryModal() {
    this.historyModal?.classList.remove('open');
    document.body.style.overflow = ''; // Restore scroll
  }

  /**
   * Handle history modal close button
   */
  handleHistoryModalClose() {
    this.closeHistoryModal();
  }

  /**
   * Render the full history modal with date-grouped sections
   */
  renderHistoryModal() {
    if (!this.historyModalList) return;

    const currentConvId = this.chatManager.getConversationId();
    const conversations = this.conversationsList;

    let html = '';

    if (conversations.length === 0) {
      html = `
        <div class="chat-history-modal__empty">
          <div class="chat-history-modal__empty-icon">💬</div>
          <p class="chat-history-modal__empty-text">No conversations yet.<br>Start chatting to see your history here.</p>
        </div>
      `;
    } else {
      // Group conversations by date bucket
      const groups = this.groupConversationsByDate(conversations);

      // Bucket display labels and render order
      const bucketConfig = [
        { key: 'today', label: 'Today' },
        { key: 'yesterday', label: 'Yesterday' },
        { key: 'previous7Days', label: 'Previous 7 Days' },
        { key: 'previous30Days', label: 'Previous 30 Days' },
        { key: 'older', label: 'Older' }
      ];

      // Render each non-empty group
      bucketConfig.forEach(({ key, label }) => {
        const items = groups[key];
        if (items.length === 0) return; // Skip empty groups

        // Group header
        html += `<div class="chat-history-modal__group-header">${label}</div>`;

        // Group items
        items.forEach(conv => {
          const isActive = conv.id === currentConvId;
          const dateStr = this.formatDate(conv.updated_at);
          html += `
            <div class="chat-history-modal__item ${isActive ? 'chat-history-modal__item--active' : ''}"
                 data-id="${conv.id}">
              <span class="chat-history-modal__item-title">${this.escapeHtml(conv.title || 'Untitled')}</span>
              <div class="chat-history-modal__item-meta">
                <span class="chat-history-modal__item-date">${dateStr}</span>
                <button class="chat-history-modal__item-delete" data-id="${conv.id}" title="Delete">🗑️</button>
              </div>
            </div>
          `;
        });
      });

      // Add "Load More" button if there are more conversations
      if (this.hasMoreConversations) {
        html += `
          <button class="chat-history-modal__load-more">
            Load more conversations
          </button>
        `;
      }
    }

    this.historyModalList.innerHTML = html;

    // Add click handlers
    this.historyModalList.querySelectorAll('.chat-history-modal__item').forEach(item => {
      item.addEventListener('click', (e) => {
        // Don't trigger if clicking delete button
        if (e.target.closest('.chat-history-modal__item-delete')) return;
        const id = item.dataset.id;
        this.closeHistoryModal();
        this.loadConversation(id);
      });
    });

    // Add delete handlers
    this.historyModalList.querySelectorAll('.chat-history-modal__item-delete').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.id;
        this.showDeleteConfirmation(id);
      });
    });

    // Add load more handler
    const loadMoreBtn = this.historyModalList.querySelector('.chat-history-modal__load-more');
    if (loadMoreBtn) {
      loadMoreBtn.addEventListener('click', () => this.loadMoreConversations());
    }
  }

  /**
   * Show delete confirmation modal
   * @param {string} conversationId
   */
  showDeleteConfirmation(conversationId) {
    this.pendingDeleteId = conversationId;
    if (this.deleteConfirmModal) {
      this.deleteConfirmModal.classList.add('visible');
      this.deleteConfirmModal.setAttribute('aria-hidden', 'false');
    }
  }

  /**
   * Hide delete confirmation modal
   */
  hideDeleteConfirmation() {
    this.pendingDeleteId = null;
    if (this.deleteConfirmModal) {
      this.deleteConfirmModal.classList.remove('visible');
      this.deleteConfirmModal.setAttribute('aria-hidden', 'true');
    }
  }

  /**
   * Confirm and execute the pending delete
   */
  async confirmDelete() {
    if (this.pendingDeleteId) {
      await this.deleteConversation(this.pendingDeleteId);
    }
    this.hideDeleteConfirmation();
  }

  /**
   * Delete a conversation
   * @param {string} conversationId
   */
  async deleteConversation(conversationId) {
    const result = await this.chatManager.deleteConversation(conversationId);

    if (result.success) {
      // Remove from local list
      this.conversationsList = this.conversationsList.filter(c => c.id !== conversationId);
      // Re-render modal
      this.renderHistoryModal();
      // Update dropdown
      this.renderHistoryDropdown();
      console.log('💬 Deleted conversation:', conversationId);
    } else {
      console.error('💬 Failed to delete conversation:', result.error);
    }
  }

  /**
   * Format relative date (e.g., "2h ago", "Yesterday")
   * @param {string} dateStr
   * @returns {string}
   */
  formatRelativeDate(dateStr) {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  }

  /**
   * Format date (e.g., "Dec 23, 2025")
   * @param {string} dateStr
   * @returns {string}
   */
  formatDate(dateStr) {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  /**
   * Get date bucket for grouping conversations
   * Uses calendar day comparison (not hour-based) for accuracy at day boundaries
   * @param {string} dateStr - ISO date string
   * @returns {'today'|'yesterday'|'previous7Days'|'previous30Days'|'older'}
   */
  getDateBucket(dateStr) {
    const date = new Date(dateStr);
    const now = new Date();

    // Normalize to start of day (midnight) in local timezone
    const dateDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    // Calculate difference in days (Math.round handles DST edge cases)
    const diffMs = todayStart - dateDay;
    const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return 'today';
    if (diffDays === 1) return 'yesterday';
    if (diffDays <= 7) return 'previous7Days';
    if (diffDays <= 30) return 'previous30Days';
    return 'older';
  }

  /**
   * Group conversations by date bucket
   * @param {Array} conversations - Array of conversation objects with updated_at
   * @returns {Object} - { today: [], yesterday: [], previous7Days: [], previous30Days: [], older: [] }
   */
  groupConversationsByDate(conversations) {
    const groups = {
      today: [],
      yesterday: [],
      previous7Days: [],
      previous30Days: [],
      older: []
    };

    conversations.forEach(conv => {
      const bucket = this.getDateBucket(conv.updated_at);
      groups[bucket].push(conv);
    });

    return groups;
  }

  // =========================================================================
  // UI Utilities
  // =========================================================================

  /**
   * Update send button state based on input and pending files
   */
  updateSendButtonState() {
    const hasContent = this.input?.value.trim().length > 0;
    const hasFiles = this.pendingFiles?.length > 0;
    const isStreaming = this.chatManager?.isStreaming;

    if (this.sendBtn) {
      // Enable if has text OR files (and not streaming)
      this.sendBtn.disabled = (!hasContent && !hasFiles) || isStreaming;
    }
  }

  /**
   * Auto-resize input textarea
   */
  autoResizeInput() {
    if (this.input) {
      // Reset height to auto to get scrollHeight
      this.input.style.height = 'auto';
      // Set to scrollHeight (with max limit from CSS)
      this.input.style.height = Math.min(this.input.scrollHeight, 120) + 'px';
    }
  }

  /**
   * Scroll messages container to bottom
   */
  scrollToBottom() {
    if (this.messagesContainer) {
      this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
    }
  }

  /**
   * Scroll to bottom only if user is already near bottom
   * (Respects user's scroll position)
   */
  scrollToBottomIfNear() {
    if (!this.messagesContainer) return;

    const threshold = 100; // px from bottom
    const { scrollTop, scrollHeight, clientHeight } = this.messagesContainer;
    const isNearBottom = scrollHeight - scrollTop - clientHeight < threshold;

    if (isNearBottom) {
      this.scrollToBottom();
    }
  }

  // =========================================================================
  // Cleanup
  // =========================================================================

  // =========================================================================
  // File Support (File Support Session)
  // =========================================================================

  // File limits (based on Claude API + Supabase edge function limits)
  static FILE_LIMITS = {
    MAX_IMAGE_SIZE: 5 * 1024 * 1024,        // 5 MB per image (Claude API limit)
    MAX_PDF_SIZE: 10 * 1024 * 1024,         // 10 MB (Supabase edge function limit)
    MAX_TEXT_SIZE: 1 * 1024 * 1024,         // 1 MB for text files
    MAX_TOTAL_SIZE: 10 * 1024 * 1024,       // 10 MB total per request
    SUPPORTED_IMAGES: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
    SUPPORTED_DOCUMENTS: ['application/pdf'],
    SUPPORTED_TEXT: [
      'text/plain', 'text/markdown', 'text/x-markdown',
      'application/javascript', 'text/javascript',
      'application/typescript', 'text/typescript',
      'text/css', 'text/html', 'application/json',
      'text/yaml', 'application/x-yaml',
      'text/xml', 'application/xml',
      'text/x-python', 'application/x-python-code',
      'text/x-sh', 'application/x-sh',
      'text/csv'
    ]
  };

  /**
   * Handle attachment button click - trigger file input
   */
  handleAttachClick() {
    if (this.fileInput) {
      this.fileInput.click();
    }
  }

  /**
   * Handle file selection from input
   * @param {Event} e
   */
  handleFileSelect(e) {
    const files = e.target.files;
    if (files?.length > 0) {
      this.processFiles(Array.from(files));
    }
    // Reset input so same file can be selected again
    if (this.fileInput) {
      this.fileInput.value = '';
    }
  }

  /**
   * Handle drag over input area
   * @param {DragEvent} e
   */
  handleDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    this.inputWrapper?.classList.add('drag-over');
  }

  /**
   * Handle drag leave input area
   * @param {DragEvent} e
   */
  handleDragLeave(e) {
    e.preventDefault();
    e.stopPropagation();
    this.inputWrapper?.classList.remove('drag-over');
  }

  /**
   * Handle file drop
   * @param {DragEvent} e
   */
  handleDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    this.inputWrapper?.classList.remove('drag-over');

    const files = e.dataTransfer?.files;
    if (files?.length > 0) {
      this.processFiles(Array.from(files));
    }
  }

  /**
   * Process and validate files, add to pending
   * @param {File[]} files
   */
  processFiles(files) {
    const limits = ChatUI.FILE_LIMITS;

    for (const file of files) {
      const validation = this.validateFile(file);

      if (!validation.valid) {
        console.warn(`💬 File rejected: ${file.name} - ${validation.error}`);
        this.addFilePreview(file, validation.error);
        continue;
      }

      // Check total size
      const currentTotal = this.pendingFiles.reduce((sum, f) => sum + f.file.size, 0);
      if (currentTotal + file.size > limits.MAX_TOTAL_SIZE) {
        console.warn(`💬 File rejected: ${file.name} - Would exceed 10 MB total`);
        this.addFilePreview(file, 'Would exceed 10 MB total');
        continue;
      }

      // Add to pending files
      this.pendingFiles.push({
        file,
        type: this.getFileCategory(file),
        id: `file-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
      });

      // Add preview
      this.addFilePreview(file);

      console.log(`💬 File added: ${file.name} (${this.formatFileSize(file.size)})`);
    }

    this.updateSendButtonState();
  }

  /**
   * Validate a single file
   * @param {File} file
   * @returns {{ valid: boolean, error?: string }}
   */
  validateFile(file) {
    const limits = ChatUI.FILE_LIMITS;
    const type = file.type;
    const ext = file.name.split('.').pop()?.toLowerCase();

    // Check if it's a supported type
    const isImage = limits.SUPPORTED_IMAGES.includes(type);
    const isPDF = limits.SUPPORTED_DOCUMENTS.includes(type);
    const isText = limits.SUPPORTED_TEXT.includes(type) ||
                   ['md', 'txt', 'js', 'ts', 'jsx', 'tsx', 'py', 'css', 'html', 'json', 'yaml', 'yml', 'xml', 'sh', 'sql', 'csv'].includes(ext);

    if (!isImage && !isPDF && !isText) {
      return { valid: false, error: 'Unsupported file type' };
    }

    // Check size limits
    if (isImage && file.size > limits.MAX_IMAGE_SIZE) {
      return { valid: false, error: `Images must be under ${this.formatFileSize(limits.MAX_IMAGE_SIZE)}` };
    }
    if (isPDF && file.size > limits.MAX_PDF_SIZE) {
      return { valid: false, error: `PDFs must be under ${this.formatFileSize(limits.MAX_PDF_SIZE)}` };
    }
    if (isText && file.size > limits.MAX_TEXT_SIZE) {
      return { valid: false, error: `Text files must be under ${this.formatFileSize(limits.MAX_TEXT_SIZE)}` };
    }

    return { valid: true };
  }

  /**
   * Get file category (image, pdf, text)
   * @param {File} file
   * @returns {'image' | 'pdf' | 'text'}
   */
  getFileCategory(file) {
    const limits = ChatUI.FILE_LIMITS;
    if (limits.SUPPORTED_IMAGES.includes(file.type)) return 'image';
    if (limits.SUPPORTED_DOCUMENTS.includes(file.type)) return 'pdf';
    return 'text';
  }

  /**
   * Add a file preview to the UI
   * @param {File} file
   * @param {string} [error] - Error message if invalid
   */
  addFilePreview(file, error = null) {
    if (!this.filePreviewsContainer) return;

    const pendingFile = this.pendingFiles.find(pf => pf.file === file);
    const id = pendingFile?.id || `file-error-${Date.now()}`;
    const category = this.getFileCategory(file);

    const previewEl = document.createElement('div');
    // Add --image modifier for image files (enables Claude.ai-style preview)
    const isImage = category === 'image' && !error;
    previewEl.className = `chat-file-preview${isImage ? ' chat-file-preview--image' : ''}${error ? ' chat-file-preview--error' : ''}`;
    previewEl.dataset.fileId = id;

    // Thumbnail or icon
    if (isImage) {
      const img = document.createElement('img');
      img.className = 'chat-file-preview__thumbnail';
      img.alt = file.name;
      // Create object URL for thumbnail
      img.src = URL.createObjectURL(file);
      img.onload = () => URL.revokeObjectURL(img.src);
      previewEl.appendChild(img);
    } else {
      const iconEl = document.createElement('div');
      iconEl.className = 'chat-file-preview__icon';
      iconEl.textContent = category === 'pdf' ? '📄' : category === 'image' ? '🖼️' : '📝';
      previewEl.appendChild(iconEl);
    }

    // Info
    const infoEl = document.createElement('div');
    infoEl.className = 'chat-file-preview__info';

    const nameEl = document.createElement('div');
    nameEl.className = 'chat-file-preview__name';
    nameEl.textContent = file.name;
    nameEl.title = file.name;
    infoEl.appendChild(nameEl);

    if (error) {
      const errorEl = document.createElement('div');
      errorEl.className = 'chat-file-preview__error';
      errorEl.textContent = error;
      infoEl.appendChild(errorEl);
    } else {
      const sizeEl = document.createElement('div');
      sizeEl.className = 'chat-file-preview__size';
      sizeEl.textContent = this.formatFileSize(file.size);
      infoEl.appendChild(sizeEl);
    }

    previewEl.appendChild(infoEl);

    // Remove button
    const removeBtn = document.createElement('button');
    removeBtn.className = 'chat-file-preview__remove';
    removeBtn.innerHTML = '×';
    removeBtn.title = 'Remove file';
    removeBtn.addEventListener('click', () => this.removeFile(id));
    previewEl.appendChild(removeBtn);

    this.filePreviewsContainer.appendChild(previewEl);

    // Auto-remove error previews after 5 seconds
    if (error) {
      setTimeout(() => {
        previewEl.remove();
      }, 5000);
    }
  }

  /**
   * Remove a file from pending
   * @param {string} fileId
   */
  removeFile(fileId) {
    // Remove from pending files array
    this.pendingFiles = this.pendingFiles.filter(pf => pf.id !== fileId);

    // Remove preview from DOM
    const previewEl = this.filePreviewsContainer?.querySelector(`[data-file-id="${fileId}"]`);
    if (previewEl) {
      previewEl.remove();
    }

    this.updateSendButtonState();
    console.log(`💬 File removed: ${fileId}`);
  }

  /**
   * Clear all pending files
   */
  clearPendingFiles() {
    this.pendingFiles = [];
    if (this.filePreviewsContainer) {
      this.filePreviewsContainer.innerHTML = '';
    }
    this.updateSendButtonState();
  }

  /**
   * Format file size for display
   * @param {number} bytes
   * @returns {string}
   */
  formatFileSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  /**
   * Open image modal (lightbox)
   * @param {string} src - Image source URL
   */
  openImageModal(src) {
    if (this.imageModal && this.imageModalImg) {
      this.imageModalImg.src = src;
      this.imageModal.classList.add('open');
      document.body.style.overflow = 'hidden';
    }
  }

  /**
   * Close image modal
   */
  handleImageModalClose() {
    if (this.imageModal) {
      this.imageModal.classList.remove('open');
      document.body.style.overflow = '';
      // Clear src to free memory
      if (this.imageModalImg) {
        this.imageModalImg.src = '';
      }
    }
  }

  /**
   * Check if there are pending files
   * @returns {boolean}
   */
  hasPendingFiles() {
    return this.pendingFiles.length > 0;
  }

  /**
   * Clean up event listeners
   */
  destroy() {
    if (this.sendBtn) {
      this.sendBtn.removeEventListener('click', this.handleSendClick);
    }
    if (this.input) {
      this.input.removeEventListener('keydown', this.handleInputKeydown);
      this.input.removeEventListener('input', this.handleInputChange);
    }
    if (this.modelSelector) {
      this.modelSelector.removeEventListener('click', this.handleModelSelectorClick);
    }
    if (this.modelPickerClose) {
      this.modelPickerClose.removeEventListener('click', this.handleModelPickerClose);
    }
    if (this.newBtn) {
      this.newBtn.removeEventListener('click', this.handleNewClick);
    }
    if (this.apiKeySaveBtn) {
      this.apiKeySaveBtn.removeEventListener('click', this.handleApiKeySave);
    }
    if (this.apiKeyField) {
      this.apiKeyField.removeEventListener('keydown', this.handleApiKeyKeydown);
    }
    // History cleanup (Phase 6B-B3)
    if (this.historyBtn) {
      this.historyBtn.removeEventListener('click', this.handleHistoryBtnClick);
    }
    if (this.historyModalClose) {
      this.historyModalClose.removeEventListener('click', this.handleHistoryModalClose);
    }
    document.removeEventListener('click', this.handleDocumentClick);

    // Profile mismatch cleanup (Phase 6B-B4)
    window.removeEventListener('profile-changed', this.handleProfileChange);
    if (this.mismatchCta) {
      this.mismatchCta.removeEventListener('click', this.handleStartNewChat);
    }
    if (this.mismatchDismiss) {
      this.mismatchDismiss.removeEventListener('click', this.hideMismatchBanner);
    }

    console.log('💬 ChatUI destroyed');
  }
}

// Global access for compatibility
window.ChatUI = ChatUI;

console.log('💬 ChatUI module loaded (File Support Session - with file uploads)');
