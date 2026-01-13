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
                <h2 class="help-title">How Protocol Memory Works</h2>
                <button class="help-close" aria-label="Close">&times;</button>
            </div>
            <div class="help-body">
                <!-- TIER 1: THE CORE LOOP - Most important, always visible -->
                <section class="help-core-loop">
                    <div class="help-core-header">
                        <h3>The Continuity Loop</h3>
                        <p class="help-core-tagline">Your context is portable. Build once, use everywhere.</p>
                    </div>

                    <div class="help-loop-steps">
                        <div class="help-loop-step">
                            <div class="help-loop-number">1</div>
                            <div class="help-loop-content">
                                <strong>Use Anywhere</strong>
                                <span>Copy your protocol → paste into Claude, ChatGPT, Gemini, or any AI</span>
                            </div>
                        </div>
                        <div class="help-loop-arrow">→</div>
                        <div class="help-loop-step">
                            <div class="help-loop-number">2</div>
                            <div class="help-loop-content">
                                <strong>Have Your Conversation</strong>
                                <span>Work, create, explore. AI knows what you're working on from word one.</span>
                            </div>
                        </div>
                        <div class="help-loop-arrow">→</div>
                        <div class="help-loop-step">
                            <div class="help-loop-number">3</div>
                            <div class="help-loop-content">
                                <strong>Close the Loop</strong>
                                <span>Tell AI <code>[!wrap]</code> → click "Update Context" → continuity grows</span>
                            </div>
                        </div>
                    </div>

                    <div class="help-loop-result">
                        <p><strong>What happens:</strong> AI creates tasks, updates seeds, records recent work, and deepens observations about how you think. It can even create new contexts when you ask. Next conversation picks up exactly where you left off—on any AI, any device.</p>
                    </div>
                </section>

                <!-- TIER 2: TWO MODES - Core differentiator -->
                <section class="help-section help-context-overview">
                    <h3>Two Ways to Use Protocol Memory</h3>

                    <div class="help-modes-grid help-modes-two-col">
                        <div class="help-mode-card">
                            <div class="help-mode-header">🌐 Use Anywhere</div>
                            <p>Copy your complete protocol and paste into any AI—Claude, ChatGPT, Gemini, or any AI that accepts text.</p>
                            <p><strong>Your context is portable.</strong></p>
                            <p class="help-mode-hint">Perfect for: Using your favorite AI interface, proving PM doesn't lock you in</p>
                        </div>
                        <div class="help-mode-card">
                            <div class="help-mode-header">💬 Chat Here</div>
                            <p>Native chat with your protocol already loaded. Voice input/output, web search, file uploads, conversation history.</p>
                            <p><strong>Everything built in.</strong></p>
                            <p class="help-mode-hint">Perfect for: Integrated experience, voice conversations, web research</p>
                        </div>
                    </div>
                </section>

                <!-- TIER 3: DEEP DIVES - Expandable for details -->
                <section class="help-section help-deep-dives">
                    <h3>Deep Dives</h3>

                    <details class="help-details">
                        <summary><strong>How [!wrap] Works</strong> — The Update System</summary>
                        <div class="help-details-content">
                            <p>When you tell AI <code>[!wrap]</code>, it creates a structured summary that Protocol Memory parses and applies to your profile. This is how continuity works.</p>

                            <p><strong>Two types of wraps:</strong></p>
                            <ul>
                                <li><strong>Full wrap</strong> — Comprehensive session summary. Use at session end or when requested. AI rewrites relationship fields fresh.</li>
                                <li><strong>Delta wrap</strong> — Quick targeted update. "Just mark X done" or "update my energy." Only changed fields included.</li>
                            </ul>

                            <p><strong>What AI can update:</strong></p>
                            <ul>
                                <li><strong>Seeds</strong> — Create new tasks/questions/thoughts, mark complete, update status</li>
                                <li><strong>Energy</strong> — Update your current energy level</li>
                                <li><strong>AI Observations</strong> — What AI has learned about how you work</li>
                                <li><strong>Recent Work</strong> — Trajectory of your collaboration</li>
                                <li><strong>Principles</strong> — Integrated wisdom from working together</li>
                                <li><strong>Contexts</strong> — Create new contexts when you explicitly request</li>
                            </ul>

                            <p><strong>Refining wraps:</strong> Wraps are refinable, not final. Ask AI to:</p>
                            <ul>
                                <li>"Re-wrap with more detail in Recent Work"</li>
                                <li>"Include more from earlier in our conversation"</li>
                                <li>"Don't compress [topic] — keep that detail"</li>
                            </ul>
                        </div>
                    </details>

                    <details class="help-details">
                        <summary><strong>Seeds</strong> — Your Active Work</summary>
                        <div class="help-details-content">
                            <p>Seeds are tasks, questions, and thoughts that appear in your AI context. They're how AI knows what you're working on.</p>

                            <p><strong>Three types:</strong></p>
                            <ul>
                                <li>🔴 <strong>Action</strong> — Tasks to do. Created with <code>!</code> prefix.</li>
                                <li>❓ <strong>Question</strong> — Open explorations. Created with <code>?</code> prefix.</li>
                                <li>💭 <strong>Thought</strong> — Ideas to hold. No prefix needed.</li>
                            </ul>

                            <p><strong>Organization:</strong></p>
                            <ul>
                                <li><strong>Energy levels</strong> — <code>#h</code> <code>#m</code> <code>#l</code> for high/medium/low energy required</li>
                                <li><strong>Tags</strong> — Use <code>#hashtags</code> to organize and filter seeds</li>
                                <li><strong>Notes</strong> — Add context in the notes field. "Why this matters," dependencies, success criteria.</li>
                            </ul>

                            <p><strong>AI management:</strong> When you <code>[!wrap]</code>, AI can:</p>
                            <ul>
                                <li>Create new seeds from your conversation</li>
                                <li>Mark completed items done (auto-archive after 7 days)</li>
                                <li>Update priority, status, and energy</li>
                                <li>Add notes with context from your discussion</li>
                            </ul>
                        </div>
                    </details>

                    <details class="help-details">
                        <summary><strong>Living Profile</strong> — Your Protocol Grows Automatically</summary>
                        <div class="help-details-content">
                            <p>Your profile isn't static. Every <code>[!wrap]</code> updates it with insights from your conversation.</p>

                            <p><strong>What updates automatically:</strong></p>
                            <ul>
                                <li><strong>AI Observations</strong> — What AI has learned about how you think and work</li>
                                <li><strong>Recent Work</strong> — Trajectory of your collaboration over time</li>
                                <li><strong>Principles</strong> — Integrated wisdom from working together</li>
                                <li><strong>Seeds</strong> — New tasks, completed items, updated priorities</li>
                            </ul>

                            <p>No manual maintenance required. Tomorrow's AI conversation knows what today's AI learned.</p>

                            <p><strong>Profile History</strong> (Settings → Profile History):</p>
                            <ul>
                                <li>View previous versions of your profile</li>
                                <li>Restore any snapshot with one click</li>
                                <li>Trust enables experimentation — undo any AI changes you don't like</li>
                            </ul>
                            <p>Your relationship has a history. Explore it. Restore it. Never lose earned wisdom.</p>
                        </div>
                    </details>

                    <details class="help-details">
                        <summary><strong>Cognitive Baseline</strong> — Your Built-in Analytical Framework</summary>
                        <div class="help-details-content">
                            <p>Every Protocol Memory conversation includes powerful analytical thinking:</p>
                            <ul>
                                <li><strong>First Principles</strong> — Strip problems to fundamentals, question assumptions</li>
                                <li><strong>Ordered Effects</strong> — Trace consequences 1st → 2nd → 3rd → 4th order</li>
                                <li><strong>Temporal Analysis</strong> — Evaluate across immediate/short/medium/long-term</li>
                            </ul>
                            <p>This happens automatically. No commands needed—it's the foundation.</p>
                        </div>
                    </details>

                    <details class="help-details">
                        <summary><strong>Cognitive Toolkit</strong> — Intensify Your Thinking</summary>
                        <div class="help-details-content">
                            <p>Five thinking modes that shape AI's approach:</p>
                            <ul>
                                <li><code>[!quick]</code> — Fast, surface-level response. When you just need the answer.</li>
                                <li><code>[!deeper]</code> — Multi-pass analysis, maximum depth examination</li>
                                <li><code>[!creative]</code> — Lateral thinking, pattern breaking, wild "what if" scenarios</li>
                                <li><code>[!breakthrough]</code> — Innovation synthesis when incremental won't cut it</li>
                                <li><code>[!audit]</code> — Systematic evaluation with evidence and recommendations</li>
                            </ul>
                            <p><strong>Stack them:</strong> <code>[!deeper] [!creative]</code> runs both protocols together. Useful when you're stuck.</p>
                        </div>
                    </details>

                    <details class="help-details">
                        <summary><strong>Contexts</strong> — Reusable Prompt Modules</summary>
                        <div class="help-details-content">
                            <p>Contexts are blocks of instructions you can reuse across conversations.</p>
                            <ul>
                                <li><strong>Reference:</strong> Always included in your prompt (project info, guidelines)</li>
                                <li><strong>Command:</strong> Activate on-demand with <code>[!commandname]</code></li>
                            </ul>
                            <p>10 built-in templates available. Create your own—or ask AI to create contexts for you (it will only do so when you explicitly request).</p>
                        </div>
                    </details>

                    <details class="help-details">
                        <summary><strong>Energy Tracking</strong> — AI Adapts to Your Capacity</summary>
                        <div class="help-details-content">
                            <p>Set your energy level (Low/Medium/High) in Current State. AI will:</p>
                            <ul>
                                <li>See all your seeds with energy annotations</li>
                                <li>Prioritize tasks appropriate to your current capacity</li>
                                <li>Adjust response style and depth accordingly</li>
                            </ul>
                            <p>Update this before conversations for best results.</p>
                        </div>
                    </details>

                    <details class="help-details">
                        <summary><strong>Multiple Profiles</strong> — Separate AI Relationships</summary>
                        <div class="help-details-content">
                            <p>Create different profiles for different contexts:</p>
                            <ul>
                                <li>Work profile with professional context</li>
                                <li>Creative profile with different thinking style</li>
                                <li>Personal profile for life management</li>
                            </ul>
                            <p>Each profile has completely isolated data. Switch instantly via the profile dropdown.</p>
                            <p><strong>Free:</strong> 1 profile &nbsp;|&nbsp; <strong>Pro ($9.99/mo):</strong> Unlimited profiles</p>
                        </div>
                    </details>

                    <details class="help-details">
                        <summary><strong>Public Profiles & Site Integration</strong></summary>
                        <div class="help-details-content">
                            <p>Share your AI personality at <code>protocolmemory.com/u/yourname</code></p>
                            <ul>
                                <li>Control what's shared (identity, state, seeds)</li>
                                <li>Auto-updates from your AI conversations</li>
                                <li>Embed on your website with one line of code</li>
                            </ul>
                            <p>Enable in Settings → Public Profile.</p>
                        </div>
                    </details>
                </section>

                <!-- PRO TIPS - Quick reference -->
                <section class="help-section help-tips-section">
                    <h3>Pro Tips</h3>
                    <ul class="help-tips-list">
                        <li><strong>Use Anywhere</strong> proves portability. <strong>Chat Here</strong> provides convenience. Use both.</li>
                        <li>Use <code>[!wrap]</code> <strong>consistently</strong> — this is how continuity works</li>
                        <li>Add <strong>notes to seeds</strong> — "why this matters" carries forward to future sessions</li>
                        <li>Try <code>[!deeper] [!creative]</code> when stuck — stacking modes is powerful</li>
                        <li>Ask AI to <strong>re-wrap with more detail</strong> if context is missing</li>
                        <li>Update <strong>energy level</strong> before conversations — AI adapts to your capacity</li>
                        <li><strong>Profile History</strong> means you can experiment — undo any time</li>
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
