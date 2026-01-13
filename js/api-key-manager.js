/**
 * API Key Manager (Session 13c)
 * Centralizes API key storage with user scoping for security
 *
 * Problem: API keys in localStorage persist across user logins
 * Solution: Scope keys to user ID, migrate on auth
 */

class ApiKeyManager {
  constructor() {
    // Legacy key names (for migration)
    this.legacyKeys = {
      claude: 'pm-api-key-claude',
      openai: 'openai_api_key',
      gemini: 'pm-api-key-gemini',
      openrouter: 'openrouter_api_key',
      tavily: 'tavily_api_key'
    };

    // Current user ID (set on auth)
    this.userId = null;
  }

  /**
   * Set the current user ID
   * @param {string|null} userId - User ID or null for anonymous
   */
  setUserId(userId) {
    this.userId = userId;
    console.log('🔐 ApiKeyManager: User ID set to', userId ? userId.substring(0, 8) + '...' : 'anonymous');
  }

  /**
   * Get current user ID from Supabase auth
   * @returns {string|null}
   */
  getUserId() {
    if (this.userId) return this.userId;

    // Try to get from Supabase
    try {
      const session = window.ProtocolMemoryApp?.storage?.supabase?.auth?.getSession?.();
      if (session?.data?.session?.user?.id) {
        this.userId = session.data.session.user.id;
        return this.userId;
      }
    } catch (e) {
      // Ignore - user not authenticated
    }

    return null;
  }

  /**
   * Get storage key for user-scoped keys
   * @returns {string}
   */
  getStorageKey() {
    const userId = this.getUserId();
    if (userId) {
      return `pm_api_keys_${userId}`;
    }
    // Fallback for anonymous (shouldn't happen in practice)
    return 'pm_api_keys_anonymous';
  }

  /**
   * Load all keys from user-scoped storage
   * @returns {Object} - Keys object { claude: "...", openai: "...", ... }
   */
  loadKeys() {
    try {
      const stored = localStorage.getItem(this.getStorageKey());
      return stored ? JSON.parse(stored) : {};
    } catch (e) {
      console.error('🔐 ApiKeyManager: Failed to load keys:', e);
      return {};
    }
  }

  /**
   * Save all keys to user-scoped storage
   * @param {Object} keys - Keys object
   */
  saveKeys(keys) {
    try {
      localStorage.setItem(this.getStorageKey(), JSON.stringify(keys));
    } catch (e) {
      console.error('🔐 ApiKeyManager: Failed to save keys:', e);
    }
  }

  /**
   * Get API key for a provider
   * @param {string} provider - Provider name (claude, openai, gemini, openrouter, tavily)
   * @returns {string|null}
   */
  getKey(provider) {
    const keys = this.loadKeys();
    return keys[provider] || null;
  }

  /**
   * Set API key for a provider
   * @param {string} provider - Provider name
   * @param {string} key - API key
   */
  setKey(provider, key) {
    const keys = this.loadKeys();
    if (key) {
      keys[provider] = key;
    } else {
      delete keys[provider];
    }
    this.saveKeys(keys);
    console.log(`🔐 ApiKeyManager: ${key ? 'Set' : 'Removed'} key for ${provider}`);
  }

  /**
   * Remove API key for a provider
   * @param {string} provider - Provider name
   */
  removeKey(provider) {
    this.setKey(provider, null);
  }

  /**
   * Check if a provider has an API key
   * @param {string} provider - Provider name
   * @returns {boolean}
   */
  hasKey(provider) {
    return !!this.getKey(provider);
  }

  /**
   * Migrate legacy keys to user-scoped storage
   * Called on auth (login/signup)
   */
  migrateKeys() {
    const userId = this.getUserId();
    if (!userId) {
      console.log('🔐 ApiKeyManager: No user ID, skipping migration');
      return;
    }

    // Check if already migrated for this user
    const migrationKey = `pm_keys_migrated_${userId}`;
    if (localStorage.getItem(migrationKey)) {
      console.log('🔐 ApiKeyManager: Already migrated for user');
      return;
    }

    // Load existing user-scoped keys (in case they exist)
    const existingKeys = this.loadKeys();
    let migrated = false;

    // Check each legacy key
    for (const [provider, legacyKey] of Object.entries(this.legacyKeys)) {
      // Only migrate if user doesn't already have a key for this provider
      if (!existingKeys[provider]) {
        const legacyValue = localStorage.getItem(legacyKey);
        if (legacyValue) {
          existingKeys[provider] = legacyValue;
          migrated = true;
          console.log(`🔐 ApiKeyManager: Migrated ${provider} key from legacy storage`);
        }
      }
    }

    // Save migrated keys
    if (migrated) {
      this.saveKeys(existingKeys);
    }

    // Mark as migrated
    localStorage.setItem(migrationKey, 'true');

    // Clean up legacy keys (they're now user-scoped)
    // Note: Only remove if migration happened, preserves keys for other users
    if (migrated) {
      this.cleanupLegacyKeys();
    }

    console.log('🔐 ApiKeyManager: Migration complete');
  }

  /**
   * Clean up legacy key storage
   * Called after migration to prevent key leakage
   */
  cleanupLegacyKeys() {
    for (const legacyKey of Object.values(this.legacyKeys)) {
      localStorage.removeItem(legacyKey);
    }
    console.log('🔐 ApiKeyManager: Cleaned up legacy keys');
  }

  /**
   * Get all configured providers
   * @returns {string[]} - Array of provider names that have keys
   */
  getConfiguredProviders() {
    const keys = this.loadKeys();
    return Object.keys(keys).filter(p => keys[p]);
  }
}

// Export singleton instance
window.ApiKeyManager = new ApiKeyManager();
export default window.ApiKeyManager;
