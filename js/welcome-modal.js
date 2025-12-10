/**
 * Welcome Modal
 * One-time welcome modal for first-time visitors
 * Explains the continuous conversation loop
 */

class WelcomeModal {
    constructor() {
        this.modal = null;
        this.overlay = null;
        this.createModal();
        this.setupEventListeners();
    }

    createModal() {
        // Create overlay
        this.overlay = document.createElement('div');
        this.overlay.className = 'welcome-overlay';
        this.overlay.style.display = 'none';

        // Create modal container
        this.modal = document.createElement('div');
        this.modal.className = 'welcome-modal';
        this.modal.innerHTML = `
            <div class="welcome-header">
                <h2 class="welcome-title">[!Protocol_Memory]</h2>
                <button class="welcome-close" aria-label="Close">&times;</button>
            </div>
            <div class="welcome-body">
                <p class="welcome-hook">Stop re-explaining yourself to AI.</p>
                <p class="welcome-subhook">One context. Any AI. Real continuity.</p>

                <div class="welcome-magic">
                    <p class="welcome-magic-text">Here's the magic: your AI conversations actually <em>update</em> your profile. Work on a project? It's tracked. Discover a principle? It's saved. Switch to any AI tomorrow and pick up exactly where you left off.</p>
                </div>

                <div class="welcome-workflow">
                    <h3 class="welcome-workflow-title">The 30-Second Workflow</h3>
                    <ol class="welcome-steps">
                        <li>
                            <strong>Copy & Paste</strong>
                            <span class="welcome-step-detail">Hit "Copy Context" → paste into any AI. Done.</span>
                        </li>
                        <li>
                            <strong>Have Your Conversation</strong>
                            <span class="welcome-step-detail">Work, create, explore. AI knows your context from word one.</span>
                        </li>
                        <li>
                            <strong>Close the Loop</strong>
                            <span class="welcome-step-detail">Tell AI <code>[!wrap]</code> → click "Update Context" → profile grows.</span>
                        </li>
                    </ol>
                </div>

                <div class="welcome-customize-hint">
                    <p>Click <strong>Customize</strong> below to set up your identity, active projects, and thinking preferences.</p>
                </div>
            </div>
            <div class="welcome-footer">
                <button class="welcome-primary-btn">Let's Go</button>
            </div>
        `;

        this.overlay.appendChild(this.modal);
        document.body.appendChild(this.overlay);
    }

    setupEventListeners() {
        // Close button
        const closeBtn = this.modal.querySelector('.welcome-close');
        closeBtn.addEventListener('click', () => this.close());

        // Let's Go button - just close the modal, user is already authenticated
        const startBtn = this.modal.querySelector('.welcome-primary-btn');
        startBtn.addEventListener('click', () => {
            this.close();
        });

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
    }

    show() {
        // Show modal
        this.overlay.style.display = 'flex';

        // Trigger animation
        setTimeout(() => {
            this.overlay.classList.add('visible');
        }, 10);
    }

    close() {
        // Set flag to never show again
        localStorage.setItem('protocol_memory_welcome_seen', 'true');

        // Hide with animation
        this.overlay.classList.remove('visible');

        setTimeout(() => {
            this.overlay.style.display = 'none';
        }, 200);
    }

    // Check if welcome should be shown
    static shouldShow() {
        return !localStorage.getItem('protocol_memory_welcome_seen');
    }
}

// Initialize and expose globally
window.welcomeModal = new WelcomeModal();
