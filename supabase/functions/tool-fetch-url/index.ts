// Protocol Memory - Tool: Fetch URL (Content Extraction)
// Tool Infrastructure Part B: Edge function to fetch and extract readable content from URLs
// Uses deno_dom for HTML parsing

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { DOMParser } from 'https://deno.land/x/deno_dom@v0.1.46/deno-dom-wasm.ts'

// CORS headers - match existing edge functions
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// Content limits
const MAX_CONTENT_LENGTH = 50000; // ~50KB, roughly 12k tokens
const FETCH_TIMEOUT_MS = 15000;   // 15 second timeout for slow sites

// Request interface
interface FetchRequest {
  url: string;
}

// Validate URL format
function isValidUrl(urlString: string): URL | null {
  try {
    const url = new URL(urlString);
    // Only allow http/https
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

// Remove unwanted elements from the DOM
function removeUnwantedElements(doc: Document): void {
  const selectorsToRemove = [
    'script',
    'style',
    'noscript',
    'iframe',
    'nav',
    'header',
    'footer',
    'aside',
    'form',
    '.sidebar',
    '.navigation',
    '.nav',
    '.menu',
    '.comments',
    '.comment',
    '.ads',
    '.ad',
    '.advertisement',
    '.social-share',
    '.share-buttons',
    '.related-posts',
    '.related-articles',
    '.newsletter',
    '.popup',
    '.modal',
    '.cookie-banner',
    '.cookie-consent',
    '[role="navigation"]',
    '[role="banner"]',
    '[role="complementary"]',
    '[role="contentinfo"]',
    '[aria-hidden="true"]'
  ];

  selectorsToRemove.forEach(selector => {
    try {
      const elements = doc.querySelectorAll(selector);
      elements.forEach((el: Element) => el.remove());
    } catch {
      // Some selectors may not work on all docs, ignore errors
    }
  });
}

// Find the main content area of the page
function findMainContent(doc: Document): Element | null {
  // Try common content selectors in order of specificity
  const contentSelectors = [
    'article',
    'main',
    '[role="main"]',
    '.post-content',
    '.article-content',
    '.entry-content',
    '.content',
    '.post',
    '.article',
    '#content',
    '#main',
    '#article'
  ];

  for (const selector of contentSelectors) {
    const element = doc.querySelector(selector);
    if (element && element.textContent && element.textContent.trim().length > 100) {
      return element;
    }
  }

  // Fallback to body
  return doc.body;
}

// Clean up extracted text
function cleanText(text: string): string {
  return text
    // Normalize whitespace
    .replace(/[\t\r]+/g, ' ')
    // Collapse multiple spaces
    .replace(/ +/g, ' ')
    // Collapse multiple newlines (preserve paragraph breaks)
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    // Trim each line
    .split('\n')
    .map(line => line.trim())
    .join('\n')
    // Final trim
    .trim();
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  // Only allow POST
  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: 'Method not allowed' }),
      { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  try {
    // Parse request body
    const body: FetchRequest = await req.json();

    // Validate URL
    if (!body.url || typeof body.url !== 'string') {
      return new Response(
        JSON.stringify({ error: 'url is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const parsedUrl = isValidUrl(body.url);
    if (!parsedUrl) {
      return new Response(
        JSON.stringify({ error: 'Invalid URL format. Must be a valid http or https URL.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('📄 Fetching URL:', parsedUrl.hostname + parsedUrl.pathname.substring(0, 50));

    // Fetch the URL with timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetch(body.url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; ProtocolMemory/1.0; +https://protocolmemory.com)',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5'
        },
        signal: controller.signal
      });
    } catch (fetchError) {
      clearTimeout(timeoutId);

      if (fetchError instanceof Error && fetchError.name === 'AbortError') {
        return new Response(
          JSON.stringify({ error: 'Request timed out. The website may be too slow to respond.' }),
          { status: 408, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      console.error('❌ Fetch error:', fetchError);
      return new Response(
        JSON.stringify({ error: `Failed to fetch URL: ${fetchError instanceof Error ? fetchError.message : 'Unknown error'}` }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    clearTimeout(timeoutId);

    // Handle non-OK responses
    if (!response.ok) {
      console.error('❌ URL returned error:', response.status);
      return new Response(
        JSON.stringify({ error: `URL returned error: ${response.status} ${response.statusText}` }),
        { status: response.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Check content type
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
      // For non-HTML content, return a simple message
      return new Response(
        JSON.stringify({
          url: body.url,
          title: parsedUrl.hostname,
          content: `[This URL contains non-HTML content: ${contentType}. Unable to extract text.]`,
          contentLength: 0,
          truncated: false,
          fetchedAt: new Date().toISOString()
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get HTML content
    const html = await response.text();

    // Parse HTML
    const doc = new DOMParser().parseFromString(html, 'text/html');
    if (!doc) {
      return new Response(
        JSON.stringify({ error: 'Failed to parse page content' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Extract title
    const title = doc.querySelector('title')?.textContent?.trim() ||
                  doc.querySelector('h1')?.textContent?.trim() ||
                  doc.querySelector('meta[property="og:title"]')?.getAttribute('content') ||
                  parsedUrl.hostname;

    // Remove unwanted elements
    removeUnwantedElements(doc);

    // Find main content
    const mainContent = findMainContent(doc);

    // Extract and clean text
    let content = mainContent?.textContent || '';
    content = cleanText(content);

    // Truncate if too long
    let truncated = false;
    if (content.length > MAX_CONTENT_LENGTH) {
      content = content.substring(0, MAX_CONTENT_LENGTH);
      // Try to break at a sentence or paragraph boundary
      const lastPeriod = content.lastIndexOf('.');
      const lastNewline = content.lastIndexOf('\n');
      const breakPoint = Math.max(lastPeriod, lastNewline);
      if (breakPoint > MAX_CONTENT_LENGTH * 0.8) { // Only if we don't lose too much
        content = content.substring(0, breakPoint + 1);
      }
      content += '\n\n[Content truncated due to length...]';
      truncated = true;
    }

    console.log('✅ URL content extracted:', {
      title: title.substring(0, 50),
      contentLength: content.length,
      truncated
    });

    return new Response(
      JSON.stringify({
        url: body.url,
        title,
        content,
        contentLength: content.length,
        truncated,
        fetchedAt: new Date().toISOString()
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('💥 tool-fetch-url error:', error);

    // Handle JSON parse errors
    if (error instanceof SyntaxError) {
      return new Response(
        JSON.stringify({ error: 'Invalid request body. Expected JSON.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ error: 'Failed to fetch or parse URL' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
