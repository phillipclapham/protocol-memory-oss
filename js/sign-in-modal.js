/**
 * Sign-In Modal
 * Conversion-optimized authentication modal
 * Session 22I: Enhanced with value prop and Pro tier messaging
 */

class SignInModal {
    constructor() {
        this.modal = null;
        this.overlay = null;
        this.emailInput = null;
        this.submitBtn = null;
        this.messageElement = null;
        this.createModal();
        this.setupEventListeners();
    }

    createModal() {
        // Create overlay
        this.overlay = document.createElement('div');
        this.overlay.className = 'sign-in-overlay';
        this.overlay.style.display = 'none';

        // Create modal container
        this.modal = document.createElement('div');
        this.modal.className = 'sign-in-modal';
        // Non-dismissible modal: Auth is required to use the app
        // Close button removed - modal can only be closed programmatically after auth succeeds
        // Mobile-first structure: Action above the fold, details below
        // Users on mobile see: Hook → Form → Button (everything needed to convert)
        // Scroll for: Benefits, Warning, Pro callout (supporting content)
        this.modal.innerHTML = `
            <div class="sign-in-header">
                <h3 class="sign-in-title">✨ Your AI Context Layer <span class="sign-in-beta-badge">BETA</span></h3>
            </div>
            <div class="sign-in-body">
                <p class="sign-in-hook">Unlike ChatGPT's memory, this is <strong>your</strong> context—portable across any AI, controlled entirely by you.</p>

                <!-- ACTION FIRST: Form at top for mobile conversion -->
                <div class="sign-in-form">
                    <p class="sign-in-description">
                        Enter your email to get started. No password needed—we'll send a magic link.
                    </p>

                    <input
                        type="email"
                        class="sign-in-email-input"
                        placeholder="Enter your email"
                        autocomplete="email"
                    />

                    <button class="sign-in-submit-btn">Reserve Your Spot</button>

                    <div class="sign-in-checkbox-group">
                        <label class="sign-in-checkbox-label">
                            <input type="checkbox" class="sign-in-notify-checkbox" checked />
                            <span>Notify me when Protocol Memory launches</span>
                        </label>
                    </div>

                    <div class="sign-in-legal">
                        <p>By signing up, you agree to our <a href="/legal/terms.html" target="_blank">Terms</a> and <a href="/legal/privacy.html" target="_blank">Privacy Policy</a>.</p>
                    </div>
                </div>

                <div class="sign-in-message" style="display: none;"></div>

                <!-- SUPPORTING CONTENT: Below the fold on mobile, visible on desktop -->
                <div class="sign-in-details">
                    <div class="sign-in-benefits">
                        <p class="sign-in-benefits-title"><strong>Free Forever:</strong></p>
                        <ul class="sign-in-benefits-list">
                            <li class="sign-in-benefit-item">Works with ANY AI (Claude, GPT, Gemini, local models)</li>
                            <li class="sign-in-benefit-item">Same conversation, any device, any browser</li>
                            <li class="sign-in-benefit-item">You control what's in your context</li>
                        </ul>
                    </div>

                    <div class="sign-in-warning">
                        <p class="sign-in-warning-text">
                            🚧 <strong>Beta:</strong> Features may change before launch.
                        </p>
                    </div>

                    <div class="sign-in-pro-callout">
                        <p class="sign-in-pro-text">
                            <strong>💎 Pro:</strong> Unlimited profiles
                            <span class="sign-in-pro-price">→ $9.99/mo</span>
                        </p>
                    </div>
                </div>
            </div>
        `;

        this.overlay.appendChild(this.modal);
        document.body.appendChild(this.overlay);

        // Store references to key elements
        this.emailInput = this.modal.querySelector('.sign-in-email-input');
        this.submitBtn = this.modal.querySelector('.sign-in-submit-btn');
        this.messageElement = this.modal.querySelector('.sign-in-message');
    }

    setupEventListeners() {
        // Non-dismissible modal: No close button, backdrop click, or ESC key handlers
        // Auth is required - modal can only be closed programmatically after auth succeeds

        // Submit button
        this.submitBtn.addEventListener('click', () => this.handleSubmit());

        // Enter key in email input
        this.emailInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.handleSubmit();
            }
        });
    }

    validateEmail(email) {
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    }

    showMessage(message, type = 'info') {
        this.messageElement.textContent = message;
        this.messageElement.className = `sign-in-message ${type}`;
        this.messageElement.style.display = 'block';
    }

    hideMessage() {
        this.messageElement.style.display = 'none';
    }

    async handleSubmit() {
        const email = this.emailInput.value.trim();
        const notifyCheckbox = this.modal.querySelector('.sign-in-notify-checkbox');
        const notifyOnLaunch = notifyCheckbox?.checked ?? true; // Default to true if checkbox not found

        // Validate email
        if (!email) {
            this.showMessage('Please enter your email address', 'error');
            this.emailInput.focus();
            return;
        }

        if (!this.validateEmail(email)) {
            this.showMessage('Please enter a valid email address', 'error');
            this.emailInput.focus();
            return;
        }

        // Disable button and show loading state
        this.submitBtn.disabled = true;
        this.submitBtn.textContent = 'Sending...';
        this.hideMessage();

        try {
            // Get auth manager from global window object
            const authManager = window.ProtocolMemoryApp?.authManager;

            if (!authManager) {
                throw new Error('Authentication system not available');
            }

            // Send magic link
            const result = await authManager.sendMagicLink(email);

            if (result.success) {
                // Store notification preference for processing after login
                if (notifyOnLaunch) {
                    localStorage.setItem('pending-notification-preference', 'true');
                }

                // Success! Show enhanced message
                // Modal stays open - user must click magic link to authenticate
                // This prevents the "can interact but not authenticated" state
                this.showMessage('✅ Magic link sent! Check your inbox (and spam folder). Click the link to sign in.', 'success');
                this.emailInput.value = '';
                // Re-enable button so user can try different email if they mistyped
                this.submitBtn.disabled = false;
                this.submitBtn.textContent = 'Resend Link';
            } else {
                // Error from Supabase - reset button
                this.showMessage(result.error || 'Failed to send magic link. Please try again.', 'error');
                this.submitBtn.disabled = false;
                this.submitBtn.textContent = 'Reserve Your Spot';
            }
        } catch (error) {
            console.error('Sign-in error:', error);
            this.showMessage('An error occurred. Please try again.', 'error');
            // Only reset button on error (success case keeps "Check Your Email")
            this.submitBtn.disabled = false;
            this.submitBtn.textContent = 'Reserve Your Spot';
        }
    }

    show() {
        // Reset form
        this.emailInput.value = '';
        this.hideMessage();
        this.submitBtn.disabled = false;
        this.submitBtn.textContent = 'Reserve Your Spot';

        // Show modal
        this.overlay.style.display = 'flex';

        // Trigger animation
        setTimeout(() => {
            this.overlay.classList.add('visible');
        }, 10);

        // Focus email input
        setTimeout(() => {
            this.emailInput.focus();
        }, 100);
    }

    close() {
        // Hide with animation
        this.overlay.classList.remove('visible');

        setTimeout(() => {
            this.overlay.style.display = 'none';
        }, 200);
    }
}

// Initialize and expose globally
window.signInModal = new SignInModal();
