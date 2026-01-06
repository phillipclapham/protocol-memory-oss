/**
 * web_search tool definition
 *
 * Searches the web via Tavily API for current information.
 * Used when AI needs recent data, facts, or information beyond training.
 */

export const webSearchTool = {
  name: 'web_search',
  description: 'Search the web for current information. Use this when you need recent data, news, facts, prices, or any information that may have changed since your training. Be specific in your query for better results.',
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'The search query. Be specific and include relevant context for better results.'
      }
    },
    required: ['query']
  }
};

console.log('🔧 web_search tool definition loaded');
