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
                <p class="welcome-intro">You've found the missing layer between humans and AI.</p>

                <p class="welcome-section-title"><strong>Here's how continuous conversations work:</strong></p>

                <ol class="welcome-steps">
                    <li>
                        <strong>Configure Your Workspace</strong><br>
                        Fill in your identity, preferences, and current state. This becomes your AI's context.
                    </li>
                    <li>
                        <strong>Generate Your Prompt</strong><br>
                        Hit "Generate Prompt" to create a structured prompt containing everything your AI needs to know.
                    </li>
                    <li>
                        <strong>Converse With Your AI</strong><br>
                        Copy the prompt to Claude, ChatGPT, or any AI. Have your conversation with full context.
                    </li>
                    <li>
                        <strong>Close The Loop</strong><br>
                        At session end, tell your AI <code>[!wrap]</code>. It creates a structured summary of what happened.
                    </li>
                    <li>
                        <strong>Parse & Continue</strong><br>
                        Paste the wrap block back here. Protocol Memory updates your state automatically.
                    </li>
                    <li>
                        <strong>Next Conversation</strong><br>
                        Generate a new prompt. Your AI remembers everything. The loop continues.
                    </li>
                </ol>

                <p class="welcome-demo-notice"><strong>Right now you're in Demo Mode</strong> - everything saves locally in your browser. Create a free account to sync across devices and unlock the full continuous conversation system.</p>

                <div class="welcome-power-tip">
                    <p><strong>💡 Power Move:</strong> Combine features for specialized AI behavior</p>
                    <ul class="welcome-examples">
                        <li><strong>Analytical</strong> mode + <code>[!code-review]</code> context = Systematic code analysis</li>
                        <li><strong>Creative</strong> mode + <code>[!brainstorm]</code> context = Unrestricted idea generation</li>
                        <li><strong>Supportive</strong> mode + <code>[!mentor]</code> context = Patient guidance with expertise</li>
                    </ul>
                    <p class="welcome-hint">→ Conversation Types set HOW AI thinks, Contexts set WHAT it focuses on</p>
                </div>

                <p class="welcome-pro-tip"><strong>Pro tip:</strong> Start with one workspace. Add more when you realize work-you and creative-you need different AI relationships.</p>
            </div>
            <div class="welcome-footer">
                <button class="welcome-secondary-btn">Maybe Later</button>
                <button class="welcome-primary-btn">Get Started</button>
            </div>
        `;

        this.overlay.appendChild(this.modal);
        document.body.appendChild(this.overlay);
    }

    setupEventListeners() {
        // Close button
        const closeBtn = this.modal.querySelector('.welcome-close');
        closeBtn.addEventListener('click', () => this.close());

        // Maybe Later button
        const laterBtn = this.modal.querySelector('.welcome-secondary-btn');
        laterBtn.addEventListener('click', () => this.close());

        // Get Started button
        const startBtn = this.modal.querySelector('.welcome-primary-btn');
        startBtn.addEventListener('click', () => {
            this.close();
            // Optionally scroll to auth bar
            const authBar = document.getElementById('auth-bar');
            if (authBar) {
                authBar.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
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
