// Protocol Memory - Profile Manager
// Handles multiple AI profiles: creation, switching, management

class ProfileManager {
    constructor() {
        this.currentProfile = null;
        this.profiles = [];
        this.session = null;
        this.supabase = null;
        this.storageManager = null;

        // Initialize when Supabase is available
        this.initSupabase();
    }

    // Initialize Supabase client
    initSupabase() {
        if (typeof window.supabase !== 'undefined') {
            this.supabase = window.supabase;
        }
    }

    // Set references to other managers
    setStorageManager(storageManager) {
        this.storageManager = storageManager;
    }

    // Set authentication session
    setSession(session) {
        this.session = session;
        if (!session) {
            // In demo mode, maintain the local profile
            this.currentProfile = this.getLocalProfile();
            this.profiles = [this.currentProfile];
        }
    }

    // Check if user is authenticated (has active session)
    isAuthenticated() {
        return !!(this.session?.user?.id);
    }

    // Get or create local demo profile
    getLocalProfile() {
        const stored = localStorage.getItem('protocol-memory-demo-profile');
        if (stored) {
            try {
                return JSON.parse(stored);
            } catch (e) {
                console.warn('📦 Demo profile corrupted, creating new one');
            }
        }

        // Create default demo profile
        const demoProfile = {
            id: 'demo-profile',
            name: 'Personal',
            type: 'personal',
            avatar_color: '#10b981',
            avatar_icon: 'home',
            is_default: true,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        };

        this.saveLocalProfile(demoProfile);
        return demoProfile;
    }

    // Save demo profile to localStorage
    saveLocalProfile(profile) {
        try {
            localStorage.setItem('protocol-memory-demo-profile', JSON.stringify(profile));
            console.log('💾 Demo profile saved locally');
        } catch (e) {
            console.error('📦 Failed to save demo profile:', e);
        }
    }

    // Get all profiles for current user
    async getUserProfiles() {
        // Demo mode: return single local profile
        if (!this.isAuthenticated()) {
            const localProfile = this.getLocalProfile();
            this.profiles = [localProfile];
            this.currentProfile = localProfile;
            return this.profiles;
        }

        // Pro mode: get from Supabase
        if (!this.supabase) {
            console.warn('☁️ Cloud consciousness offline');
            return null; // FAIL-CLOSED: Return null, not empty array
        }

        try {
            const { data, error } = await this.supabase
                .from('profiles')
                .select('*')
                .eq('user_id', this.session.user.id)
                .order('is_default', { ascending: false }) // Default profile first
                .order('created_at', { ascending: true });

            if (error) {
                console.error('🎭 Identity archive corrupted:', error);
                return null; // FAIL-CLOSED: Return null, not empty array
            }

            this.profiles = data || [];
            return this.profiles;
        } catch (error) {
            console.error('👥 Profile constellation unreachable:', error);
            return null; // FAIL-CLOSED: Return null, not empty array
        }
    }

    // Get default profile for user
    async getDefaultProfile() {
        const profiles = await this.getUserProfiles();

        // Handle query failure gracefully
        if (profiles === null) {
            console.warn('🎭 Cannot fetch profiles for default selection');
            return null;
        }

        const defaultProfile = profiles.find(p => p.is_default);

        if (!defaultProfile && profiles.length > 0) {
            // If no default found, use first profile
            return profiles[0];
        }

        return defaultProfile;
    }

    // Create new profile
    async createProfile(name, type = 'custom', options = {}) {
        // Demo mode: cannot create additional profiles
        if (!this.isAuthenticated()) {
            console.warn('🎭 Profile creation requires authentication');
            throw new Error('Profile creation is only available for Pro users');
        }

        if (!this.supabase) {
            throw new Error('Supabase not available');
        }

        // Check if user can create more profiles
        // Session 23: Tier enforcement ENABLED
        const canCreate = await this.canCreateProfile();
        if (!canCreate) {
            throw new Error('Profile limit reached. Upgrade to Pro for unlimited profiles.');
        }

        // Check if name already exists (case-insensitive)
        const existingProfiles = await this.getUserProfiles();
        if (existingProfiles === null) {
            throw new Error('Cannot verify profile names. Please try again.');
        }
        const conflictingProfile = existingProfiles.find(p => p.name.toLowerCase() === name.toLowerCase());
        if (conflictingProfile) {
            // Suggest an alternative name
            let counter = 2;
            let suggestedName = `${name} ${counter}`;
            while (existingProfiles.some(p => p.name.toLowerCase() === suggestedName.toLowerCase())) {
                counter++;
                suggestedName = `${name} ${counter}`;
            }
            console.log(`Profile name conflict: "${name}" already exists as "${conflictingProfile.name}"`);
            throw new Error(`Profile name "${conflictingProfile.name}" already exists. Please choose a different name, such as "${suggestedName}".`);
        }

        try {
            // Create profile record
            const profileData = {
                user_id: this.session.user.id,
                name: name,
                type: type,
                avatar_color: options.avatarColor || '#6366f1',
                avatar_icon: options.avatarIcon || 'user',
                is_default: options.isDefault || false
            };

            const { data: profile, error: profileError } = await this.supabase
                .from('profiles')
                .insert(profileData)
                .select()
                .single();

            if (profileError) {
                console.error('✨ Identity manifestation failed:', profileError);
                throw profileError;
            }

            console.log('✨ New identity manifested:', profile.name);

            // Track profile creation
            if (window.Analytics) {
                window.Analytics.trackProfileCreated();
            }

            // Create initial protocol_memory record for this profile
            const { error: memoryError } = await this.supabase
                .from('protocol_memory')
                .insert({
                    user_id: this.session.user.id,
                    profile_id: profile.id,
                    base_data: {},
                    custom_contexts: [],
                    metadata: {
                        created: new Date().toISOString()
                    }
                });

            if (memoryError) {
                console.error('📚 Memory binding ritual failed:', memoryError);
                // Don't throw here - profile was created successfully
            }

            // Update local profiles list
            await this.getUserProfiles();

            return profile;
        } catch (error) {
            console.error('🎭 Profile creation spell misfired:', error);
            throw error;
        }
    }

    // Delete profile
    async deleteProfile(profileId) {
        if (!this.session?.user?.id) {
            throw new Error('No authenticated user session');
        }

        if (!this.supabase) {
            throw new Error('Supabase not available');
        }

        // Don't allow deletion of default profile if it's the only one
        const profiles = await this.getUserProfiles();

        // Handle query failure
        if (profiles === null) {
            throw new Error('Cannot verify profiles. Please try again.');
        }

        const profileToDelete = profiles.find(p => p.id === profileId);

        if (!profileToDelete) {
            throw new Error('Profile not found');
        }

        if (profileToDelete.is_default && profiles.length === 1) {
            throw new Error('Cannot delete the only profile');
        }

        try {
            // Delete profile (CASCADE will handle protocol_memory)
            const { error } = await this.supabase
                .from('profiles')
                .delete()
                .eq('id', profileId)
                .eq('user_id', this.session.user.id); // Security check

            if (error) {
                console.error('🌙 Identity dissolution failed:', error);
                throw error;
            }

            // If deleted profile was current, switch to default
            if (this.currentProfile?.id === profileId) {
                const defaultProfile = await this.getDefaultProfile();
                if (defaultProfile) {
                    await this.switchProfile(defaultProfile.id);
                }
            }

            // Update local profiles list
            await this.getUserProfiles();

            console.log('🌙 Identity dissolved:', profileId);
            return true;
        } catch (error) {
            console.error('🎭 Profile deletion spell misfired:', error);
            throw error;
        }
    }

    // Switch to a different profile
    async switchProfile(profileId) {
        // Demo mode: cannot switch profiles
        if (!this.isAuthenticated()) {
            console.log('🎭 Profile switching unavailable in demo mode');
            return this.currentProfile; // Return the single demo profile
        }

        // Find the profile in our cached list
        const profiles = await this.getUserProfiles();

        // Handle query failure
        if (profiles === null) {
            throw new Error('Cannot fetch profiles. Please try again.');
        }

        const targetProfile = profiles.find(p => p.id === profileId);

        if (!targetProfile) {
            throw new Error('Profile not found');
        }

        try {
            // Save current profile data if we have one loaded
            if (this.currentProfile && this.storageManager) {
                console.log('💾 Preserving current identity memories...');
                await this.storageManager.save();
            }

            // Switch to new profile
            this.currentProfile = targetProfile;

            // Update storage manager with new profile
            if (this.storageManager) {
                this.storageManager.setCurrentProfile(profileId);

                // Load data for new profile (will load from profile-specific key)
                // The load method now uses replace mode to completely replace data
                console.log('📚 Awakening identity:', targetProfile.name);
                const loadResult = await this.storageManager.load();
                console.log('📊 Data load result:', loadResult ? 'SUCCESS' : 'FAILED');

                // Ensure data references are synchronized before form population
                console.log('🔄 Synchronizing data references...');
                this.storageManager.data = this.storageManager.legacyStorage.data;

                // Populate forms with new profile data
                console.log('📝 Populating forms with profile data...');
                this.storageManager.populateForms();
                console.log('✅ Forms populated for profile:', targetProfile.name);

                // NEW (Session 22K.1): Populate relationship tab with new profile data
                if (this.storageManager.data.relationship) {
                    this.storageManager.populateRelationshipTab();
                }
            }

            console.log('🎭 Mask switch complete:', targetProfile.name);

            // CRITICAL: Persist current profile to prevent unwanted switching on page reload
            localStorage.setItem('protocol-memory-current-profile', profileId);

            // Emit event for UI updates
            this.emitProfileChange(targetProfile);

            // CRITICAL: Clear generated prompt to prevent data corruption
            // (stale prompt from Profile A applied to Profile B = relationship_memory corruption)
            const promptTextarea = document.getElementById('generated-prompt');
            if (promptTextarea) {
                promptTextarea.value = '';
            }
            const tokenInfo = document.getElementById('token-info');
            if (tokenInfo) {
                tokenInfo.innerHTML = '';
                tokenInfo.className = 'token-info';
            }

            // Check if onboarding wizard should show for this profile
            // Triggers for new/empty profiles, respects per-profile skip flags
            setTimeout(() => {
                if (window.OnboardingWizard &&
                    typeof window.OnboardingWizard.shouldShowForProfile === 'function' &&
                    window.OnboardingWizard.shouldShowForProfile(profileId)) {
                    window.OnboardingWizard.show(profileId);
                }
            }, 500);

            return targetProfile;
        } catch (error) {
            console.error('🔄 Identity shift malfunction:', error);
            throw error;
        }
    }

    // Initialize profiles for user (demo or authenticated)
    async initializeForUser() {
        // Demo mode: use local profile
        if (!this.isAuthenticated()) {
            this.currentProfile = this.getLocalProfile();
            this.profiles = [this.currentProfile];

            // Set the profile in storage manager
            if (this.storageManager) {
                this.storageManager.setCurrentProfile('demo-profile');
                // Load demo data
                await this.storageManager.load();
                // Populate forms with demo data
                this.storageManager.populateForms();
            }

            return true;
        }

        try {
            // Get user's profiles
            const profiles = await this.getUserProfiles();

            // Handle query failure
            if (profiles === null) {
                console.error('🎪 Cannot fetch user profiles - initialization blocked');
                return false;
            }

            if (profiles.length === 0) {
                // New user - convert demo profile to Personal
                console.log('👋 Welcome! Converting your demo profile to Personal...');

                // First, check if we have demo data to migrate
                let demoData = null;
                const demoKey = 'protocolMemory-demo';

                try {
                    const demoStored = localStorage.getItem(demoKey);
                    if (demoStored) {
                        demoData = JSON.parse(demoStored);
                        console.log('💾 Found demo data to migrate');
                    }
                } catch (e) {
                    console.log('📦 No demo data to migrate');
                }

                // Create Personal profile
                const defaultProfile = await this.createProfile('Personal', 'personal', {
                    avatarColor: '#10b981',
                    avatarIcon: 'home',
                    isDefault: true
                });

                // Switch to the new profile
                await this.switchProfile(defaultProfile.id);

                // Track signup (first profile created = signup complete)
                if (window.Analytics) {
                    window.Analytics.trackSignup();
                }

                // Onboarding wizard will be triggered by switchProfile() above
                // (handles all cases: first-time users, new profiles for existing users)

                // If we had demo data, migrate it to the Personal profile
                if (demoData && this.storageManager) {
                    console.log('🔄 Migrating demo data to Personal profile...');

                    // Set the demo data as current data
                    this.storageManager.legacyStorage.data = demoData;
                    this.storageManager.data = demoData;

                    // Save to the Personal profile's key (and sync to cloud)
                    await this.storageManager.save();

                    // Clear the demo key to avoid confusion
                    localStorage.removeItem(demoKey);

                    // CRITICAL: Also remove demo profile object
                    localStorage.removeItem('protocol-memory-demo-profile');

                    console.log('✨ Demo data migrated to Personal profile');
                    console.log('🧹 Demo profile cleaned up');

                    // Populate forms with migrated data
                    this.storageManager.populateForms();
                }

                return true;
            } else {
                // Existing user - restore last active profile or use default
                const savedProfileId = localStorage.getItem('protocol-memory-current-profile');

                // Check if saved profile still exists in user's profiles
                let targetProfile = null;
                if (savedProfileId) {
                    targetProfile = profiles.find(p => p.id === savedProfileId);
                }

                // If no saved profile or saved profile doesn't exist, use default
                if (!targetProfile) {
                    targetProfile = await this.getDefaultProfile();
                    console.log('🎭 No saved profile, using default:', targetProfile?.name);
                } else {
                    console.log('🎭 Restoring saved profile:', targetProfile.name);
                }

                if (targetProfile) {
                    await this.switchProfile(targetProfile.id);
                }

                return true;
            }
        } catch (error) {
            console.error('🎪 User initialization failed:', error);
            return false;
        }
    }

    // Check if user can create more profiles
    async canCreateProfile() {
        // Must be authenticated
        if (!this.session?.user?.id) {
            console.log('📈 Tier check: Not authenticated');
            return false;
        }

        try {
            // Get current profile count
            const profiles = await this.getUserProfiles();

            // FAIL-CLOSED: If we can't get profiles, block creation
            if (profiles === null) {
                console.log('📈 Tier check: Cannot verify profile count (query failed), blocking creation');
                return false;
            }

            const currentCount = profiles.length;

            // Default to FREE tier (1 profile max) - this is the SAFE default
            let maxProfiles = 1;
            let isPro = false;

            // Only upgrade to Pro if we can CONFIRM they have an active subscription
            // Any error or uncertainty = stay on free tier (protects revenue)
            try {
                if (window.stripeManager) {
                    isPro = await window.stripeManager.isPro();
                    if (isPro) {
                        maxProfiles = 999; // Unlimited for Pro
                    }
                }
            } catch (proError) {
                // Pro check failed - stay on free tier
                console.warn('📈 Pro check failed, using free tier:', proError.message || proError);
            }

            const canCreate = currentCount < maxProfiles;
            console.log(`📈 Tier check: ${currentCount} profiles, max ${maxProfiles}, isPro: ${isPro}, canCreate: ${canCreate}`);

            return canCreate;
        } catch (error) {
            console.error('📈 Profile check error:', error);
            return false; // Block on any error - safe default
        }
    }

    // Get user's profile limits and current usage
    async getProfileUsage() {
        if (!this.session?.user?.id) {
            return null;
        }

        try {
            const profiles = await this.getUserProfiles();

            // Handle query failure
            if (profiles === null) {
                console.warn('📉 Profile query failed, returning null usage');
                return null;
            }

            // Default to free tier
            let isPro = false;
            let tier = 'free';
            let max = 1;

            // Check Pro status
            try {
                if (window.stripeManager) {
                    isPro = await window.stripeManager.isPro();
                    if (isPro) {
                        tier = 'pro';
                        max = 999;
                    }
                }
            } catch (proError) {
                console.warn('📉 Pro check failed in getProfileUsage:', proError.message || proError);
            }

            return {
                current: profiles.length,
                max: max,
                tier: tier,
                canCreate: await this.canCreateProfile()
            };
        } catch (error) {
            console.error('📉 Usage oracle consultation failed:', error);
            return null;
        }
    }

    // Update profile details
    async updateProfile(profileId, updates) {
        if (!this.session?.user?.id) {
            throw new Error('No authenticated user session');
        }

        if (!this.supabase) {
            throw new Error('Supabase not available');
        }

        try {
            const { data, error } = await this.supabase
                .from('profiles')
                .update(updates)
                .eq('id', profileId)
                .eq('user_id', this.session.user.id) // Security check
                .select()
                .single();

            if (error) {
                console.error('🔄 Profile metamorphosis failed:', error);
                throw error;
            }

            // Update current profile if it was the one updated
            if (this.currentProfile?.id === profileId) {
                this.currentProfile = data;
            }

            // Update local profiles list
            await this.getUserProfiles();

            return data;
        } catch (error) {
            console.error('🎭 Profile update spell misfired:', error);
            throw error;
        }
    }

    // Emit profile change event
    emitProfileChange(profile) {
        const event = new CustomEvent('profile-changed', {
            detail: { profile, profiles: this.profiles }
        });
        window.dispatchEvent(event);
    }

    // Get current profile info
    getCurrentProfile() {
        return this.currentProfile;
    }

    // Get all cached profiles
    getAllProfiles() {
        // In demo mode, always return the single demo profile
        if (!this.isAuthenticated()) {
            return [this.getLocalProfile()];
        }
        return this.profiles;
    }


    // Check if user can switch profiles
    canSwitchProfiles() {
        // Only authenticated users can switch profiles
        return this.isAuthenticated();
    }

    // Check if profile UI should be shown
    shouldShowProfileUI() {
        // Only show profile UI for authenticated users
        return this.isAuthenticated();
    }

    // Export profile data
    async exportProfile(profileId = null) {
        const targetProfileId = profileId || this.currentProfile?.id;
        if (!targetProfileId) {
            throw new Error('No profile to export');
        }

        const originalProfileId = this.currentProfile?.id;
        const profile = this.profiles.find(p => p.id === targetProfileId);

        if (!profile) {
            throw new Error('Profile not found');
        }

        try {
            // Switch to profile if needed
            if (originalProfileId !== targetProfileId) {
                await this.switchProfile(targetProfileId);
            }

            // Get current data from storage manager
            if (this.storageManager) {
                // Update from forms to ensure we have latest data
                this.storageManager.updateFromForms();
            }

            // Get the current data structure
            const currentData = this.storageManager?.data || this.storageManager?.legacyStorage?.data || {};

            // Create export data structure
            const exportData = {
                version: '1.0',
                exportedAt: new Date().toISOString(),
                profileMetadata: {
                    name: profile.name,
                    type: profile.type,
                    avatar_color: profile.avatar_color,
                    avatar_icon: profile.avatar_icon,
                    originalId: profile.id
                },
                data: {
                    base: currentData.base || {},
                    customInstructions: currentData.customInstructions || {},
                    metadata: {
                        ...currentData.metadata,
                        exportedFrom: profile.name,
                        exportDate: new Date().toISOString()
                    }
                }
            };

            // Switch back if needed
            if (originalProfileId && originalProfileId !== targetProfileId) {
                await this.switchProfile(originalProfileId);
            }

            return exportData;
        } catch (error) {
            // Try to switch back on error
            if (originalProfileId && this.currentProfile?.id !== originalProfileId) {
                try {
                    await this.switchProfile(originalProfileId);
                } catch (switchError) {
                    console.error('Failed to switch back to original profile:', switchError);
                }
            }
            throw error;
        }
    }
}

// Make it available globally
window.ProfileManager = ProfileManager;