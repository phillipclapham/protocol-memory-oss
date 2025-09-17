// Protocol Memory - Dual-Mode Storage Manager
// Handles both localStorage (demo mode) and Supabase (cloud mode)

class StorageManager {
    constructor() {
        this.mode = 'demo'; // 'demo' or 'cloud'
        this.session = null;
        this.syncStatus = 'offline';

        // Wrap existing storage functionality
        this.legacyStorage = window.ProtocolMemory;

        // Initialize data reference
        this.data = this.legacyStorage.data;

        // Bind methods
        this.save = this.save.bind(this);
        this.load = this.load.bind(this);
        this.updateFromForms = this.updateFromForms.bind(this);
        this.populateForms = this.populateForms.bind(this);
    }

    // Load data from storage
    async load() {
        if (this.mode === 'demo') {
            return this.legacyStorage.load();
        } else if (this.mode === 'cloud' && this.session) {
            // Future: load from Supabase
            // For now, fallback to localStorage
            return this.legacyStorage.load();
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
                // Future: implement Supabase save
                // const cloudSuccess = await this.saveToSupabase(this.data);
                // Update sync status based on result
                this.syncStatus = 'synced';
            } catch (error) {
                console.error('Cloud save failed:', error);
                this.syncStatus = 'error';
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

    // Future: Save to Supabase
    async saveToSupabase(data) {
        if (!this.session) {
            throw new Error('No authentication session');
        }

        // This will be implemented in Session 2
        // const { data: savedData, error } = await supabase
        //     .from('protocol_memory')
        //     .upsert({
        //         user_id: this.session.user.id,
        //         data: data,
        //         updated_at: new Date().toISOString()
        //     });

        // if (error) throw error;
        // return savedData;

        return true; // Placeholder
    }

    // Future: Load from Supabase
    async loadFromSupabase() {
        if (!this.session) {
            throw new Error('No authentication session');
        }

        // This will be implemented in Session 2
        // const { data, error } = await supabase
        //     .from('protocol_memory')
        //     .select('*')
        //     .eq('user_id', this.session.user.id)
        //     .single();

        // if (error && error.code !== 'PGRST116') throw error;
        // return data?.data || null;

        return null; // Placeholder
    }

    // Future: Migrate localStorage data to cloud
    async migrateToCloud() {
        try {
            const currentData = this.data;
            await this.saveToSupabase(currentData);
            return true;
        } catch (error) {
            console.error('Migration to cloud failed:', error);
            return false;
        }
    }
}

// Make it available globally
window.StorageManager = StorageManager;