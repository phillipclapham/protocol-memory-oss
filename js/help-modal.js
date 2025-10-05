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
                <section class="help-section">
                    <h3>The Continuous Conversation Loop</h3>
                    <p>Protocol Memory creates persistent AI context across sessions. Here's the workflow:</p>
                    <ol class="help-steps">
                        <li><strong>Configure</strong> your workspace with identity and preferences</li>
                        <li><strong>Generate</strong> a structured prompt containing all your context</li>
                        <li><strong>Converse</strong> with your AI (Claude, ChatGPT, or any AI)</li>
                        <li><strong>Close the loop</strong> by telling your AI <code>[!wrap]</code></li>
                        <li><strong>Parse</strong> the wrap block back here to update your state</li>
                        <li><strong>Continue</strong> - your next prompt includes everything</li>
                    </ol>
                </section>

                <section class="help-section">
                    <h3>The Three Modes</h3>
                    <div class="help-mode">
                        <h4>📝 CONFIGURE</h4>
                        <p><strong>Identity:</strong> Who you are, your role, philosophy, and communication preferences</p>
                        <p><strong>Thinking Style:</strong> Choose cognitive preferences (6 dimensions) and operating mode (8 modes)</p>
                        <p><strong>Settings:</strong> Current workspace, active projects, tools, and constraints</p>
                    </div>
                    <div class="help-mode">
                        <h4>⚡ OPERATE</h4>
                        <p><strong>Seeds:</strong> Tasks and notes that grow into conversations. Use <code>!</code> for urgent, <code>?</code> for questions, <code>[blocked]</code> for blockers. Filter by energy level.</p>
                        <p><strong>Commands:</strong> View all available [!commands] you can use in your AI conversations</p>
                        <p><strong>Contexts:</strong> Two types - Reference contexts (auto-included in prompts) and Command contexts (activated with [!command] syntax). Create custom contexts for repeated needs.</p>
                    </div>
                    <div class="help-mode">
                        <h4>🤝 RELATE</h4>
                        <p><strong>Current State:</strong> Your energy levels (physical, mental, social), location, focus, and time availability. AI adapts to your current capacity.</p>
                        <p><strong>Relationship:</strong> The evolving relationship between you and your AI. Dynamics, interaction style, and collaboration notes.</p>
                    </div>
                </section>

                <section class="help-section">
                    <h3>Key Features Explained</h3>

                    <div class="help-feature">
                        <h4>Conversation Seeds</h4>
                        <p>Tasks and notes that can grow into full conversations:</p>
                        <ul>
                            <li><code>!</code> prefix = Urgent/high priority</li>
                            <li><code>?</code> prefix = Question/exploration</li>
                            <li><code>[blocked]</code> tag = Blocked task</li>
                            <li>Energy markers: <code>(H)</code> high, <code>(M)</code> medium, <code>(L)</code> low</li>
                        </ul>
                    </div>

                    <div class="help-feature">
                        <h4>Context System</h4>
                        <p>Two types of reusable contexts:</p>
                        <ul>
                            <li><strong>Reference:</strong> Always included in prompts (project info, guidelines, background)</li>
                            <li><strong>Command:</strong> Activate on-demand with <code>[!command]</code> syntax (workflows, checklists)</li>
                            <li>19 built-in templates across 5 categories</li>
                            <li>Create custom contexts for your specific needs</li>
                        </ul>
                    </div>

                    <div class="help-feature">
                        <h4>Energy Tracking</h4>
                        <p>Track your state across three dimensions:</p>
                        <ul>
                            <li><strong>Physical:</strong> Your body's energy and readiness</li>
                            <li><strong>Mental:</strong> Cognitive capacity and focus</li>
                            <li><strong>Social:</strong> Desire and capacity for interaction</li>
                        </ul>
                        <p>Trends (↑ rising, → stable, ↓ falling) help AI understand your trajectory. History tracking shows patterns over time.</p>
                    </div>

                    <div class="help-feature">
                        <h4>Multiple Profiles</h4>
                        <p>Create separate identities for different contexts:</p>
                        <ul>
                            <li>Work, Personal, Creative - each with its own complete context</li>
                            <li>Full data isolation between profiles</li>
                            <li>Quick switching to change identity instantly</li>
                            <li>Each profile can have different cognitive preferences</li>
                        </ul>
                    </div>
                </section>

                <section class="help-section">
                    <h3>Combining Features for Power</h3>
                    <p>Protocol Memory's strength is how features work together. Here's how to leverage combinations:</p>

                    <div class="help-feature">
                        <h4>Understanding the Layers</h4>
                        <ul>
                            <li><strong>Conversation Type:</strong> HOW the AI thinks (behavioral mode)</li>
                            <li><strong>Contexts:</strong> WHAT the AI focuses on (domain knowledge)</li>
                            <li><strong>Thinking Style:</strong> Your cognitive preferences</li>
                            <li><strong>Commands:</strong> On-demand mode shifts</li>
                        </ul>
                    </div>

                    <div class="help-feature">
                        <h4>Powerful Combinations (Examples)</h4>
                        <ul>
                            <li><strong>Analytical + [!review]</strong> = Systematic code/document review</li>
                            <li><strong>Creative + [!brainstorm]</strong> = Unrestricted ideation session</li>
                            <li><strong>Directive + [!decision]</strong> = Fast decision-making framework</li>
                            <li><strong>Analytical + [!debug]</strong> = Methodical troubleshooting</li>
                            <li><strong>Your Type + custom context</strong> = Build your own combinations</li>
                        </ul>
                        <p style="margin-top: 0.5rem; font-size: 14px; color: #6b7280; font-style: italic;">→ Create custom contexts in the Contexts tab to build specialized workflows</p>
                    </div>
                </section>

                <section class="help-section">
                    <h3>Pro Tips</h3>
                    <ul class="help-tips">
                        <li>Update your <strong>Current State</strong> before each conversation - AI adapts to your capacity</li>
                        <li>Use <strong>[!wrap]</strong> consistently to maintain continuity</li>
                        <li>Keep <strong>Seeds</strong> fresh - archive or delete completed items</li>
                        <li>Combine <strong>Conversation Types + Contexts</strong> for specialized AI behavior</li>
                        <li>Create <strong>custom contexts</strong> for frequently used instructions</li>
                        <li>Start with one profile, add more when you need different AI relationships</li>
                        <li>Energy tracking becomes more valuable over time as patterns emerge</li>
                    </ul>
                </section>

                <section class="help-section help-footer-note">
                    <p><strong>Demo Mode:</strong> Everything saves locally in your browser. Create a free account to sync across devices and unlock unlimited profiles.</p>
                </section>
            </div>
            <div class="help-footer">
                <button class="help-close-btn">Got It</button>
            </div>
        `;

        this.overlay.appendChild(this.modal);
        document.body.appendChild(this.overlay);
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
}

// Initialize and expose globally
window.helpModal = new HelpModal();
