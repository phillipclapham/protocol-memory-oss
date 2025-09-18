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

        // Initialize data reference
        this.data = this.legacyStorage.data || {};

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
        return {
            base_data: data.base || {},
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
        // Get default structure as baseline
        const defaults = JSON.parse(JSON.stringify(this.legacyStorage.data));

        // Guard against empty cloud payloads overwriting local data
        const hasValidBase = record.base_data && Object.keys(record.base_data).length > 0;
        const hasValidMetadata = record.metadata && Object.keys(record.metadata).length > 0;

        // Only merge non-empty fields to avoid overwriting local edits with blanks
        const normalized = this.legacyStorage.deepMerge(defaults, {
            base: hasValidBase ? record.base_data : defaults.base,
            customInstructions: record.metadata?.customInstructions || defaults.customInstructions || '',
            metadata: hasValidMetadata ? {
                ...(defaults.metadata || {}),
                ...(record.metadata || {}),
                lastUpdated: record.updated_at || record.metadata?.lastUpdated
            } : defaults.metadata,
            profileType: record.profile_type || defaults.profileType || 'default'
        });

        return normalized;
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
            return this.legacyStorage.load();
        } else if (this.mode === 'cloud' && this.session) {
            try {
                const cloudData = await this.loadFromSupabase();
                if (cloudData) {
                    // Update legacy storage with cloud data
                    this.legacyStorage.data = cloudData;
                    this.data = this.legacyStorage.data;  // Keep reference in sync
                    this.legacyStorage.save();  // Persist to localStorage immediately
                    this.syncStatus = 'synced';
                    return true;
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
        }

        // If in cloud mode and authenticated, also save to Supabase
        if (this.mode === 'cloud' && this.session) {
            try {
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
        return this.legacyStorage.updateFromForms();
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

        // Transform app data to Supabase format using helper
        const transformedData = this.transformForSupabase(data);
        console.log('🔄 Saving to Supabase:', {
            userId: this.session.user.id,
            payload: transformedData,
            originalData: data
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

            // Update both data references and save to localStorage
            this.legacyStorage.data = normalized;
            this.data = this.legacyStorage.data;
            this.legacyStorage.save();

            return normalized;
        }

        return null;
    }

    // Migrate localStorage data to cloud with smart merging
    async migrateToCloud() {
        try {
            // Get current localStorage data (user's most recent work)
            const localData = this.data;

            // Create backup of local data before migration
            const backupKey = `protocol_memory_backup_${Date.now()}`;
            localStorage.setItem(backupKey, JSON.stringify(localData));
            console.log(`Local data backed up as: ${backupKey}`);

            // Try to load existing cloud data
            let cloudData = null;
            try {
                cloudData = await this.loadFromSupabase();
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