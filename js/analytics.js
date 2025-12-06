/**
 * Analytics - Simple Plausible event tracking
 *
 * Phase 2: Minimal wrapper for custom events
 * No queue stub - all events fire after user interaction when script is loaded
 */

/**
 * Track a custom event in Plausible
 * @param {string} eventName - The event name (must match a Goal in Plausible)
 * @param {Object} [props] - Optional custom properties
 */
function track(eventName, props = null) {
    if (typeof window.plausible === 'function') {
        if (props) {
            window.plausible(eventName, { props });
        } else {
            window.plausible(eventName);
        }
        console.log(`[Analytics] Tracked: ${eventName}`, props || '');
    } else {
        console.warn(`[Analytics] Plausible not loaded, skipped: ${eventName}`);
    }
}

// Attach to window for use by other modules
window.Analytics = {
    track,
    trackSignup: () => track('signup'),
    trackProfileCreated: () => track('profile_created'),
    trackUpgradeShown: () => track('upgrade_shown'),
    trackCheckoutStarted: () => track('checkout_started'),
    trackSubscriptionSuccess: () => track('subscription_success'),
    trackPromptCopied: () => track('prompt_copied'),
    trackPublicProfileViewed: () => track('public_profile_viewed')
};

console.log('✅ Analytics module loaded');
