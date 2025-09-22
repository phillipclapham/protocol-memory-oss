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
            this.currentProfile = null;
            this.profiles = [];
        }
    }

    // Get all profiles for current user
    async getUserProfiles() {
        if (!this.session?.user?.id) {
            console.warn('🕰️ No authenticated soul detected');
            return [];
        }

        if (!this.supabase) {
            console.warn('☁️ Cloud consciousness offline');
            return [];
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
                return [];
            }

            this.profiles = data || [];
            return this.profiles;
        } catch (error) {
            console.error('👥 Profile constellation unreachable:', error);
            return [];
        }
    }

    // Get default profile for user
    async getDefaultProfile() {
        const profiles = await this.getUserProfiles();
        const defaultProfile = profiles.find(p => p.is_default);

        if (!defaultProfile && profiles.length > 0) {
            // If no default found, use first profile
            return profiles[0];
        }

        return defaultProfile;
    }

    // Create new profile
    async createProfile(name, type = 'custom', options = {}) {
        if (!this.session?.user?.id) {
            throw new Error('No authenticated user session');
        }

        if (!this.supabase) {
            throw new Error('Supabase not available');
        }

        // Check if user can create more profiles
        // TEMPORARILY DISABLED until Phase 4 Monetization implements profile_limits table
        // const canCreate = await this.canCreateProfile();
        // if (!canCreate) {
        //     throw new Error('Profile limit reached for current tier');
        // }

        // Check if name already exists (case-insensitive)
        const existingProfiles = await this.getUserProfiles();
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
        if (!this.session?.user?.id) {
            throw new Error('No authenticated user session');
        }

        // Find the profile in our cached list
        const profiles = await this.getUserProfiles();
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

                // Clear existing data to ensure clean profile isolation
                console.log('🧹 Clearing previous profile data for clean isolation...');
                // Don't set to null - use a valid empty structure to prevent undefined errors
                const emptyData = this.storageManager.legacyStorage.getDefaultData();
                this.storageManager.data = emptyData;
                this.storageManager.legacyStorage.data = emptyData;

                // Load data for new profile
                console.log('📚 Awakening identity:', targetProfile.name);
                const loadResult = await this.storageManager.load();
                console.log('📊 Data load result:', loadResult ? 'SUCCESS' : 'FAILED');

                // Ensure data references are synchronized before form population
                console.log('🔄 Synchronizing data references...');
                this.storageManager.data = this.storageManager.legacyStorage.data;

                // Populate forms with new profile data (conversion already handled in normalizeFromSupabase)
                console.log('📝 Populating forms with profile data...');
                this.storageManager.populateForms();
                console.log('✅ Forms populated for profile:', targetProfile.name);
            }

            console.log('🎭 Mask switch complete:', targetProfile.name);

            // Emit event for UI updates
            this.emitProfileChange(targetProfile);

            return targetProfile;
        } catch (error) {
            console.error('🔄 Identity shift malfunction:', error);
            throw error;
        }
    }

    // Initialize profiles for new authenticated user
    async initializeForUser() {
        if (!this.session?.user?.id) {
            return false;
        }

        try {
            // Get user's profiles
            const profiles = await this.getUserProfiles();

            if (profiles.length === 0) {
                // New user - create default profile
                console.log('👋 Welcome, traveler! Creating your first identity...');

                const defaultProfile = await this.createProfile('Personal', 'personal', {
                    avatarColor: '#10b981',
                    avatarIcon: 'home',
                    isDefault: true
                });

                // Switch to the new default profile
                await this.switchProfile(defaultProfile.id);

                return true;
            } else {
                // Existing user - switch to default profile
                const defaultProfile = await this.getDefaultProfile();
                if (defaultProfile) {
                    await this.switchProfile(defaultProfile.id);
                }

                return true;
            }
        } catch (error) {
            console.error('🎪 User initialization circus failed:', error);
            return false;
        }
    }

    // Check if user can create more profiles
    async canCreateProfile() {
        if (!this.session?.user?.id) {
            return false;
        }

        if (!this.supabase) {
            return false;
        }

        try {
            // Get current profile count
            const profiles = await this.getUserProfiles();
            const currentCount = profiles.length;

            // Get user's tier limits
            const { data: limits, error } = await this.supabase
                .from('profile_limits')
                .select('max_profiles')
                .eq('user_id', this.session.user.id)
                .single();

            if (error && error.code !== 'PGRST116') {
                console.error('📈 Profile limit divination failed:', error);
                // Default to free tier limits if error
                return currentCount < 1;
            }

            const maxProfiles = limits?.max_profiles || 1; // Default to free tier
            return currentCount < maxProfiles;
        } catch (error) {
            console.error('✨ Profile possibility check misfired:', error);
            return false;
        }
    }

    // Get user's profile limits and current usage
    async getProfileUsage() {
        if (!this.session?.user?.id) {
            return null;
        }

        try {
            const profiles = await this.getUserProfiles();

            const { data: limits, error } = await this.supabase
                .from('profile_limits')
                .select('*')
                .eq('user_id', this.session.user.id)
                .single();

            return {
                current: profiles.length,
                max: limits?.max_profiles || 1,
                tier: limits?.tier || 'free',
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
        return this.profiles;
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
                    color: profile.color,
                    icon: profile.icon,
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