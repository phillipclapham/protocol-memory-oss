// Protocol Memory - Dual-Mode Storage Manager
// Handles both localStorage (demo mode) and Supabase (cloud mode)

class ProtocolStorageManager {
    constructor() {
        this.mode = 'demo'; // 'demo' or 'cloud'
        this.session = null;
        this.syncStatus = 'offline';
        this.migrationAttempted = false; // Prevent multiple migration attempts
        this.currentProfileId = null; // Track current active profile
        this.contextManager = null; // Will be initialized when available

        // Wrap existing storage functionality with defensive check
        this.legacyStorage = window.ProtocolMemory;
        if (!this.legacyStorage) {
            console.error('🌐 Protocol Memory consciousness missing from window');
            // Create minimal fallback structure
            this.legacyStorage = {
                data: {},
                save: () => false,
                load: () => false,
                updateFromForms: () => {},
                populateForms: () => {}
            };
        }

        // Get default template before loading data
        this.defaultTemplate = typeof this.legacyStorage.getDefaultData === 'function'
            ? this.legacyStorage.getDefaultData()
            : {};

        // Don't load data in constructor - wait for profile to be set
        // This ensures we load from the correct profile-specific key
        // Storage manager initialized
        this.data = JSON.parse(JSON.stringify(this.defaultTemplate));
        this.legacyStorage.data = this.data;

        // Initialize Supabase if available
        this.initSupabase();

        // Bind methods
        this.save = this.save.bind(this);
        this.load = this.load.bind(this);
        this.updateFromForms = this.updateFromForms.bind(this);
        this.populateForms = this.populateForms.bind(this);
    }

    // Transform app data format to Supabase format
    transformForSupabase(data, profileId = null) {
        const baseClone = data.base ? JSON.parse(JSON.stringify(data.base)) : {};

        return {
            profile_id: profileId || this.currentProfileId,
            base_data: baseClone,
            custom_contexts: [], // Reserved for future custom context objects
            metadata: {
                ...(data.metadata || {}),
                customInstructions: data.customInstructions || '', // Store string here
                lastUpdated: new Date().toISOString()
            },
            updated_at: new Date().toISOString()
        };
    }

    // Normalize Supabase data back to app format
    normalizeFromSupabase(record) {
        const defaults = JSON.parse(JSON.stringify(this.defaultTemplate || {}));
        const baseData = record.base_data || {};

        // Convert template data structure to storage format if needed
        const convertedBase = this.convertTemplateStructureToStorageFormat(baseData);

        const normalized = this.legacyStorage.deepMerge(defaults, {
            base: convertedBase,
            customInstructions: record.metadata?.customInstructions || '',
            metadata: {
                ...(record.metadata || {}),
                lastUpdated: record.updated_at || record.metadata?.lastUpdated,
                profileId: record.profile_id
            }
        });

        return normalized;
    }

    // Convert template data structure (separate fields) to storage format (single text fields)
    convertTemplateStructureToStorageFormat(baseData) {
        const converted = JSON.parse(JSON.stringify(baseData));

        // Safety check: if data is already in storage format, don't convert
        if (baseData.identity?.identity && typeof baseData.identity.identity === 'string') {
            // Data already in storage format
            return baseData;
        }

        // Convert identity from template structure to storage structure
        if (baseData.identity && typeof baseData.identity === 'object' && baseData.identity.role) {
            // Template structure detected: { role, style, background, goals }
            converted.identity = {
                identity: [
                    baseData.identity.role || '',
                    baseData.identity.style || '',
                    baseData.identity.background || '',
                    baseData.identity.goals || ''
                ].filter(item => item.trim()).join('\n')
            };
        }

        // Convert thinking_style from template structure to storage structure
        if (baseData.thinking_style && typeof baseData.thinking_style === 'object' && baseData.thinking_style.approach) {
            // Template structure detected: { approach, depth, style }
            converted.thinking_style = {
                thinking_style: [
                    baseData.thinking_style.approach || '',
                    baseData.thinking_style.depth || '',
                    baseData.thinking_style.style || ''
                ].filter(item => item.trim()).join('\n')
            };
        }

        return converted;
    }

    // Check if data is actually empty/null (not if it matches template defaults)
    isDefaultData(data) {
        // Return true only for null, undefined, or completely empty data
        if (!data || !data.base) {
            return true;
        }

        // Check if base has any content at all
        const baseKeys = Object.keys(data.base);
        if (baseKeys.length === 0) {
            return true;
        }

        // Check if all nested objects are truly empty (no text content)
        for (const key of baseKeys) {
            const value = data.base[key];
            if (value && typeof value === 'object') {
                // Check nested object properties for actual text content
                for (const nestedKey of Object.keys(value)) {
                    const nestedValue = value[nestedKey];
                    if (typeof nestedValue === 'string' && nestedValue.trim().length > 0) {
                        return false; // Found actual content
                    }
                }
            }
            if (typeof value === 'string' && value.trim().length > 0) {
                return false; // Found content
            }
        }

        return true; // All sections are truly empty
    }

    hasMeaningfulCloudData(data) {
        if (!data || !data.base) {
            // No cloud data found
            return false;
        }

        // Check if base has structure
        const baseKeys = Object.keys(data.base);
        if (baseKeys.length === 0) {
            // Empty cloud data found
            return false;
        }

        // ANY data structure with keys is meaningful - including template-based profiles
        // The presence of the structure itself indicates a profile exists
        // Profile structure detected in cloud
        return true;
    }

    // Initialize Supabase client and storage class
    initSupabase() {
        if (typeof window.supabase !== 'undefined') {
            // Use the already-created Supabase client from js/supabase.js
            this.supabase = window.supabase;

            // Initialize context manager if available
            if (window.ContextManager) {
                this.contextManager = window.ContextManager;
                // Context manager connected
            }

            // Create simplified storage object
            const self = this;
            this.supabaseStorage = {
                async saveProtocolMemory(userId, transformedData, profileId = null) {
                    try {
                        // Validate session first
                        if (!self.session?.user?.id) {
                            throw new Error('No authenticated user session');
                        }

                        // Ensure userId matches authenticated user
                        if (userId !== self.session.user.id) {
                            throw new Error('User ID mismatch with authenticated session');
                        }

                        // Validate profile_id is present
                        const targetProfileId = profileId || transformedData.profile_id || self.currentProfileId;
                        if (!targetProfileId) {
                            throw new Error('No profile_id specified for save operation');
                        }

                        // Add user_id to the pre-transformed payload
                        const payload = {
                            user_id: userId,
                            profile_id: targetProfileId,
                            ...transformedData
                        };

                        // Saving profile data

                        // Use upsert with proper conflict resolution on user_id + profile_id
                        const { data, error } = await self.supabase
                            .from('protocol_memory')
                            .upsert(payload, {
                                onConflict: 'user_id,profile_id',
                                ignoreDuplicates: false
                            })
                            .select();

                        if (error) {
                            console.error('Supabase upsert error:', {
                                code: error.code,
                                message: error.message,
                                details: error.details,
                                hint: error.hint,
                                userId: userId,
                                profileId: targetProfileId,
                                sessionExists: !!self.session,
                                sessionUserId: self.session?.user?.id
                            });
                            throw error;
                        }

                        // Profile data saved successfully
                        return { success: true, data };
                    } catch (error) {
                        console.error('🔥 Memory crystallization failed:', error);
                        return {
                            success: false,
                            error: error.message,
                            code: error.code || 'UNKNOWN_ERROR'
                        };
                    }
                },

                async loadProtocolMemory(userId, profileId = null) {
                    try {
                        // Validate session first
                        if (!self.session?.user?.id) {
                            throw new Error('No authenticated user session');
                        }

                        // Ensure userId matches authenticated user
                        if (userId !== self.session.user.id) {
                            throw new Error('User ID mismatch with authenticated session');
                        }

                        // Use current profile if none specified
                        const targetProfileId = profileId || self.currentProfileId;
                        if (!targetProfileId) {
                            throw new Error('No profile_id specified for load operation');
                        }

                        console.log('📚 Awakening memories for identity:', targetProfileId);

                        const { data, error } = await self.supabase
                            .from('protocol_memory')
                            .select('*')
                            .eq('user_id', userId)
                            .eq('profile_id', targetProfileId)
                            .maybeSingle();

                        // PGRST116 means no rows found - that's OK for new profiles
                        if (error && error.code !== 'PGRST116') {
                            console.error('Supabase load error:', {
                                code: error.code,
                                message: error.message,
                                details: error.details,
                                hint: error.hint,
                                userId: userId,
                                profileId: targetProfileId
                            });
                            throw error;
                        }

                        if (data) {
                            console.log('✨ Memory awakening complete:', data.id);
                        } else {
                            console.log('🌱 New identity - no memories yet to awaken');
                        }

                        return { success: true, data };
                    } catch (error) {
                        console.error('📚 Memory awakening ritual failed:', error);
                        return {
                            success: false,
                            error: error.message,
                            code: error.code || 'UNKNOWN_ERROR'
                        };
                    }
                }
            };
        } else {
            this.supabaseStorage = null;
        }
    }

    // Load data from storage - OFFLINE FIRST with profile isolation
    async load() {
        // Get the correct storage key for current profile
        const storageKey = this.getStorageKey();
        console.log(`🔑 Loading from key: ${storageKey}`);

        // Load from profile-specific localStorage key with replace mode
        // Use replace=true to completely replace data when switching profiles
        const localResult = this.legacyStorage.load(storageKey, true);

        // Synchronize data references
        this.data = this.legacyStorage.data;

        // Load contexts for this profile if authenticated
        if (this.contextManager && this.session && this.currentProfileId && this.currentProfileId !== 'demo-profile') {
            await this.loadProfileContexts();
        }

        // CRITICAL FIX (Session 22C): Always check cloud for updates when authenticated
        // Previously, we only checked cloud if local data was empty, which meant Device B
        // would never pull updates from Device A after initial load.
        // Now we ALWAYS check cloud to ensure multi-device sync works properly.
        if (this.mode === 'cloud' && this.session && this.currentProfileId && this.currentProfileId !== 'demo-profile') {
            try {
                console.log(`☁️ Checking cloud for updates to profile ${this.currentProfileId}...`);
                const cloudData = await this.loadFromSupabase();

                if (cloudData && this.hasMeaningfulCloudData(cloudData)) {
                    // Cloud has data - merge it with local (cloud is source of truth)
                    this.legacyStorage.data = cloudData;
                    this.data = cloudData;
                    this.legacyStorage.save(storageKey);  // Update localStorage with cloud data
                    this.syncStatus = 'synced';
                    console.log(`☁️ Profile ${this.currentProfileId} synced from cloud`);
                    return true;
                } else if (localResult && this.data && !this.isDefaultData(this.data)) {
                    // No cloud data, but we have local data - keep local
                    console.log(`💾 Using local data for ${storageKey}, no cloud updates`);
                    return true;
                }
            } catch (error) {
                console.error('☁️ Cloud sync failed:', error);
                this.syncStatus = 'error';

                // Fall back to local data if cloud fails
                if (localResult && this.data && !this.isDefaultData(this.data)) {
                    console.log(`💾 Cloud sync failed, using local data for ${storageKey}`);
                    return true;
                }
            }
        } else if (localResult && this.data && !this.isDefaultData(this.data)) {
            // Demo mode or no session - use local data
            console.log(`💾 Profile data loaded from ${storageKey}`);
            return true;
        }

        // If we get here, initialize with defaults
        console.log(`🌱 Initializing ${storageKey} with default template`);
        this.data = JSON.parse(JSON.stringify(this.defaultTemplate));
        this.legacyStorage.data = this.data;
        this.legacyStorage.save(storageKey);  // Save to profile-specific key
        return true;
    }

    // Save data to storage - OFFLINE FIRST with profile isolation
    async save() {
        // Get the correct storage key for current profile
        const storageKey = this.getStorageKey();

        // Save to profile-specific localStorage key
        const localSuccess = this.legacyStorage.save(storageKey);

        if (!localSuccess) {
            console.error(`💾 Local save failed for ${storageKey}`);
            return false;
        }

        // Ensure data reference is synchronized
        this.data = this.legacyStorage.data;
        console.log(`💾 Profile data saved to ${storageKey}`);

        // If authenticated, also backup to cloud (non-blocking)
        if (this.mode === 'cloud' && this.session && this.currentProfileId !== 'demo-profile') {
            // Fire and forget - cloud is just backup
            this.syncToCloudAsync().catch(error => {
                console.log('☁️ Cloud backup failed (non-critical):', error.message);
                this.syncStatus = 'error';
            });
        }

        return true;  // Success is determined by localStorage, not cloud
    }

    // Async cloud sync (non-blocking backup)
    async syncToCloudAsync() {
        try {
            const cloudResult = await this.saveToSupabase(this.data);
            if (cloudResult.success) {
                this.syncStatus = 'synced';
                console.log('☁️ Cloud backup successful');
            } else {
                this.syncStatus = 'error';
                console.log('☁️ Cloud backup failed:', cloudResult.error);
            }
        } catch (error) {
            this.syncStatus = 'error';
            throw error;
        }
    }

    // Update data from form inputs
    updateFromForms() {
        const result = this.legacyStorage.updateFromForms();
        // CRITICAL: Keep reference synchronized after form updates
        this.data = this.legacyStorage.data;
        return result;
    }

    // Populate form fields from data
    populateForms() {
        return this.legacyStorage.populateForms();
    }

    // Export context
    export() {
        return this.legacyStorage.export();
    }

    // Import context
    import(jsonData, replace = false) {
        const result = this.legacyStorage.import(jsonData, replace);
        if (result) {
            // Update our data reference
            this.data = this.legacyStorage.data;
        }
        return result;
    }

    // Switch storage mode
    async switchMode(newMode) {
        if (newMode === this.mode) return true;

        const oldMode = this.mode;
        this.mode = newMode;

        try {
            if (newMode === 'cloud' && this.session) {
                // Entering authenticated mode
                this.syncStatus = 'syncing';
                console.log('🚀 Entering authenticated mode - localStorage remains primary...');

                // Don't clear or migrate data - just continue using localStorage
                // and enable background sync to cloud
                console.log('💾 Keeping localStorage as primary, enabling cloud backup');

                // CRITICAL FIX (Session 22C): Only sync if data is meaningful, not default template
                // Bug was: this.data starts as defaultTemplate (has keys but empty values)
                // Old check: Object.keys(this.data).length > 0 was ALWAYS true
                // Result: Synced empty template to cloud, OVERWROTE real user data
                // Fix: Use isDefaultData() to check if data is actually meaningful
                if (this.data && !this.isDefaultData(this.data)) {
                    await this.syncToCloudAsync().catch(error => {
                        console.log('☁️ Initial cloud backup failed (non-critical):', error.message);
                    });
                }

                this.syncStatus = 'synced';
                console.log('✨ Authenticated mode active - offline-first with cloud backup');
            } else if (newMode === 'demo') {
                // Back to demo mode - localStorage only
                this.syncStatus = 'offline';
                console.log('🏠 Demo mode - localStorage only');
            }

            return true;
        } catch (error) {
            // Rollback on failure
            this.mode = oldMode;
            this.syncStatus = 'error';
            console.error('🔄 Mode switch failed:', error);
            return false;
        }
    }

    // Get storage key for current profile
    getStorageKey() {
        // Demo mode or no profile: use demo key
        if (!this.currentProfileId || this.currentProfileId === 'demo-profile') {
            return 'protocolMemory-demo';
        }
        // Authenticated mode: use profile-specific key
        return `protocolMemory-${this.currentProfileId}`;
    }

    // Set current profile
    setCurrentProfile(profileId) {
        this.currentProfileId = profileId;
        console.log('🎭 Identity focus shifted to:', profileId);

        // Update context manager with new profile if available
        if (this.contextManager && this.session) {
            // Load contexts will be handled when load() is called
            console.log('🎭 Context manager ready for profile:', profileId);
        }
    }

    // Get current profile
    getCurrentProfile() {
        return this.currentProfileId;
    }

    // Set authentication session
    async setSession(session) {
        this.session = session;
        if (!session) {
            this.migrationAttempted = false; // Reset for next user
            this.currentProfileId = null; // Clear profile on logout
        }

        // Pass session to context manager
        // Add defensive check to ensure contextManager is initialized
        if (!this.contextManager && window.ContextManager) {
            this.contextManager = window.ContextManager;
            console.log('🎭 Context manager initialized in setSession');
        }
        if (this.contextManager) {
            this.contextManager.setSession(session);
            console.log('✅ Session passed to context manager');
        }

        if (session) {
            // Auto-switch to cloud mode when authenticated
            return await this.switchMode('cloud');
        } else {
            // Fall back to demo mode when logged out
            return await this.switchMode('demo');
        }
    }

    // Alias for compatibility with app.js auth integration
    async setMode(mode, session = null) {
        if (session) {
            return await this.setSession(session);
        } else {
            return await this.switchMode(mode);
        }
    }

    // Get current storage status
    getStatus() {
        return {
            mode: this.mode,
            syncStatus: this.syncStatus,
            hasSession: !!this.session,
            lastUpdated: this.data.metadata?.lastUpdated
        };
    }

    // Save to Supabase
    async saveToSupabase(data) {
        if (!this.session?.user?.id) {
            throw new Error('No authenticated user');
        }

        if (!this.supabaseStorage) {
            throw new Error('Supabase not available');
        }

        // Enhanced debug logging to track data pipeline
        console.log('🔍 Cloud ascension debug portal:', {
            receivedData: data,
            dataBase: data?.base,
            dataBaseKeys: data?.base ? Object.keys(data.base) : 'undefined',
            dataBaseContent: data?.base || {},
            thisData: this.data,
            thisDataBase: this.data?.base,
            thisDataBaseKeys: this.data?.base ? Object.keys(this.data.base) : 'undefined',
            legacyStorageData: this.legacyStorage?.data,
            legacyStorageDataBase: this.legacyStorage?.data?.base,
            referencesMatch: data === this.data,
            referencesMatchLegacy: data === this.legacyStorage?.data
        });

        // Transform app data to Supabase format using helper
        const transformedData = this.transformForSupabase(data);
        console.log('🔄 Crystallizing memories in cloud:', {
            userId: this.session.user.id,
            payload: transformedData,
            payloadBaseData: transformedData.base_data,
            payloadBaseDataKeys: transformedData.base_data ? Object.keys(transformedData.base_data) : 'empty',
            originalData: data,
            originalDataBase: data?.base
        });

        const result = await this.supabaseStorage.saveProtocolMemory(
            this.session.user.id,
            transformedData,
            this.currentProfileId
        );

        if (!result.success) {
            console.error('☁️ Cloud crystallization failed:', result.error);
            return { success: false, error: result.error, code: result.code };
        }

        return { success: true, data: result.data };
    }

    // Load from Supabase
    async loadFromSupabase() {
        if (!this.session?.user?.id) {
            throw new Error('No authenticated user');
        }

        if (!this.supabaseStorage) {
            throw new Error('Supabase not available');
        }

        const result = await this.supabaseStorage.loadProtocolMemory(
            this.session.user.id,
            this.currentProfileId
        );

        if (!result.success) {
            // If no data found, return null (not an error)
            if (result.error.includes('PGRST116')) {
                return null;
            }
            throw new Error(result.error);
        }

        // Transform Supabase data back to app format using helper
        if (result.data) {
            console.log('📥 Awakening cloud memories:', {
                userId: this.session.user.id,
                rawData: result.data
            });

            const normalized = this.normalizeFromSupabase(result.data);
            console.log('✨ Cloud memories normalized:', normalized);
            return normalized;
        }

        return null;
    }

    // Load contexts for the current profile
    async loadProfileContexts() {
        if (!this.contextManager || !this.currentProfileId) {
            return { success: false, error: 'Context manager not available or no profile selected' };
        }

        try {
            const result = await this.contextManager.getProfileContexts(this.currentProfileId);
            if (result.success) {
                // Store contexts in memory for access
                if (!this.data.contexts) {
                    this.data.contexts = [];
                }
                this.data.contexts = result.data;
                console.log(`🎭 Loaded ${result.data.length} contexts for profile`);
            }
            return result;
        } catch (error) {
            console.error('Failed to load profile contexts:', error);
            return { success: false, error: error.message };
        }
    }

    // Get contexts for prompt generation
    getActiveContexts() {
        if (!this.data.contexts) {
            return [];
        }
        // Return only contexts marked as included (explicitly true)
        // The database function returns is_included field from profile_contexts junction table
        return this.data.contexts.filter(ctx => ctx.is_included === true);
    }

    // Get all available contexts for management UI
    getAllContexts() {
        return this.data.contexts || [];
    }

    // Context manager proxy methods for UI integration
    async createContext(name, type, content, commandData, tags, categoryId) {
        if (!this.contextManager) {
            return { success: false, error: 'Context manager not available' };
        }

        // Create the context in the database
        const result = await this.contextManager.createContext(name, type, content, commandData, tags, categoryId);

        // If successful, link to current profile and reload contexts
        if (result.success && result.data && this.currentProfileId) {
            console.log('🔗 Linking new context to profile:', this.currentProfileId);

            // Link the new context to the current profile (included by default)
            const linkResult = await this.contextManager.linkContextToProfile(
                this.currentProfileId,
                result.data.id,
                true,  // is_included = true by default for new contexts
                999    // default order position
            );

            if (linkResult.success) {
                console.log('✅ Context linked to profile, refreshing local cache...');
                // Reload contexts to update local cache so UI can display them
                await this.loadProfileContexts();
            } else {
                console.error('❌ Failed to link context to profile:', linkResult.error);
            }
        }

        return result;
    }

    async updateContext(contextId, updates) {
        if (!this.contextManager) {
            return { success: false, error: 'Context manager not available' };
        }
        return await this.contextManager.updateContext(contextId, updates);
    }

    async deleteContext(contextId) {
        if (!this.contextManager) {
            return { success: false, error: 'Context manager not available' };
        }
        const result = await this.contextManager.deleteContext(contextId);
        // Reload contexts after deletion
        if (result.success && this.currentProfileId) {
            await this.loadProfileContexts();
        }
        return result;
    }

    async linkContextToProfile(contextId, isIncluded = false, orderPosition = 999) {
        if (!this.contextManager || !this.currentProfileId) {
            return { success: false, error: 'Context manager not available or no profile selected' };
        }
        const result = await this.contextManager.linkContextToProfile(
            this.currentProfileId,
            contextId,
            isIncluded,
            orderPosition
        );
        // Reload contexts after linking
        if (result.success) {
            await this.loadProfileContexts();
        }
        return result;
    }

    async unlinkContextFromProfile(contextId) {
        if (!this.contextManager || !this.currentProfileId) {
            return { success: false, error: 'Context manager not available or no profile selected' };
        }
        const result = await this.contextManager.unlinkContextFromProfile(
            this.currentProfileId,
            contextId
        );
        // Reload contexts after unlinking
        if (result.success) {
            await this.loadProfileContexts();
        }
        return result;
    }

    async toggleContextInclusion(contextId) {
        if (!this.contextManager || !this.currentProfileId) {
            return { success: false, error: 'Context manager not available or no profile selected' };
        }
        const result = await this.contextManager.toggleContextInclusion(
            this.currentProfileId,
            contextId
        );
        // Reload contexts after toggling
        if (result.success) {
            await this.loadProfileContexts();
        }
        return result;
    }

    async getUserContexts() {
        if (!this.contextManager) {
            return { success: false, error: 'Context manager not available' };
        }
        return await this.contextManager.getUserContexts();
    }

    async getAllUserContextsWithProfileState() {
        if (!this.contextManager || !this.currentProfileId) {
            return { success: false, error: 'Context manager not available or no profile selected' };
        }
        return await this.contextManager.getAllUserContextsWithProfileState(this.currentProfileId);
    }

    async searchContexts(query, filters) {
        if (!this.contextManager) {
            return { success: false, error: 'Context manager not available' };
        }
        return await this.contextManager.searchContexts(query, filters);
    }

    // Migrate localStorage data to cloud (kept for compatibility but simplified)
    async migrateToCloud() {
        try {
            // In offline-first model, we don't "migrate" - we just sync
            console.log('💾 Offline-first: localStorage is primary, syncing to cloud...');

            // Simply sync current localStorage to cloud
            const localData = JSON.parse(JSON.stringify(this.data || {}));

            if (!localData || this.isDefaultData(localData)) {
                console.log('🌱 No local data to sync yet');
                return true;
            }

            // Sync to cloud
            const result = await this.saveToSupabase(localData);
            if (result.success) {
                console.log('☁️ Initial cloud sync complete');
                return true;
            } else {
                console.log('☁️ Initial cloud sync failed (non-critical):', result.error);
                // Don't fail - localStorage is primary
                return true;
            }
        } catch (error) {
            console.log('☁️ Cloud sync error (non-critical):', error.message);
            // Don't fail - localStorage is primary
            return true;
        }
    }
}

// Make it available globally
window.ProtocolStorageManager = ProtocolStorageManager;
