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
    this.supabase = window.supabase;
    // Get Supabase URL from the client (it's stored internally)
    this.supabaseUrl = this.supabase?.supabaseUrl || 'https://urfuxifxphtqsrkuoifn.supabase.co';
  }

  // Price IDs - Test mode
  // TODO: Update these for production when ready
  static PRICES = {
    MONTHLY: 'price_1Sb3698JKwnHKo5TfXIJpUjE',  // $9.99/month
    ANNUAL: 'price_1Sb36T8JKwnHKo5T100m2X4O',   // $99/year
  };

  /**
   * Create checkout session and redirect to Stripe
   * @param {string} priceId - Stripe price ID
   */
  async checkout(priceId) {
    try {
      console.log('💳 Starting checkout for price:', priceId);

      const session = await this.supabase.auth.getSession();
      if (!session.data.session) {
        throw new Error('Not authenticated. Please sign in first.');
      }

      const response = await fetch(`${this.supabaseUrl}/functions/v1/create-checkout-session`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.data.session.access_token}`,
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

      const session = await this.supabase.auth.getSession();
      if (!session.data.session) {
        throw new Error('Not authenticated. Please sign in first.');
      }

      const response = await fetch(`${this.supabaseUrl}/functions/v1/create-portal-session`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.data.session.access_token}`,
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
   * @returns {Object|null} Subscription object or null if none
   */
  async getSubscription() {
    try {
      // Check if user is authenticated first
      const { data: { session } } = await this.supabase.auth.getSession();
      if (!session) {
        return null; // Not logged in, no subscription
      }

      const { data, error } = await this.supabase
        .from('subscriptions')
        .select('*')
        .eq('user_id', session.user.id) // Explicit filter (belt + suspenders with RLS)
        .single();

      // PGRST116 = no rows found (normal for free users)
      if (error && error.code !== 'PGRST116') {
        console.error('📋 Subscription fetch error:', error);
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
   * @returns {boolean} True if user is Pro
   */
  async isPro() {
    const subscription = await this.getSubscription();
    return subscription?.status === 'active' || subscription?.status === 'trialing';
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
