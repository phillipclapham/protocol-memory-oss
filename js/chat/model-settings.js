/**
 * ModelSettings - Manages AI provider parameters per profile AND per model
 *
 * Model Settings Session: Exposes temperature, max_tokens, thinking, effort, top_p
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
 * Phase C Ready (Dec 30, 2025):
 * - Provider detection from model ID (claude, openai, gemini, openrouter)
 * - Universal defaults (temp, max_tokens, topP) shared across providers
 * - Provider-specific defaults (thinking/effort for Claude, penalties for OpenAI, topK for Gemini)
 * - getDefaultsForProvider() returns combined defaults for any provider
 *
 * API Parameter Notes (Claude, verified Dec 30, 2025):
 * - temperature: 0-1, default 1.0, NOT compatible with thinking
 * - top_p: 0.95-1.0, NOT compatible with temperature (use one or the other)
 * - max_tokens: 1-64000, required
 * - thinking: { type: "enabled", budget_tokens: N } where N >= 1024
 * - effort: Opus 4.5 only, requires beta header "effort-2025-11-24"
 *           Structure: output_config: { effort: "high"|"medium"|"low" }
 */

export class ModelSettings {
  constructor() {
    // Storage key prefix (localStorage cache)
    this.storagePrefix = 'pm-model-settings-';

    // Currently active profile ID
    this.currentProfileId = null;

    // Currently active model ID (for per-model settings)
    this.currentModelId = null;

    // Storage manager reference for Supabase sync
    this.storageManager = null;

    // Debounce timer for Supabase sync (500ms matches other form inputs)
    this.syncTimer = null;
    this.syncDebounceMs = 500;

    // Provider detection patterns (Phase C ready)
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
   */
  init() {
    // Cache DOM elements
    this.elements = {
      // Drawer
      drawer: document.getElementById('model-settings-drawer'),
      openBtn: document.getElementById('chat-settings-btn'),

      // AI Name
      aiNameInput: document.getElementById('ai-name-input'),

      // Temperature
      temperatureField: document.getElementById('temperature-field'),
      temperatureSlider: document.getElementById('temperature-slider'),
      temperatureValue: document.getElementById('temperature-value'),

      // Max Tokens
      maxTokensSlider: document.getElementById('max-tokens-slider'),
      maxTokensValue: document.getElementById('max-tokens-value'),

      // Thinking
      thinkingToggle: document.getElementById('thinking-toggle'),
      budgetTokensField: document.getElementById('budget-tokens-field'),
      budgetTokensSlider: document.getElementById('budget-tokens-slider'),
      budgetTokensValue: document.getElementById('budget-tokens-value'),

      // Effort
      effortSection: document.getElementById('effort-section'),
      effortSelect: document.getElementById('effort-select'),

      // Top P
      topPField: document.getElementById('top-p-field'),
      topPSlider: document.getElementById('top-p-slider'),
      topPValue: document.getElementById('top-p-value'),

      // Reset
      resetBtn: document.getElementById('model-settings-reset'),

      // Voice (Voice I/O A session)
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

    // Bind event handlers
    this.bindEvents();

    // Load settings for current profile
    this.loadCurrentProfile();

    console.log('⚙️ ModelSettings UI initialized');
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
   * Bind event handlers for all form elements
   */
  bindEvents() {
    const { elements } = this;

    // Open drawer button
    if (elements.openBtn) {
      elements.openBtn.addEventListener('click', () => this.openDrawer());
    }

    // AI Name
    if (elements.aiNameInput) {
      elements.aiNameInput.addEventListener('input', (e) => {
        this.settings.aiName = e.target.value;
        this.saveSettings();
      });
    }

    // Temperature slider
    if (elements.temperatureSlider) {
      elements.temperatureSlider.addEventListener('input', (e) => {
        const value = parseFloat(e.target.value);
        this.settings.temperature = value;
        if (elements.temperatureValue) {
          elements.temperatureValue.textContent = value.toFixed(1);
        }
        this.saveSettings();
      });
    }

    // Max Tokens slider
    if (elements.maxTokensSlider) {
      elements.maxTokensSlider.addEventListener('input', (e) => {
        const value = parseInt(e.target.value, 10);
        this.settings.maxTokens = value;
        if (elements.maxTokensValue) {
          elements.maxTokensValue.textContent = value.toLocaleString();
        }
        this.saveSettings();
      });
    }

    // Thinking toggle
    if (elements.thinkingToggle) {
      elements.thinkingToggle.addEventListener('change', (e) => {
        this.settings.thinkingEnabled = e.target.checked;
        this.updateThinkingUI();
        this.saveSettings();
      });
    }

    // Budget tokens slider
    if (elements.budgetTokensSlider) {
      elements.budgetTokensSlider.addEventListener('input', (e) => {
        const value = parseInt(e.target.value, 10);
        this.settings.budgetTokens = value;
        if (elements.budgetTokensValue) {
          elements.budgetTokensValue.textContent = value.toLocaleString();
        }
        this.saveSettings();
      });
    }

    // Effort select
    if (elements.effortSelect) {
      elements.effortSelect.addEventListener('change', (e) => {
        this.settings.effort = e.target.value;
        this.saveSettings();
      });
    }

    // Top P slider
    if (elements.topPSlider) {
      elements.topPSlider.addEventListener('input', (e) => {
        const value = parseFloat(e.target.value);
        this.settings.topP = value;
        if (elements.topPValue) {
          elements.topPValue.textContent = value.toFixed(2);
        }
        this.saveSettings();
      });
    }

    // Reset button
    if (elements.resetBtn) {
      elements.resetBtn.addEventListener('click', () => this.resetToDefaults());
    }

    // Listen for model changes to reload settings (per-model settings)
    // Also updates effort visibility (Opus 4.5 only)
    // Phase 6B-C5: Changed from 'change' event on select to custom 'model-changed' event
    window.addEventListener('model-changed', (e) => {
      const { modelId } = e.detail;
      // Update current model ID tracking
      this.currentModelId = modelId;
      // Reload settings for the new model
      this.loadCurrentProfile();
      // Update effort visibility (Opus 4.5 only)
      this.updateEffortVisibility(modelId);
    });

    // Listen for profile changes to reload settings
    // Phase C: Fixed event name and target (was pm:profilechange on document)
    window.addEventListener('profile-changed', () => {
      this.loadCurrentProfile();
    });

    // Voice enabled toggle (Voice I/O A session)
    if (elements.voiceEnabledToggle) {
      elements.voiceEnabledToggle.addEventListener('change', (e) => {
        this.settings.voiceEnabled = e.target.checked;
        this.updateVoiceUI();
        this.saveSettings();
        // Emit event for voice controller to show/hide buttons
        // Key names must match voice-controller's internal settings (enabled, not voiceEnabled)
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
        // Re-populate voice selection since available voices change with quality
        this.populateVoiceSelection();
        window.dispatchEvent(new CustomEvent('voice-settings-changed', {
          detail: { ttsQuality: this.settings.ttsQuality }
        }));
      });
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
   * Phase 6B-C5: Uses data-model attribute instead of select value
   */
  getCurrentModelId() {
    // First check if we have a tracked model ID (set by model-changed event)
    if (this.currentModelId) {
      return this.currentModelId;
    }
    // Fallback: read from model selector button's data attribute
    const modelSelector = document.getElementById('chat-model-selector');
    if (modelSelector?.dataset?.model) {
      return modelSelector.dataset.model;
    }
    // Fallback to default model
    return 'claude-sonnet-4-5-20250929';
  }

  /**
   * Load settings for the current profile and model
   * Called on profile change, model change, or initialization
   */
  loadCurrentProfile() {
    const profileId = this.getCurrentProfileId();
    const modelId = this.getCurrentModelId();

    // Reload if either profile OR model changed
    if (profileId !== this.currentProfileId || modelId !== this.currentModelId) {
      const contextChanged = profileId !== this.currentProfileId ? 'profile' : 'model';
      this.currentProfileId = profileId;
      this.currentModelId = modelId;
      this.loadSettings();
      this.updateUI();
      console.log(`⚙️ Settings reloaded (${contextChanged} changed): profile=${profileId}, model=${modelId}`);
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
   */
  updateUI() {
    const { elements, settings } = this;

    // AI Name
    if (elements.aiNameInput) {
      elements.aiNameInput.value = settings.aiName || '';
    }

    // Temperature
    if (elements.temperatureSlider) {
      elements.temperatureSlider.value = settings.temperature;
    }
    if (elements.temperatureValue) {
      elements.temperatureValue.textContent = settings.temperature.toFixed(1);
    }

    // Max Tokens
    if (elements.maxTokensSlider) {
      elements.maxTokensSlider.value = settings.maxTokens;
    }
    if (elements.maxTokensValue) {
      elements.maxTokensValue.textContent = settings.maxTokens.toLocaleString();
    }

    // Thinking
    if (elements.thinkingToggle) {
      elements.thinkingToggle.checked = settings.thinkingEnabled;
    }
    if (elements.budgetTokensSlider) {
      elements.budgetTokensSlider.value = settings.budgetTokens;
    }
    if (elements.budgetTokensValue) {
      elements.budgetTokensValue.textContent = settings.budgetTokens.toLocaleString();
    }

    // Effort
    if (elements.effortSelect) {
      elements.effortSelect.value = settings.effort;
    }

    // Top P
    if (elements.topPSlider) {
      elements.topPSlider.value = settings.topP;
    }
    if (elements.topPValue) {
      elements.topPValue.textContent = settings.topP.toFixed(2);
    }

    // Voice settings (Voice I/O A session)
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
    // Voice selection populated separately (needs speechSynthesis.getVoices())

    // Voice quality settings (Voice I/O B - Pro tier)
    if (elements.sttQualitySelect) {
      elements.sttQualitySelect.value = settings.sttQuality || 'premium';
    }
    if (elements.ttsQualitySelect) {
      elements.ttsQualitySelect.value = settings.ttsQuality || 'premium';
    }

    // Update conditional visibility
    this.updateThinkingUI();
    this.updateEffortVisibility();
    this.updateVoiceUI();
  }

  /**
   * Update UI based on thinking toggle state
   * When thinking is enabled:
   * - Show budget tokens field
   * - Disable temperature slider (not compatible)
   */
  updateThinkingUI() {
    const { elements, settings } = this;

    // Show/hide budget tokens
    if (elements.budgetTokensField) {
      elements.budgetTokensField.style.display = settings.thinkingEnabled ? 'block' : 'none';
    }

    // Disable temperature when thinking is enabled
    if (elements.temperatureField) {
      if (settings.thinkingEnabled) {
        elements.temperatureField.classList.add('model-settings__field--disabled');
      } else {
        elements.temperatureField.classList.remove('model-settings__field--disabled');
      }
    }

    if (elements.temperatureSlider) {
      elements.temperatureSlider.disabled = settings.thinkingEnabled;
    }
  }

  /**
   * Update effort section visibility based on current model
   * Phase 6B-C5: Uses data-model attribute instead of select value
   */
  updateEffortVisibility(model) {
    if (!model) {
      model = this.getCurrentModelId();
    }

    const isOpus45 = this.effortSupportedModels.includes(model);

    if (this.elements.effortSection) {
      this.elements.effortSection.style.display = isOpus45 ? 'block' : 'none';
    }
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
    this.settings = { ...this.defaults };
    this.saveSettings();
    this.updateUI();
    console.log('⚙️ Settings reset to defaults');
  }

  /**
   * Get settings formatted for the Claude API
   * Called by claude-provider.js before making API requests
   *
   * @param {string} model - Current model ID
   * @returns {Object} API-ready settings object
   */
  getApiSettings(model) {
    const { settings } = this;
    const apiSettings = {
      max_tokens: settings.maxTokens
    };

    // Add AI name if set (for system prompt personalization)
    if (settings.aiName) {
      apiSettings.aiName = settings.aiName;
    }

    // Extended thinking
    if (settings.thinkingEnabled) {
      apiSettings.thinking = {
        type: 'enabled',
        budget_tokens: settings.budgetTokens
      };
      // Temperature and top_p are NOT compatible with thinking
    } else {
      // Only add temperature if it differs from default
      if (settings.temperature !== 1.0) {
        apiSettings.temperature = settings.temperature;
      }

      // Only add top_p if it differs from default AND temperature is default
      // (can't use both together)
      if (settings.topP !== 1.0 && settings.temperature === 1.0) {
        apiSettings.top_p = settings.topP;
      }
    }

    // Effort (Opus 4.5 only)
    // Always include for Opus to ensure beta header is added by edge function
    // Previous "only if not default" optimization broke the feature entirely
    if (this.effortSupportedModels.includes(model) && settings.effort) {
      apiSettings.effort = settings.effort;
    }

    return apiSettings;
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
