// Protocol Memory - Cloudflare Pages Function
// Session 21e: Public Profile Viewer Routing
// Handles /u/:username routes and serves public-profile.html
//
// Architecture Decision: Using Pages Functions instead of _redirects file
// - Unlimited routes (no 2,100 redirect limit)
// - Scales to millions of users
// - Enables future server-side logic (analytics, SEO injection, etc.)

/**
 * Cloudflare Pages Function for public profile viewer
 *
 * Route: /u/:username
 * Example: /u/phill → serves public-profile.html with username in URL
 *
 * @param {Object} context - Cloudflare Pages Function context
 * @param {Object} context.params - URL parameters (username array from [[username]])
 * @param {Object} context.env - Environment bindings (includes ASSETS)
 * @param {Request} context.request - Incoming request
 * @returns {Response} HTML response or error
 */
export async function onRequest(context) {
  const { params, env, request } = context;

  // Extract username from URL path
  // Catch-all route [[username]] returns array: /u/phill → ["phill"]
  const username = params.username?.[0];

  if (!username) {
    // No username provided - return 404
    return new Response('Profile not found', {
      status: 404,
      headers: { 'Content-Type': 'text/plain' }
    });
  }

  try {
    // Fetch the public-profile.html static file using ASSETS binding
    // Must use clean URL without .html extension (Cloudflare Pages convention)
    const origin = new URL(request.url).origin;
    const htmlRequest = new Request(
      `${origin}/public-profile.html`,
      {
        headers: request.headers,
        method: 'GET'
      }
    );

    const htmlResponse = await env.ASSETS.fetch(htmlRequest);

    if (!htmlResponse.ok) {
      console.error('Failed to fetch public-profile.html:', htmlResponse.status);
      return new Response('Viewer page not found', {
        status: 500,
        headers: { 'Content-Type': 'text/plain' }
      });
    }

    // Return HTML with proper headers
    // The viewer JS will extract username from URL path (/u/phill)
    return new Response(htmlResponse.body, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=300', // 5 min cache
        'X-Protocol-Memory-Username': username, // Debug header
      }
    });

  } catch (error) {
    console.error('Error serving public profile:', error);
    return new Response('Internal server error', {
      status: 500,
      headers: { 'Content-Type': 'text/plain' }
    });
  }
}
