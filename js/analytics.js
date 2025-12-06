/**
 * Analytics Helper - Plausible Integration
 * Session 25: Launch analytics setup
 *
 * Provides a simple wrapper for Plausible custom events.
 * Events tracked:
 *   - signup: New user created account
 *   - profile_created: User created a profile
 *   - upgrade_shown: Upgrade modal displayed
 *   - checkout_started: User clicked checkout button
 *   - subscription_success: Pro subscription activated
 *   - prompt_copied: User copied their prompt
 *   - public_profile_viewed: Someone viewed a public profile
 */

/**
 * Track a custom event in Plausible
 * @param {string} eventName - The event name (e.g., 'signup', 'checkout_started')
 * @param {Object} props - Optional properties to include with the event
 */
function trackEvent(eventName, props = {}) {
    try {
        // Plausible exposes window.plausible when loaded
        if (typeof window.plausible === 'function') {
            window.plausible(eventName, { props });
            console.log(`📊 Analytics: ${eventName}`, props);
        } else {
            // Plausible not loaded (dev environment, ad blocker, etc.)
            console.log(`📊 Analytics (not sent): ${eventName}`, props);
        }
    } catch (error) {
        // Never let analytics break the app
        console.warn('📊 Analytics error:', error);
    }
}

// Expose globally for use across modules
window.trackEvent = trackEvent;

// Also export for ES module usage
export { trackEvent };

console.log('📊 Analytics module initialized');
