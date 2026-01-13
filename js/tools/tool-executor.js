/**
 * ToolExecutor - Executes tools via Supabase Edge Functions
 *
 * Each tool maps to an edge function endpoint.
 * BYOK: User's API keys (e.g., Tavily) stored in localStorage.
 */

// Supabase configuration (matches claude-provider.js)
const SUPABASE_URL = 'https://urfuxifxphtqsrkuoifn.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVyZnV4aWZ4cGh0cXNya3VvaWZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTgwNTY5NzUsImV4cCI6MjA3MzYzMjk3NX0.i_OioOUbgn6BN-38-ps26siSY4_iRH6Ac3boAHywPng';

// Tool → Edge Function mapping
const TOOL_ENDPOINTS = {
  'web_search': `${SUPABASE_URL}/functions/v1/tool-web-search`,
  'fetch_url': `${SUPABASE_URL}/functions/v1/tool-fetch-url`
};

// Session 13c: BYOK keys now handled by ApiKeyManager for user-scoped storage

export class ToolExecutor {
  constructor() {
    this.endpoints = TOOL_ENDPOINTS;
  }

  /**
   * Execute a tool by name
   * @param {string} name - Tool name (e.g., 'web_search')
   * @param {Object} input - Tool input parameters
   * @returns {Promise<Object>} - Tool result or error object
   */
  async execute(name, input) {
    const endpoint = this.endpoints[name];
    if (!endpoint) {
      console.error(`🔧 Unknown tool: ${name}`);
      return {
        error: true,
        message: `Unknown tool: ${name}. Available tools: ${Object.keys(this.endpoints).join(', ')}`
      };
    }

    console.log(`🔧 Executing tool: ${name}`, input);

    // Build request body with any required API keys
    const body = this._buildRequestBody(name, input);
    if (body.error) {
      return body; // Return error if key is missing
    }

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SUPABASE_ANON_KEY}`
        },
        body: JSON.stringify(body)
      });

      const result = await response.json();

      if (!response.ok) {
        console.error(`🔧 Tool ${name} failed:`, result);
        return {
          error: true,
          message: result.error || `Tool execution failed: ${response.status}`
        };
      }

      console.log(`🔧 Tool ${name} completed successfully`);
      return result;

    } catch (error) {
      console.error(`🔧 Tool ${name} error:`, error);
      return {
        error: true,
        message: error.message || 'Tool execution failed due to network error'
      };
    }
  }

  /**
   * Build request body with required API keys
   * @param {string} name - Tool name
   * @param {Object} input - Tool input
   * @returns {Object} - Request body or error
   */
  _buildRequestBody(name, input) {
    const body = { ...input };

    // web_search requires Tavily API key
    if (name === 'web_search') {
      const tavilyKey = this.getTavilyKey();
      if (!tavilyKey) {
        return {
          error: true,
          message: 'Web search requires a Tavily API key. Add one in Settings → Account Settings → Chat API Keys.'
        };
      }
      body.apiKey = tavilyKey;
    }

    return body;
  }

  // ===========================================================================
  // Tavily API Key Management
  // ===========================================================================

  /**
   * Get Tavily API key from user-scoped storage (Session 13c)
   * @returns {string|null}
   */
  getTavilyKey() {
    return window.ApiKeyManager?.getKey('tavily') || null;
  }

  /**
   * Set Tavily API key in user-scoped storage (Session 13c)
   * @param {string} key - The API key
   */
  setTavilyKey(key) {
    window.ApiKeyManager?.setKey('tavily', key);
  }

  /**
   * Remove Tavily API key from storage
   */
  removeTavilyKey() {
    window.ApiKeyManager?.removeKey('tavily');
  }

  /**
   * Check if Tavily API key is configured
   * @returns {boolean}
   */
  hasTavilyKey() {
    return !!this.getTavilyKey();
  }

  /**
   * Validate Tavily API key format
   * @param {string} key - Key to validate
   * @returns {boolean}
   */
  isValidTavilyKeyFormat(key) {
    return typeof key === 'string' && key.startsWith('tvly-');
  }

  /**
   * Validate Tavily API key by making a test request
   * @param {string} key - Key to validate
   * @returns {Promise<{valid: boolean, error?: string}>}
   */
  async validateTavilyKey(key) {
    if (!this.isValidTavilyKeyFormat(key)) {
      return { valid: false, error: 'Invalid key format. Tavily keys start with tvly-' };
    }

    try {
      const response = await fetch(this.endpoints['web_search'], {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SUPABASE_ANON_KEY}`
        },
        body: JSON.stringify({
          query: 'test',
          apiKey: key,
          maxResults: 1
        })
      });

      if (response.ok) {
        return { valid: true };
      }

      const error = await response.json();
      return { valid: false, error: error.error || 'Validation failed' };

    } catch (error) {
      return { valid: false, error: 'Network error during validation' };
    }
  }

  // ===========================================================================
  // Tool Availability
  // ===========================================================================

  /**
   * Check which tools are available (have required API keys)
   * @returns {Object} - { toolName: { available: boolean, reason?: string } }
   */
  getToolAvailability() {
    return {
      'web_search': {
        available: this.hasTavilyKey(),
        reason: this.hasTavilyKey() ? null : 'Requires Tavily API key'
      },
      'fetch_url': {
        available: true,
        reason: null
      }
    };
  }

  /**
   * Get list of available tool names
   * @returns {Array<string>}
   */
  getAvailableTools() {
    const availability = this.getToolAvailability();
    return Object.entries(availability)
      .filter(([, info]) => info.available)
      .map(([name]) => name);
  }
}

// Singleton instance
export const toolExecutor = new ToolExecutor();

// Global access for compatibility
window.toolExecutor = toolExecutor;

console.log('🔧 ToolExecutor loaded');
