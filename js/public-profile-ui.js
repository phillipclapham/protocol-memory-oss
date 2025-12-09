// Protocol Memory - Public Profile UI Controller
// Session 21c: API & UI Integration
// Handles public profile settings UI and user interactions

class PublicProfileUI {
    constructor(app) {
        this.app = app;
        this.publicProfilesManager = app.publicProfilesManager;
        this.profileManager = app.profileManager;
        this.currentProfile = null;
        this.usernameValidationTimer = null;

        this.init();
    }

    init() {
        // Wait for DOM to be ready
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.bindElements());
        } else {
            this.bindElements();
        }
    }

    bindElements() {
        // Bind UI elements
        this.publicToggle = document.getElementById('profile-public-toggle');
        this.usernameInput = document.getElementById('public-username');
        this.visibilityCheckboxes = document.querySelectorAll('.public-visibility');
        this.customBioInput = document.getElementById('custom-bio');
        this.saveBtn = document.getElementById('save-public-profile-btn');
        this.cancelBtn = document.getElementById('cancel-public-profile-btn');
        this.copyUrlBtn = document.getElementById('copy-public-url-btn');
        this.upgradeBtn = document.getElementById('upgrade-to-pro-btn');

        // Bind events
        this.bindEvents();

        // Load current profile public settings
        this.loadPublicSettings();
    }

    bindEvents() {
        if (!this.publicToggle) return;

        // Public toggle
        this.publicToggle.addEventListener('change', () => {
            this.handlePublicToggle();
        });

        // Username validation (debounced)
        this.usernameInput?.addEventListener('input', () => {
            this.debouncedUsernameValidation();
        });

        // Visibility checkboxes
        this.visibilityCheckboxes?.forEach(checkbox => {
            checkbox.addEventListener('change', () => {
                this.updatePublicFieldsPreview();
            });
        });

        // Save button
        this.saveBtn?.addEventListener('click', () => {
            this.savePublicProfile();
        });

        // Cancel button
        this.cancelBtn?.addEventListener('click', () => {
            this.cancelPublicProfile();
        });

        // Copy URL button
        this.copyUrlBtn?.addEventListener('click', () => {
            this.copyPublicUrl();
        });

        // Upgrade button
        this.upgradeBtn?.addEventListener('click', () => {
            // TODO: Session 23 - Implement Stripe checkout
            this.app.updateStatus('⚠️ Upgrade flow coming in Session 23');
        });
    }

    async loadPublicSettings() {
        const profile = this.profileManager.currentProfile;
        if (!profile) return;

        this.currentProfile = profile;

        // Store original username for comparison (to skip validation if unchanged)
        this.originalUsername = profile.public_username || '';

        // Public profiles are free for all users (network effect > subscription revenue)
        // Show config section directly, hide upgrade prompt
        const upgradePrompt = document.getElementById('public-profile-upgrade-prompt');
        const configSection = document.getElementById('public-profile-config');
        if (upgradePrompt) upgradePrompt.style.display = 'none';
        if (configSection) configSection.style.display = 'block';

        // Load current public settings
        if (this.publicToggle) {
            this.publicToggle.checked = profile.is_public || false;
        }
        if (this.usernameInput) {
            this.usernameInput.value = profile.public_username || '';
        }
        if (this.customBioInput) {
            this.customBioInput.value = profile.custom_bio || '';
        }

        // Load visibility settings from public_fields
        // Phase C redesign: visibility flags control what visitors see
        const publicFields = profile.public_fields || {};
        const visibility = publicFields.visibility || {};

        this.visibilityCheckboxes?.forEach(checkbox => {
            const key = checkbox.dataset.visibility;
            // Backwards compatibility: if no visibility object exists, default to true
            // This ensures existing users see all their content by default
            checkbox.checked = visibility[key] !== undefined ? visibility[key] : true;
        });

        // Show/hide username config based on toggle
        this.handlePublicToggle();
    }

    async handlePublicToggle() {
        if (!this.publicToggle) return;

        const isPublic = this.publicToggle.checked;
        const usernameConfig = document.getElementById('public-username-config');

        // TOGGLE OFF: Auto-save immediately (user wants profile private)
        if (!isPublic && this.currentProfile?.is_public) {
            // Profile WAS public, user is turning it OFF
            await this.autoSaveToggle(false);
            // Hide username config
            if (usernameConfig) usernameConfig.style.display = 'none';
            return;
        }

        // TOGGLE ON: Check if another profile is already public
        if (isPublic) {
            const result = await this.publicProfilesManager.getCurrentPublicProfile();

            if (result.profile && result.profile.id !== this.currentProfile.id) {
                // Another profile is already public, warn user
                const confirmed = await window.confirmModal.show(
                    '⚠️ One Public Profile Per User',
                    `Your profile "${result.profile.name}" is already public. Making this profile public will automatically make "${result.profile.name}" private. Continue?`,
                    'Yes, Switch Public Profile',
                    'Cancel'
                );

                if (!confirmed) {
                    // User cancelled, revert toggle
                    this.publicToggle.checked = false;
                    if (usernameConfig) usernameConfig.style.display = 'none';
                    return;
                }
            }

            // Check if profile has a valid username
            const hasValidUsername = this.currentProfile?.public_username &&
                                    this.currentProfile.public_username.trim().length > 0;

            if (hasValidUsername) {
                // Has username - auto-save immediately
                await this.autoSaveToggle(true);
                // Show username config (for editing)
                if (usernameConfig) usernameConfig.style.display = 'block';
            } else {
                // No username - show form, require manual save
                if (usernameConfig) usernameConfig.style.display = 'block';
                // Don't auto-save - user must provide username and click Save
            }
        } else {
            // FIX 3: ALWAYS HIDE CONFIG WHEN PRIVATE
            // Profile is already private (not toggling, just loading settings)
            // Ensure username config is hidden
            if (usernameConfig) usernameConfig.style.display = 'none';
        }
    }

    /**
     * Auto-save toggle state (for immediate on/off switching)
     * @param {boolean} isPublic - Make public (true) or private (false)
     */
    async autoSaveToggle(isPublic) {
        if (!this.currentProfile) return;

        const profileId = this.currentProfile.id;

        // Validate profile ID
        if (!profileId || profileId === 'demo-profile') {
            this.app.updateStatus('❌ Demo profile cannot be made public. Please sign in.');
            this.publicToggle.checked = false;
            return;
        }

        // FIX 1: USERNAME RELEASE CONFIRMATION
        // If turning OFF and profile has username, confirm before releasing
        if (!isPublic && this.currentProfile?.public_username) {
            const username = this.currentProfile.public_username;
            const confirmed = await window.confirmModal.show(
                '⚠️ Release Username?',
                `Making your profile private will release username "${username}". Anyone can claim it while your profile is private. Continue?`,
                'Yes, Make Private',
                'Cancel'
            );

            if (!confirmed) {
                // User cancelled - revert toggle
                this.publicToggle.checked = true;
                return;
            }
        }

        try {
            // Call toggle API
            const result = await this.publicProfilesManager.togglePublic(profileId, isPublic);

            if (!result.success) {
                // Handle errors
                if (result.error === 'REQUIRES_AUTH') {
                    this.app.updateStatus('❌ ' + result.message);
                    setTimeout(() => {
                        if (this.app.showSignInModal) {
                            this.app.showSignInModal();
                        }
                    }, 1500);
                } else {
                    this.app.updateStatus(`❌ ${result.error}`);
                }
                // Revert toggle on error
                this.publicToggle.checked = !isPublic;
                return;
            }

            // Success! Update state
            if (isPublic) {
                this.app.updateStatus('✅ Profile is now public');
                // Update current profile state (local reference)
                this.currentProfile.is_public = true;
                // CRITICAL: Update ProfileManager's state directly (canonical source that components read)
                if (this.profileManager?.currentProfile) {
                    this.profileManager.currentProfile.is_public = true;
                }
            } else {
                this.app.updateStatus('✅ Profile is now private');
                // Update current profile state (local reference)
                this.currentProfile.is_public = false;
                this.currentProfile.public_username = null;
                // CRITICAL: Update ProfileManager's state directly (canonical source that components read)
                if (this.profileManager?.currentProfile) {
                    this.profileManager.currentProfile.is_public = false;
                    this.profileManager.currentProfile.public_username = null;
                }
                if (this.usernameInput) this.usernameInput.value = '';

                // Hide public URL display
                const urlDisplay = document.getElementById('public-url-display');
                if (urlDisplay) urlDisplay.style.display = 'none';
            }

            // FIX 2: TRIGGER UI REFRESH
            // Update Identity fields and seed/context checkboxes immediately
            // Pass isPublic explicitly to avoid state sync issues
            if (window.publicContentSelector) {
                window.publicContentSelector.updateAllUIVisibility(isPublic);
                console.log('🎯 Triggered UI refresh after toggle');
            }

            // FIX 3 (Session 22C): Dispatch event for all components to re-render
            // Event-driven approach ensures all UI components see the state change immediately
            window.dispatchEvent(new CustomEvent('profile-public-state-changed', {
                detail: { isPublic, profileId }
            }));
            console.log(`🔔 Dispatched profile-public-state-changed event: isPublic=${isPublic}`);

            console.log(`✅ Auto-saved toggle: ${isPublic ? 'public' : 'private'}`);

        } catch (error) {
            console.error('❌ Auto-save toggle failed:', error);
            this.app.updateStatus(`❌ ${error.message}`);
            // Revert toggle on error
            this.publicToggle.checked = !isPublic;
        }
    }

    debouncedUsernameValidation() {
        clearTimeout(this.usernameValidationTimer);

        this.usernameValidationTimer = setTimeout(() => {
            this.validateUsername();
        }, 500); // 500ms debounce
    }

    async validateUsername() {
        const username = this.usernameInput?.value.trim();
        const validationMsg = document.getElementById('username-validation');
        const usernamePreview = document.getElementById('username-preview');

        if (!username) {
            if (validationMsg) {
                validationMsg.textContent = '';
                validationMsg.className = 'field-hint validation-message';
            }
            if (usernamePreview) usernamePreview.textContent = 'yourname';
            return;
        }

        // Client-side format validation
        const formatValidation = this.publicProfilesManager.validateUsername(username);
        if (!formatValidation.valid) {
            if (validationMsg) {
                validationMsg.textContent = `❌ ${formatValidation.error}`;
                validationMsg.className = 'field-hint validation-message error';
            }
            if (usernamePreview) usernamePreview.textContent = 'yourname';
            return;
        }

        // Skip uniqueness check if username hasn't changed from original
        if (username.toLowerCase() === this.originalUsername.toLowerCase()) {
            if (validationMsg) {
                validationMsg.textContent = '✅ Current username';
                validationMsg.className = 'field-hint validation-message success';
            }
            if (usernamePreview) usernamePreview.textContent = username;
            return;
        }

        // Server-side uniqueness check
        if (validationMsg) {
            validationMsg.textContent = '⏳ Checking availability...';
            validationMsg.className = 'field-hint validation-message checking';
        }

        // Pass current profile ID to exclude from check
        const availability = await this.publicProfilesManager.checkUsernameAvailable(
            username,
            this.currentProfile?.id
        );

        if (availability.available) {
            if (validationMsg) {
                validationMsg.textContent = '✅ Username available';
                validationMsg.className = 'field-hint validation-message success';
            }
            if (usernamePreview) usernamePreview.textContent = username;
        } else {
            if (validationMsg) {
                validationMsg.textContent = `❌ ${availability.error || 'Username already taken'}`;
                validationMsg.className = 'field-hint validation-message error';
            }
            if (usernamePreview) usernamePreview.textContent = 'yourname';
        }
    }

    updatePublicFieldsPreview() {
        // Update preview as user selects sections
        // (Could add live preview of what will be public)
    }

    async savePublicProfile() {
        if (!this.saveBtn) return;

        const btnText = this.saveBtn.querySelector('.btn-text');
        const btnLoading = this.saveBtn.querySelector('.btn-loading');

        // Show loading state
        if (btnText) btnText.style.display = 'none';
        if (btnLoading) btnLoading.style.display = 'inline';
        this.saveBtn.disabled = true;

        try {
            // CHECK AUTHENTICATION FIRST (before any validation)
            if (!this.app.authManager?.isAuthenticated()) {
                this.app.updateStatus('❌ Public profiles require a free account. Sign in to share your profile publicly.');
                // Show sign-in modal after brief delay
                setTimeout(() => {
                    if (this.app.showSignInModal) {
                        this.app.showSignInModal();
                    }
                }, 1500);
                return;
            }

            const profileId = this.currentProfile.id;

            // DEFENSIVE: Validate profile ID before database operations
            if (!profileId || profileId === 'demo-profile') {
                throw new Error('Invalid profile. Please refresh the page and try again.');
            }

            // Additional validation: Must be a UUID
            const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
            if (!uuidRegex.test(profileId)) {
                console.error('❌ Invalid profile ID:', profileId);
                throw new Error('Invalid profile ID format. Please refresh the page.');
            }

            const isPublic = this.publicToggle?.checked || false;
            const username = this.usernameInput?.value.trim() || '';
            const customBio = this.customBioInput?.value.trim() || '';

            // Step 1: Toggle public/private
            const toggleResult = await this.publicProfilesManager.togglePublic(profileId, isPublic);
            if (!toggleResult.success) {
                // Handle auth requirement specially (backup check)
                if (toggleResult.error === 'REQUIRES_AUTH') {
                    this.app.updateStatus('❌ ' + toggleResult.message);
                    // Show sign-in modal after brief delay
                    setTimeout(() => {
                        if (this.app.showSignInModal) {
                            this.app.showSignInModal();
                        }
                    }, 1500);
                    return;
                }
                throw new Error(toggleResult.error);
            }

            // Step 2: Set username (if public)
            if (isPublic && username) {
                const usernameResult = await this.publicProfilesManager.setPublicUsername(profileId, username);
                if (!usernameResult.success) {
                    throw new Error(usernameResult.error);
                }
            }

            // Step 3: Build public_fields with visibility flags
            // Phase C redesign: collect visibility flags (what visitors can see)
            const visibility = {};
            this.visibilityCheckboxes?.forEach(checkbox => {
                const key = checkbox.dataset.visibility;
                visibility[key] = checkbox.checked;
            });

            const publicFields = this.publicProfilesManager.buildPublicFields(
                this.app.storage.data,
                visibility
            );

            const fieldsResult = await this.publicProfilesManager.updatePublicFields(profileId, publicFields);
            if (!fieldsResult.success) {
                throw new Error(fieldsResult.error);
            }

            // Step 4: Set custom bio
            const bioResult = await this.publicProfilesManager.setCustomBio(profileId, customBio);
            if (!bioResult.success) {
                throw new Error(bioResult.error);
            }

            // Success!
            this.app.updateStatus('✅ Public profile saved');

            // Show public URL if profile is public
            const urlDisplay = document.getElementById('public-url-display');
            const usernameDisplay = document.getElementById('public-username-display');
            if (isPublic && username) {
                if (urlDisplay) urlDisplay.style.display = 'block';
                if (usernameDisplay) usernameDisplay.textContent = username;
            } else {
                if (urlDisplay) urlDisplay.style.display = 'none';
            }

        } catch (error) {
            console.error('❌ Failed to save public profile:', error);
            this.app.updateStatus(`❌ ${error.message}`);
        } finally {
            // Reset loading state
            if (btnText) btnText.style.display = 'inline';
            if (btnLoading) btnLoading.style.display = 'none';
            this.saveBtn.disabled = false;
        }
    }

    cancelPublicProfile() {
        // Reload saved settings (reverts any unsaved changes)
        this.loadPublicSettings();

        // Clear validation messages
        const validationMsg = document.getElementById('username-validation');
        if (validationMsg) {
            validationMsg.textContent = '';
            validationMsg.className = 'field-hint validation-message';
        }

        // Reset username preview to original
        const usernamePreview = document.getElementById('username-preview');
        if (usernamePreview && this.originalUsername) {
            usernamePreview.textContent = this.originalUsername;
        } else if (usernamePreview) {
            usernamePreview.textContent = 'yourname';
        }

        // handlePublicToggle() is already called in loadPublicSettings (line 128)
        // No need to call it again here - that was causing the reopen bug

        this.app.updateStatus('Changes cancelled');
    }

    async copyPublicUrl() {
        const username = this.usernameInput?.value.trim();
        if (!username) return;

        const url = this.publicProfilesManager.getPublicProfileUrl(username);

        try {
            await navigator.clipboard.writeText(url);
            this.app.updateStatus('✅ Public URL copied to clipboard');
        } catch (error) {
            console.error('Failed to copy URL:', error);
            this.app.updateStatus('❌ Failed to copy URL');
        }
    }

    async getUserTier() {
        // Public profiles are now FREE for all users (network effect strategy)
        // This function is no longer used for gating public profiles
        // Kept for potential future Pro features (analytics, custom domains, etc.)
        // TODO: Session 23 - Implement actual tier checking for unlimited profiles
        return 'free';
    }
}

// Export to window for use in app.js
window.PublicProfileUI = PublicProfileUI;
