// Protocol Memory - Dual-Mode Storage Manager
// Handles both localStorage (demo mode) and Supabase (cloud mode)

class ProtocolStorageManager {
    constructor() {
        this.mode = 'demo'; // 'demo' or 'cloud'
        this.session = null;
        this.syncStatus = 'offline';
        this.migrationAttempted = false; // Prevent multiple migration attempts

        // Wrap existing storage functionality with defensive check
        this.legacyStorage = window.ProtocolMemory;
        if (!this.legacyStorage) {
            console.error('ProtocolMemory not found on window object');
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
        console.log('🔧 Storage Manager: Loading localStorage in constructor...');
        const loadSuccess = this.legacyStorage.load();
        if (loadSuccess) {
            console.log('✅ Storage Manager: localStorage loaded successfully');
            this.data = this.legacyStorage.data;
        } else {
            console.log('📁 Storage Manager: No localStorage data, using defaults');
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
    transformForSupabase(data) {
        const baseClone = data.base ? JSON.parse(JSON.stringify(data.base)) : {};

        return {
            base_data: baseClone,
            custom_contexts: [], // Reserved for future custom context objects
            metadata: {
                ...(data.metadata || {}),
                customInstructions: data.customInstructions || '', // Store string here
                lastUpdated: new Date().toISOString()
            },
            profile_type: data.profileType || 'default',
            updated_at: new Date().toISOString()
        };
    }

    // Normalize Supabase data back to app format
    normalizeFromSupabase(record) {
        const defaults = JSON.parse(JSON.stringify(this.defaultTemplate || {}));

        const normalized = this.legacyStorage.deepMerge(defaults, {
            base: record.base_data || {},
            customInstructions: record.metadata?.customInstructions || '',
            metadata: {
                ...(record.metadata || {}),
                lastUpdated: record.updated_at || record.metadata?.lastUpdated
            },
            profileType: record.profile_type || 'default'
        });

        return normalized;
    }

    // Check if data is just default data
    isDefaultData(data) {
        if (!data || !data.base || !this.defaultTemplate?.base) {
            return true;
        }

        try {
            return JSON.stringify(data.base) === JSON.stringify(this.defaultTemplate.base);
        } catch (error) {
            console.warn('Unable to compare data against defaults:', error);
            return false;
        }
    }

    hasMeaningfulCloudData(data) {
        if (!data || !data.base) {
            console.log('hasMeaningfulCloudData: No data or base property');
            return false;
        }

        // Check if base has meaningful nested content
        const baseKeys = Object.keys(data.base);
        if (baseKeys.length === 0) {
            console.log('hasMeaningfulCloudData: base object is empty');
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
            console.log('hasMeaningfulCloudData: No meaningful content in nested objects');
            return false;
        }

        // Also compare against defaults if available
        if (this.isDefaultData(data)) {
            console.log('hasMeaningfulCloudData: Data matches defaults exactly');
            return false;
        }

        console.log('hasMeaningfulCloudData: Found meaningful content');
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
                async saveProtocolMemory(userId, transformedData) {
                    try {
                        // Validate session first
                        if (!self.session?.user?.id) {
                            throw new Error('No authenticated user session');
                        }

                        // Ensure userId matches authenticated user
                        if (userId !== self.session.user.id) {
                            throw new Error('User ID mismatch with authenticated session');
                        }

                        // Add user_id to the pre-transformed payload
                        const payload = {
                            user_id: userId,
                            ...transformedData
                        };

                        console.log('Saving protocol memory for user:', userId);

                        // Use upsert with proper conflict resolution
                        const { data, error } = await self.supabase
                            .from('protocol_memory')
                            .upsert(payload, {
                                onConflict: 'user_id',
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
                                sessionExists: !!self.session,
                                sessionUserId: self.session?.user?.id
                            });
                            throw error;
                        }

                        console.log('Protocol memory saved successfully:', data?.[0]?.id);
                        return { success: true, data };
                    } catch (error) {
                        console.error('saveProtocolMemory failed:', error);
                        return {
                            success: false,
                            error: error.message,
                            code: error.code || 'UNKNOWN_ERROR'
                        };
                    }
                },

                async loadProtocolMemory(userId) {
                    try {
                        // Validate session first
                        if (!self.session?.user?.id) {
                            throw new Error('No authenticated user session');
                        }

                        // Ensure userId matches authenticated user
                        if (userId !== self.session.user.id) {
                            throw new Error('User ID mismatch with authenticated session');
                        }

                        console.log('Loading protocol memory for user:', userId);

                        const { data, error } = await self.supabase
                            .from('protocol_memory')
                            .select('*')
                            .eq('user_id', userId)
                            .maybeSingle();

                        // PGRST116 means no rows found - that's OK for new users
                        if (error && error.code !== 'PGRST116') {
                            console.error('Supabase load error:', {
                                code: error.code,
                                message: error.message,
                                details: error.details,
                                hint: error.hint,
                                userId: userId
                            });
                            throw error;
                        }

                        if (data) {
                            console.log('Protocol memory loaded successfully:', data.id);
                        } else {
                            console.log('No existing protocol memory found for user (new user)');
                        }

                        return { success: true, data };
                    } catch (error) {
                        console.error('loadProtocolMemory failed:', error);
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
                console.log('📋 Storage Manager: Data already loaded in constructor, skipping redundant load');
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
                    console.log('Cloud data is empty/default - preserving local state');
                    return this.legacyStorage.load();
                } else {
                    // No cloud data, fallback to localStorage
                    return this.legacyStorage.load();
                }
            } catch (error) {
                console.error('Cloud load failed:', error);
                this.syncStatus = 'error';
                // Fallback to localStorage
                return this.legacyStorage.load();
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
                    console.log('Cloud save successful');
                } else {
                    this.syncStatus = 'error';
                    console.error('Cloud save failed:', cloudResult.error);
                    // Don't fail the overall save if cloud fails - localStorage still worked
                }
            } catch (error) {
                console.error('Cloud save error:', error);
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
                console.log('Starting migration to cloud storage...');

                const success = await this.migrateToCloud();
                if (success) {
                    this.syncStatus = 'synced';
                    console.log('Migration completed successfully');
                } else {
                    this.syncStatus = 'error';
                    console.error('Migration failed, staying in error state');
                    throw new Error('Migration failed');
                }
            } else if (newMode === 'cloud' && this.session && this.migrationAttempted) {
                // Already migrated, just load from cloud
                console.log('Migration already attempted, loading from cloud...');
                try {
                    const success = await this.load();
                    this.syncStatus = success ? 'synced' : 'error';
                    if (!success) throw new Error('Failed to load from cloud');
                } catch (error) {
                    console.error('Error loading from cloud:', error);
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
            console.error('Mode switch failed:', error);
            return false;
        }
    }

    // Set authentication session
    async setSession(session) {
        this.session = session;
        if (!session) {
            this.migrationAttempted = false; // Reset for next user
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
        console.log('🔍 saveToSupabase DEBUG:', {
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
        console.log('🔄 Saving to Supabase:', {
            userId: this.session.user.id,
            payload: transformedData,
            payloadBaseData: transformedData.base_data,
            payloadBaseDataKeys: transformedData.base_data ? Object.keys(transformedData.base_data) : 'empty',
            originalData: data,
            originalDataBase: data?.base
        });

        const result = await this.supabaseStorage.saveProtocolMemory(
            this.session.user.id,
            transformedData
        );

        if (!result.success) {
            console.error('saveToSupabase failed:', result.error);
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
            this.session.user.id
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
            console.log('📥 Loading from Supabase:', {
                userId: this.session.user.id,
                rawData: result.data
            });

            const normalized = this.normalizeFromSupabase(result.data);
            console.log('✅ Normalized data:', normalized);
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
            console.log('🚀 Migration: Starting with data:', {
                hasLocalData: !!localData,
                localDataKeys: localData ? Object.keys(localData) : [],
                localDataBase: localData?.base || {},
                localDataBaseKeys: localData?.base ? Object.keys(localData.base) : [],
                isDefault: this.isDefaultData(localData)
            });

            // Create backup of local data before migration
            const backupKey = `protocol_memory_backup_${Date.now()}`;
            localStorage.setItem(backupKey, JSON.stringify(localData));
            console.log(`Local data backed up as: ${backupKey}`);

            // Try to load existing cloud data
            let cloudData = null;
            try {
                cloudData = await this.loadFromSupabase();
                if (cloudData && !this.hasMeaningfulCloudData(cloudData)) {
                    cloudData = null;
                }
            } catch (error) {
                console.log('No existing cloud data found, proceeding with local data only');
            }

            let mergedData;
            if (cloudData && Object.keys(cloudData).length > 0) {
                // Smart merge: prefer local data (most recent user work) but preserve any cloud-only data
                console.log('Merging local and cloud data...');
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
                console.log('No cloud data to merge, using local data');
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
                console.log('Migration to cloud completed successfully');
                return true;
            } else {
                // Cloud save failed, don't overwrite local data
                const errorMsg = saveResult?.error || 'Unknown cloud save error';
                console.error('Cloud save failed during migration:', errorMsg);
                throw new Error(`Cloud save failed: ${errorMsg}`);
            }
        } catch (error) {
            console.error('Migration to cloud failed:', error);
            this.syncStatus = 'error';
            return false;
        }
    }
}

// Make it available globally
window.ProtocolStorageManager = ProtocolStorageManager;
