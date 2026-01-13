/**
 * Onboarding Wizard
 * Conversational onboarding for new users - guides them through protocol creation
 * Session 13a: Core wizard (Steps 1-4), live preview, skip functionality
 */

// Supabase config for edge function calls
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVyZnV4aWZ4cGh0cXNya3VvaWZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTgwNTY5NzUsImV4cCI6MjA3MzYzMjk3NX0.i_OioOUbgn6BN-38-ps26siSY4_iRH6Ac3boAHywPng';

class OnboardingWizard {
    constructor() {
        this.overlay = null;
        this.modal = null;
        this.currentStep = 1;
        this.totalCoreSteps = 4;
        this.profileId = null;

        // User answers collected during wizard
        this.answers = {
            displayName: '',
            currentRole: '',
            voice: '',
            challengeLevel: '',
            // Optional depth (Steps 5-6)
            currentFocus: '',
            philosophy: ''
        };

        // Track whether user chose to add optional depth
        this.includeOptionalDepth = false;
        // Track whether AI polish was applied
        this.wasPolished = false;

        // Voice options - map display to field value
        this.voiceOptions = [
            { value: 'professional_clarity', label: 'Professional', icon: '💼', description: 'Clear, precise, structured' },
            { value: 'casual_friendly', label: 'Casual', icon: '😊', description: 'Friendly, conversational' },
            { value: 'irreverent_straight_talk', label: 'Straight-talk', icon: '🎯', description: 'Direct, no sugarcoating' },
            { value: 'creative_flair', label: 'Creative', icon: '🎨', description: 'Playful, expressive' }
        ];

        // Challenge level options
        this.challengeOptions = [
            { value: 'supportive', label: 'Supportive', icon: '🤝', description: 'Encourages and builds on my ideas' },
            { value: 'balanced', label: 'Balanced', icon: '⚖️', description: 'Supports good ideas, gently questions weak ones' },
            { value: 'adversarial', label: 'Push back', icon: '🔥', description: 'Actively challenges and stress-tests my thinking' }
        ];

        this.createModal();
        this.setupEventListeners();
        this.initCompletionModalListener();
    }

    createModal() {
        // Create overlay
        this.overlay = document.createElement('div');
        this.overlay.className = 'onboarding-overlay';
        this.overlay.style.display = 'none';
        this.overlay.setAttribute('aria-hidden', 'true');

        // Create modal container
        this.modal = document.createElement('div');
        this.modal.className = 'onboarding-modal';
        this.modal.setAttribute('role', 'dialog');
        this.modal.setAttribute('aria-modal', 'true');
        this.modal.setAttribute('aria-labelledby', 'onboarding-title');

        this.modal.innerHTML = `
            <div class="onboarding-header">
                <h2 id="onboarding-title" class="onboarding-title">Build Your Protocol</h2>
                <div class="onboarding-progress">
                    <span class="onboarding-progress-text">Step <span id="onboarding-step-current">1</span> of ${this.totalCoreSteps}</span>
                </div>
            </div>

            <div class="onboarding-body">
                <div class="onboarding-content">
                    <!-- Step content injected dynamically -->
                </div>

                <div class="onboarding-preview">
                    <div class="onboarding-preview-header">Your protocol so far:</div>
                    <div class="onboarding-preview-content">
                        <div class="onboarding-preview-field">
                            <span class="onboarding-preview-label">Name:</span>
                            <span class="onboarding-preview-value" id="preview-name">—</span>
                        </div>
                        <div class="onboarding-preview-field">
                            <span class="onboarding-preview-label">Role:</span>
                            <span class="onboarding-preview-value" id="preview-role">—</span>
                        </div>
                        <div class="onboarding-preview-field">
                            <span class="onboarding-preview-label">Voice:</span>
                            <span class="onboarding-preview-value" id="preview-voice">—</span>
                        </div>
                        <div class="onboarding-preview-field">
                            <span class="onboarding-preview-label">Challenge:</span>
                            <span class="onboarding-preview-value" id="preview-challenge">—</span>
                        </div>
                    </div>
                </div>
            </div>

            <div class="onboarding-footer">
                <button class="onboarding-skip-btn">Skip setup — I'll do this later</button>
            </div>
        `;

        this.overlay.appendChild(this.modal);
        document.body.appendChild(this.overlay);
    }

    setupEventListeners() {
        // Skip button
        const skipBtn = this.modal.querySelector('.onboarding-skip-btn');
        skipBtn.addEventListener('click', () => this.skip());

        // ESC key to skip
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.overlay.style.display === 'flex') {
                this.skip();
            }
        });
    }

    /**
     * Show the wizard for a specific profile
     * @param {string} profileId - The profile ID to populate
     */
    show(profileId) {
        this.profileId = profileId;
        this.currentStep = 1;
        this.answers = {
            displayName: '',
            currentRole: '',
            voice: '',
            challengeLevel: '',
            currentFocus: '',
            philosophy: ''
        };
        this.includeOptionalDepth = false;
        this.wasPolished = false;

        // Show overlay
        this.overlay.style.display = 'flex';
        this.overlay.setAttribute('aria-hidden', 'false');

        // Trigger animation
        requestAnimationFrame(() => {
            this.overlay.classList.add('visible');
        });

        // Render first step
        this.renderStep();
        this.updatePreview();

        // Focus first input after animation
        setTimeout(() => {
            const firstInput = this.modal.querySelector('input, button.onboarding-option');
            if (firstInput) firstInput.focus();
        }, 300);
    }

    /**
     * Close the wizard (internal use)
     */
    close() {
        this.overlay.classList.remove('visible');
        this.overlay.setAttribute('aria-hidden', 'true');

        setTimeout(() => {
            this.overlay.style.display = 'none';
        }, 200);
    }

    /**
     * Skip the wizard - user chose to do this later
     */
    skip() {
        // Mark as skipped FOR THIS PROFILE (not global)
        if (this.profileId) {
            localStorage.setItem(`onboarding_skipped_${this.profileId}`, 'true');
            console.log(`🎓 Onboarding skipped for profile: ${this.profileId}`);
        }

        this.close();

        // Show cognitive toolkit prompt (user still needs to see this for every new profile)
        // The toolkit has its own check for whether tools already exist
        const profileId = this.profileId;
        setTimeout(() => {
            if (window.ProtocolMemoryApp?.showCognitiveToolkitPrompt) {
                window.ProtocolMemoryApp.showCognitiveToolkitPrompt(profileId);
            }
        }, 300);

        // Dispatch event for analytics/smart defaults
        window.dispatchEvent(new CustomEvent('onboarding-skipped'));
    }

    /**
     * Render the current step content
     */
    renderStep() {
        const contentEl = this.modal.querySelector('.onboarding-content');
        const stepCurrentEl = this.modal.querySelector('#onboarding-step-current');
        const progressEl = this.modal.querySelector('.onboarding-progress');

        // Update progress indicator based on step type
        if (typeof this.currentStep === 'number') {
            // For core steps (1-4), show as-is
            // For optional steps (5-6), show correctly when includeOptionalDepth is true
            const displayStep = this.currentStep;
            const totalDisplay = this.includeOptionalDepth ? 6 : 4;
            stepCurrentEl.textContent = displayStep;
            progressEl.querySelector('.onboarding-progress-text').innerHTML =
                `Step <span id="onboarding-step-current">${displayStep}</span> of ${totalDisplay}`;
            progressEl.style.display = '';
        } else {
            // Hide progress for decision/polish screens
            progressEl.style.display = 'none';
        }

        switch (this.currentStep) {
            case 1:
                contentEl.innerHTML = this.renderStep1();
                this.setupStep1Handlers();
                break;
            case 2:
                contentEl.innerHTML = this.renderStep2();
                this.setupStep2Handlers();
                break;
            case 3:
                contentEl.innerHTML = this.renderStep3();
                this.setupStep3Handlers();
                break;
            case 4:
                contentEl.innerHTML = this.renderStep4();
                this.setupStep4Handlers();
                break;
            case 'decision':
                contentEl.innerHTML = this.renderDecisionStep();
                this.setupDecisionHandlers();
                break;
            case 5:
                contentEl.innerHTML = this.renderStep5();
                this.setupStep5Handlers();
                break;
            case 6:
                contentEl.innerHTML = this.renderStep6();
                this.setupStep6Handlers();
                break;
            case 'polish':
                contentEl.innerHTML = this.renderPolishStep();
                this.setupPolishHandlers();
                break;
        }
    }

    // ==================== STEP 1: Name ====================

    renderStep1() {
        return `
            <div class="onboarding-step">
                <div class="onboarding-question">What should I call you?</div>
                <div class="onboarding-input-wrapper">
                    <input
                        type="text"
                        id="onboarding-name"
                        class="onboarding-input"
                        placeholder="Your name"
                        value="${this.escapeHtml(this.answers.displayName)}"
                        autocomplete="off"
                        autofocus
                    >
                </div>
                <div class="onboarding-nav">
                    <button class="onboarding-next-btn" id="step1-next" disabled>Next</button>
                </div>
            </div>
        `;
    }

    setupStep1Handlers() {
        const input = this.modal.querySelector('#onboarding-name');
        const nextBtn = this.modal.querySelector('#step1-next');

        // Enable/disable next based on input
        const updateNextState = () => {
            const value = input.value.trim();
            nextBtn.disabled = value.length === 0;
        };

        input.addEventListener('input', () => {
            this.answers.displayName = input.value.trim();
            this.updatePreview();
            updateNextState();
        });

        // Enter key advances
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !nextBtn.disabled) {
                this.nextStep();
            }
        });

        nextBtn.addEventListener('click', () => this.nextStep());

        // Initial state
        updateNextState();
    }

    // ==================== STEP 2: Role ====================

    renderStep2() {
        return `
            <div class="onboarding-step">
                <div class="onboarding-question">What do you do?</div>
                <div class="onboarding-hint">Your role, job, or main focus</div>
                <div class="onboarding-input-wrapper">
                    <input
                        type="text"
                        id="onboarding-role"
                        class="onboarding-input"
                        placeholder="e.g., Software developer, Designer, Writer..."
                        value="${this.escapeHtml(this.answers.currentRole)}"
                        autocomplete="off"
                        autofocus
                    >
                </div>
                <div class="onboarding-nav">
                    <button class="onboarding-back-btn" id="step2-back">Back</button>
                    <button class="onboarding-next-btn" id="step2-next" disabled>Next</button>
                </div>
            </div>
        `;
    }

    setupStep2Handlers() {
        const input = this.modal.querySelector('#onboarding-role');
        const nextBtn = this.modal.querySelector('#step2-next');
        const backBtn = this.modal.querySelector('#step2-back');

        const updateNextState = () => {
            const value = input.value.trim();
            nextBtn.disabled = value.length === 0;
        };

        input.addEventListener('input', () => {
            this.answers.currentRole = input.value.trim();
            this.updatePreview();
            updateNextState();
        });

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !nextBtn.disabled) {
                this.nextStep();
            }
        });

        nextBtn.addEventListener('click', () => this.nextStep());
        backBtn.addEventListener('click', () => this.prevStep());

        updateNextState();
    }

    // ==================== STEP 3: Voice ====================

    renderStep3() {
        const optionsHtml = this.voiceOptions.map(opt => `
            <button
                class="onboarding-option ${this.answers.voice === opt.value ? 'selected' : ''}"
                data-value="${opt.value}"
            >
                <span class="onboarding-option-icon">${opt.icon}</span>
                <span class="onboarding-option-label">${opt.label}</span>
                <span class="onboarding-option-desc">${opt.description}</span>
            </button>
        `).join('');

        return `
            <div class="onboarding-step">
                <div class="onboarding-question">How should AI communicate with you?</div>
                <div class="onboarding-options onboarding-options-grid">
                    ${optionsHtml}
                </div>
                <div class="onboarding-nav">
                    <button class="onboarding-back-btn" id="step3-back">Back</button>
                    <button class="onboarding-next-btn" id="step3-next" ${this.answers.voice ? '' : 'disabled'}>Next</button>
                </div>
            </div>
        `;
    }

    setupStep3Handlers() {
        const options = this.modal.querySelectorAll('.onboarding-option');
        const nextBtn = this.modal.querySelector('#step3-next');
        const backBtn = this.modal.querySelector('#step3-back');

        options.forEach(opt => {
            opt.addEventListener('click', () => {
                // Deselect all
                options.forEach(o => o.classList.remove('selected'));
                // Select clicked
                opt.classList.add('selected');

                this.answers.voice = opt.dataset.value;
                this.updatePreview();
                nextBtn.disabled = false;
            });
        });

        nextBtn.addEventListener('click', () => this.nextStep());
        backBtn.addEventListener('click', () => this.prevStep());
    }

    // ==================== STEP 4: Challenge Level ====================

    renderStep4() {
        const optionsHtml = this.challengeOptions.map(opt => `
            <button
                class="onboarding-option onboarding-option-wide ${this.answers.challengeLevel === opt.value ? 'selected' : ''}"
                data-value="${opt.value}"
            >
                <span class="onboarding-option-icon">${opt.icon}</span>
                <span class="onboarding-option-label">${opt.label}</span>
                <span class="onboarding-option-desc">${opt.description}</span>
            </button>
        `).join('');

        return `
            <div class="onboarding-step">
                <div class="onboarding-question">Should AI challenge your ideas or support them?</div>
                <div class="onboarding-options onboarding-options-stack">
                    ${optionsHtml}
                </div>
                <div class="onboarding-nav">
                    <button class="onboarding-back-btn" id="step4-back">Back</button>
                    <button class="onboarding-next-btn" id="step4-next" ${this.answers.challengeLevel ? '' : 'disabled'}>Continue</button>
                </div>
            </div>
        `;
    }

    setupStep4Handlers() {
        const options = this.modal.querySelectorAll('.onboarding-option');
        const nextBtn = this.modal.querySelector('#step4-next');
        const backBtn = this.modal.querySelector('#step4-back');

        options.forEach(opt => {
            opt.addEventListener('click', () => {
                options.forEach(o => o.classList.remove('selected'));
                opt.classList.add('selected');

                this.answers.challengeLevel = opt.dataset.value;
                this.updatePreview();
                nextBtn.disabled = false;
            });
        });

        // Go to decision step instead of completing
        nextBtn.addEventListener('click', () => {
            this.currentStep = 'decision';
            this.renderStep();
        });
        backBtn.addEventListener('click', () => this.prevStep());
    }

    // ==================== Decision Step (Add More?) ====================

    renderDecisionStep() {
        return `
            <div class="onboarding-step onboarding-step-decision">
                <div class="onboarding-question">Want to add more detail?</div>
                <div class="onboarding-hint">Two quick questions about your current focus and principles. Helps AI understand you better.</div>
                <div class="onboarding-decision-buttons">
                    <button class="onboarding-decision-btn onboarding-decision-yes" id="decision-yes">
                        <span class="onboarding-decision-icon">✨</span>
                        <span class="onboarding-decision-label">Yes, add more</span>
                        <span class="onboarding-decision-desc">~30 more seconds</span>
                    </button>
                    <button class="onboarding-decision-btn onboarding-decision-no" id="decision-no">
                        <span class="onboarding-decision-icon">→</span>
                        <span class="onboarding-decision-label">No, finish setup</span>
                        <span class="onboarding-decision-desc">Use what I have</span>
                    </button>
                </div>
            </div>
        `;
    }

    setupDecisionHandlers() {
        const yesBtn = this.modal.querySelector('#decision-yes');
        const noBtn = this.modal.querySelector('#decision-no');

        yesBtn.addEventListener('click', () => {
            this.includeOptionalDepth = true;
            this.currentStep = 5;
            this.renderStep();
        });

        noBtn.addEventListener('click', () => {
            this.includeOptionalDepth = false;
            this.currentStep = 'polish';
            this.renderStep();
        });
    }

    // ==================== STEP 5: Current Focus ====================

    renderStep5() {
        return `
            <div class="onboarding-step">
                <div class="onboarding-question">What are you working on right now?</div>
                <div class="onboarding-hint">Your main project, goal, or area of focus</div>
                <div class="onboarding-input-wrapper">
                    <input
                        type="text"
                        id="onboarding-focus"
                        class="onboarding-input"
                        placeholder="e.g., Building a SaaS app, Learning Spanish, Job hunting..."
                        value="${this.escapeHtml(this.answers.currentFocus)}"
                        autocomplete="off"
                        autofocus
                    >
                </div>
                <div class="onboarding-nav">
                    <button class="onboarding-back-btn" id="step5-back">Back</button>
                    <button class="onboarding-next-btn" id="step5-next">Next</button>
                </div>
            </div>
        `;
    }

    setupStep5Handlers() {
        const input = this.modal.querySelector('#onboarding-focus');
        const nextBtn = this.modal.querySelector('#step5-next');
        const backBtn = this.modal.querySelector('#step5-back');

        input.addEventListener('input', () => {
            this.answers.currentFocus = input.value.trim();
            this.updatePreview();
        });

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                this.currentStep = 6;
                this.renderStep();
            }
        });

        // Step 5 is optional - allow proceeding even if empty
        nextBtn.addEventListener('click', () => {
            this.currentStep = 6;
            this.renderStep();
        });

        backBtn.addEventListener('click', () => {
            this.currentStep = 'decision';
            this.renderStep();
        });
    }

    // ==================== STEP 6: Philosophy ====================

    renderStep6() {
        return `
            <div class="onboarding-step">
                <div class="onboarding-question">Any guiding principles for your work?</div>
                <div class="onboarding-hint">Values, mantras, or rules you live by (optional)</div>
                <div class="onboarding-input-wrapper">
                    <textarea
                        id="onboarding-philosophy"
                        class="onboarding-textarea"
                        placeholder="e.g., Move fast and break things&#10;Quality over quantity&#10;First principles thinking"
                        rows="4"
                    >${this.escapeHtml(this.answers.philosophy)}</textarea>
                </div>
                <div class="onboarding-nav">
                    <button class="onboarding-back-btn" id="step6-back">Back</button>
                    <button class="onboarding-next-btn" id="step6-next">Continue</button>
                </div>
            </div>
        `;
    }

    setupStep6Handlers() {
        const textarea = this.modal.querySelector('#onboarding-philosophy');
        const nextBtn = this.modal.querySelector('#step6-next');
        const backBtn = this.modal.querySelector('#step6-back');

        textarea.addEventListener('input', () => {
            this.answers.philosophy = textarea.value.trim();
            this.updatePreview();
        });

        // Step 6 is optional - allow proceeding even if empty
        nextBtn.addEventListener('click', () => {
            this.currentStep = 'polish';
            this.renderStep();
        });

        backBtn.addEventListener('click', () => {
            this.currentStep = 5;
            this.renderStep();
        });
    }

    // ==================== AI Polish Step ====================

    renderPolishStep() {
        // Show different example based on what data we have
        const beforeExample = this.answers.currentRole || 'developer building AI tools';
        const afterExample = this.answers.currentRole
            ? `${this.answers.currentRole}. ${this.answers.currentFocus ? `Currently focused on ${this.answers.currentFocus.toLowerCase()}.` : ''} Values clear communication and thoughtful collaboration.`
            : 'Software developer specializing in AI tooling. Values clear architecture and user-centric design. Currently focused on building tools that enhance human-AI collaboration.';

        return `
            <div class="onboarding-step onboarding-step-polish">
                <div class="onboarding-question">Want AI to polish your protocol?</div>
                <div class="onboarding-hint">We'll expand your answers into richer descriptions. Takes about 10 seconds.</div>

                <div class="onboarding-polish-preview">
                    <div class="onboarding-polish-before">
                        <div class="onboarding-polish-label">Your answers:</div>
                        <div class="onboarding-polish-content">"${this.escapeHtml(beforeExample)}"</div>
                    </div>
                    <div class="onboarding-polish-arrow">→</div>
                    <div class="onboarding-polish-after">
                        <div class="onboarding-polish-label">After polish:</div>
                        <div class="onboarding-polish-content">"${this.escapeHtml(afterExample)}"</div>
                    </div>
                </div>

                <div class="onboarding-polish-buttons">
                    <button class="onboarding-polish-btn onboarding-polish-yes" id="polish-yes">
                        <span class="onboarding-polish-icon">✨</span>
                        Yes, polish it
                    </button>
                    <button class="onboarding-polish-btn onboarding-polish-no" id="polish-no">
                        No, use as-is
                    </button>
                </div>

                <div class="onboarding-polish-loading" id="polish-loading" style="display: none;">
                    <div class="onboarding-polish-spinner"></div>
                    <span>Polishing your protocol...</span>
                </div>

                <div class="onboarding-polish-error" id="polish-error" style="display: none;">
                    <span>Couldn't polish right now. Using your original answers.</span>
                </div>
            </div>
        `;
    }

    setupPolishHandlers() {
        const yesBtn = this.modal.querySelector('#polish-yes');
        const noBtn = this.modal.querySelector('#polish-no');

        yesBtn.addEventListener('click', () => this.polishWithAI());
        noBtn.addEventListener('click', () => this.complete());
    }

    /**
     * Call AI to polish the user's answers
     */
    async polishWithAI() {
        const yesBtn = this.modal.querySelector('#polish-yes');
        const noBtn = this.modal.querySelector('#polish-no');
        const loadingEl = this.modal.querySelector('#polish-loading');
        const errorEl = this.modal.querySelector('#polish-error');

        // Show loading state
        yesBtn.disabled = true;
        noBtn.disabled = true;
        loadingEl.style.display = 'flex';
        errorEl.style.display = 'none';

        try {
            const response = await fetch('https://urfuxifxphtqsrkuoifn.supabase.co/functions/v1/onboarding-refine', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${SUPABASE_ANON_KEY}`
                },
                body: JSON.stringify({
                    displayName: this.answers.displayName,
                    currentRole: this.answers.currentRole,
                    voice: this.answers.voice,
                    challengeLevel: this.answers.challengeLevel,
                    currentFocus: this.answers.currentFocus || '',
                    philosophy: this.answers.philosophy || ''
                })
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            const polished = await response.json();

            // Apply polished data to answers
            if (polished.identity) {
                this.answers.polishedIdentity = polished.identity;
            }
            if (polished.currentFocus) {
                this.answers.polishedFocus = polished.currentFocus;
            }
            if (polished.philosophy) {
                this.answers.polishedPhilosophy = polished.philosophy;
            }

            this.wasPolished = true;
            this.complete();

        } catch (err) {
            console.error('AI polish failed:', err);

            // Show error, re-enable buttons for fallback
            loadingEl.style.display = 'none';
            errorEl.style.display = 'block';
            yesBtn.disabled = false;
            noBtn.disabled = false;

            // After showing error briefly, allow user to proceed without polish
            setTimeout(() => {
                this.complete();
            }, 2000);
        }
    }

    // ==================== Navigation ====================

    nextStep() {
        if (this.currentStep < this.totalCoreSteps) {
            this.currentStep++;
            this.renderStep();

            // Focus first interactive element
            setTimeout(() => {
                const firstInput = this.modal.querySelector('input, button.onboarding-option');
                if (firstInput) firstInput.focus();
            }, 50);
        }
    }

    prevStep() {
        if (this.currentStep > 1) {
            this.currentStep--;
            this.renderStep();
        }
    }

    // ==================== Preview ====================

    updatePreview() {
        const nameEl = this.modal.querySelector('#preview-name');
        const roleEl = this.modal.querySelector('#preview-role');
        const voiceEl = this.modal.querySelector('#preview-voice');
        const challengeEl = this.modal.querySelector('#preview-challenge');

        if (nameEl) nameEl.textContent = this.answers.displayName || '—';
        if (roleEl) roleEl.textContent = this.answers.currentRole || '—';

        if (voiceEl) {
            const voiceOpt = this.voiceOptions.find(v => v.value === this.answers.voice);
            voiceEl.textContent = voiceOpt ? voiceOpt.label : '—';
        }

        if (challengeEl) {
            const challengeOpt = this.challengeOptions.find(c => c.value === this.answers.challengeLevel);
            challengeEl.textContent = challengeOpt ? challengeOpt.label : '—';
        }
    }

    // ==================== Completion ====================

    /**
     * Complete the core wizard - populate protocol and save
     */
    complete() {
        // Build the data object to merge into ProtocolMemory
        const wizardData = this.buildProtocolData();

        // Merge into ProtocolMemory
        if (window.ProtocolMemory && typeof window.ProtocolMemory.deepMerge === 'function') {
            window.ProtocolMemory.data = window.ProtocolMemory.deepMerge(
                window.ProtocolMemory.data,
                wizardData
            );

            // Sync to forms
            if (typeof window.ProtocolMemory.populateForms === 'function') {
                window.ProtocolMemory.populateForms();
            }

            // Save to storage
            if (typeof window.ProtocolMemory.save === 'function') {
                window.ProtocolMemory.save();
            }
        }

        // Also save via storage manager if available (cloud sync)
        if (window.ProtocolMemoryApp?.storage) {
            window.ProtocolMemoryApp.storage.save();
        }

        // Mark welcome modal as seen (prevents collision - user already saw onboarding)
        localStorage.setItem('protocol_memory_welcome_seen', 'true');

        // Clean up per-profile skip flag (user changed their mind and completed)
        if (this.profileId) {
            localStorage.removeItem(`onboarding_skipped_${this.profileId}`);
        }

        // Clean up legacy global flags (no longer needed - data presence is the check)
        localStorage.removeItem('onboarding_completed');
        localStorage.removeItem('onboarding_skipped');

        // Close wizard
        this.close();

        // Show cognitive toolkit prompt (required for every new profile)
        // The toolkit has its own check for whether tools already exist
        const profileId = this.profileId;
        setTimeout(() => {
            if (window.ProtocolMemoryApp?.showCognitiveToolkitPrompt) {
                window.ProtocolMemoryApp.showCognitiveToolkitPrompt(profileId);
            }
        }, 300);

        // Dispatch completion event (for Session 13c smart defaults)
        window.dispatchEvent(new CustomEvent('onboarding-completed', {
            detail: {
                profileId: this.profileId,
                answers: { ...this.answers }
            }
        }));

        console.log('✨ Onboarding completed:', this.answers);
    }

    /**
     * Build protocol data object from wizard answers
     */
    buildProtocolData() {
        const {
            displayName, currentRole, voice, challengeLevel,
            currentFocus, philosophy,
            polishedIdentity, polishedFocus, polishedPhilosophy
        } = this.answers;

        // Use polished versions if available, otherwise build from raw answers
        let identityString;
        if (polishedIdentity) {
            identityString = polishedIdentity;
        } else {
            // Build identity string from name + role
            const identityParts = [];
            if (displayName) identityParts.push(displayName);
            if (currentRole) identityParts.push(currentRole);
            identityString = identityParts.join(', ');
        }

        const finalFocus = polishedFocus || currentFocus || '';
        const finalPhilosophy = polishedPhilosophy || philosophy || '';

        const data = {
            base: {
                identity: {
                    displayName: displayName,
                    currentRole: currentRole,
                    identity: identityString
                },
                thinking_style: {
                    voice: voice,
                    challengeLevel: challengeLevel,
                    // Set sensible defaults for other fields
                    analyticalMethod: 'read_the_room',
                    informationDensity: 'medium',
                    responseDepth: 'standard'
                }
            }
        };

        // Add optional depth fields if provided
        if (finalFocus) {
            data.base.identity.currentFocus = finalFocus;
        }
        if (finalPhilosophy) {
            data.base.identity.philosophy = finalPhilosophy;
        }

        return data;
    }

    // ==================== Utilities ====================

    escapeHtml(str) {
        if (!str) return '';
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // ==================== Check Methods ====================

    /**
     * Check if onboarding should be shown for a specific profile
     * Returns true if profile is empty and user hasn't skipped for this profile
     * @param {string} profileId - The profile ID to check
     */
    shouldShowForProfile(profileId) {
        // Safety check - need a profile ID
        if (!profileId) return false;

        // Don't show if profile already has meaningful IDENTITY data
        // Only check identity fields - thinking_style has default values that would
        // always be truthy ("professional_clarity", "balanced"), making hasData always true
        const data = window.ProtocolMemory?.data;
        const hasIdentityData = !!(
            data?.base?.identity?.displayName?.trim() ||
            data?.base?.identity?.currentRole?.trim() ||
            data?.base?.identity?.identity?.trim()
        );

        if (hasIdentityData) {
            console.log('🎓 Onboarding: Profile has identity data, skipping wizard');
            return false;
        }

        // Don't show if user already skipped for this specific profile
        const skipped = localStorage.getItem(`onboarding_skipped_${profileId}`);
        if (skipped) {
            console.log('🎓 Onboarding: User skipped for this profile');
            return false;
        }

        console.log('🎓 Onboarding: Empty profile, showing wizard');
        return true;
    }

    /**
     * @deprecated Use shouldShowForProfile(profileId) instead
     * Legacy check - kept for backwards compatibility
     */
    shouldShow() {
        return !localStorage.getItem('onboarding_completed') &&
               !localStorage.getItem('onboarding_skipped');
    }

    // ==================== Completion Modal (Session 13c) ====================

    /**
     * Initialize completion modal listener
     * Called once on wizard creation to listen for cognitive toolkit close
     */
    initCompletionModalListener() {
        // Track pending completion (set when onboarding completes)
        this.pendingCompletionProfileId = null;

        // When onboarding completes, mark pending
        window.addEventListener('onboarding-completed', (e) => {
            const { profileId } = e.detail || {};
            if (profileId) {
                this.pendingCompletionProfileId = profileId;
                console.log('🎓 Completion modal: Pending for profile', profileId);
            }
        });

        // When cognitive toolkit closes, show completion modal if pending
        window.addEventListener('cognitive-toolkit-closed', () => {
            if (this.pendingCompletionProfileId) {
                const profileId = this.pendingCompletionProfileId;
                this.pendingCompletionProfileId = null; // Clear pending

                // Check if already shown for this profile
                const shownKey = `pm_completion_shown_${profileId}`;
                if (localStorage.getItem(shownKey)) {
                    console.log('🎓 Completion modal: Already shown for profile', profileId);
                    return;
                }

                // Show after brief delay (let toolkit modal fully close)
                setTimeout(() => {
                    this.showCompletionModal(profileId);
                }, 300);
            }
        });
    }

    /**
     * Show the completion modal ("Your Protocol is Ready")
     * @param {string} profileId - The profile ID
     */
    showCompletionModal(profileId) {
        // Mark as shown for this profile
        localStorage.setItem(`pm_completion_shown_${profileId}`, 'true');

        // Get protocol data for preview
        const data = window.ProtocolMemory?.data;
        const identity = data?.base?.identity?.identity || '';
        const challenge = data?.base?.identity?.currentChallenge ||
                         data?.base?.thinking_style?.challengeLevel || '';

        // Get token count from prompt engine
        let tokenCount = 0;
        try {
            const protocol = window.ProtocolMemoryApp?.promptEngine?.generate() || '';
            // Rough token estimate: ~4 chars per token
            tokenCount = Math.round(protocol.length / 4);
        } catch (e) {
            tokenCount = 0;
        }

        // Truncate identity for preview
        const identityPreview = identity.length > 150
            ? identity.substring(0, 147) + '...'
            : identity;

        // Challenge level display mapping
        const challengeLabels = {
            'supportive': 'Supportive collaboration',
            'balanced': 'Balanced challenge',
            'adversarial': 'Rigorous push-back'
        };
        const challengeDisplay = challengeLabels[challenge] || challenge;

        // Create modal
        const overlay = document.createElement('div');
        overlay.className = 'completion-overlay';
        overlay.innerHTML = `
            <div class="completion-modal">
                <div class="completion-header">
                    <span class="completion-icon">✨</span>
                    <h2>Your Protocol is Ready</h2>
                </div>

                <div class="completion-preview">
                    ${identityPreview ? `
                    <div class="completion-preview-field">
                        <span class="completion-preview-label">Identity:</span>
                        <span class="completion-preview-value">"${this.escapeHtml(identityPreview)}"</span>
                    </div>
                    ` : ''}
                    ${challengeDisplay ? `
                    <div class="completion-preview-field">
                        <span class="completion-preview-label">Style:</span>
                        <span class="completion-preview-value">${this.escapeHtml(challengeDisplay)}</span>
                    </div>
                    ` : ''}
                    ${tokenCount > 0 ? `
                    <div class="completion-preview-stats">
                        ${tokenCount.toLocaleString()} tokens of context about you
                    </div>
                    ` : ''}
                </div>

                <div class="completion-cards">
                    <div class="completion-card">
                        <div class="completion-card-icon">📤</div>
                        <h3>Use Anywhere</h3>
                        <p>Copy your protocol and paste it into Claude, ChatGPT, Gemini - any AI.</p>
                        <button class="btn-primary completion-copy">Copy Protocol</button>
                    </div>

                    <div class="completion-card">
                        <div class="completion-card-icon">💬</div>
                        <h3>Chat Here</h3>
                        <p>Your protocol is already loaded. Start a conversation.</p>
                        <button class="btn-primary completion-chat">Start Chatting</button>
                    </div>
                </div>

                <button class="completion-close" aria-label="Close">&times;</button>
            </div>
        `;

        document.body.appendChild(overlay);

        // Event handlers
        const copyBtn = overlay.querySelector('.completion-copy');
        const chatBtn = overlay.querySelector('.completion-chat');
        const closeBtn = overlay.querySelector('.completion-close');

        // Copy Protocol - copies and shows toast, modal stays open
        copyBtn.onclick = async () => {
            try {
                const protocol = window.ProtocolMemoryApp?.promptEngine?.generate() || '';
                await navigator.clipboard.writeText(protocol);

                // Visual feedback
                copyBtn.textContent = 'Copied!';
                copyBtn.disabled = true;
                setTimeout(() => {
                    copyBtn.textContent = 'Copy Protocol';
                    copyBtn.disabled = false;
                }, 2000);

                // Toast
                if (window.ProtocolMemoryApp?.showToast) {
                    window.ProtocolMemoryApp.showToast('Copied! Paste into any AI to use your protocol.', 3000);
                }

                // Analytics
                if (window.Analytics) {
                    window.Analytics.track('completion_modal_copy');
                }
            } catch (e) {
                console.error('Failed to copy:', e);
                if (window.ProtocolMemoryApp?.showToast) {
                    window.ProtocolMemoryApp.showToast('Failed to copy. Please try again.', 3000);
                }
            }
        };

        // Start Chatting - closes modal, switches to chat mode, focuses input
        chatBtn.onclick = () => {
            overlay.remove();

            // Switch to chat mode
            const chatToggle = document.querySelector('[data-mode="chat"]');
            if (chatToggle) {
                chatToggle.click();
            }

            // Focus chat input after mode switch
            setTimeout(() => {
                const chatInput = document.querySelector('.chat-input__textarea');
                if (chatInput) {
                    chatInput.focus();
                }
            }, 100);

            // Analytics
            if (window.Analytics) {
                window.Analytics.track('completion_modal_chat');
            }
        };

        // Close button
        closeBtn.onclick = () => {
            overlay.remove();
            if (window.Analytics) {
                window.Analytics.track('completion_modal_closed');
            }
        };

        // Close on background click
        overlay.onclick = (e) => {
            if (e.target === overlay) {
                overlay.remove();
                if (window.Analytics) {
                    window.Analytics.track('completion_modal_dismissed');
                }
            }
        };

        // Analytics
        if (window.Analytics) {
            window.Analytics.track('completion_modal_shown');
        }

        console.log('🎓 Completion modal: Shown for profile', profileId);
    }
}

// Initialize and expose globally
window.OnboardingWizard = new OnboardingWizard();
