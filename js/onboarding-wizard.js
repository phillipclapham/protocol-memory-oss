/**
 * Onboarding Wizard
 * Conversational onboarding for new users - guides them through protocol creation
 * Session 13a: Core wizard (Steps 1-4), live preview, skip functionality
 */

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
            challengeLevel: ''
        };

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
            challengeLevel: ''
        };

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

        stepCurrentEl.textContent = this.currentStep;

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
                    <button class="onboarding-next-btn onboarding-complete-btn" id="step4-complete" ${this.answers.challengeLevel ? '' : 'disabled'}>Complete Setup</button>
                </div>
            </div>
        `;
    }

    setupStep4Handlers() {
        const options = this.modal.querySelectorAll('.onboarding-option');
        const completeBtn = this.modal.querySelector('#step4-complete');
        const backBtn = this.modal.querySelector('#step4-back');

        options.forEach(opt => {
            opt.addEventListener('click', () => {
                options.forEach(o => o.classList.remove('selected'));
                opt.classList.add('selected');

                this.answers.challengeLevel = opt.dataset.value;
                this.updatePreview();
                completeBtn.disabled = false;
            });
        });

        completeBtn.addEventListener('click', () => this.complete());
        backBtn.addEventListener('click', () => this.prevStep());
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
        const { displayName, currentRole, voice, challengeLevel } = this.answers;

        // Build identity string from name + role
        const identityParts = [];
        if (displayName) identityParts.push(displayName);
        if (currentRole) identityParts.push(currentRole);
        const identityString = identityParts.join(', ');

        return {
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
}

// Initialize and expose globally
window.OnboardingWizard = new OnboardingWizard();
