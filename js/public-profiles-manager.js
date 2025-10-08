// Protocol Memory - Public Profiles Manager
// Session 21a: Database & Backend Core
// Handles public profile visibility and field-level privacy controls

class PublicProfilesManager {
    constructor() {
        this.supabase = null;
        this.session = null;
        this.profileManager = null;

        // Initialize when Supabase is available
        this.initSupabase();
    }

    // Initialize Supabase client
    initSupabase() {
        if (typeof window.supabase !== 'undefined') {
            this.supabase = window.supabase;
            console.log('🌐 PublicProfilesManager: Supabase initialized');
        }
    }

    // Set authentication session
    setSession(session) {
        this.session = session;
    }

    // Set reference to profile manager
    setProfileManager(profileManager) {
        this.profileManager = profileManager;
    }

    // Check if user is authenticated
    isAuthenticated() {
        return !!(this.session?.user?.id);
    }

    // Helper: Check if string is a valid UUID
    isValidUUID(str) {
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        return uuidRegex.test(str);
    }

    // ========================================================================
    // PUBLIC PROFILE TOGGLE
    // ========================================================================

    /**
     * Toggle profile public/private
     * Enforces one public profile per user (others become private automatically)
     *
     * @param {string} profileId - UUID of profile to toggle
     * @param {boolean} isPublic - Make public (true) or private (false)
     * @returns {Promise<{success: boolean, error?: string}>}
     */
    async togglePublic(profileId, isPublic) {
        if (!this.isAuthenticated()) {
            return {
                success: false,
                error: 'REQUIRES_AUTH',
                message: 'Public profiles require a free account. Sign in to share your profile publicly.'
            };
        }

        if (!this.supabase) {
            return { success: false, error: 'Cloud connection unavailable' };
        }

        // Public profiles require authentication (only database profiles can be public)
        if (!this.session?.user?.id) {
            return {
                success: false,
                error: 'REQUIRES_AUTH',
                message: 'Public profiles require a free account. Sign in to share your profile publicly.'
            };
        }

        try {
            // If making this profile public, first make all other user's profiles private
            // (Enforces one public profile per user at application level)
            // Only run this if profileId is a valid UUID (skip for demo-profile)
            if (isPublic && this.isValidUUID(profileId)) {
                const { error: clearError } = await this.supabase
                    .from('profiles')
                    .update({ is_public: false })
                    .eq('user_id', this.session.user.id)
                    .neq('id', profileId);

                if (clearError) {
                    console.error('⚠️ Failed to clear other public profiles:', clearError);
                    return { success: false, error: 'Failed to enforce one-public-profile rule. Please try again.' };
                }
            }

            // Toggle the target profile
            // IMPORTANT: Clear username when making private to free it for reuse
            const updateData = { is_public: isPublic };
            if (!isPublic) {
                // When making private, clear username to free it for reuse
                updateData.public_username = null;
            }

            const { data, error } = await this.supabase
                .from('profiles')
                .update(updateData)
                .eq('id', profileId)
                .eq('user_id', this.session.user.id) // Security: only owner can modify
                .select()
                .single();

            if (error) {
                console.error('❌ PublicProfiles: Toggle failed:', error);
                return { success: false, error: error.message };
            }

            console.log(`✅ Profile ${isPublic ? 'published' : 'unpublished'}:`, data.name);
            return { success: true, data };

        } catch (e) {
            console.error('❌ PublicProfiles: Toggle exception:', e);
            return { success: false, error: e.message };
        }
    }

    /**
     * Get the current public profile for the user (if any)
     *
     * @returns {Promise<{profile: object|null, error?: string}>}
     */
    async getCurrentPublicProfile() {
        if (!this.isAuthenticated()) {
            return { profile: null };
        }

        if (!this.supabase) {
            return { profile: null, error: 'Cloud connection unavailable' };
        }

        try {
            const { data, error } = await this.supabase
                .from('profiles')
                .select('id, name, public_username, is_public, public_fields, custom_bio')
                .eq('user_id', this.session.user.id)
                .eq('is_public', true)
                .limit(1)
                .maybeSingle();

            if (error) {
                console.error('❌ PublicProfiles: Failed to get current public profile:', error);
                return { profile: null, error: error.message };
            }

            return { profile: data };

        } catch (e) {
            console.error('❌ PublicProfiles: Get public profile exception:', e);
            return { profile: null, error: e.message };
        }
    }

    // ========================================================================
    // PUBLIC USERNAME
    // ========================================================================

    /**
     * Check if username is available
     *
     * @param {string} username - Username to check
     * @param {string|null} currentProfileId - UUID of current profile (exclude from check when editing)
     * @returns {Promise<{available: boolean, error?: string}>}
     */
    async checkUsernameAvailable(username, currentProfileId = null) {
        if (!this.supabase) {
            return { available: false, error: 'Cloud connection unavailable' };
        }

        // Validate username format
        const validation = this.validateUsername(username);
        if (!validation.valid) {
            return { available: false, error: validation.error };
        }

        try {
            // Only pass currentProfileId if it's a valid UUID
            // This prevents "invalid input syntax for type uuid" errors
            const excludingProfileId = (currentProfileId && this.isValidUUID(currentProfileId))
                ? currentProfileId
                : null;

            // Call database function to check availability
            // Pass excluding_profile_id to allow editing existing username
            const { data, error } = await this.supabase
                .rpc('is_username_available', {
                    username,
                    excluding_profile_id: excludingProfileId  // Always UUID or null
                });

            if (error) {
                console.error('❌ PublicProfiles: Username check failed:', error);
                return { available: false, error: error.message };
            }

            return { available: data };

        } catch (e) {
            console.error('❌ PublicProfiles: Username check exception:', e);
            return { available: false, error: e.message };
        }
    }

    /**
     * Validate username format (client-side)
     *
     * @param {string} username - Username to validate
     * @returns {object} {valid: boolean, error?: string}
     */
    validateUsername(username) {
        if (!username || username.trim().length === 0) {
            return { valid: false, error: 'Username cannot be empty' };
        }

        if (username.length < 3) {
            return { valid: false, error: 'Username must be at least 3 characters' };
        }

        if (username.length > 50) {
            return { valid: false, error: 'Username must be 50 characters or less' };
        }

        // Only allow alphanumeric, hyphens, underscores
        if (!/^[a-zA-Z0-9_-]+$/.test(username)) {
            return { valid: false, error: 'Username can only contain letters, numbers, hyphens, and underscores' };
        }

        return { valid: true };
    }

    /**
     * Set public username for profile
     *
     * @param {string} profileId - UUID of profile
     * @param {string} username - Desired username
     * @returns {Promise<{success: boolean, error?: string}>}
     */
    async setPublicUsername(profileId, username) {
        if (!this.isAuthenticated()) {
            return { success: false, error: 'Must be authenticated to set public username' };
        }

        if (!this.supabase) {
            return { success: false, error: 'Cloud connection unavailable' };
        }

        // Demo profile cannot be made public
        if (profileId === 'demo-profile') {
            return { success: false, error: 'Demo profile cannot be made public. Please sign in to use public profiles.' };
        }

        // Validate username format
        const validation = this.validateUsername(username);
        if (!validation.valid) {
            return { success: false, error: validation.error };
        }

        // Check availability (exclude current profile from check)
        const availability = await this.checkUsernameAvailable(username, profileId);
        if (!availability.available) {
            return { success: false, error: availability.error || 'Username already taken' };
        }

        try {
            const { data, error } = await this.supabase
                .from('profiles')
                .update({ public_username: username.toLowerCase() }) // Store lowercase
                .eq('id', profileId)
                .eq('user_id', this.session.user.id) // Security: only owner can modify
                .select()
                .single();

            if (error) {
                console.error('❌ PublicProfiles: Set username failed:', error);
                return { success: false, error: error.message };
            }

            console.log('✅ Public username set:', username);
            return { success: true, data };

        } catch (e) {
            console.error('❌ PublicProfiles: Set username exception:', e);
            return { success: false, error: e.message };
        }
    }

    // ========================================================================
    // PUBLIC FIELDS (Privacy Controls)
    // ========================================================================

    /**
     * Update public fields for profile (field-level privacy controls)
     *
     * @param {string} profileId - UUID of profile
     * @param {object} fields - Public fields object
     * @returns {Promise<{success: boolean, error?: string}>}
     */
    async updatePublicFields(profileId, fields) {
        if (!this.isAuthenticated()) {
            return { success: false, error: 'Must be authenticated to modify public fields' };
        }

        if (!this.supabase) {
            return { success: false, error: 'Cloud connection unavailable' };
        }

        // Demo profile cannot be made public
        if (profileId === 'demo-profile') {
            return { success: false, error: 'Demo profile cannot be made public. Please sign in to use public profiles.' };
        }

        try {
            const { data, error } = await this.supabase
                .from('profiles')
                .update({ public_fields: fields })
                .eq('id', profileId)
                .eq('user_id', this.session.user.id) // Security: only owner can modify
                .select()
                .single();

            if (error) {
                console.error('❌ PublicProfiles: Update fields failed:', error);
                return { success: false, error: error.message };
            }

            console.log('✅ Public fields updated');
            return { success: true, data };

        } catch (e) {
            console.error('❌ PublicProfiles: Update fields exception:', e);
            return { success: false, error: e.message };
        }
    }

    /**
     * Set custom bio for public profile
     *
     * @param {string} profileId - UUID of profile
     * @param {string} bio - Custom bio text
     * @returns {Promise<{success: boolean, error?: string}>}
     */
    async setCustomBio(profileId, bio) {
        if (!this.isAuthenticated()) {
            return { success: false, error: 'Must be authenticated to set custom bio' };
        }

        if (!this.supabase) {
            return { success: false, error: 'Cloud connection unavailable' };
        }

        // Demo profile cannot be made public
        if (profileId === 'demo-profile') {
            return { success: false, error: 'Demo profile cannot be made public. Please sign in to use public profiles.' };
        }

        try {
            const { data, error } = await this.supabase
                .from('profiles')
                .update({ custom_bio: bio })
                .eq('id', profileId)
                .eq('user_id', this.session.user.id) // Security: only owner can modify
                .select()
                .single();

            if (error) {
                console.error('❌ PublicProfiles: Set bio failed:', error);
                return { success: false, error: error.message };
            }

            console.log('✅ Custom bio updated');
            return { success: true, data };

        } catch (e) {
            console.error('❌ PublicProfiles: Set bio exception:', e);
            return { success: false, error: e.message };
        }
    }

    // ========================================================================
    // GET PUBLIC PROFILE (Read-only)
    // ========================================================================

    /**
     * Get public profile by username (read-only, no auth required)
     *
     * @param {string} username - Public username to fetch
     * @returns {Promise<{success: boolean, data?: object, error?: string}>}
     */
    async getPublicProfile(username) {
        if (!this.supabase) {
            return { success: false, error: 'Cloud connection unavailable' };
        }

        try {
            // Call database function (enforces is_public = true check)
            const { data, error } = await this.supabase
                .rpc('get_public_profile_by_username', { username: username.toLowerCase() });

            if (error) {
                console.error('❌ PublicProfiles: Get profile failed:', error);
                return { success: false, error: error.message };
            }

            if (!data || data.length === 0) {
                return { success: false, error: 'Profile not found or not public' };
            }

            console.log('✅ Public profile retrieved:', username);
            return { success: true, data: data[0] };

        } catch (e) {
            console.error('❌ PublicProfiles: Get profile exception:', e);
            return { success: false, error: e.message };
        }
    }

    /**
     * Get public profile data for current user's public profile
     *
     * @returns {Promise<{success: boolean, data?: object, error?: string}>}
     */
    async getMyPublicProfile() {
        if (!this.isAuthenticated()) {
            return { success: false, error: 'Must be authenticated' };
        }

        if (!this.supabase) {
            return { success: false, error: 'Cloud connection unavailable' };
        }

        try {
            const { data, error } = await this.supabase
                .from('profiles')
                .select('id, name, is_public, public_username, public_fields, custom_bio')
                .eq('user_id', this.session.user.id)
                .eq('is_public', true)
                .maybeSingle(); // Returns null if no public profile, doesn't error

            if (error) {
                console.error('❌ PublicProfiles: Get my public profile failed:', error);
                return { success: false, error: error.message };
            }

            if (!data) {
                return { success: true, data: null }; // No public profile set
            }

            return { success: true, data };

        } catch (e) {
            console.error('❌ PublicProfiles: Get my public profile exception:', e);
            return { success: false, error: e.message };
        }
    }

    // ========================================================================
    // HELPER METHODS
    // ========================================================================

    /**
     * Build public fields object from profile data
     * Maps internal profile data to public-facing structure
     *
     * @param {object} profileData - Full profile data from storage
     * @param {object} selectedSections - Which sections to include {identity: true, current_state: true, ...}
     * @returns {object} Public fields object
     */
    buildPublicFields(profileData, selectedSections = {}) {
        const publicFields = {};

        // CRITICAL: profileData has structure { base: { identity: {...}, current_state: {...} } }
        const base = profileData.base || {};

        // Identity section
        if (selectedSections.identity && base.identity) {
            publicFields.identity = {
                name: base.identity.displayName || '',  // Display name for public profiles
                role: base.identity.currentRole || '',  // FIXED: Use currentRole not role
                philosophy: base.identity.philosophy || '',
                additionalContext: base.identity.additionalContext || ''
            };
        }

        // Current State section
        if (selectedSections.current_state && base.current_state) {
            // CRITICAL: Build energy display from individual dimensions (physical/mental/social)
            // Data structure has separate fields, not energy.display
            let energyDisplay = 'Unknown';
            if (base.current_state.physical && base.current_state.mental && base.current_state.social) {
                const p = (base.current_state.physical || '?').toUpperCase();
                const m = (base.current_state.mental || '?').toUpperCase();
                const s = (base.current_state.social || '?').toUpperCase();
                energyDisplay = `${p}/${m}/${s}`;
            }

            publicFields.current_state = {
                focus: base.current_state.focus || '',
                energy: {
                    display: energyDisplay,
                    physical: base.current_state.physical || '?',
                    mental: base.current_state.mental || '?',
                    social: base.current_state.social || '?',
                    trends: base.current_state.energy_trends || {}
                },
                location: base.current_state.location || '',
                availability: base.current_state.availability || ''
            };
        }

        // About section (derived from identity fields)
        if (selectedSections.about && base.identity) {
            publicFields.about = {
                tagline: this.extractTagline(base.identity),
                current_work: base.identity.currentFocus || '',
                role: base.identity.currentRole || ''  // FIXED: Use currentRole not role
            };
        }

        // Recent Activity section
        if (selectedSections.recent_activity) {
            publicFields.recent_activity = {
                last_updated: new Date().toISOString(),
                active_projects: this.extractActiveProjects(profileData)
            };
        }

        return publicFields;
    }

    /**
     * Extract tagline from identity data
     *
     * @param {object} identity - Identity section of profile data
     * @returns {string} Tagline
     */
    extractTagline(identity) {
        // Use dedicated tagline field if available
        if (identity.tagline) {
            return identity.tagline.substring(0, 100); // Max 100 chars
        }
        // Fallback: Extract from additionalContext
        if (identity.additionalContext) {
            const firstLine = identity.additionalContext.split('\n')[0];
            return firstLine.substring(0, 100);
        }
        // Last resort: empty (don't use currentFocus to avoid duplication)
        return '';
    }

    /**
     * Extract active projects from profile data
     *
     * @param {object} profileData - Full profile data
     * @returns {Array<string>} Active project names
     */
    extractActiveProjects(profileData) {
        const projects = [];

        // Extract from current state focus
        if (profileData.current_state?.focus) {
            projects.push(profileData.current_state.focus);
        }

        // Extract from conversation seeds (active, high priority)
        if (profileData.conversation_seeds?.length > 0) {
            const activeSeeds = profileData.conversation_seeds
                .filter(seed => seed.status === 'active' && seed.priority === 'high')
                .slice(0, 3) // Top 3
                .map(seed => seed.title);

            projects.push(...activeSeeds);
        }

        return projects;
    }

    /**
     * Generate public profile URL
     *
     * @param {string} username - Public username
     * @returns {string} Full URL to public profile
     */
    getPublicProfileUrl(username) {
        const baseUrl = 'https://protocolmemory.com';
        return `${baseUrl}/u/${username}`;
    }
}

// Export class to window (App will instantiate)
window.PublicProfilesManager = PublicProfilesManager;

console.log('🌐 PublicProfilesManager loaded');
