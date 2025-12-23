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

    // Bind methods for event handlers
    this.handleSendClick = this.handleSendClick.bind(this);
    this.handleInputKeydown = this.handleInputKeydown.bind(this);
    this.handleInputChange = this.handleInputChange.bind(this);
    this.handleModelChange = this.handleModelChange.bind(this);
    this.handleNewClick = this.handleNewClick.bind(this);
    this.handleApiKeySave = this.handleApiKeySave.bind(this);
    this.handleApiKeyKeydown = this.handleApiKeyKeydown.bind(this);

    console.log('💬 ChatUI created (Phase 6B-B2)');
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

    console.log('💬 ChatUI destroyed');
  }
}

// Global access for compatibility
window.ChatUI = ChatUI;

console.log('💬 ChatUI module loaded (Phase 6B-B2)');
