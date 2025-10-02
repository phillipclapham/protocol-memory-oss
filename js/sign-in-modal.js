/**
 * Sign-In Modal
 * Simple authentication modal for magic link login
 * Sessions 21-23 will add conversion copy and Pro tier messaging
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
        this.modal.innerHTML = `
            <div class="sign-in-header">
                <h3 class="sign-in-title">Sign In to Protocol Memory</h3>
                <button class="sign-in-close" aria-label="Close">&times;</button>
            </div>
            <div class="sign-in-body">
                <p class="sign-in-description">
                    Enter your email to receive a magic link for instant sign-in.
                </p>
                <div class="sign-in-form">
                    <input
                        type="email"
                        class="sign-in-email-input"
                        placeholder="Enter your email"
                        autocomplete="email"
                    />
                    <button class="sign-in-submit-btn">Send Magic Link</button>
                </div>
                <div class="sign-in-message" style="display: none;"></div>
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
        // Close button
        const closeBtn = this.modal.querySelector('.sign-in-close');
        closeBtn.addEventListener('click', () => this.close());

        // Click outside to close
        this.overlay.addEventListener('click', (e) => {
            if (e.target === this.overlay) {
                this.close();
            }
        });

        // ESC key to close
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.overlay.style.display === 'flex') {
                this.close();
            }
        });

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
                // Success! Show message
                this.showMessage('Check your email for the magic link!', 'success');
                this.emailInput.value = '';

                // Auto-close modal after 3 seconds
                setTimeout(() => {
                    this.close();
                }, 3000);
            } else {
                // Error from Supabase
                this.showMessage(result.error || 'Failed to send magic link. Please try again.', 'error');
            }
        } catch (error) {
            console.error('Sign-in error:', error);
            this.showMessage('An error occurred. Please try again.', 'error');
        } finally {
            // Re-enable button
            this.submitBtn.disabled = false;
            this.submitBtn.textContent = 'Send Magic Link';
        }
    }

    show() {
        // Reset form
        this.emailInput.value = '';
        this.hideMessage();
        this.submitBtn.disabled = false;
        this.submitBtn.textContent = 'Send Magic Link';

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
