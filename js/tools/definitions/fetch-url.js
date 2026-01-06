/**
 * fetch_url tool definition
 *
 * Fetches and extracts readable content from a web page.
 * Used when AI has a specific URL to read (from search results or user-provided).
 */

export const fetchUrlTool = {
  name: 'fetch_url',
  description: 'Fetch and read the content of a web page. Use this when you have a specific URL to read, either from search results or provided by the user. Returns the main text content of the page.',
  parameters: {
    type: 'object',
    properties: {
      url: {
        type: 'string',
        description: 'The full URL to fetch (must start with http:// or https://)'
      }
    },
    required: ['url']
  }
};

console.log('🔧 fetch_url tool definition loaded');
