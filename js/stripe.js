/**
 * Stripe Integration Manager
 * Session 23: Payment processing for Pro tier
 *
 * Handles:
 *   - Checkout session creation and redirect
 *   - Customer portal access
 *   - Subscription status checking
 */

class StripeManager {
  constructor() {
    // Don't cache supabase - access window.supabase directly in each method
    // This ensures we always use the fully-initialized client
    this.supabaseUrl = 'https://urfuxifxphtqsrkuoifn.supabase.co';
  }

  // Helper to get supabase client safely
  getSupabase() {
    const client = window.supabase;
    if (!client) {
      console.warn('💳 Supabase client not available');
      return null;
    }
    return client;
  }

  // Price IDs - LIVE MODE
  // IMPORTANT: These must match STRIPE_PRICE_MONTHLY and STRIPE_PRICE_ANNUAL
  // env vars in Supabase Edge Functions (create-checkout-session validates against them)
  static PRICES = {
    MONTHLY: 'price_1Sb88a9v5dsfk74JqC2hqz37',  // $9.99/month
    ANNUAL: 'price_1Sb88z9v5dsfk74JF4zUihJn',   // $99/year
  };

  /**
   * Create checkout session and redirect to Stripe
   * @param {string} priceId - Stripe price ID
   */
  async checkout(priceId) {
    try {
      console.log('💳 Starting checkout for price:', priceId);

      // Session 25: Track checkout started
      const plan = priceId === StripeManager.PRICES.ANNUAL ? 'annual' : 'monthly';
      if (window.trackEvent) {
        window.trackEvent('checkout_started', { plan: plan });
      }

      const supabase = this.getSupabase();
      if (!supabase) {
        throw new Error('Supabase not ready. Please refresh and try again.');
      }

      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        throw new Error('Not authenticated. Please sign in first.');
      }

      const response = await fetch(`${this.supabaseUrl}/functions/v1/create-checkout-session`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ priceId }),
      });

      const data = await response.json();

      if (!response.ok) {
        console.error('💳 Checkout error:', data);
        throw new Error(data.error || 'Failed to create checkout session');
      }

      console.log('✅ Checkout session created, redirecting...');

      // Redirect to Stripe Checkout
      window.location.href = data.url;

    } catch (error) {
      console.error('💳 Checkout error:', error);
      throw error;
    }
  }

  /**
   * Start monthly subscription checkout ($9.99/month)
   */
  async checkoutMonthly() {
    return this.checkout(StripeManager.PRICES.MONTHLY);
  }

  /**
   * Start annual subscription checkout ($99/year)
   */
  async checkoutAnnual() {
    return this.checkout(StripeManager.PRICES.ANNUAL);
  }

  /**
   * Open Stripe Customer Portal for subscription management
   */
  async openPortal() {
    try {
      console.log('🔗 Opening customer portal...');

      const supabase = this.getSupabase();
      if (!supabase) {
        throw new Error('Supabase not ready. Please refresh and try again.');
      }

      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        throw new Error('Not authenticated. Please sign in first.');
      }

      const response = await fetch(`${this.supabaseUrl}/functions/v1/create-portal-session`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
      });

      const data = await response.json();

      if (!response.ok) {
        console.error('🔗 Portal error:', data);
        throw new Error(data.error || 'Failed to create portal session');
      }

      console.log('✅ Portal session created, redirecting...');

      // Redirect to Stripe Customer Portal
      window.location.href = data.url;

    } catch (error) {
      console.error('🔗 Portal error:', error);
      throw error;
    }
  }

  /**
   * Get current user's subscription from database
   * @returns {Object|null} Subscription object or null if none/error
   */
  async getSubscription() {
    try {
      const supabase = this.getSupabase();
      if (!supabase) {
        return null;
      }

      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        return null; // Not logged in, no subscription
      }

      const { data, error } = await supabase
        .from('subscriptions')
        .select('*')
        .eq('user_id', session.user.id)
        .maybeSingle(); // Use maybeSingle to avoid errors on no rows

      if (error) {
        // Log but don't throw - return null to indicate no subscription
        console.warn('📋 Subscription query issue:', error.message || error);
        return null;
      }

      return data;
    } catch (error) {
      console.error('📋 Subscription error:', error);
      return null;
    }
  }

  /**
   * Check if current user has active Pro subscription
   * @returns {boolean} True if user is Pro, false otherwise (including on errors)
   */
  async isPro() {
    try {
      const subscription = await this.getSubscription();
      const result = subscription?.status === 'active' || subscription?.status === 'trialing';
      console.log('💳 isPro check:', result, subscription?.status || 'no subscription');
      return result;
    } catch (error) {
      console.warn('💳 isPro check failed, defaulting to false:', error);
      return false; // Safe default: not Pro
    }
  }

  /**
   * Get subscription tier info for UI display
   * @returns {Object} Tier info with status, name, and features
   */
  async getTierInfo() {
    const subscription = await this.getSubscription();

    if (!subscription || subscription.status !== 'active') {
      return {
        tier: 'free',
        name: 'Free',
        isPro: false,
        maxProfiles: 1,
        features: ['1 profile', 'Full cloud sync', 'Public profile', 'All features'],
      };
    }

    const isAnnual = subscription.stripe_price_id === StripeManager.PRICES.ANNUAL;

    return {
      tier: 'pro',
      name: 'Pro',
      isPro: true,
      isAnnual: isAnnual,
      maxProfiles: 999,
      currentPeriodEnd: subscription.current_period_end,
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
      features: ['Unlimited profiles', 'Full cloud sync', 'Public profile', 'All features', 'Priority support', 'Early access'],
    };
  }
}

// Initialize and expose globally
window.StripeManager = StripeManager;
window.stripeManager = new StripeManager();

console.log('💳 StripeManager initialized');
