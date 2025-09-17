// Protocol Memory - Dual-Mode Storage Manager
// Handles both localStorage (demo mode) and Supabase (cloud mode)

class ProtocolStorageManager {
    constructor() {
        this.mode = 'demo'; // 'demo' or 'cloud'
        this.session = null;
        this.syncStatus = 'offline';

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

    // Initialize Supabase client and storage class
    initSupabase() {
        if (typeof window.supabase !== 'undefined') {
            // Create Supabase client
            const supabaseUrl = 'https://urfuxifxphtqsrkuoifn.supabase.co';
            const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVyZnV4aWZ4cGh0cXNya3VvaWZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTgwNTY5NzUsImV4cCI6MjA3MzYzMjk3NX0.i_OioOUbgn6BN-38-ps26siSY4_iRH6Ac3boAHywPng';

            this.supabase = window.supabase.createClient(supabaseUrl, supabaseAnonKey);

            // Create simplified storage object
            const self = this;
            this.supabaseStorage = {
                async saveProtocolMemory(userId, memoryData) {
                    try {
                        const payload = {
                            user_id: userId,
                            base_data: memoryData.baseData || {},
                            custom_contexts: memoryData.customContexts || [],
                            metadata: memoryData.metadata || {},
                            profile_type: memoryData.profileType || 'default',
                            updated_at: new Date().toISOString()
                        };

                        const { data, error } = await self.supabase
                            .from('protocol_memory')
                            .upsert(payload)
                            .select();

                        if (error) throw error;
                        return { success: true, data };
                    } catch (error) {
                        return { success: false, error: error.message };
                    }
                },

                async loadProtocolMemory(userId) {
                    try {
                        const { data, error } = await self.supabase
                            .from('protocol_memory')
                            .select('*')
                            .eq('user_id', userId)
                            .single();

                        if (error && error.code !== 'PGRST116') throw error;
                        return { success: true, data };
                    } catch (error) {
                        return { success: false, error: error.message };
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
                    this.data = cloudData;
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
                await this.saveToSupabase(this.data);
                this.syncStatus = 'synced';
            } catch (error) {
                console.error('Cloud save failed:', error);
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
            if (newMode === 'cloud' && this.session) {
                // Future: migrate data to cloud
                this.syncStatus = 'syncing';
                // const success = await this.migrateToCloud();
                // if (success) {
                //     this.syncStatus = 'synced';
                // } else {
                //     throw new Error('Migration failed');
                // }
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
    setSession(session) {
        this.session = session;
        if (session) {
            // Auto-switch to cloud mode when authenticated
            this.switchMode('cloud');
        } else {
            // Fall back to demo mode when logged out
            this.switchMode('demo');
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

        // Transform app data to Supabase format
        const memoryData = {
            baseData: data.baseData || {},
            customContexts: data.customContexts || [],
            metadata: data.metadata || {},
            profileType: data.profileType || 'default'
        };

        const result = await this.supabaseStorage.saveProtocolMemory(
            this.session.user.id,
            memoryData
        );

        if (!result.success) {
            throw new Error(result.error);
        }

        return result.data;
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

        // Transform Supabase data back to app format
        if (result.data) {
            return {
                baseData: result.data.base_data || {},
                customContexts: result.data.custom_contexts || [],
                metadata: result.data.metadata || {},
                profileType: result.data.profile_type || 'default'
            };
        }

        return null;
    }

    // Migrate localStorage data to cloud
    async migrateToCloud() {
        try {
            // Get current localStorage data
            const currentData = this.data;

            // Save to Supabase
            await this.saveToSupabase(currentData);

            // Update sync status
            this.syncStatus = 'synced';

            return true;
        } catch (error) {
            console.error('Migration to cloud failed:', error);
            this.syncStatus = 'error';
            return false;
        }
    }
}

// Make it available globally
window.ProtocolStorageManager = ProtocolStorageManager;