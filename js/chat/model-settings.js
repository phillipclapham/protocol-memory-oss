/**
 * ModelSettings - Manages AI provider parameters per profile AND per model
 *
 * Phase 6B-E (Jan 10, 2026): Dynamic Schema-Based UI Rendering
 * - Each provider declares getSettingsSchema(modelId)
 * - UI rendered dynamically based on current provider/model
 * - Handles conditional visibility/disabled states
 * - AI Name and Voice sections remain static (not provider-specific)
 *
 * Storage Architecture (Jan 10, 2026 - FIXED):
 * - localStorage: pm-model-settings-{profileId}-{modelId}
 * - Supabase: metadata.modelSettings[`${profileId}-${modelId}`] (composite key)
 * - Debounced sync: 500ms (batches rapid slider changes)
 *
 * Bug Fix (Jan 10, 2026):
 * - OLD structure used models[modelId] which was profile-blind (same model = same settings across profiles)
 * - NEW structure uses composite key `${profileId}-${modelId}` for full isolation
 * - Migration handles: OLD (models[modelId]) → NEW, LEGACY (flat) → NEW
 *
 * Why per-profile+model? Different profiles may want different settings for same model:
 * - Work profile: high effort, thinking enabled
 * - Personal profile: low effort, fast responses
 * - Voice settings may vary (different "personality" per model per profile)
 *
 * API Parameter Notes (varies by provider - see provider schemas for details)
 */

// Import provider classes for schema access
import { ClaudeProvider } from '../providers/claude-provider.js';
import { OpenAIProvider } from '../providers/openai-provider.js';
import { GeminiProvider } from '../providers/gemini-provider.js';
import { OpenRouterProvider } from '../providers/openrouter-provider.js';
import { ProviderBase } from '../providers/provider-base.js';

// Map provider ID to class for schema lookup
const PROVIDER_CLASSES = {
  claude: ClaudeProvider,
  openai: OpenAIProvider,
  gemini: GeminiProvider,
  openrouter: OpenRouterProvider
};

export class ModelSettings {
  constructor() {
    // Storage key prefix (localStorage cache)
    this.storagePrefix = 'pm-model-settings-';

    // Currently active profile ID
    this.currentProfileId = null;

    // Currently active model ID (for per-model settings)
    this.currentModelId = null;

    // Currently active provider ID (for schema lookup)
    this.currentProvider = 'claude';

    // Current schema (cached for UI updates)
    this.currentSchema = [];

    // Storage manager reference for Supabase sync
    this.storageManager = null;

    // Debounce timer for Supabase sync (500ms matches other form inputs)
    this.syncTimer = null;
    this.syncDebounceMs = 500;

    // Provider detection patterns
    // Note: OpenRouter models use namespace/model format (e.g., meta-llama/llama-4-maverick)
    // which is unique - native providers don't use slashes in model IDs
    this.providerPatterns = {
      claude: /^claude-/,
      openai: /^gpt-|^o[1-4]|^chatgpt-/,
      gemini: /^gemini-/,
      openrouter: /^[^/]+\/.+/  // Matches namespace/model format (e.g., meta-llama/llama-4-maverick)
    };

    // Provider-specific default settings (Phase C ready)
    // Universal settings (all providers): temperature, maxTokens, topP
    // Provider-specific settings vary by provider
    this.providerDefaults = {
      claude: {
        thinkingEnabled: false,
        budgetTokens: 10000,
        effort: 'high'
      },
      openai: {
        frequencyPenalty: 0,
        presencePenalty: 0
      },
      gemini: {
        topK: 40
      }
    };

    // Universal defaults (all providers)
    this.universalDefaults = {
      aiName: '',
      temperature: 1.0,
      maxTokens: 4096,
      topP: 1.0
    };

    // Voice defaults (Voice I/O A session + Voice I/O B quality settings)
    this.voiceDefaults = {
      voiceEnabled: false,      // Show mic/play buttons
      voiceAutoPlay: false,     // Auto-speak AI responses
      voiceSelection: null,     // SpeechSynthesis voice URI or OpenAI voice ID
      voiceSpeed: 1.0,          // Playback rate (0.5-2.0)
      sttQuality: 'premium',    // 'premium' (Whisper) or 'standard' (Web Speech)
      ttsQuality: 'premium'     // 'premium' (OpenAI TTS) or 'standard' (SpeechSynthesis)
    };

    // Combined defaults for Claude (current provider)
    // Includes universal, provider-specific, and voice settings
    this.defaults = {
      provider: 'claude',
      ...this.universalDefaults,
      ...this.providerDefaults.claude,
      ...this.voiceDefaults
    };

    // Current settings (loaded per profile)
    this.settings = { ...this.defaults };

    // DOM element references (populated by init)
    this.elements = {};

    // Model that supports effort (only Opus 4.5)
    this.effortSupportedModels = ['claude-opus-4-5-20251101'];

    console.log('⚙️ ModelSettings initialized');
  }

  /**
   * Detect provider from model ID (Phase C ready)
   * @param {string} modelId - The model identifier
   * @returns {string} Provider name ('claude', 'openai', 'gemini', 'openrouter', 'unknown')
   */
  detectProvider(modelId) {
    if (!modelId) return 'unknown';
    for (const [provider, pattern] of Object.entries(this.providerPatterns)) {
      if (pattern.test(modelId)) {
        return provider;
      }
    }
    return 'unknown';
  }

  /**
   * Get defaults for a specific provider (Phase C ready)
   * @param {string} provider - Provider name
   * @returns {Object} Combined universal + provider-specific defaults
   */
  getDefaultsForProvider(provider) {
    return {
      provider,
      ...this.universalDefaults,
      ...(this.providerDefaults[provider] || {})
    };
  }

  /**
   * Initialize UI bindings
   * Called after DOM is ready
   *
   * Phase 6B-E: Static elements cached once, dynamic elements rendered on demand
   */
  init() {
    // Cache STATIC DOM elements (not provider-specific)
    this.elements = {
      // Drawer structure
      drawer: document.getElementById('model-settings-drawer'),
      openBtn: document.getElementById('chat-settings-btn'),

      // AI Name (static - all providers use this)
      aiNameInput: document.getElementById('ai-name-input'),

      // Provider settings container (dynamic content rendered here)
      providerSettingsContainer: document.getElementById('provider-settings-container'),

      // Reset button (static)
      resetBtn: document.getElementById('model-settings-reset'),

      // Voice settings (static - not provider-specific)
      voiceEnabledToggle: document.getElementById('voice-enabled-toggle'),
      voiceAutoPlayField: document.getElementById('voice-autoplay-field'),
      voiceAutoPlayToggle: document.getElementById('voice-autoplay-toggle'),
      voiceSelectionField: document.getElementById('voice-selection-field'),
      voiceSelectionSelect: document.getElementById('voice-selection'),
      voiceSpeedField: document.getElementById('voice-speed-field'),
      voiceSpeedSlider: document.getElementById('voice-speed-slider'),
      voiceSpeedValue: document.getElementById('voice-speed-value'),

      // Voice quality (Voice I/O B - Pro tier)
      sttQualityField: document.getElementById('stt-quality-field'),
      sttQualitySelect: document.getElementById('stt-quality-select'),
      ttsQualityField: document.getElementById('tts-quality-field'),
      ttsQualitySelect: document.getElementById('tts-quality-select')
    };

    // Bind static event handlers (AI Name, Voice, Reset, global events)
    this.bindStaticEvents();

    // Load settings and render provider-specific UI
    this.loadCurrentProfile();

    console.log('⚙️ ModelSettings UI initialized (dynamic schema rendering)');
  }

  /**
   * Set storage manager reference for Supabase sync
   * Called by app.js after both storage and modelSettings are initialized
   * @param {ProtocolStorageManager} storage - The storage manager instance
   */
  setStorageManager(storage) {
    this.storageManager = storage;
    console.log('⚙️ ModelSettings connected to storage manager');
  }

  /**
   * Debounced sync to Supabase via storage manager
   * Batches rapid changes (e.g., slider drags) into single API call
   */
  debouncedSync() {
    // Clear any pending sync
    clearTimeout(this.syncTimer);

    // Schedule new sync
    this.syncTimer = setTimeout(async () => {
      await this.syncToStorage();
    }, this.syncDebounceMs);
  }

  /**
   * Sync current settings to storage manager for Supabase persistence
   * Called after debounce timer expires
   *
   * Storage structure (Jan 10, 2026 - FIXED):
   * metadata.modelSettings[`${profileId}-${modelId}`] = { settings }
   *
   * Previous bug: Used models[modelId] which was profile-blind.
   * Fix: Composite key ensures profile+model isolation.
   */
  async syncToStorage() {
    if (!this.storageManager) {
      console.log('⚙️ No storage manager - skipping Supabase sync');
      return;
    }

    if (!this.storageManager.session) {
      console.log('⚙️ Not authenticated - skipping Supabase sync');
      return;
    }

    try {
      // Ensure metadata object exists
      if (!this.storageManager.data.metadata) {
        this.storageManager.data.metadata = {};
      }

      // Ensure modelSettings structure exists (flat, no .models nesting)
      if (!this.storageManager.data.metadata.modelSettings) {
        this.storageManager.data.metadata.modelSettings = {};
      }

      // Composite key: profile+model for full isolation
      const compositeKey = `${this.currentProfileId}-${this.currentModelId}`;

      // Store settings under composite key
      this.storageManager.data.metadata.modelSettings[compositeKey] = { ...this.settings };

      // Sync to legacyStorage as well (keeps references in sync)
      if (this.storageManager.legacyStorage?.data) {
        if (!this.storageManager.legacyStorage.data.metadata) {
          this.storageManager.legacyStorage.data.metadata = {};
        }
        if (!this.storageManager.legacyStorage.data.metadata.modelSettings) {
          this.storageManager.legacyStorage.data.metadata.modelSettings = {};
        }
        this.storageManager.legacyStorage.data.metadata.modelSettings[compositeKey] = { ...this.settings };
      }

      // Trigger Supabase save
      const saved = await this.storageManager.save();

      if (saved) {
        console.log(`⚙️ Model settings synced to cloud: ${compositeKey}`);
      } else {
        console.warn('⚙️ Model settings cloud sync failed');
      }
    } catch (error) {
      console.error('⚙️ Model settings sync error:', error);
    }
  }

  /**
   * Bind event handlers for STATIC elements (not provider-specific)
   * Phase 6B-E: Split from bindEvents() - dynamic events bound after render
   */
  bindStaticEvents() {
    const { elements } = this;

    // Open drawer button
    if (elements.openBtn) {
      elements.openBtn.addEventListener('click', () => this.openDrawer());
    }

    // AI Name (static - all providers use this)
    if (elements.aiNameInput) {
      elements.aiNameInput.addEventListener('input', (e) => {
        this.settings.aiName = e.target.value;
        this.saveSettings();
      });
    }

    // Reset button (static)
    if (elements.resetBtn) {
      elements.resetBtn.addEventListener('click', () => this.resetToDefaults());
    }

    // Listen for model changes - triggers re-render with new schema
    // NOTE: Don't update tracking vars here - let loadCurrentProfile() detect changes
    window.addEventListener('model-changed', () => {
      // loadCurrentProfile() will detect model/provider changes via getCurrentModelId()
      this.loadCurrentProfile();
    });

    // Listen for provider changes (explicit provider switch)
    window.addEventListener('provider-changed', (e) => {
      const { providerId } = e.detail;
      this.currentProvider = providerId;
      // Model will be updated separately, but trigger re-render
      this.renderProviderSettings();
    });

    // Listen for profile changes to reload settings
    window.addEventListener('profile-changed', () => {
      this.loadCurrentProfile();
    });

    // Voice enabled toggle (Voice I/O A session)
    if (elements.voiceEnabledToggle) {
      elements.voiceEnabledToggle.addEventListener('change', (e) => {
        this.settings.voiceEnabled = e.target.checked;
        this.updateVoiceUI();
        this.saveSettings();
        window.dispatchEvent(new CustomEvent('voice-settings-changed', {
          detail: { enabled: this.settings.voiceEnabled }
        }));
      });
    }

    // Voice auto-play toggle
    if (elements.voiceAutoPlayToggle) {
      elements.voiceAutoPlayToggle.addEventListener('change', (e) => {
        this.settings.voiceAutoPlay = e.target.checked;
        this.saveSettings();
        window.dispatchEvent(new CustomEvent('voice-settings-changed', {
          detail: { autoPlay: this.settings.voiceAutoPlay }
        }));
      });
    }

    // Voice selection
    if (elements.voiceSelectionSelect) {
      elements.voiceSelectionSelect.addEventListener('change', (e) => {
        this.settings.voiceSelection = e.target.value || null;
        this.saveSettings();
        window.dispatchEvent(new CustomEvent('voice-settings-changed', {
          detail: { voiceURI: this.settings.voiceSelection }
        }));
      });
    }

    // Voice speed slider
    if (elements.voiceSpeedSlider) {
      elements.voiceSpeedSlider.addEventListener('input', (e) => {
        const value = parseFloat(e.target.value);
        this.settings.voiceSpeed = value;
        if (elements.voiceSpeedValue) {
          elements.voiceSpeedValue.textContent = value.toFixed(1) + 'x';
        }
        this.saveSettings();
        window.dispatchEvent(new CustomEvent('voice-settings-changed', {
          detail: { speed: this.settings.voiceSpeed }
        }));
      });
    }

    // STT Quality select (Voice I/O B - Pro tier)
    if (elements.sttQualitySelect) {
      elements.sttQualitySelect.addEventListener('change', (e) => {
        this.settings.sttQuality = e.target.value;
        this.saveSettings();
        window.dispatchEvent(new CustomEvent('voice-settings-changed', {
          detail: { sttQuality: this.settings.sttQuality }
        }));
      });
    }

    // TTS Quality select (Voice I/O B - Pro tier)
    if (elements.ttsQualitySelect) {
      elements.ttsQualitySelect.addEventListener('change', (e) => {
        this.settings.ttsQuality = e.target.value;
        this.saveSettings();
        this.populateVoiceSelection();
        window.dispatchEvent(new CustomEvent('voice-settings-changed', {
          detail: { ttsQuality: this.settings.ttsQuality }
        }));
      });
    }
  }

  // =========================================================================
  // Dynamic Schema-Based Rendering (Phase 6B-E)
  // =========================================================================

  /**
   * Get settings schema for current provider and model
   * @returns {Array} Array of setting definitions
   */
  getProviderSchema() {
    const ProviderClass = PROVIDER_CLASSES[this.currentProvider] || ProviderBase;
    return ProviderClass.getSettingsSchema(this.currentModelId);
  }

  /**
   * Render provider-specific settings from schema
   * Called on init and when provider/model changes
   */
  renderProviderSettings() {
    const container = this.elements.providerSettingsContainer;
    if (!container) {
      console.warn('⚙️ Provider settings container not found');
      return;
    }

    // Get schema for current provider/model
    this.currentSchema = this.getProviderSchema();

    // Separate regular and advanced settings
    const regularSettings = this.currentSchema.filter(s => !s.advanced);
    const advancedSettings = this.currentSchema.filter(s => s.advanced);

    // Build HTML
    let html = '';

    // Regular settings section
    if (regularSettings.length > 0) {
      html += '<div class="model-settings__section">';
      html += '<h3 class="model-settings__section-title">Model Parameters</h3>';

      for (const setting of regularSettings) {
        html += this.renderSetting(setting);
      }

      html += '</div>';
    }

    // Advanced settings section (collapsible)
    if (advancedSettings.length > 0) {
      html += '<details class="model-settings__advanced">';
      html += '<summary class="model-settings__advanced-toggle">';
      html += '<span class="model-settings__advanced-icon">&#9656;</span>';
      html += 'Advanced Parameters';
      html += '</summary>';

      for (const setting of advancedSettings) {
        html += this.renderSetting(setting);
      }

      html += '</details>';
    }

    // Update container
    container.innerHTML = html;

    // Bind events to dynamic elements
    this.bindDynamicEvents();

    // Update visibility/disabled states based on current settings
    this.evaluateConditionals();

    console.log(`⚙️ Rendered ${this.currentSchema.length} settings for ${this.currentProvider}/${this.currentModelId}`);
  }

  /**
   * Render a single setting based on its type
   * @param {Object} setting - Setting definition from schema
   * @returns {string} HTML string
   */
  renderSetting(setting) {
    switch (setting.type) {
      case 'slider':
        return this.renderSlider(setting);
      case 'toggle':
        return this.renderToggle(setting);
      case 'select':
        return this.renderSelect(setting);
      default:
        console.warn(`⚙️ Unknown setting type: ${setting.type}`);
        return '';
    }
  }

  /**
   * Render a slider setting
   * @param {Object} setting - Slider setting definition
   * @returns {string} HTML string
   */
  renderSlider(setting) {
    const value = this.settings[setting.id] ?? setting.default;
    const displayValue = this.formatSliderValue(setting, value);

    return `
      <div class="model-settings__field" id="field-${setting.id}" data-setting-id="${setting.id}">
        <label class="model-settings__label" for="setting-${setting.id}">
          ${setting.label}
          <span class="model-settings__value" id="value-${setting.id}">${displayValue}</span>
        </label>
        ${setting.hint ? `<p class="model-settings__hint">${setting.hint}</p>` : ''}
        <input
          type="range"
          class="model-settings__slider"
          id="setting-${setting.id}"
          min="${setting.min}"
          max="${setting.max}"
          step="${setting.step}"
          value="${value}"
        >
        <div class="model-settings__slider-labels">
          <span>${this.formatSliderValue(setting, setting.min)}</span>
          <span>${this.formatSliderValue(setting, setting.max)}</span>
        </div>
      </div>
    `;
  }

  /**
   * Render a toggle setting
   * @param {Object} setting - Toggle setting definition
   * @returns {string} HTML string
   */
  renderToggle(setting) {
    const checked = this.settings[setting.id] ?? setting.default;

    return `
      <div class="model-settings__field" id="field-${setting.id}" data-setting-id="${setting.id}">
        <label class="model-settings__toggle-label">
          <input
            type="checkbox"
            class="model-settings__toggle"
            id="setting-${setting.id}"
            ${checked ? 'checked' : ''}
          >
          <span class="model-settings__toggle-text">${setting.label}</span>
        </label>
        ${setting.hint ? `<p class="model-settings__hint">${setting.hint}</p>` : ''}
      </div>
    `;
  }

  /**
   * Render a select setting
   * @param {Object} setting - Select setting definition
   * @returns {string} HTML string
   */
  renderSelect(setting) {
    const value = this.settings[setting.id] ?? setting.default;
    const optionsHtml = setting.options.map(opt =>
      `<option value="${opt.value}" ${opt.value === value ? 'selected' : ''}>${opt.label}</option>`
    ).join('');

    return `
      <div class="model-settings__field" id="field-${setting.id}" data-setting-id="${setting.id}">
        <label class="model-settings__label" for="setting-${setting.id}">${setting.label}</label>
        ${setting.hint ? `<p class="model-settings__hint">${setting.hint}</p>` : ''}
        <select class="model-settings__select" id="setting-${setting.id}">
          ${optionsHtml}
        </select>
      </div>
    `;
  }

  /**
   * Format slider value for display
   * @param {Object} setting - Setting definition
   * @param {number} value - Current value
   * @returns {string} Formatted value
   */
  formatSliderValue(setting, value) {
    // Determine decimal places from step
    const stepStr = String(setting.step);
    const decimals = stepStr.includes('.') ? stepStr.split('.')[1].length : 0;

    // Format based on setting ID or magnitude
    if (setting.id === 'maxTokens' || setting.id === 'budgetTokens') {
      return value.toLocaleString();
    }
    return value.toFixed(decimals);
  }

  /**
   * Bind event handlers to dynamically rendered elements
   * Called after renderProviderSettings()
   */
  bindDynamicEvents() {
    for (const setting of this.currentSchema) {
      const element = document.getElementById(`setting-${setting.id}`);
      if (!element) continue;

      if (setting.type === 'slider') {
        element.addEventListener('input', (e) => {
          const value = parseFloat(e.target.value);
          this.settings[setting.id] = value;

          // Update display value
          const valueEl = document.getElementById(`value-${setting.id}`);
          if (valueEl) {
            valueEl.textContent = this.formatSliderValue(setting, value);
          }

          // Re-evaluate conditionals (other settings may depend on this)
          this.evaluateConditionals();

          // Enforce Claude thinking constraints (budget vs max_tokens)
          this.enforceThinkingConstraints(setting.id);

          this.saveSettings();
        });
      } else if (setting.type === 'toggle') {
        element.addEventListener('change', (e) => {
          this.settings[setting.id] = e.target.checked;

          // Re-evaluate conditionals
          this.evaluateConditionals();

          // Enforce Claude thinking constraints when thinkingEnabled changes
          this.enforceThinkingConstraints(setting.id);

          this.saveSettings();
        });
      } else if (setting.type === 'select') {
        element.addEventListener('change', (e) => {
          this.settings[setting.id] = e.target.value;

          // Re-evaluate conditionals
          this.evaluateConditionals();
          this.saveSettings();
        });
      }
    }
  }

  /**
   * Enforce Claude-specific constraint: max_tokens > thinking.budget_tokens
   * Called after budgetTokens or maxTokens changes, or when thinking is enabled.
   * Auto-adjusts to satisfy constraint (Option A from Session 10c).
   *
   * @param {string} changedSettingId - Which setting was just changed (for smart adjustment)
   */
  enforceThinkingConstraints(changedSettingId = null) {
    // Only relevant for Claude with thinking enabled
    if (this.currentProvider !== 'claude' || !this.settings.thinkingEnabled) return;

    const budget = this.settings.budgetTokens;
    const max = this.settings.maxTokens;

    // Claude API requires: max_tokens > thinking.budget_tokens
    if (budget >= max) {
      if (changedSettingId === 'maxTokens') {
        // User lowered maxTokens → lower budget to fit (respect user intent)
        const newBudget = Math.max(1024, max - 256);
        this.settings.budgetTokens = newBudget;
        this.updateSliderUI('budgetTokens', newBudget);
        console.log(`⚙️ Auto-adjusted budgetTokens: ${budget} → ${newBudget} (maxTokens lowered to ${max})`);
      } else {
        // User raised budget OR enabled thinking → bump maxTokens
        const newMax = budget + 256;

        if (newMax <= 64000) {
          this.settings.maxTokens = newMax;
          this.updateSliderUI('maxTokens', newMax);
          console.log(`⚙️ Auto-adjusted maxTokens: ${max} → ${newMax} (budget: ${budget})`);
        } else {
          // Edge case: budget too high for maxTokens to accommodate
          const newBudget = Math.max(1024, max - 256);
          this.settings.budgetTokens = newBudget;
          this.updateSliderUI('budgetTokens', newBudget);
          console.log(`⚙️ Auto-adjusted budgetTokens: ${budget} → ${newBudget} (maxTokens at limit)`);
        }
      }
    }
  }

  /**
   * Update a slider's UI value and display text
   * @param {string} settingId - The setting ID (e.g., 'maxTokens')
   * @param {number} value - The new value
   */
  updateSliderUI(settingId, value) {
    const slider = document.getElementById(`setting-${settingId}`);
    const valueEl = document.getElementById(`value-${settingId}`);

    if (slider) slider.value = value;
    if (valueEl) {
      // Format for display (these IDs use locale formatting)
      valueEl.textContent = value.toLocaleString();
    }
  }

  /**
   * Evaluate conditional visibility and disabled states
   * Called after render and after any setting change
   */
  evaluateConditionals() {
    for (const setting of this.currentSchema) {
      const fieldEl = document.getElementById(`field-${setting.id}`);
      const inputEl = document.getElementById(`setting-${setting.id}`);
      if (!fieldEl) continue;

      // Handle visibility
      if (typeof setting.visible === 'function') {
        const isVisible = setting.visible(this.settings, this.currentModelId);
        fieldEl.style.display = isVisible ? '' : 'none';
      }

      // Handle disabled state
      if (typeof setting.disabled === 'function' && inputEl) {
        const isDisabled = setting.disabled(this.settings, this.currentModelId);
        inputEl.disabled = isDisabled;
        if (isDisabled) {
          fieldEl.classList.add('model-settings__field--disabled');
        } else {
          fieldEl.classList.remove('model-settings__field--disabled');
        }
      }
    }
  }

  /**
   * Open the settings drawer
   */
  openDrawer() {
    if (this.elements.drawer) {
      this.elements.drawer.classList.add('open');
      document.body.classList.add('drawer-open');
    }
  }

  /**
   * Close the settings drawer
   */
  closeDrawer() {
    if (this.elements.drawer) {
      this.elements.drawer.classList.remove('open');
      document.body.classList.remove('drawer-open');
    }
  }

  /**
   * Get the current profile ID from the app
   */
  getCurrentProfileId() {
    // Try to get from ProtocolMemoryApp
    const app = window.ProtocolMemoryApp;
    if (app?.storage?.currentProfileId) {
      return app.storage.currentProfileId;
    }
    // Fallback to chatManager
    if (window.chatManager?.chatProfile?.id) {
      return window.chatManager.chatProfile.id;
    }
    return 'default';
  }

  /**
   * Get the current model ID from the model selector
   * Phase 6B-E: Always read from DOM (source of truth) for accurate model detection
   */
  getCurrentModelId() {
    // Read from model selector button's data attribute (source of truth)
    const modelSelector = document.getElementById('chat-model-selector');
    if (modelSelector?.dataset?.model) {
      return modelSelector.dataset.model;
    }
    // Fallback to tracked model ID if DOM not ready
    if (this.currentModelId) {
      return this.currentModelId;
    }
    // Final fallback to default model
    return 'claude-sonnet-4-5-20250929';
  }

  /**
   * Load settings for the current profile and model
   * Called on profile change, model change, or initialization
   *
   * Phase 6B-E: Also detects provider and triggers dynamic re-render
   */
  loadCurrentProfile() {
    const profileId = this.getCurrentProfileId();
    const modelId = this.getCurrentModelId();

    // Detect provider from model ID
    const provider = this.detectProvider(modelId);

    // Check what changed
    const profileChanged = profileId !== this.currentProfileId;
    const modelChanged = modelId !== this.currentModelId;
    const providerChanged = provider !== this.currentProvider;

    // Update tracking state
    this.currentProfileId = profileId;
    this.currentModelId = modelId;
    this.currentProvider = provider;

    // Reload if anything changed (or on first load when all are null/default)
    if (profileChanged || modelChanged || providerChanged || !this.currentSchema.length) {
      this.loadSettings();
      this.updateUI();

      const changes = [];
      if (profileChanged) changes.push('profile');
      if (modelChanged) changes.push('model');
      if (providerChanged) changes.push('provider');

      console.log(`⚙️ Settings reloaded (${changes.join(', ')} changed): provider=${provider}, profile=${profileId}, model=${modelId}`);
    }
  }

  /**
   * Load settings for current profile + model
   * Priority: Supabase (via storage manager) > localStorage > legacy localStorage > defaults
   *
   * Storage key structure (Jan 10, 2026 - FIXED):
   * - localStorage: pm-model-settings-{profileId}-{modelId}
   * - Legacy localStorage: pm-model-settings-{profileId} (migrated on first access)
   * - Cloud NEW: metadata.modelSettings[`${profileId}-${modelId}`] (composite key)
   * - Cloud OLD: metadata.modelSettings.models[modelId] (migrate to new)
   * - Cloud LEGACY: flat metadata.modelSettings (migrate to new)
   */
  loadSettings() {
    const modelId = this.currentModelId;
    const profileId = this.currentProfileId;

    // Composite key for new structure
    const compositeKey = `${profileId}-${modelId}`;
    // localStorage keys
    const localStorageKey = `${this.storagePrefix}${profileId}-${modelId}`;
    const legacyLocalKey = `${this.storagePrefix}${profileId}`;

    let loadedFrom = 'defaults';
    let needsMigration = false;

    // Step 1: Try to load from cloud (Supabase source of truth)
    const cloudSettings = this.storageManager?.data?.metadata?.modelSettings;

    if (cloudSettings) {
      // Step 1a: Check NEW structure (composite key)
      if (cloudSettings[compositeKey]) {
        const settings = cloudSettings[compositeKey];
        this.settings = { ...this.defaults, ...settings };
        loadedFrom = 'cloud';

        // Check for schema evolution (new fields added to code)
        const defaultKeys = Object.keys(this.defaults);
        const cloudKeys = Object.keys(settings);
        const newKeys = defaultKeys.filter(k => !cloudKeys.includes(k));
        if (newKeys.length > 0 && this.storageManager?.session) {
          needsMigration = true;
          console.log(`⚙️ New settings detected (${newKeys.join(', ')}), will sync to cloud`);
        }

        console.log(`⚙️ Loaded settings from cloud: ${compositeKey}`);
      }
      // Step 1b: Check OLD structure (models[modelId]) - MIGRATE
      else if (cloudSettings.models && cloudSettings.models[modelId]) {
        const settings = cloudSettings.models[modelId];
        this.settings = { ...this.defaults, ...settings };
        loadedFrom = 'cloud-old';
        needsMigration = true; // Will migrate to composite key structure
        console.log(`⚙️ Migrating OLD cloud structure (models[${modelId}]) to composite key`);
      }
      // Step 1c: Check LEGACY structure (flat settings) - MIGRATE
      else if (!cloudSettings.models && this.hasSettingsProperties(cloudSettings)) {
        // Flat structure with actual settings (not just structure keys)
        this.settings = { ...this.defaults, ...cloudSettings };
        loadedFrom = 'cloud-legacy';
        needsMigration = true;
        console.log(`⚙️ Migrating LEGACY flat cloud settings to composite key`);
      }
    }

    // Step 2: Fall back to localStorage if no cloud data found
    if (loadedFrom === 'defaults') {
      let stored = localStorage.getItem(localStorageKey);

      if (!stored) {
        // Step 2b: Try legacy localStorage key (profile-only)
        stored = localStorage.getItem(legacyLocalKey);
        if (stored) {
          console.log(`⚙️ Found legacy localStorage settings, will migrate`);
        }
      }

      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          this.settings = { ...this.defaults, ...parsed };
          loadedFrom = stored === localStorage.getItem(localStorageKey) ? 'localStorage' : 'localStorage-legacy';

          // If authenticated, sync to cloud
          if (this.storageManager?.session) {
            needsMigration = true;
          }
        } catch (e) {
          console.warn('⚙️ Failed to parse stored settings:', e);
          this.settings = { ...this.defaults };
        }
      } else {
        // Step 3: Use defaults
        this.settings = { ...this.defaults };
      }
    }

    console.log(`⚙️ Loaded settings for ${compositeKey} (from ${loadedFrom}):`, this.settings);

    // Step 4: Migration - sync to cloud with new composite key structure
    if (needsMigration) {
      console.log(`⚙️ Migrating settings to composite key structure`);
      this.syncToStorage();
    }
  }

  /**
   * Helper: Check if an object has actual settings properties (not just structure)
   * Used to detect legacy flat settings vs empty/structure-only objects
   */
  hasSettingsProperties(obj) {
    const settingsKeys = ['temperature', 'maxTokens', 'thinkingEnabled', 'voiceEnabled', 'aiName'];
    return settingsKeys.some(key => key in obj);
  }

  /**
   * Save current settings
   * Saves to localStorage immediately (fast) and debounces Supabase sync
   */
  saveSettings() {
    // Step 1: Save to localStorage immediately (fast, reliable local cache)
    // New key includes modelId for per-model settings
    const key = `${this.storagePrefix}${this.currentProfileId}-${this.currentModelId}`;
    localStorage.setItem(key, JSON.stringify(this.settings));

    // Step 2: Trigger debounced cloud sync
    // This batches rapid changes (e.g., slider drags) into single API call
    this.debouncedSync();

    console.log(`⚙️ Saved settings for profile=${this.currentProfileId}, model=${this.currentModelId} (cloud sync pending)`);
  }

  /**
   * Update all UI elements to reflect current settings
   *
   * Phase 6B-E: Split into static (AI Name, Voice) and dynamic (provider settings)
   */
  updateUI() {
    const { elements, settings } = this;

    // Static: AI Name (all providers)
    if (elements.aiNameInput) {
      elements.aiNameInput.value = settings.aiName || '';
    }

    // Static: Voice settings
    if (elements.voiceEnabledToggle) {
      elements.voiceEnabledToggle.checked = settings.voiceEnabled;
    }
    if (elements.voiceAutoPlayToggle) {
      elements.voiceAutoPlayToggle.checked = settings.voiceAutoPlay;
    }
    if (elements.voiceSpeedSlider) {
      elements.voiceSpeedSlider.value = settings.voiceSpeed;
    }
    if (elements.voiceSpeedValue) {
      elements.voiceSpeedValue.textContent = settings.voiceSpeed.toFixed(1) + 'x';
    }

    // Static: Voice quality settings (Voice I/O B - Pro tier)
    if (elements.sttQualitySelect) {
      elements.sttQualitySelect.value = settings.sttQuality || 'premium';
    }
    if (elements.ttsQualitySelect) {
      elements.ttsQualitySelect.value = settings.ttsQuality || 'premium';
    }

    // Static: Voice visibility
    this.updateVoiceUI();

    // Dynamic: Render provider-specific settings from schema
    this.renderProviderSettings();
  }

  /**
   * Update voice settings UI visibility (Voice I/O A session + Voice I/O B quality)
   * When voice is enabled, show nested options (auto-play, voice selection, speed)
   * When Pro + OpenAI key, also show quality selection dropdowns
   */
  updateVoiceUI() {
    const { elements, settings } = this;
    const showVoiceOptions = settings.voiceEnabled;

    // Check Pro tier capability (requires Pro subscription + OpenAI key)
    const hasProCapability = window.voiceController?.isPro?.() && window.voiceController?.hasOpenAIKey?.();

    // Show/hide nested voice options
    if (elements.voiceAutoPlayField) {
      elements.voiceAutoPlayField.style.display = showVoiceOptions ? 'block' : 'none';
    }
    if (elements.voiceSelectionField) {
      elements.voiceSelectionField.style.display = showVoiceOptions ? 'block' : 'none';
    }
    if (elements.voiceSpeedField) {
      elements.voiceSpeedField.style.display = showVoiceOptions ? 'block' : 'none';
    }

    // Show quality selectors only for Pro users with OpenAI key
    const showQualityOptions = showVoiceOptions && hasProCapability;
    if (elements.sttQualityField) {
      elements.sttQualityField.style.display = showQualityOptions ? 'block' : 'none';
    }
    if (elements.ttsQualityField) {
      elements.ttsQualityField.style.display = showQualityOptions ? 'block' : 'none';
    }

    // Populate voice selection dropdown if not already done
    if (showVoiceOptions && elements.voiceSelectionSelect) {
      this.populateVoiceSelection();
    }
  }

  /**
   * Populate the voice selection dropdown with available voices
   * Based on ttsQuality setting:
   * - 'premium' + Pro capability: OpenAI voices (alloy, echo, fable, onyx, nova, shimmer)
   * - 'standard' or no Pro capability: System voices via SpeechSynthesis API
   * Called when voice is enabled and dropdown needs population
   */
  populateVoiceSelection() {
    const select = this.elements.voiceSelectionSelect;
    if (!select) return;

    // Check Pro tier capability (requires Pro subscription + OpenAI key)
    const hasProCapability = window.voiceController?.isPro?.() && window.voiceController?.hasOpenAIKey?.();

    // Show OpenAI voices when: has capability AND ttsQuality is 'premium'
    const showOpenAIVoices = hasProCapability && this.settings.ttsQuality === 'premium';

    // Clear all options except the default
    while (select.options.length > 1) {
      select.remove(1);
    }

    if (showOpenAIVoices) {
      // Pro tier with premium TTS: Show OpenAI TTS voices
      this.populateOpenAIVoices(select);
    } else if (window.speechSynthesis) {
      // Standard TTS or no Pro capability: Show system voices
      this.populateSystemVoices(select);
    }
  }

  /**
   * Populate dropdown with OpenAI TTS voices (Pro tier)
   */
  populateOpenAIVoices(select) {
    // OpenAI TTS voices
    const openaiVoices = [
      { id: 'alloy', name: 'Alloy (Neutral)' },
      { id: 'echo', name: 'Echo (Male)' },
      { id: 'fable', name: 'Fable (British)' },
      { id: 'onyx', name: 'Onyx (Deep Male)' },
      { id: 'nova', name: 'Nova (Female)' },
      { id: 'shimmer', name: 'Shimmer (Soft Female)' }
    ];

    // Add optgroup for OpenAI voices
    const optgroup = document.createElement('optgroup');
    optgroup.label = 'OpenAI TTS (Pro)';

    openaiVoices.forEach(voice => {
      const option = document.createElement('option');
      option.value = voice.id;
      option.textContent = voice.name;
      optgroup.appendChild(option);
    });

    select.appendChild(optgroup);

    // Set the selected value
    select.value = this.settings.voiceSelection || 'alloy';
    console.log('🎤 Populated OpenAI Pro voices');
  }

  /**
   * Populate dropdown with system voices (Free tier)
   */
  populateSystemVoices(select) {
    const populateOptions = () => {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length === 0) return;

      // Clear options again (async callback may have race)
      while (select.options.length > 1) {
        select.remove(1);
      }

      // Group voices by language for better UX
      const voicesByLang = {};
      voices.forEach(voice => {
        const lang = voice.lang.split('-')[0].toUpperCase();
        if (!voicesByLang[lang]) {
          voicesByLang[lang] = [];
        }
        voicesByLang[lang].push(voice);
      });

      // Add English voices first (most common), then others alphabetically
      const sortedLangs = Object.keys(voicesByLang).sort((a, b) => {
        if (a === 'EN') return -1;
        if (b === 'EN') return 1;
        return a.localeCompare(b);
      });

      sortedLangs.forEach(lang => {
        const optgroup = document.createElement('optgroup');
        optgroup.label = lang;

        voicesByLang[lang].forEach(voice => {
          const option = document.createElement('option');
          option.value = voice.voiceURI;
          option.textContent = `${voice.name}${voice.default ? ' (Default)' : ''}`;
          optgroup.appendChild(option);
        });

        select.appendChild(optgroup);
      });

      // Set the selected value
      select.value = this.settings.voiceSelection || '';
      console.log(`🎤 Populated ${voices.length} system voices`);
    };

    // Voices may load async (especially Chrome)
    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
      populateOptions();
    } else {
      // Wait for voices to load
      window.speechSynthesis.addEventListener('voiceschanged', populateOptions, { once: true });
    }
  }

  /**
   * Get voice settings for the voice controller
   * @returns {Object} Voice settings object
   */
  getVoiceSettings() {
    return {
      enabled: this.settings.voiceEnabled,
      autoPlay: this.settings.voiceAutoPlay,
      voiceURI: this.settings.voiceSelection,
      speed: this.settings.voiceSpeed,
      sttQuality: this.settings.sttQuality || 'premium',
      ttsQuality: this.settings.ttsQuality || 'premium'
    };
  }

  /**
   * Reset all settings to defaults
   */
  resetToDefaults() {
    // Use provider-specific defaults (not just Claude defaults)
    this.settings = {
      ...this.getDefaultsForProvider(this.currentProvider),
      ...this.voiceDefaults
    };
    this.saveSettings();
    this.updateUI();
    console.log(`⚙️ Settings reset to ${this.currentProvider} defaults`);
  }

  /**
   * Get settings formatted for the current provider's API
   * Called by all providers before making API requests
   *
   * @param {string} model - Current model ID
   * @returns {Object} API-ready settings object
   */
  getApiSettings(model) {
    const { settings } = this;
    const provider = this.currentProvider;

    // Universal settings (all providers)
    const apiSettings = {
      max_tokens: settings.maxTokens
    };

    // Add AI name if set (for system prompt personalization)
    if (settings.aiName) {
      apiSettings.aiName = settings.aiName;
    }

    // Provider-specific settings
    switch (provider) {
      case 'claude':
        this._addClaudeSettings(apiSettings, settings, model);
        break;
      case 'openai':
        this._addOpenAISettings(apiSettings, settings, model);
        break;
      case 'gemini':
        this._addGeminiSettings(apiSettings, settings);
        break;
      case 'openrouter':
        this._addOpenRouterSettings(apiSettings, settings);
        break;
      default:
        // Unknown provider: just add universal temperature/topP
        this._addUniversalSamplingSettings(apiSettings, settings);
    }

    return apiSettings;
  }

  /**
   * Add universal temperature/topP settings
   * @private
   */
  _addUniversalSamplingSettings(apiSettings, settings) {
    if (settings.temperature !== undefined && settings.temperature !== 1.0) {
      apiSettings.temperature = settings.temperature;
    }
    if (settings.topP !== undefined && settings.topP !== 1.0 && settings.temperature === 1.0) {
      apiSettings.top_p = settings.topP;
    }
  }

  /**
   * Add Claude-specific API settings
   * @private
   */
  _addClaudeSettings(apiSettings, settings, model) {
    // Extended thinking
    if (settings.thinkingEnabled) {
      apiSettings.thinking = {
        type: 'enabled',
        budget_tokens: settings.budgetTokens
      };
      // Temperature and top_p are NOT compatible with thinking
    } else {
      this._addUniversalSamplingSettings(apiSettings, settings);
    }

    // Effort (Opus 4.5 only)
    if (this.effortSupportedModels.includes(model) && settings.effort) {
      apiSettings.effort = settings.effort;
    }
  }

  /**
   * Add OpenAI-specific API settings
   * @private
   */
  _addOpenAISettings(apiSettings, settings, model) {
    const isOSeries = /^o[1-4]/.test(model);
    const isGPT5 = /^gpt-5/.test(model);

    // o-series and GPT-5: reasoning models, no temperature
    if (isOSeries || isGPT5) {
      if (settings.reasoningEffort) {
        apiSettings.reasoningEffort = settings.reasoningEffort;
      }
      if (isGPT5 && settings.verbosity) {
        apiSettings.verbosity = settings.verbosity;
      }
    } else {
      // GPT-4o and legacy: standard sampling + penalty parameters
      this._addUniversalSamplingSettings(apiSettings, settings);
      if (settings.frequencyPenalty !== undefined && settings.frequencyPenalty !== 0) {
        apiSettings.frequencyPenalty = settings.frequencyPenalty;
      }
      if (settings.presencePenalty !== undefined && settings.presencePenalty !== 0) {
        apiSettings.presencePenalty = settings.presencePenalty;
      }
    }
  }

  /**
   * Add Gemini-specific API settings
   * @private
   */
  _addGeminiSettings(apiSettings, settings) {
    this._addUniversalSamplingSettings(apiSettings, settings);
    if (settings.topK !== undefined && settings.topK !== 40) {
      apiSettings.topK = settings.topK;
    }
  }

  /**
   * Add OpenRouter-specific API settings (OpenAI-compatible format)
   * @private
   */
  _addOpenRouterSettings(apiSettings, settings) {
    // OpenRouter uses OpenAI-compatible format
    this._addUniversalSamplingSettings(apiSettings, settings);
  }

  /**
   * Get the AI name for the current profile
   * Used for personalizing system prompts
   */
  getAiName() {
    return this.settings.aiName || 'Claude';
  }
}

// Export singleton instance
export const modelSettings = new ModelSettings();

// Also expose on window for legacy code
if (typeof window !== 'undefined') {
  window.modelSettings = modelSettings;
}
