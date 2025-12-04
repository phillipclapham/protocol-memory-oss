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
                <h2 class="welcome-title">Welcome to [!Protocol_Memory]</h2>
                <button class="welcome-close" aria-label="Close">&times;</button>
            </div>
            <div class="welcome-body">
                <p class="welcome-intro">Your AI context is ready. Here's how to use it:</p>

                <ol class="welcome-steps">
                    <li>
                        <strong>Copy Your Context</strong><br>
                        Hit <strong>"Copy Context"</strong> to grab your prompt. It auto-generates from your profile.
                    </li>
                    <li>
                        <strong>Paste Into Any AI</strong><br>
                        Claude, ChatGPT, Gemini—your choice. They all understand you now.
                    </li>
                    <li>
                        <strong>Have Your Conversation</strong><br>
                        Work, create, explore. The AI knows who you are from the first message.
                    </li>
                    <li>
                        <strong>Close the Loop</strong><br>
                        Tell your AI <code>[!wrap]</code>. Click <strong>"Update Context"</strong> here. Your profile grows.
                    </li>
                </ol>

                <div class="welcome-power-tip">
                    <p><strong>💡 Composability:</strong> Mix and match for exactly what you need</p>
                    <ul class="welcome-examples">
                        <li><strong>Seeds</strong> = Tasks and notes your AI sees</li>
                        <li><strong>Contexts</strong> = Reusable instructions you can activate with <code>[!commands]</code></li>
                        <li><strong>Thinking Styles</strong> = How your AI approaches problems</li>
                    </ul>
                    <p class="welcome-hint">→ Click <strong>"Customize"</strong> to configure everything</p>
                </div>

                <p class="welcome-pro-tip"><strong>Pro tip:</strong> Start with one profile. Add more when you realize work-you and creative-you need different AI relationships.</p>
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
