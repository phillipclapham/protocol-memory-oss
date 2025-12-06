/**
 * Welcome Pro Modal
 * Session 24: Post-upgrade celebration modal
 *
 * Shows after successful Stripe checkout to:
 * - Validate purchase decision
 * - Guide to immediate value (create profile)
 */

class WelcomeProModal {
    constructor() {
        this.overlay = null;
        this.modal = null;
        this.createModal();
        this.setupEventListeners();
    }

    createModal() {
        // Create overlay
        this.overlay = document.createElement('div');
        this.overlay.className = 'welcome-pro-overlay';
        this.overlay.style.display = 'none';

        // Create modal
        this.modal = document.createElement('div');
        this.modal.className = 'welcome-pro-modal';

        this.modal.innerHTML = `
            <div class="welcome-pro-header">
                <span class="welcome-pro-emoji">🎉</span>
                <h3 class="welcome-pro-title">Welcome to Pro!</h3>
            </div>
            <div class="welcome-pro-body">
                <p class="welcome-pro-subtitle">Unlimited profiles unlocked</p>

                <div class="welcome-pro-benefits">
                    <ul class="welcome-pro-list">
                        <li class="welcome-pro-item">Create profiles for work, personal, creative</li>
                        <li class="welcome-pro-item">Full cloud sync across all devices</li>
                        <li class="welcome-pro-item">Priority support</li>
                    </ul>
                </div>

                <div class="welcome-pro-actions">
                    <button class="welcome-pro-primary" id="welcome-create-profile">
                        Create Your First New Profile
                    </button>
                    <button class="welcome-pro-secondary" id="welcome-later">
                        Explore Later
                    </button>
                </div>
            </div>
        `;

        this.overlay.appendChild(this.modal);
        document.body.appendChild(this.overlay);
    }

    setupEventListeners() {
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

        // Create Profile button
        const createBtn = this.modal.querySelector('#welcome-create-profile');
        createBtn?.addEventListener('click', () => {
            this.close();
            // Open profile creation dialog
            setTimeout(() => {
                window.ProtocolMemoryApp?.showCreateProfileDialog();
            }, 300);
        });

        // Explore Later button
        const laterBtn = this.modal.querySelector('#welcome-later');
        laterBtn?.addEventListener('click', () => {
            this.close();
        });
    }

    show() {
        // Show modal
        this.overlay.style.display = 'flex';

        // Trigger animation
        requestAnimationFrame(() => {
            this.overlay.classList.add('visible');
        });

        // Session 25: Track successful subscription
        if (window.trackEvent) {
            window.trackEvent('subscription_success');
        }

        console.log('🎉 Welcome Pro modal shown');
    }

    close() {
        this.overlay.classList.remove('visible');

        setTimeout(() => {
            this.overlay.style.display = 'none';
        }, 200);

        console.log('🎉 Welcome Pro modal closed');
    }
}

// Initialize and expose globally
window.welcomeProModal = new WelcomeProModal();
console.log('🎉 WelcomeProModal initialized');
