/**
 * Upgrade Modal
 * Session 24: Conversion flow for free → Pro upgrade
 *
 * Shows when free users try to create additional profiles.
 * Follows sign-in-modal.js pattern.
 */

class UpgradeModal {
    constructor() {
        this.overlay = null;
        this.modal = null;
        this.createModal();
        this.setupEventListeners();
    }

    createModal() {
        // Create overlay
        this.overlay = document.createElement('div');
        this.overlay.className = 'upgrade-overlay';
        this.overlay.style.display = 'none';

        // Create modal
        this.modal = document.createElement('div');
        this.modal.className = 'upgrade-modal';

        this.modal.innerHTML = `
            <div class="upgrade-header">
                <h3 class="upgrade-title">Unlock Unlimited Profiles</h3>
                <button class="upgrade-close" aria-label="Close">&times;</button>
            </div>
            <div class="upgrade-body">
                <p class="upgrade-hook">
                    Your work self and personal self deserve different AI relationships.
                </p>

                <div class="upgrade-benefits">
                    <ul class="upgrade-benefits-list">
                        <li class="upgrade-benefit-item">Different contexts for different you's</li>
                        <li class="upgrade-benefit-item">Instant switching, zero pollution</li>
                        <li class="upgrade-benefit-item">Seeds, contexts, settings—all isolated</li>
                    </ul>
                </div>

                <div class="upgrade-pricing">
                    <button class="upgrade-plan upgrade-plan-monthly" id="upgrade-monthly">
                        <span class="plan-name">Monthly</span>
                        <span class="plan-price">$9.99<span class="plan-period">/mo</span></span>
                    </button>
                    <button class="upgrade-plan upgrade-plan-annual recommended" id="upgrade-annual">
                        <span class="plan-badge">2 months free</span>
                        <span class="plan-name">Annual</span>
                        <span class="plan-price">$99<span class="plan-period">/yr</span></span>
                    </button>
                </div>

                <div class="upgrade-footer">
                    <button class="upgrade-later" id="upgrade-later">Maybe Later</button>
                </div>
            </div>
        `;

        this.overlay.appendChild(this.modal);
        document.body.appendChild(this.overlay);
    }

    setupEventListeners() {
        // Close button
        const closeBtn = this.modal.querySelector('.upgrade-close');
        closeBtn?.addEventListener('click', () => this.close());

        // Backdrop click to close
        this.overlay.addEventListener('click', (e) => {
            if (e.target === this.overlay) {
                this.close();
            }
        });

        // ESC key to close
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.overlay.style.display !== 'none') {
                this.close();
            }
        });

        // Maybe Later button
        const laterBtn = this.modal.querySelector('#upgrade-later');
        laterBtn?.addEventListener('click', () => this.close());

        // Monthly checkout
        const monthlyBtn = this.modal.querySelector('#upgrade-monthly');
        monthlyBtn?.addEventListener('click', async () => {
            await this.handleCheckout('monthly');
        });

        // Annual checkout
        const annualBtn = this.modal.querySelector('#upgrade-annual');
        annualBtn?.addEventListener('click', async () => {
            await this.handleCheckout('annual');
        });
    }

    async handleCheckout(plan) {
        const btn = this.modal.querySelector(plan === 'monthly' ? '#upgrade-monthly' : '#upgrade-annual');
        const originalContent = btn?.innerHTML;

        // Track checkout started
        if (window.Analytics) {
            window.Analytics.trackCheckoutStarted();
        }

        try {
            // Disable buttons and show loading
            this.modal.querySelectorAll('.upgrade-plan').forEach(b => b.disabled = true);
            if (btn) {
                btn.innerHTML = '<span class="plan-loading">Loading...</span>';
            }

            // Call Stripe checkout
            if (plan === 'monthly') {
                await window.stripeManager?.checkoutMonthly();
            } else {
                await window.stripeManager?.checkoutAnnual();
            }
            // Note: checkoutMonthly/Annual redirects, so code below only runs on error
        } catch (error) {
            console.error('💳 Checkout error:', error);

            // Re-enable buttons
            this.modal.querySelectorAll('.upgrade-plan').forEach(b => b.disabled = false);
            if (btn && originalContent) {
                btn.innerHTML = originalContent;
            }

            // Show error (use app toast if available)
            if (window.ProtocolMemoryApp?.showToast) {
                window.ProtocolMemoryApp.showToast('Checkout failed. Please try again.', 3000);
            }
        }
    }

    show() {
        // Reset any loading states
        this.modal.querySelectorAll('.upgrade-plan').forEach(b => b.disabled = false);

        // Show modal
        this.overlay.style.display = 'flex';

        // Trigger animation
        requestAnimationFrame(() => {
            this.overlay.classList.add('visible');
        });

        console.log('💎 Upgrade modal shown');

        // Track upgrade modal shown
        if (window.Analytics) {
            window.Analytics.trackUpgradeShown();
        }
    }

    close() {
        this.overlay.classList.remove('visible');

        setTimeout(() => {
            this.overlay.style.display = 'none';
        }, 200);

        console.log('💎 Upgrade modal closed');
    }
}

// Initialize and expose globally
window.upgradeModal = new UpgradeModal();
console.log('💎 UpgradeModal initialized');
