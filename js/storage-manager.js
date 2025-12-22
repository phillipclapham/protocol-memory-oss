// SESSION 22D: Cloud-First Storage Manager with localStorage Cache
// Cloud is source of truth, localStorage is cache for fast initial render

class ProtocolStorageManager {
    constructor() {
        // SESSION 22D: Removed 'mode' - always cloud-first when authenticated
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

        // SESSION 22D Part 8: Background polling for multi-device sync
        this.pollingInterval = null; // Will store setInterval ID
        this.lastUserActivity = Date.now(); // Track when user last interacted
        this.pollingFrequency = 10000; // Check cloud every 10 seconds

        // Bind methods
        this.save = this.save.bind(this);
        this.load = this.load.bind(this);
        this.updateFromForms = this.updateFromForms.bind(this);
        this.populateForms = this.populateForms.bind(this);
        this.startBackgroundPolling = this.startBackgroundPolling.bind(this);
        this.stopBackgroundPolling = this.stopBackgroundPolling.bind(this);
        this.checkForUpdates = this.checkForUpdates.bind(this);
    }

    // Transform app data format to Supabase format
    transformForSupabase(data, profileId = null, currentVersion = null) {
        const baseClone = data.base ? JSON.parse(JSON.stringify(data.base)) : {};

        const transformed = {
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

        // SESSION 22D Part 3: Add version checking
        if (currentVersion !== null) {
            transformed.version = currentVersion + 1; // Increment version
            transformed.last_modified_at = new Date().toISOString();
        }

        return transformed;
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
                profileId: record.profile_id,
                // SESSION 22D Part 3: Store version from cloud
                version: record.version || null,
                lastModifiedAt: record.last_modified_at || null
            }
        });

        // SESSION 22D.10: Ensure energy_updated_at is set for cloud data too
        if (normalized.base && normalized.base.current_state) {
            const currentState = normalized.base.current_state;
            if (currentState.energy && !currentState.energy_updated_at) {
                currentState.energy_updated_at = new Date().toISOString();
                console.log('✅ Added energy_updated_at to cloud data during normalization');
            }
        }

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

    // NEW (Session 22J.1): Get default relationship structure
    getDefaultRelationship() {
        return {
            ai_observations: '',
            recent_work: '',
            learned_principles: '',
            collaboration_notes: '',
            last_context_usage: null
        };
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
                },

                // NEW (Session 22J.1): Save relationship memory to separate table
                async saveRelationshipMemory(profileId, relationshipData) {
                    try {
                        // Validate session
                        if (!self.session?.user?.id) {
                            throw new Error('No authenticated user session');
                        }

                        // Validate profile_id
                        const targetProfileId = profileId || self.currentProfileId;
                        if (!targetProfileId) {
                            throw new Error('No profile_id specified for relationship save');
                        }

                        // Build payload
                        const payload = {
                            profile_id: targetProfileId,
                            ai_observations: relationshipData.ai_observations || '',
                            recent_work: relationshipData.recent_work || '',
                            learned_principles: relationshipData.learned_principles || '',
                            collaboration_notes: relationshipData.collaboration_notes || '',
                            last_context_usage: relationshipData.last_context_usage || null,
                            last_session_timestamp: relationshipData.last_session_timestamp || null,
                            updated_at: new Date().toISOString()
                        };

                        console.log('💭 Saving relationship memory:', targetProfileId);

                        const { data, error } = await self.supabase
                            .from('relationship_memory')
                            .upsert(payload, {
                                onConflict: 'profile_id',
                                ignoreDuplicates: false
                            })
                            .select();

                        if (error) {
                            console.error('Relationship memory save error:', error);
                            throw error;
                        }

                        console.log('✅ Relationship memory saved');
                        return { success: true, data };
                    } catch (error) {
                        console.error('💭 Relationship memory save failed:', error);
                        return {
                            success: false,
                            error: error.message,
                            code: error.code || 'UNKNOWN_ERROR'
                        };
                    }
                },

                // NEW (Session 22J.1): Load relationship memory from separate table
                async loadRelationshipMemory(profileId) {
                    try {
                        // Validate session
                        if (!self.session?.user?.id) {
                            throw new Error('No authenticated user session');
                        }

                        // Use current profile if none specified
                        const targetProfileId = profileId || self.currentProfileId;
                        if (!targetProfileId) {
                            throw new Error('No profile_id specified for relationship load');
                        }

                        console.log('💭 Loading relationship memory:', targetProfileId);

                        const { data, error } = await self.supabase
                            .from('relationship_memory')
                            .select('*')
                            .eq('profile_id', targetProfileId)
                            .maybeSingle();

                        // PGRST116 means no rows found - that's OK for new profiles
                        if (error && error.code !== 'PGRST116') {
                            console.error('Relationship memory load error:', error);
                            throw error;
                        }

                        if (data) {
                            console.log('✅ Relationship memory loaded');
                        } else {
                            console.log('🌱 New profile - no relationship memory yet');
                        }

                        return { success: true, data };
                    } catch (error) {
                        console.error('💭 Relationship memory load failed:', error);
                        return {
                            success: false,
                            error: error.message,
                            code: error.code || 'UNKNOWN_ERROR'
                        };
                    }
                },

                // Phase 2 Rollback: Save snapshot to cloud (profile_history table)
                async saveSnapshotToCloud(profileId, snapshotData) {
                    try {
                        // Validate session
                        if (!self.session?.user?.id) {
                            throw new Error('No authenticated user session');
                        }

                        // Use current profile if none specified
                        const targetProfileId = profileId || self.currentProfileId;
                        if (!targetProfileId) {
                            throw new Error('No profile_id specified for snapshot save');
                        }

                        // Build payload
                        const payload = {
                            profile_id: targetProfileId,
                            snapshot: snapshotData.relationship, // JSONB - just the relationship object
                            session_label: snapshotData.label || '',
                            source: snapshotData.source || 'parse',
                            client_timestamp: snapshotData.timestamp // Client-generated timestamp for deduplication
                            // created_at defaults to NOW() in database
                        };

                        console.log('📸☁️ Saving snapshot to cloud:', targetProfileId);

                        const { data, error } = await self.supabase
                            .from('profile_history')
                            .insert(payload)
                            .select();

                        if (error) {
                            console.error('Snapshot cloud save error:', error);
                            throw error;
                        }

                        console.log('✅ Snapshot saved to cloud');
                        return { success: true, data };
                    } catch (error) {
                        console.error('📸☁️ Snapshot cloud save failed:', error);
                        return {
                            success: false,
                            error: error.message,
                            code: error.code || 'UNKNOWN_ERROR'
                        };
                    }
                },

                // Phase 2 Rollback: Get cloud history for profile (paginated)
                async getCloudHistory(profileId, limit = 50, offset = 0) {
                    try {
                        // Validate session
                        if (!self.session?.user?.id) {
                            throw new Error('No authenticated user session');
                        }

                        // Use current profile if none specified
                        const targetProfileId = profileId || self.currentProfileId;
                        if (!targetProfileId) {
                            throw new Error('No profile_id specified for history load');
                        }

                        console.log(`📜☁️ Loading cloud history: ${targetProfileId} (limit=${limit}, offset=${offset})`);

                        const { data, error, count } = await self.supabase
                            .from('profile_history')
                            .select('*', { count: 'exact' })
                            .eq('profile_id', targetProfileId)
                            .order('client_timestamp', { ascending: false })
                            .range(offset, offset + limit - 1);

                        if (error) {
                            console.error('Cloud history load error:', error);
                            throw error;
                        }

                        // Transform to match localStorage snapshot format
                        const snapshots = (data || []).map(row => ({
                            timestamp: row.client_timestamp, // Use client timestamp (matches localStorage)
                            label: row.session_label || '',
                            source: row.source || 'parse',
                            relationship: row.snapshot, // JSONB stored as snapshot
                            cloudId: row.id, // Keep cloud ID for reference
                            inCloud: true // Flag for UI to show cloud indicator
                        }));

                        console.log(`✅ Loaded ${snapshots.length} snapshots from cloud (${count} total)`);
                        return { success: true, data: snapshots, totalCount: count };
                    } catch (error) {
                        console.error('📜☁️ Cloud history load failed:', error);
                        return {
                            success: false,
                            error: error.message,
                            code: error.code || 'UNKNOWN_ERROR'
                        };
                    }
                },

                // Phase 2 Rollback: Get specific snapshot from cloud by timestamp
                async getSnapshotFromCloud(profileId, timestamp) {
                    try {
                        // Validate session
                        if (!self.session?.user?.id) {
                            throw new Error('No authenticated user session');
                        }

                        const targetProfileId = profileId || self.currentProfileId;
                        if (!targetProfileId) {
                            throw new Error('No profile_id specified for snapshot load');
                        }

                        console.log(`📸☁️ Loading snapshot from cloud: ${timestamp}`);

                        const { data, error } = await self.supabase
                            .from('profile_history')
                            .select('*')
                            .eq('profile_id', targetProfileId)
                            .eq('client_timestamp', timestamp)
                            .maybeSingle();

                        if (error) {
                            console.error('Snapshot load error:', error);
                            throw error;
                        }

                        if (!data) {
                            return { success: false, error: 'Snapshot not found' };
                        }

                        // Transform to match localStorage snapshot format
                        const snapshot = {
                            timestamp: data.client_timestamp,
                            label: data.session_label || '',
                            source: data.source || 'parse',
                            relationship: data.snapshot,
                            cloudId: data.id,
                            inCloud: true
                        };

                        console.log('✅ Snapshot loaded from cloud');
                        return { success: true, data: snapshot };
                    } catch (error) {
                        console.error('📸☁️ Snapshot load failed:', error);
                        return {
                            success: false,
                            error: error.message,
                            code: error.code || 'UNKNOWN_ERROR'
                        };
                    }
                },

                // Phase 4 Rollback: Delete snapshot from cloud by ID
                async deleteSnapshotFromCloud(snapshotId) {
                    try {
                        // Validate session
                        if (!self.session?.user?.id) {
                            throw new Error('No authenticated user session');
                        }

                        if (!snapshotId) {
                            throw new Error('No snapshot ID provided');
                        }

                        console.log(`🗑️☁️ Deleting snapshot from cloud: ${snapshotId}`);

                        const { error } = await self.supabase
                            .from('profile_history')
                            .delete()
                            .eq('id', snapshotId);
                        // RLS policy handles security - users can only delete own snapshots

                        if (error) {
                            console.error('Snapshot delete error:', error);
                            throw error;
                        }

                        console.log('✅ Snapshot deleted from cloud');
                        return { success: true };
                    } catch (error) {
                        console.error('🗑️☁️ Snapshot delete failed:', error);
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

    // SESSION 22D: Cache-first load with cloud as source of truth
    async load() {
        const storageKey = this.getStorageKey();
        console.log(`🔑 Loading profile ${this.currentProfileId}...`);

        // Step 1: Load from cache first (instant render)
        const localResult = this.legacyStorage.load(storageKey, true);
        this.data = this.legacyStorage.data;

        // Show cached data immediately for fast initial render
        if (localResult && this.data && !this.isDefaultData(this.data)) {
            console.log(`💾 Cache loaded instantly for ${storageKey}`);
        }

        // Step 2: Always load from cloud if authenticated (cloud is source of truth)
        if (this.session && this.currentProfileId) {
            try {
                console.log(`☁️ Syncing from cloud (source of truth)...`);
                const cloudData = await this.loadFromSupabase();

                if (cloudData && this.hasMeaningfulCloudData(cloudData)) {
                    // Cloud is source of truth - always use cloud data
                    this.legacyStorage.data = cloudData;
                    this.data = cloudData;
                    this.legacyStorage.save(storageKey);  // Update cache with cloud data
                    this.syncStatus = 'synced';
                    console.log(`☁️ Synced from cloud (source of truth)`);
                } else if (!localResult || this.isDefaultData(this.data)) {
                    // No cloud data and no cache - initialize with defaults
                    console.log(`🌱 New profile - initializing with default template`);
                    this.data = JSON.parse(JSON.stringify(this.defaultTemplate));
                    this.legacyStorage.data = this.data;
                    this.legacyStorage.save(storageKey);
                } else {
                    // No cloud data but cache exists - this is a new cloud profile with local data
                    console.log(`💾 Using cached data, will sync to cloud on next save`);
                    this.syncStatus = 'synced';
                }

                // Load contexts for this profile
                if (this.contextManager) {
                    await this.loadProfileContexts();
                }

                // NEW (Session 22J.1): Load relationship memory (non-fatal if fails)
                try {
                    const relationshipResult = await this.supabaseStorage.loadRelationshipMemory(this.currentProfileId);
                    if (relationshipResult.success && relationshipResult.data) {
                        this.data.relationship = relationshipResult.data;
                    } else {
                        // No relationship data yet - use empty defaults
                        this.data.relationship = this.getDefaultRelationship();
                    }
                } catch (error) {
                    console.warn('⚠️ Relationship memory load failed (non-fatal):', error);
                    this.data.relationship = this.getDefaultRelationship();
                }

                return true;
            } catch (error) {
                console.error('☁️ Cloud sync failed:', error);
                this.syncStatus = 'error';

                // Fall back to cache if cloud fails
                if (localResult && this.data && !this.isDefaultData(this.data)) {
                    console.log(`💾 Cloud sync failed, using cached data`);
                    return true;
                }

                // No cache and cloud failed - use defaults
                console.log(`🌱 Cloud failed and no cache - initializing defaults`);
                this.data = JSON.parse(JSON.stringify(this.defaultTemplate));
                this.legacyStorage.data = this.data;
                return true;
            }
        }

        // Not authenticated - shouldn't happen in Session 22D, but handle gracefully
        console.warn('⚠️ Load called without authentication - this should not happen');
        return localResult;
    }

    // SESSION 22D: Cloud-first save with cache update + version checking
    async save() {
        const storageKey = this.getStorageKey();

        // Get user's local changes (from forms/cache)
        this.data = this.legacyStorage.data;
        const localVersion = this.data.metadata?.version || null;

        // Step 1: Save to cloud first (source of truth)
        if (this.session && this.currentProfileId) {
            try {
                console.log(`☁️ Saving to cloud (source of truth)...`);

                // SESSION 22D Part 8: Load FRESH data from cloud before saving
                const freshCloudData = await this.loadFromSupabase();
                const cloudVersion = freshCloudData?.metadata?.version || null;

                // SESSION 22D Part 8: CONFLICT DETECTION (Optimistic Locking)
                // Check if our cached data is stale (another device saved while we were offline)
                if (localVersion !== null && cloudVersion !== null && localVersion < cloudVersion) {
                    // CONFLICT! Our data is stale - don't overwrite fresh cloud data
                    console.error(`❌ SYNC CONFLICT DETECTED!`);
                    console.error(`   Local version: ${localVersion}, Cloud version: ${cloudVersion}`);
                    console.error(`   Your data is stale. Reloading fresh data from cloud...`);

                    // Force reload from cloud to get fresh data
                    await this.load();
                    this.syncStatus = 'conflict';

                    // Notify user their data was refreshed
                    if (window.ProtocolMemoryApp) {
                        window.ProtocolMemoryApp.updateStatus('⚠️ Data refreshed from another device');
                    }

                    return false; // REJECT save to prevent data loss
                }

                // No conflict - safe to save our changes
                const cloudResult = await this.saveToSupabase(this.data, cloudVersion);

                if (cloudResult.success) {
                    this.syncStatus = 'synced';
                    console.log(`☁️ Saved to cloud successfully (version ${cloudVersion ? cloudVersion + 1 : 1})`);

                    // SESSION 22D Part 3: Update local version after successful save
                    if (cloudVersion !== null) {
                        this.data.metadata = this.data.metadata || {};
                        this.data.metadata.version = cloudVersion + 1;
                        this.legacyStorage.data.metadata = this.data.metadata;
                    }

                    // Step 2: Update cache after successful cloud save
                    const localSuccess = this.legacyStorage.save(storageKey);

                    if (localSuccess) {
                        console.log(`💾 Cache updated for ${storageKey}`);
                    } else {
                        console.warn(`⚠️ Cache update failed (non-critical)`);
                    }

                    // NEW (Session 22J.1): Save relationship memory (non-fatal if fails)
                    if (this.data.relationship && Object.keys(this.data.relationship).length > 0) {
                        try {
                            const relationshipResult = await this.supabaseStorage.saveRelationshipMemory(
                                this.currentProfileId,
                                this.data.relationship
                            );
                            if (!relationshipResult.success) {
                                console.warn('⚠️ Relationship memory save failed (non-fatal):', relationshipResult.error);
                                if (window.ProtocolMemoryApp) {
                                    window.ProtocolMemoryApp.updateStatus('⚠️ Relationship memory update failed', 'warning');
                                }
                            }
                        } catch (error) {
                            console.warn('⚠️ Relationship memory save failed (non-fatal):', error);
                            if (window.ProtocolMemoryApp) {
                                window.ProtocolMemoryApp.updateStatus('⚠️ Relationship memory update failed', 'warning');
                            }
                        }
                    }

                    return true;
                } else {
                    throw new Error(cloudResult.error || 'Cloud save failed');
                }
            } catch (error) {
                console.error('☁️ Cloud save failed:', error);
                this.syncStatus = 'error';

                // Fall back to cache-only save
                const localSuccess = this.legacyStorage.save(storageKey);
                if (localSuccess) {
                    console.log(`💾 Saved to cache only (cloud failed)`);
                    return true;
                } else {
                    console.error(`❌ Both cloud and cache save failed`);
                    return false;
                }
            }
        }

        // Not authenticated - shouldn't happen in Session 22D, but handle gracefully
        console.warn('⚠️ Save called without authentication - saving to cache only');
        return this.legacyStorage.save(storageKey);
    }

    // SESSION 22D: Removed syncToCloudAsync() - save() now handles synchronous cloud save

    // Update data from form inputs
    updateFromForms() {
        const result = this.legacyStorage.updateFromForms();
        // CRITICAL: Keep reference synchronized after form updates
        this.data = this.legacyStorage.data;
        return result;
    }

    // Populate form fields from data
    populateForms() {
        // SEEDS SYNC BUG FIX: Set flag BEFORE populating to suppress event listeners
        // This prevents programmatic form updates from triggering 'change' events
        // that would call storage.save() and increment version unnecessarily
        this._isPopulating = true;

        // Call legacy storage populate
        const result = this.legacyStorage.populateForms();

        // SESSION 22K.2 Phase 4B.2: Also populate relationship tab (added in 22K.1)
        this.populateRelationshipTab();

        // Clear flag AFTER populating (synchronous operation, no race condition)
        this._isPopulating = false;

        console.log('✅ Forms populated (event listeners suppressed during update)');

        return result;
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

    // SESSION 22D: Removed switchMode() - no more mode switching

    // Get storage key for current profile
    getStorageKey() {
        // SESSION 22D: Simplified - always use profile-specific key
        if (!this.currentProfileId) {
            console.warn('⚠️ getStorageKey called without profileId');
            return 'protocolMemory-unknown';
        }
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

    // SESSION 22D: Simplified setSession - just store session, no mode switching
    async setSession(session) {
        this.session = session;
        if (!session) {
            this.migrationAttempted = false; // Reset for next user
            this.currentProfileId = null; // Clear profile on logout
            this.syncStatus = 'offline';
        } else {
            this.syncStatus = 'synced';
        }

        // Pass session to context manager
        if (!this.contextManager && window.ContextManager) {
            this.contextManager = window.ContextManager;
            console.log('🎭 Context manager initialized in setSession');
        }
        if (this.contextManager) {
            this.contextManager.setSession(session);
            console.log('✅ Session passed to context manager');
        }

        return true;
    }

    // SESSION 22D: setMode kept for compatibility - just calls setSession
    async setMode(mode, session = null) {
        if (session) {
            return await this.setSession(session);
        }
        // Mode parameter ignored in Session 22D
        console.warn('⚠️ setMode called without session - ignoring in Session 22D');
        return true;
    }

    // Get current storage status
    getStatus() {
        return {
            syncStatus: this.syncStatus,
            hasSession: !!this.session,
            lastUpdated: this.data.metadata?.lastUpdated
        };
    }

    // SESSION 22D Part 3: Save to Supabase with version checking
    async saveToSupabase(data, currentVersion = null) {
        if (!this.session?.user?.id) {
            throw new Error('No authenticated user');
        }

        if (!this.supabaseStorage) {
            throw new Error('Supabase not available');
        }

        // Transform app data to Supabase format using helper
        const transformedData = this.transformForSupabase(data, null, currentVersion);
        console.log('🔄 Saving to cloud:', {
            userId: this.session.user.id,
            profileId: this.currentProfileId,
            version: currentVersion !== null ? currentVersion + 1 : 1
        });

        const result = await this.supabaseStorage.saveProtocolMemory(
            this.session.user.id,
            transformedData,
            this.currentProfileId
        );

        if (!result.success) {
            console.error('☁️ Cloud save failed:', result.error);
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
        const result = await this.contextManager.updateContext(contextId, updates);
        // Reload contexts after update to refresh storage.data.contexts for prompt generation
        // (Matches pattern used by deleteContext, linkContextToProfile, toggleContextInclusion, etc.)
        if (result.success && this.currentProfileId) {
            await this.loadProfileContexts();
        }
        return result;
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

    // SESSION 22D: Removed migrateToCloud() - no longer needed
    // In Session 22D, cloud is always source of truth, no migration required
    async migrateToCloud() {
        console.warn('⚠️ migrateToCloud() called but not needed in Session 22D');
        return true;
    }

    // SESSION 22D Part 8: Background polling for multi-device sync
    startBackgroundPolling() {
        // Don't start if already polling
        if (this.pollingInterval) {
            console.log('🔄 Background polling already active');
            return;
        }

        // Only poll if authenticated
        if (!this.session || !this.currentProfileId) {
            console.log('⚠️ Cannot start polling: not authenticated');
            return;
        }

        console.log(`🔄 Starting background polling (every ${this.pollingFrequency / 1000}s)`);

        this.pollingInterval = setInterval(async () => {
            await this.checkForUpdates();
        }, this.pollingFrequency);
    }

    stopBackgroundPolling() {
        if (this.pollingInterval) {
            clearInterval(this.pollingInterval);
            this.pollingInterval = null;
            console.log('⏸️ Background polling stopped');
        }
    }

    async checkForUpdates() {
        // Don't check if not authenticated
        if (!this.session || !this.currentProfileId) {
            return;
        }

        try {
            // Check if user is idle (no activity in last 2 seconds)
            const timeSinceActivity = Date.now() - this.lastUserActivity;
            const isIdle = timeSinceActivity > 2000; // 2 seconds idle threshold

            if (!isIdle) {
                // User is actively typing - skip this check
                return;
            }

            // Load fresh version from cloud
            const freshData = await this.loadFromSupabase();
            if (!freshData) {
                return; // No cloud data
            }

            const cloudVersion = freshData.metadata?.version || null;
            const localVersion = this.data.metadata?.version || null;

            // Check if cloud has newer data
            if (cloudVersion !== null && localVersion !== null && cloudVersion > localVersion) {
                console.log(`🔄 Update detected from another device (v${localVersion} → v${cloudVersion})`);

                // Reload fresh data from cloud
                await this.load();

                // Notify user
                if (window.ProtocolMemoryApp) {
                    window.ProtocolMemoryApp.updateStatus('🔄 Updated from another device');
                }

                // Repopulate forms with fresh data
                this.populateForms();
            }
        } catch (error) {
            console.error('❌ Background polling failed:', error);
            // Don't stop polling on error - just log and continue
        }
    }

    // Update last user activity timestamp
    markUserActivity() {
        this.lastUserActivity = Date.now();
    }

    // NEW (Session 22K.1): Populate relationship tab with AI-managed fields
    populateRelationshipTab() {
        if (!this.data.relationship) {
            return;
        }

        const relationship = this.data.relationship;

        // Populate AI Observations
        const aiObsContent = document.getElementById('ai_observations_content');
        if (aiObsContent) {
            aiObsContent.textContent = relationship.ai_observations || '';
        }
        const aiObsUpdated = document.getElementById('ai_observations_updated');
        if (aiObsUpdated && relationship.updated_at) {
            aiObsUpdated.textContent = `Last updated: ${this.formatDate(relationship.updated_at)}`;
        }
        const aiObsLength = document.getElementById('ai_observations_length');
        if (aiObsLength) {
            const length = (relationship.ai_observations || '').length;
            aiObsLength.textContent = `${length.toLocaleString()}`;
        }

        // Populate Recent Work
        const recentWorkContent = document.getElementById('recent_work_content');
        if (recentWorkContent) {
            recentWorkContent.textContent = relationship.recent_work || '';
        }
        const recentWorkUpdated = document.getElementById('recent_work_updated');
        if (recentWorkUpdated && relationship.updated_at) {
            recentWorkUpdated.textContent = `Last updated: ${this.formatDate(relationship.updated_at)}`;
        }
        const recentWorkLength = document.getElementById('recent_work_length');
        if (recentWorkLength) {
            const length = (relationship.recent_work || '').length;
            recentWorkLength.textContent = `${length.toLocaleString()}`;
        }

        // Populate Learned Principles
        const principlesContent = document.getElementById('learned_principles_content');
        if (principlesContent) {
            principlesContent.textContent = relationship.learned_principles || '';
        }
        const principlesUpdated = document.getElementById('learned_principles_updated');
        if (principlesUpdated && relationship.updated_at) {
            principlesUpdated.textContent = `Last updated: ${this.formatDate(relationship.updated_at)}`;
        }
        const principlesLength = document.getElementById('learned_principles_length');
        if (principlesLength) {
            const length = (relationship.learned_principles || '').length;
            principlesLength.textContent = `${length.toLocaleString()}`;
        }

        // Populate Last Session Timestamp (Session 22K.2 Phase 4B.3)
        const timestampContainer = document.getElementById('last_session_timestamp');
        if (timestampContainer && relationship.last_session_timestamp) {
            const relativeSpan = timestampContainer.querySelector('.timestamp-relative');
            const absoluteSpan = timestampContainer.querySelector('.timestamp-absolute');

            if (relativeSpan && absoluteSpan) {
                const relativeTime = this.formatRelativeTime(relationship.last_session_timestamp);
                const absoluteTime = this.formatDate(relationship.last_session_timestamp);

                relativeSpan.textContent = relativeTime;
                absoluteSpan.textContent = `(${absoluteTime})`;
            }
        }

        console.log('💭 Relationship tab populated');
    }

    // Helper: Format date for display
    formatDate(dateString) {
        try {
            const date = new Date(dateString);
            return date.toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
                hour: 'numeric',
                minute: '2-digit'
            });
        } catch (error) {
            return dateString;
        }
    }

    // Helper: Format relative time (Session 22K.2 Phase 4B.3)
    // Returns: "2 hours ago", "Yesterday", "3 days ago", etc.
    formatRelativeTime(dateString) {
        try {
            const date = new Date(dateString);
            const now = new Date();
            const diffMs = now - date;
            const diffSec = Math.floor(diffMs / 1000);
            const diffMin = Math.floor(diffSec / 60);
            const diffHour = Math.floor(diffMin / 60);
            const diffDay = Math.floor(diffHour / 24);

            if (diffSec < 60) {
                return 'Just now';
            } else if (diffMin < 60) {
                return `${diffMin} minute${diffMin !== 1 ? 's' : ''} ago`;
            } else if (diffHour < 24) {
                return `${diffHour} hour${diffHour !== 1 ? 's' : ''} ago`;
            } else if (diffDay === 1) {
                return 'Yesterday';
            } else if (diffDay < 7) {
                return `${diffDay} days ago`;
            } else if (diffDay < 30) {
                const weeks = Math.floor(diffDay / 7);
                return `${weeks} week${weeks !== 1 ? 's' : ''} ago`;
            } else if (diffDay < 365) {
                const months = Math.floor(diffDay / 30);
                return `${months} month${months !== 1 ? 's' : ''} ago`;
            } else {
                const years = Math.floor(diffDay / 365);
                return `${years} year${years !== 1 ? 's' : ''} ago`;
            }
        } catch (error) {
            return 'Unknown';
        }
    }

    // Setup edit button handlers for relationship fields
    setupRelationshipEditHandlers() {
        const editButtons = document.querySelectorAll('.edit-field-btn');

        editButtons.forEach(button => {
            button.addEventListener('click', (e) => {
                const fieldName = button.dataset.field;
                const section = button.closest('.relationship-section');

                if (!section || !fieldName) return;

                // Enter edit mode
                section.classList.add('editing');

                // Hide read-only display
                const display = section.querySelector('.ai-managed-field');
                const preContent = section.querySelector(`#${fieldName}_content`);

                if (!display || !preContent) return;

                // Create textarea with current content
                const textarea = document.createElement('textarea');
                textarea.className = 'edit-textarea';
                textarea.value = preContent.textContent || '';
                textarea.dataset.field = fieldName;

                // Create action buttons
                const actions = document.createElement('div');
                actions.className = 'edit-actions';

                const saveBtn = document.createElement('button');
                saveBtn.className = 'save-edit-btn';
                saveBtn.textContent = 'Save';
                saveBtn.onclick = () => this.saveFieldEdit(fieldName, textarea.value, section);

                const cancelBtn = document.createElement('button');
                cancelBtn.className = 'cancel-edit-btn';
                cancelBtn.textContent = 'Cancel';
                cancelBtn.onclick = () => this.cancelFieldEdit(section);

                actions.appendChild(saveBtn);
                actions.appendChild(cancelBtn);

                // Insert textarea and actions after display
                display.parentNode.insertBefore(textarea, display.nextSibling);
                textarea.parentNode.insertBefore(actions, textarea.nextSibling);

                // Focus textarea
                textarea.focus();
            });
        });

        console.log('💭 Relationship edit handlers setup complete');
    }

    // Save field edit
    async saveFieldEdit(fieldName, newValue, section) {
        // Update data structure
        if (!this.data.relationship) {
            this.data.relationship = this.getDefaultRelationship();
        }

        this.data.relationship[fieldName] = newValue;

        // Save to database
        try {
            // Save relationship memory to Supabase
            const saveResult = await this.supabaseStorage.saveRelationshipMemory(
                this.currentProfileId,
                this.data.relationship
            );

            if (saveResult.success) {
                // Exit edit mode and refresh display
                this.cancelFieldEdit(section);
                this.populateRelationshipTab();
                console.log(`✅ ${fieldName} updated`);
            } else {
                throw new Error(saveResult.error || 'Save failed');
            }
        } catch (error) {
            console.error(`❌ Failed to save ${fieldName}:`, error);
            alert(`Failed to save changes: ${error.message}`);
        }
    }

    // Cancel field edit
    cancelFieldEdit(section) {
        section.classList.remove('editing');

        // Remove textarea and actions
        const textarea = section.querySelector('.edit-textarea');
        const actions = section.querySelector('.edit-actions');

        if (textarea) textarea.remove();
        if (actions) actions.remove();
    }

    // Delegate deepMerge to legacyStorage for parser compatibility
    // SESSION 22K.2 Phase 4B.2: Parser expects storage.deepMerge() method
    deepMerge(target, source) {
        return this.legacyStorage.deepMerge(target, source);
    }
}

// Make it available globally
window.ProtocolStorageManager = ProtocolStorageManager;
