/**
 * ToolRegistry - Manages available tools for AI providers
 *
 * Tools are registered with a universal format and translated
 * to provider-specific formats on demand.
 *
 * Universal Format:
 * {
 *   name: 'tool_name',
 *   description: 'What the tool does',
 *   parameters: {
 *     type: 'object',
 *     properties: { ... },
 *     required: [...]
 *   }
 * }
 */

import { webSearchTool } from './definitions/web-search.js';
import { fetchUrlTool } from './definitions/fetch-url.js';

export class ToolRegistry {
  constructor() {
    this.tools = new Map();
    this._registerDefaultTools();
  }

  /**
   * Register default tools on construction
   */
  _registerDefaultTools() {
    this.register(webSearchTool);
    this.register(fetchUrlTool);
  }

  /**
   * Register a tool definition
   * @param {Object} tool - Universal tool definition
   * @throws {Error} if tool is missing required fields
   */
  register(tool) {
    if (!tool.name || !tool.description || !tool.parameters) {
      throw new Error('Tool must have name, description, and parameters');
    }
    this.tools.set(tool.name, tool);
    console.log(`🔧 Tool registered: ${tool.name}`);
  }

  /**
   * Unregister a tool by name
   * @param {string} name - Tool name
   */
  unregister(name) {
    if (this.tools.has(name)) {
      this.tools.delete(name);
      console.log(`🔧 Tool unregistered: ${name}`);
    }
  }

  /**
   * Get a tool by name
   * @param {string} name - Tool name
   * @returns {Object|undefined}
   */
  get(name) {
    return this.tools.get(name);
  }

  /**
   * Get all registered tools in universal format
   * @returns {Array<Object>}
   */
  getAll() {
    return Array.from(this.tools.values());
  }

  /**
   * Get tools formatted for a specific provider
   * @param {string} providerId - 'claude', 'openai', 'gemini'
   * @returns {Array<Object>} - Provider-specific tool format
   */
  getForProvider(providerId) {
    const tools = this.getAll();

    switch (providerId) {
      case 'claude':
        return this._formatForClaude(tools);
      case 'openai':
        return this._formatForOpenAI(tools);
      case 'gemini':
        return this._formatForGemini(tools);
      case 'openrouter':
        // OpenRouter uses OpenAI-compatible format
        return this._formatForOpenAI(tools);
      default:
        console.warn(`🔧 Unknown provider: ${providerId}, returning universal format`);
        return tools;
    }
  }

  /**
   * Format tools for Claude/Anthropic API
   * Claude uses: { name, description, input_schema }
   */
  _formatForClaude(tools) {
    return tools.map(t => ({
      name: t.name,
      description: t.description,
      input_schema: t.parameters
    }));
  }

  /**
   * Format tools for OpenAI API
   * OpenAI uses: { type: 'function', function: { name, description, parameters } }
   */
  _formatForOpenAI(tools) {
    return tools.map(t => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters
      }
    }));
  }

  /**
   * Format tools for Gemini API
   * Gemini uses: { functionDeclarations: [{ name, description, parameters }] }
   */
  _formatForGemini(tools) {
    return [{
      functionDeclarations: tools.map(t => ({
        name: t.name,
        description: t.description,
        parameters: t.parameters
      }))
    }];
  }

  /**
   * Check if any tools are registered
   * @returns {boolean}
   */
  hasTools() {
    return this.tools.size > 0;
  }

  /**
   * Get count of registered tools
   * @returns {number}
   */
  count() {
    return this.tools.size;
  }

  /**
   * Get list of tool names
   * @returns {Array<string>}
   */
  getNames() {
    return Array.from(this.tools.keys());
  }
}

// Singleton instance
export const toolRegistry = new ToolRegistry();

// Global access for compatibility
window.toolRegistry = toolRegistry;

console.log(`🔧 ToolRegistry loaded with ${toolRegistry.count()} tools: ${toolRegistry.getNames().join(', ')}`);
