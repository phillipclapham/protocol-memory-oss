/**
 * Help Modal
 * Detailed guide to using Protocol Memory
 * Accessible anytime via help button in auth bar
 */

class HelpModal {
    constructor() {
        this.modal = null;
        this.overlay = null;
        this.createModal();
        this.setupEventListeners();
    }

    createModal() {
        // Create overlay
        this.overlay = document.createElement('div');
        this.overlay.className = 'help-overlay';
        this.overlay.style.display = 'none';

        // Create modal container
        this.modal = document.createElement('div');
        this.modal.className = 'help-modal';
        this.modal.innerHTML = `
            <div class="help-header">
                <h2 class="help-title">How to Use [!Protocol_Memory]</h2>
                <button class="help-close" aria-label="Close">&times;</button>
            </div>
            <div class="help-body">
                <section class="help-section help-quickstart">
                    <h3>Quick Start</h3>
                    <ol class="help-steps">
                        <li><strong>Copy Context</strong> — Hit the button. Your prompt is ready.</li>
                        <li><strong>Paste into any AI</strong> — Claude, GPT, Gemini, anything.</li>
                        <li><strong>Have your conversation</strong> — AI knows who you are.</li>
                        <li><strong>Close the loop</strong> — Tell AI <code>[!wrap]</code>, click <strong>Update Context</strong>.</li>
                    </ol>
                    <p class="help-quickstart-note">Your AI context persists. Pick up where you left off, on any AI, any device.</p>
                </section>

                <section class="help-section">
                    <h3>Your Context (Click "Customize")</h3>
                    <p class="help-section-intro">8 tabs organized into three groups:</p>

                    <div class="help-mode">
                        <h4>📝 CONFIGURE</h4>
                        <ul class="help-compact-list">
                            <li><strong>Identity:</strong> Who you are, role, philosophy, communication style</li>
                            <li><strong>Thinking Style:</strong> Cognitive preferences (8 preset modes or custom)</li>
                            <li><strong>Settings:</strong> AI platform, conversation type, public profile, custom instructions</li>
                        </ul>
                    </div>
                    <div class="help-mode">
                        <h4>⚡ OPERATE</h4>
                        <ul class="help-compact-list">
                            <li><strong>Seeds:</strong> Tasks and notes your AI sees. Use <code>!</code> for urgent, <code>?</code> for questions.</li>
                            <li><strong>Commands:</strong> All <code>[!commands]</code> available in conversations</li>
                            <li><strong>Contexts:</strong> Reusable prompt modules. Reference (always on) or Command (on-demand).</li>
                        </ul>
                    </div>
                    <div class="help-mode">
                        <h4>🤝 RELATE</h4>
                        <ul class="help-compact-list">
                            <li><strong>Current State:</strong> Energy level, location, focus. AI adapts to your capacity.</li>
                            <li><strong>Relationship:</strong> AI-managed memory of your collaboration (auto-updated via [!wrap])</li>
                        </ul>
                    </div>
                </section>

                <section class="help-section">
                    <h3>Key Features</h3>

                    <div class="help-feature">
                        <h4>Seeds — What You're Working On</h4>
                        <ul>
                            <li><code>!</code> prefix = Urgent/priority</li>
                            <li><code>?</code> prefix = Question/exploration</li>
                            <li>Energy markers: <code>(H)</code> high, <code>(M)</code> medium, <code>(L)</code> low</li>
                            <li>Filter by type or energy to focus your AI</li>
                        </ul>
                    </div>

                    <div class="help-feature">
                        <h4>Contexts — Reusable Prompt Modules</h4>
                        <ul>
                            <li><strong>Reference:</strong> Always included (project info, guidelines)</li>
                            <li><strong>Command:</strong> Activate with <code>[!command]</code> (workflows, checklists)</li>
                            <li>19 built-in templates + create your own</li>
                        </ul>
                    </div>

                    <div class="help-feature">
                        <h4>Profiles — Separate AI Relationships</h4>
                        <ul>
                            <li>Work, Personal, Creative — each with full data isolation</li>
                            <li>Quick switching via profile dropdown</li>
                            <li>Free: 1 profile + public profile + site integration</li>
                            <li>Pro ($9.99/mo): Unlimited profiles</li>
                        </ul>
                    </div>

                    <div class="help-feature">
                        <h4>The Continuity Loop</h4>
                        <p>When you tell your AI <code>[!wrap]</code>, it creates a structured summary. Paste that into <strong>Update Context</strong> to:</p>
                        <ul>
                            <li>Create new seeds from your conversation</li>
                            <li>Update AI's observations about you</li>
                            <li>Record what you worked on together</li>
                            <li>Capture any principles that emerged</li>
                        </ul>
                        <p style="font-size: 14px; color: var(--text-secondary); margin-top: 0.5rem;">This is how your AI relationship grows over time.</p>
                    </div>
                </section>

                <section class="help-section">
                    <h3>Advanced Features</h3>

                    <div class="help-feature">
                        <h4>Public Profiles</h4>
                        <p>Share your AI personality at <code>protocolmemory.com/u/yourname</code></p>
                        <ul>
                            <li>Control what's shared (identity, state, seeds)</li>
                            <li>Auto-updates when you change your data</li>
                            <li>Enable in Settings → Public Profile</li>
                        </ul>
                    </div>

                    <div class="help-feature">
                        <h4>Site Integration</h4>
                        <p>Power your website with live Protocol Memory data:</p>
                        <pre style="background: var(--surface, #f5f5f5); padding: 12px; border-radius: 8px; overflow-x: auto; font-size: 13px; margin: 8px 0;">&lt;script src="https://cdn.jsdelivr.net/gh/phillipclapham/protocol-memory-integration@1.1.0/protocol-integration.js"&gt;&lt;/script&gt;
&lt;script&gt;new ProtocolIntegration('your-username').init();&lt;/script&gt;</pre>
                        <p style="font-size: 13px;"><a href="https://github.com/phillipclapham/protocol-memory-integration" target="_blank" rel="noopener noreferrer">Full documentation</a> with examples in 7 languages</p>
                    </div>
                </section>

                <section class="help-section">
                    <h3>Pro Tips</h3>
                    <ul class="help-tips">
                        <li>Update <strong>Current State</strong> before conversations — AI adapts to your energy</li>
                        <li>Use <strong>[!wrap]</strong> consistently — this is how continuity works</li>
                        <li>Keep <strong>Seeds</strong> fresh — archive or delete completed items</li>
                        <li>Combine <strong>Conversation Type + Contexts</strong> for specialized behavior</li>
                        <li>Create <strong>custom contexts</strong> for frequently used instructions</li>
                    </ul>
                </section>
            </div>
            <div class="help-footer">
                <span class="help-support-link" onclick="window.helpModal.openSupport()">Need help? <span class="help-support-email"></span></span>
                <button class="help-close-btn">Got It</button>
            </div>
        `;

        this.overlay.appendChild(this.modal);
        document.body.appendChild(this.overlay);

        // Populate email via JS to avoid bot scraping (not in HTML source)
        const emailSpan = this.modal.querySelector('.help-support-email');
        if (emailSpan) {
            const parts = ['hello', 'protocolmemory.com'];
            emailSpan.textContent = parts[0] + '@' + parts[1];
        }
    }

    setupEventListeners() {
        // Close button (X)
        const closeBtn = this.modal.querySelector('.help-close');
        closeBtn.addEventListener('click', () => this.close());

        // Got It button
        const gotItBtn = this.modal.querySelector('.help-close-btn');
        gotItBtn.addEventListener('click', () => this.close());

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
        // Hide with animation
        this.overlay.classList.remove('visible');

        setTimeout(() => {
            this.overlay.style.display = 'none';
        }, 200);
    }

    openSupport() {
        // Obfuscated email - assembled at runtime to avoid bot scraping
        const parts = ['hello', 'protocolmemory.com'];
        window.location.href = 'mailto:' + parts[0] + '@' + parts[1];
    }
}

// Initialize and expose globally
window.helpModal = new HelpModal();
