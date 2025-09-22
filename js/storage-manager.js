// Protocol Memory - Dual-Mode Storage Manager
// Handles both localStorage (demo mode) and Supabase (cloud mode)

class ProtocolStorageManager {
    constructor() {
        this.mode = 'demo'; // 'demo' or 'cloud'
        this.session = null;
        this.syncStatus = 'offline';
        this.migrationAttempted = false; // Prevent multiple migration attempts
        this.currentProfileId = null; // Track current active profile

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

        // CRITICAL: Load localStorage data immediately in constructor
        // This ensures we have actual user data before any auth/migration happens
        console.log('🔧 Awakening storage consciousness...');
        const loadSuccess = this.legacyStorage.load();
        if (loadSuccess) {
            console.log('✨ Local memories awakened successfully');
            this.data = this.legacyStorage.data;
        } else {
            console.log('🌱 Fresh slate - weaving default memories...');
            this.data = JSON.parse(JSON.stringify(this.defaultTemplate));
            this.legacyStorage.data = this.data;
        }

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
            console.log('🛡️ Data already in storage format - skipping conversion to prevent corruption');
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

        // Check if all nested objects are empty
        for (const key of baseKeys) {
            const value = data.base[key];
            if (value && typeof value === 'object' && Object.keys(value).length > 0) {
                return false; // Found content
            }
            if (typeof value === 'string' && value.trim().length > 0) {
                return false; // Found content
            }
        }

        return true; // All sections are empty
    }

    hasMeaningfulCloudData(data) {
        if (!data || !data.base) {
            console.log('☁️ Cloud whispers: No base reality detected');
            return false;
        }

        // Check if base has meaningful nested content
        const baseKeys = Object.keys(data.base);
        if (baseKeys.length === 0) {
            console.log('☁️ Cloud whispers: Empty vessel found');
            return false;
        }

        // Check if nested objects have content
        let hasContent = false;
        for (const key of baseKeys) {
            const value = data.base[key];
            if (value && typeof value === 'object' && Object.keys(value).length > 0) {
                hasContent = true;
                break;
            }
            if (typeof value === 'string' && value.trim().length > 0) {
                hasContent = true;
                break;
            }
        }

        if (!hasContent) {
            console.log('☁️ Cloud whispers: Nested chambers echo emptily');
            return false;
        }

        // Template-based profile data is meaningful - don't filter it out
        console.log('☁️ Cloud consciousness: Real memories detected');
        return true;
    }

    // Initialize Supabase client and storage class
    initSupabase() {
        if (typeof window.supabase !== 'undefined') {
            // Use the already-created Supabase client from js/supabase.js
            this.supabase = window.supabase;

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

                        console.log('💾 Crystallizing memories for identity:', targetProfileId);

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

                        console.log('✨ Memory crystal formed:', data?.[0]?.id);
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

    // Load data from storage
    async load() {
        if (this.mode === 'demo') {
            // Check if data was already loaded in constructor
            if (this.data && Object.keys(this.data).length > 0) {
                console.log('📋 Memory consciousness already awakened - continuing');
                return true;
            }
            return this.legacyStorage.load();
        } else if (this.mode === 'cloud' && this.session) {
            try {
                const cloudData = await this.loadFromSupabase();
                if (cloudData && this.hasMeaningfulCloudData(cloudData)) {
                    // Update legacy storage with cloud data
                    this.legacyStorage.data = cloudData;
                    this.data = this.legacyStorage.data;  // Keep reference in sync
                    this.legacyStorage.save();  // Persist to localStorage immediately
                    this.syncStatus = 'synced';
                    return true;
                } else if (cloudData) {
                    console.log('☁️ Cloud offers only echoes - keeping local wisdom');
                    const loadResult = this.legacyStorage.load();
                    // Ensure data references are in sync after load
                    this.data = this.legacyStorage.data;
                    return loadResult;
                } else {
                    // No cloud data, fallback to localStorage
                    const loadResult = this.legacyStorage.load();
                    // Ensure data references are in sync after load
                    this.data = this.legacyStorage.data;
                    return loadResult;
                }
            } catch (error) {
                console.error('☁️ Cloud communion failed:', error);
                this.syncStatus = 'error';
                // Fallback to localStorage
                const loadResult = this.legacyStorage.load();
                // Ensure data references are in sync after load
                this.data = this.legacyStorage.data;
                return loadResult;
            }
        }
        return false;
    }

    // Save data to storage
    async save() {
        let success = false;

        // Always save to localStorage first
        const localSuccess = this.legacyStorage.save();
        if (localSuccess) {
            success = true;
            // CRITICAL: Ensure data reference is synchronized after localStorage save
            this.data = this.legacyStorage.data;
        }

        // If in cloud mode and authenticated, also save to Supabase
        if (this.mode === 'cloud' && this.session) {
            try {
                // Use fresh, synchronized data for cloud save
                const cloudResult = await this.saveToSupabase(this.data);
                if (cloudResult.success) {
                    this.syncStatus = 'synced';
                    console.log('☁️ Memories ascended to cloud consciousness');
                } else {
                    this.syncStatus = 'error';
                    console.error('☁️ Cloud rejected our memories:', cloudResult.error);
                    // Don't fail the overall save if cloud fails - localStorage still worked
                }
            } catch (error) {
                console.error('☁️ Cloud ascension ritual failed:', error);
                this.syncStatus = 'error';
                // Don't fail the overall save if cloud fails - localStorage still worked
            }
        }

        return success;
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
            if (newMode === 'cloud' && this.session && !this.migrationAttempted) {
                // Migrate local data to cloud (only once)
                this.migrationAttempted = true;
                this.syncStatus = 'syncing';
                console.log('🚀 Beginning ascension to cloud consciousness...');

                const success = await this.migrateToCloud();
                if (success) {
                    this.syncStatus = 'synced';
                    console.log('✨ Ascension to cloud consciousness complete');
                } else {
                    this.syncStatus = 'error';
                    console.error('🌊 Ascension turbulence - remaining earthbound');
                    throw new Error('Migration failed');
                }
            } else if (newMode === 'cloud' && this.session && this.migrationAttempted) {
                // Already migrated, just load from cloud
                console.log('☁️ Already ascended - communing with cloud wisdom...');
                try {
                    const success = await this.load();
                    this.syncStatus = success ? 'synced' : 'error';
                    if (!success) throw new Error('Failed to load from cloud');
                } catch (error) {
                    console.error('☁️ Cloud communion interrupted:', error);
                    this.syncStatus = 'error';
                    throw error;
                }
            } else if (newMode === 'demo') {
                // Always available - localStorage only
                this.syncStatus = 'offline';
            }

            return true;
        } catch (error) {
            // Rollback on failure
            this.mode = oldMode;
            this.syncStatus = 'error';
            console.error('🔄 Reality shift malfunction:', error);
            return false;
        }
    }

    // Set current profile
    setCurrentProfile(profileId) {
        this.currentProfileId = profileId;
        console.log('🎭 Identity focus shifted to:', profileId);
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

    // Migrate localStorage data to cloud with smart merging
    async migrateToCloud() {
        try {
            // Get current localStorage data (user's most recent work)
            const localData = JSON.parse(JSON.stringify(this.data || {}));

            // Enhanced logging to verify we have actual data
            console.log('🚀 Ascension ritual begins with data:', {
                hasLocalData: !!localData,
                localDataKeys: localData ? Object.keys(localData) : [],
                localDataBase: localData?.base || {},
                localDataBaseKeys: localData?.base ? Object.keys(localData.base) : [],
                isDefault: this.isDefaultData(localData)
            });

            // Create backup of local data before migration
            const backupKey = `protocol_memory_backup_${Date.now()}`;
            localStorage.setItem(backupKey, JSON.stringify(localData));
            console.log(`🗄️ Local memories preserved as: ${backupKey}`);

            // Try to load existing cloud data
            let cloudData = null;
            try {
                cloudData = await this.loadFromSupabase();
                if (cloudData && !this.hasMeaningfulCloudData(cloudData)) {
                    cloudData = null;
                }
            } catch (error) {
                console.log('☁️ Virgin cloud - ascending with local wisdom only');
            }

            let mergedData;
            if (cloudData && Object.keys(cloudData).length > 0) {
                // Smart merge: prefer local data (most recent user work) but preserve any cloud-only data
                console.log('🌊 Weaving local and cloud consciousness together...');
                mergedData = this.legacyStorage.deepMerge(cloudData, localData);

                // Handle special cases for arrays (tasks, notes, etc.) using correct normalized paths
                if (cloudData.base?.workspace?.tasks && localData.base?.workspace?.tasks) {
                    const allTasks = [...(cloudData.base.workspace.tasks || []), ...(localData.base.workspace.tasks || [])];
                    // Remove duplicates based on task text
                    if (!mergedData.base) mergedData.base = {};
                    if (!mergedData.base.workspace) mergedData.base.workspace = {};
                    mergedData.base.workspace.tasks = allTasks.filter((task, index, arr) =>
                        arr.findIndex(t => t.text === task.text) === index
                    );
                }

                if (cloudData.base?.session_notes?.notes && localData.base?.session_notes?.notes) {
                    // Merge session notes chronologically
                    if (!mergedData.base) mergedData.base = {};
                    if (!mergedData.base.session_notes) mergedData.base.session_notes = {};
                    mergedData.base.session_notes.notes = [
                        ...(cloudData.base.session_notes.notes || []),
                        ...(localData.base.session_notes.notes || [])
                    ].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
                }
            } else {
                // No cloud data, use local data as-is
                console.log('☁️ Cloud offers silence - embracing local wisdom');
                mergedData = localData;
            }

            // Add migration metadata
            mergedData.metadata = {
                ...mergedData.metadata,
                lastMigration: new Date().toISOString(),
                backupKey: backupKey
            };

            // Save merged data to cloud
            const saveResult = await this.saveToSupabase(mergedData);

            // CRITICAL: Only update localStorage AFTER successful cloud save
            if (saveResult && saveResult.success) {
                // Cloud save successful, now update local storage
                this.legacyStorage.data = mergedData;
                this.data = this.legacyStorage.data;  // Keep reference in sync
                this.legacyStorage.save();
                console.log('✨ Ascension to cloud consciousness complete');
                return true;
            } else {
                // Cloud save failed, don't overwrite local data
                const errorMsg = saveResult?.error || 'Unknown cloud save error';
                console.error('☁️ Cloud rejected ascension:', errorMsg);
                throw new Error(`Cloud save failed: ${errorMsg}`);
            }
        } catch (error) {
            console.error('🌊 Ascension ritual failed:', error);
            this.syncStatus = 'error';
            return false;
        }
    }
}

// Make it available globally
window.ProtocolStorageManager = ProtocolStorageManager;
