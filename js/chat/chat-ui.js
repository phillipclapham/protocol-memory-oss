/**
 * ChatUI - Chat interface rendering and event handling
 *
 * Phase 6B-B2: Full implementation
 * Pattern: ES6 export + window global + bound methods
 *
 * Responsibilities:
 * - Render message list (user + assistant bubbles)
 * - Handle input events (send, Enter key)
 * - Display streaming text progressively
 * - Show/hide API key input
 * - Manage empty state
 * - Auto-scroll behavior
 */

import { marked } from 'marked';

// Configure marked for safe rendering
marked.setOptions({
  breaks: true, // Convert \n to <br>
  gfm: true,    // GitHub Flavored Markdown
});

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
    this.historyDropdownOpen = false;

    // Profile mismatch state (Phase 6B-B4)
    this.profileBadge = null;
    this.profileBadgeText = null;
    this.mismatchBanner = null;
    this.mismatchBannerText = null;
    this.mismatchCta = null;
    this.mismatchDismiss = null;

    // Bind methods for event handlers
    this.handleSendClick = this.handleSendClick.bind(this);
    this.handleInputKeydown = this.handleInputKeydown.bind(this);
    this.handleInputChange = this.handleInputChange.bind(this);
    this.handleModelChange = this.handleModelChange.bind(this);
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

    console.log('💬 ChatUI created (Phase 6B-B4)');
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

    console.log('💬 ChatUI initialized');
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
    }

    // Model selector
    if (this.modelSelector) {
      this.modelSelector.addEventListener('change', this.handleModelChange);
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
  }

  // =========================================================================
  // Event Handlers
  // =========================================================================

  /**
   * Handle send button click
   */
  async handleSendClick() {
    const content = this.input?.value.trim();
    if (!content || this.chatManager.isStreaming) {
      return;
    }

    await this.sendMessage(content);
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

    // Validate key format
    if (!key.startsWith('sk-ant-')) {
      this.showApiKeyError('Invalid key format. Claude keys start with sk-ant-');
      return;
    }

    // Disable button during validation
    if (this.apiKeySaveBtn) {
      this.apiKeySaveBtn.disabled = true;
      this.apiKeySaveBtn.textContent = 'Validating...';
    }

    try {
      // Load provider and validate key
      const provider = await this.chatManager.loadProvider('claude');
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
        console.log('💬 API key saved successfully');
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
   * Send a message
   * @param {string} content - Message content
   */
  async sendMessage(content) {
    // Clear input
    if (this.input) {
      this.input.value = '';
      this.updateSendButtonState();
      this.autoResizeInput();
    }

    // Add user message to UI
    this.addMessage('user', content);

    // Show typing indicator
    this.showTypingIndicator();

    // Scroll to bottom
    this.scrollToBottom();

    // Send to ChatManager with streaming callback
    const result = await this.chatManager.sendMessage(content, {
      onChunk: (chunk) => this.handleStreamingChunk(chunk)
    });

    // Remove typing indicator
    this.hideTypingIndicator();

    if (result.success) {
      // Finalize the streaming message with markdown
      this.finalizeStreamingMessage();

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
   * @returns {HTMLElement} The message element
   */
  addMessage(role, content) {
    // Hide empty state
    if (this.emptyState) {
      this.emptyState.style.display = 'none';
    }

    // Create message element
    const messageEl = document.createElement('div');
    messageEl.className = `chat-message chat-message--${role}`;

    const bubbleEl = document.createElement('div');
    bubbleEl.className = 'chat-message__bubble';

    if (role === 'assistant') {
      // Render markdown for assistant messages
      bubbleEl.innerHTML = this.renderMarkdown(content);
    } else {
      // Plain text for user messages (escape HTML)
      bubbleEl.textContent = content;
    }

    messageEl.appendChild(bubbleEl);
    this.messagesContainer?.appendChild(messageEl);

    // Scroll to bottom
    this.scrollToBottom();

    return messageEl;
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
   * Finalize streaming message with markdown rendering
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

      // Reset state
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
    // Load provider to check key
    const provider = await this.chatManager.loadProvider('claude');
    const hasKey = provider?.hasApiKey();

    if (hasKey) {
      this.hideApiKeyInput();
      this.showInputArea();
    } else {
      this.showApiKeyInput();
      this.hideInputArea();
    }
  }

  /**
   * Show API key input
   */
  showApiKeyInput() {
    if (this.apiKeyInput) {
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
  }

  /**
   * Render messages from ChatManager (for restoring state)
   */
  renderMessages() {
    const messages = this.chatManager.getMessages();

    // Clear existing
    this.clearMessages();

    // Render each message
    messages.forEach(msg => {
      this.addMessage(msg.role, msg.content);
    });

    // Show/hide empty state
    if (messages.length > 0 && this.emptyState) {
      this.emptyState.style.display = 'none';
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
  // Conversation History (Phase 6B-B3)
  // =========================================================================

  /**
   * Load conversation history from database
   */
  async loadConversationHistory() {
    const result = await this.chatManager.listConversations(20);

    if (result.success) {
      this.conversationsList = result.conversations || [];
      this.renderHistoryDropdown();
      console.log('💬 Loaded', this.conversationsList.length, 'conversations');
    } else {
      console.warn('💬 Failed to load conversation history:', result.error);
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
      // Update model selector if different
      if (result.conversation.model && this.modelSelector) {
        this.modelSelector.value = result.conversation.model;
      }

      // Update profile badge and check for mismatch (Phase 6B-B4)
      this.updateProfileBadge();
      this.checkMismatch();

      console.log('💬 Loaded conversation:', result.conversation.title,
        'profile:', result.conversation.profileName);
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
   * Render the full history modal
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
      conversations.forEach(conv => {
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
  }

  /**
   * Show delete confirmation modal
   * @param {string} conversationId
   */
  showDeleteConfirmation(conversationId) {
    this.pendingDeleteId = conversationId;
    if (this.deleteConfirmModal) {
      this.deleteConfirmModal.classList.add('visible');
    }
  }

  /**
   * Hide delete confirmation modal
   */
  hideDeleteConfirmation() {
    this.pendingDeleteId = null;
    if (this.deleteConfirmModal) {
      this.deleteConfirmModal.classList.remove('visible');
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

  // =========================================================================
  // UI Utilities
  // =========================================================================

  /**
   * Update send button state based on input
   */
  updateSendButtonState() {
    const hasContent = this.input?.value.trim().length > 0;
    const isStreaming = this.chatManager?.isStreaming;

    if (this.sendBtn) {
      this.sendBtn.disabled = !hasContent || isStreaming;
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
      this.modelSelector.removeEventListener('change', this.handleModelChange);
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

console.log('💬 ChatUI module loaded (Phase 6B-B4 - with profile tracking)');
