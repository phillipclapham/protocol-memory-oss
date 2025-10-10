// Protocol Memory - Public Content Selector
// Session 22b: Frontend Selection UI
// Manages which seeds and contexts appear on public profiles

class PublicContentSelector {
    constructor(profileManager, supabase) {
        this.profileManager = profileManager;
        this.supabase = supabase;

        // Current selections (UUID arrays)
        this.selectedSeeds = [];
        this.selectedContexts = [];

        // Save debounce timer
        this.saveTimer = null;
        this.saveDelay = 500; // ms

        // UI state
        this.isSaving = false;

        console.log('🎯 PublicContentSelector: Initialized');

        // Subscribe to profile changes
        this.initializeProfileListener();
    }

    /**
     * Initialize profile change listener
     * Updates UI visibility when profile switches or public status changes
     */
    initializeProfileListener() {
        window.addEventListener('profile-loaded', () => {
            this.loadSelections();
            this.updateAllUIVisibility();
        });

        window.addEventListener('profile-changed', () => {
            this.loadSelections();
            this.updateAllUIVisibility();
        });
    }

    /**
     * Load current selections for active profile
     * Reads public_seeds and public_contexts arrays from database
     */
    async loadSelections() {
        const profile = this.profileManager?.currentProfile;

        if (!profile) {
            this.selectedSeeds = [];
            this.selectedContexts = [];
            return;
        }

        // If profile has selections loaded, use them
        this.selectedSeeds = profile.public_seeds || [];
        this.selectedContexts = profile.public_contexts || [];

        console.log(`🎯 Loaded selections: ${this.selectedSeeds.length} seeds, ${this.selectedContexts.length} contexts`);

        // Update checkbox states
        this.updateCheckboxStates();
    }

    /**
     * Update all checkbox states based on current selections
     */
    updateCheckboxStates() {
        // Update seed checkboxes
        document.querySelectorAll('.seed-public-toggle').forEach(checkbox => {
            const seedId = checkbox.dataset.seedId;
            checkbox.checked = this.selectedSeeds.includes(seedId);
        });

        // Update context checkboxes
        document.querySelectorAll('.context-public-toggle').forEach(checkbox => {
            const contextId = checkbox.dataset.contextId;
            checkbox.checked = this.selectedContexts.includes(contextId);
        });
    }

    /**
     * Handle seed checkbox toggle
     * @param {string} seedId - UUID of the seed
     * @param {boolean} isChecked - New checkbox state
     */
    handleSeedToggle(seedId, isChecked) {
        if (isChecked) {
            // Add to selection
            if (!this.selectedSeeds.includes(seedId)) {
                this.selectedSeeds.push(seedId);
            }
        } else {
            // Remove from selection
            this.selectedSeeds = this.selectedSeeds.filter(id => id !== seedId);
        }

        console.log(`🎯 Seed ${isChecked ? 'added' : 'removed'}: ${seedId}`);

        // Auto-save (debounced)
        this.debouncedSave();
    }

    /**
     * Handle context checkbox toggle
     * @param {string} contextId - UUID of the context
     * @param {boolean} isChecked - New checkbox state
     */
    handleContextToggle(contextId, isChecked) {
        if (isChecked) {
            // Add to selection
            if (!this.selectedContexts.includes(contextId)) {
                this.selectedContexts.push(contextId);
            }
        } else {
            // Remove from selection
            this.selectedContexts = this.selectedContexts.filter(id => id !== contextId);
        }

        console.log(`🎯 Context ${isChecked ? 'added' : 'removed'}: ${contextId}`);

        // Auto-save (debounced)
        this.debouncedSave();
    }

    /**
     * Debounced save - waits for user to finish toggling before saving
     */
    debouncedSave() {
        clearTimeout(this.saveTimer);
        this.saveTimer = setTimeout(() => {
            this.saveSelections();
        }, this.saveDelay);
    }

    /**
     * Save selections to database
     * Updates public_seeds and public_contexts columns in profiles table
     */
    async saveSelections() {
        const profile = this.profileManager?.currentProfile;

        if (!profile || !profile.id) {
            console.warn('🎯 Cannot save: No active profile');
            return;
        }

        // Don't save for demo profile (not in database)
        if (profile.id === 'demo-profile') {
            console.log('🎯 Demo profile: Selections not persisted');
            return;
        }

        if (!this.supabase) {
            console.warn('🎯 Cannot save: Supabase not available');
            return;
        }

        this.isSaving = true;
        this.showSaveStatus('saving');

        try {
            const { data, error } = await this.supabase
                .from('profiles')
                .update({
                    public_seeds: this.selectedSeeds,
                    public_contexts: this.selectedContexts
                })
                .eq('id', profile.id)
                .select()
                .single();

            if (error) {
                console.error('❌ PublicContentSelector: Save failed:', error);
                this.showSaveStatus('error');
                return;
            }

            console.log(`✅ Saved selections: ${this.selectedSeeds.length} seeds, ${this.selectedContexts.length} contexts`);

            // Update profile manager's cache
            if (this.profileManager.currentProfile) {
                this.profileManager.currentProfile.public_seeds = this.selectedSeeds;
                this.profileManager.currentProfile.public_contexts = this.selectedContexts;
            }

            this.showSaveStatus('saved');

        } catch (e) {
            console.error('❌ PublicContentSelector: Save exception:', e);
            this.showSaveStatus('error');
        } finally {
            this.isSaving = false;
        }
    }

    /**
     * Show save status feedback
     * @param {string} status - 'saving' | 'saved' | 'error'
     */
    showSaveStatus(status) {
        // Optional: Add toast notification or status indicator
        // For now, just log
        if (status === 'saved') {
            console.log('💾 Public content selections saved');
        } else if (status === 'error') {
            console.error('❌ Failed to save public content selections');
        }
    }

    /**
     * Update visibility of all public-only UI elements
     * Shows/hides based on current profile's is_public status
     * @param {boolean|null} isPublicOverride - Explicitly pass public state (bypasses ProfileManager read)
     */
    updateAllUIVisibility(isPublicOverride = null) {
        const profile = this.profileManager?.currentProfile;
        // Use override if provided (fresh from database), otherwise read from profile
        const isPublic = isPublicOverride !== null ? isPublicOverride : (profile?.is_public === true);

        console.log(`🎯 Updating UI visibility: profile is ${isPublic ? 'PUBLIC' : 'PRIVATE'}${isPublicOverride !== null ? ' (explicit)' : ' (from profile)'}`);

        // Update Identity tab public fields visibility
        this.updatePublicFieldsVisibility(isPublic);

        // Trigger re-render of seed and context cards
        // (They will check isPublic and conditionally render checkboxes)
        this.triggerCardRerender();
    }

    /**
     * Update visibility of Identity tab public-only fields
     * @param {boolean} isVisible - Show fields (true) or hide (false)
     */
    updatePublicFieldsVisibility(isVisible) {
        const publicFields = document.querySelectorAll('[data-public-only="true"]');

        publicFields.forEach(field => {
            if (isVisible) {
                field.style.display = '';
                field.classList.add('fade-in');
            } else {
                field.style.display = 'none';
                field.classList.remove('fade-in');
            }
        });
    }

    /**
     * Trigger re-render of seed and context cards
     * This allows them to conditionally show/hide checkboxes
     */
    triggerCardRerender() {
        // Seeds UI
        if (window.seedsUI?.renderSeedsList) {
            window.seedsUI.renderSeedsList();
        }

        // Contexts UI
        if (window.contextUI?.renderContextList) {
            window.contextUI.renderContextList();
        }
    }

    /**
     * Check if current profile is public
     * @returns {boolean}
     */
    isProfilePublic() {
        return this.profileManager?.currentProfile?.is_public === true;
    }

    /**
     * Get current selections
     * @returns {{seeds: string[], contexts: string[]}}
     */
    getSelections() {
        return {
            seeds: [...this.selectedSeeds],
            contexts: [...this.selectedContexts]
        };
    }
}

// Export to window for global access
window.PublicContentSelector = PublicContentSelector;
