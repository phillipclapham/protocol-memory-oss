// Protocol Memory - Context Manager
// Phase 4: User-defined contexts system
// Session 14b: Core context management module

class ContextManager {
    constructor() {
        this._supabase = null; // Lazy-loaded
        this.session = null;

        // Cache for performance
        this.contextCache = new Map();
        this.profileContextsCache = new Map();
        this.cacheTimeout = 5 * 60 * 1000; // 5 minutes

        // Bind methods
        this.createContext = this.createContext.bind(this);
        this.updateContext = this.updateContext.bind(this);
        this.deleteContext = this.deleteContext.bind(this);
        this.getContext = this.getContext.bind(this);
        this.getUserContexts = this.getUserContexts.bind(this);
        this.searchContexts = this.searchContexts.bind(this);
        this.linkContextToProfile = this.linkContextToProfile.bind(this);
        this.unlinkContextFromProfile = this.unlinkContextFromProfile.bind(this);
        this.getProfileContexts = this.getProfileContexts.bind(this);
        this.updateContextOrder = this.updateContextOrder.bind(this);
        this.toggleContextInclusion = this.toggleContextInclusion.bind(this);
        this.trackContextUsage = this.trackContextUsage.bind(this);
        this.getContextUsageStats = this.getContextUsageStats.bind(this);
        this.setSession = this.setSession.bind(this);
        this.clearCache = this.clearCache.bind(this);

        console.log('🎭 Context Manager initialized');
    }

    // Lazy getter for Supabase client
    getSupabaseClient() {
        if (!this._supabase) {
            this._supabase = window.supabase;
            if (!this._supabase) {
                console.error('❌ Supabase client not available');
            }
        }
        return this._supabase;
    }

    // Session management
    setSession(session) {
        this.session = session;
        if (!session) {
            this.clearCache();
        }
        console.log('🔐 Context Manager session updated:', session ? 'authenticated' : 'logged out');
    }

    // Clear all caches
    clearCache() {
        this.contextCache.clear();
        this.profileContextsCache.clear();
        console.log('🧹 Context caches cleared');
    }

    // Validate session before operations
    validateSession() {
        if (!this.session?.user?.id) {
            return {
                success: false,
                error: 'No authenticated session. Please log in to manage contexts.'
            };
        }
        return { success: true };
    }

    // ============================================================================
    // CONTEXT CRUD OPERATIONS
    // ============================================================================

    async createContext(name, type = 'reference', content, commandData = {}, tags = [], categoryId = null) {
        const validation = this.validateSession();
        if (!validation.success) return validation;

        try {
            // Validate input
            if (!name || !content) {
                return {
                    success: false,
                    error: 'Name and content are required'
                };
            }

            if (!['reference', 'command'].includes(type)) {
                return {
                    success: false,
                    error: 'Type must be either "reference" or "command"'
                };
            }

            // Prepare context data
            const contextData = {
                user_id: this.session.user.id,
                name: name.trim(),
                type,
                content: content.trim(),
                is_active: true,
                tags: tags || [],
                usage_count: 0,
                category_id: categoryId // Add category_id
            };

            // Add command-specific fields if type is command
            if (type === 'command') {
                if (!commandData.syntax) {
                    return {
                        success: false,
                        error: 'Command syntax is required for command type contexts'
                    };
                }
                contextData.command_syntax = commandData.syntax;
                contextData.command_definition = commandData.definition || '';
            }

            // Insert into database
            const { data, error } = await this.getSupabaseClient()
                .from('contexts')
                .insert(contextData)
                .select()
                .single();

            if (error) {
                console.error('❌ Failed to create context:', error);
                return {
                    success: false,
                    error: error.message || 'Failed to create context',
                    code: error.code
                };
            }

            // Clear user contexts cache
            this.contextCache.delete(`user-${this.session.user.id}`);

            console.log('✅ Context created:', data.id);
            return { success: true, data };

        } catch (error) {
            console.error('❌ Create context error:', error);
            return {
                success: false,
                error: error.message || 'Failed to create context'
            };
        }
    }

    async updateContext(contextId, updates) {
        const validation = this.validateSession();
        if (!validation.success) return validation;

        try {
            if (!contextId) {
                return {
                    success: false,
                    error: 'Context ID is required'
                };
            }

            // Prepare update data
            const updateData = {};

            // Only include fields that are being updated
            if (updates.name !== undefined) updateData.name = updates.name.trim();
            if (updates.type !== undefined) {
                if (!['reference', 'command'].includes(updates.type)) {
                    return {
                        success: false,
                        error: 'Type must be either "reference" or "command"'
                    };
                }
                updateData.type = updates.type;
            }
            if (updates.content !== undefined) updateData.content = updates.content.trim();
            if (updates.is_active !== undefined) updateData.is_active = updates.is_active;
            if (updates.tags !== undefined) updateData.tags = updates.tags;
            if (updates.category_id !== undefined) updateData.category_id = updates.category_id; // Add category_id

            // Handle command-specific fields
            if (updates.type === 'command' || (updates.command_syntax !== undefined)) {
                if (updates.command_syntax !== undefined) {
                    updateData.command_syntax = updates.command_syntax;
                }
                if (updates.command_definition !== undefined) {
                    updateData.command_definition = updates.command_definition;
                }
            }

            // Clear command fields if changing to reference type
            if (updates.type === 'reference') {
                updateData.command_syntax = null;
                updateData.command_definition = null;
            }

            // Update in database
            const { data, error } = await this.getSupabaseClient()
                .from('contexts')
                .update(updateData)
                .eq('id', contextId)
                .eq('user_id', this.session.user.id) // Ensure user owns this context
                .select()
                .single();

            if (error) {
                console.error('❌ Failed to update context:', error);
                return {
                    success: false,
                    error: error.message || 'Failed to update context',
                    code: error.code
                };
            }

            // Clear relevant caches
            this.contextCache.delete(contextId);
            this.contextCache.delete(`user-${this.session.user.id}`);
            this.profileContextsCache.clear(); // Clear all profile caches

            console.log('✅ Context updated:', contextId);
            return { success: true, data };

        } catch (error) {
            console.error('❌ Update context error:', error);
            return {
                success: false,
                error: error.message || 'Failed to update context'
            };
        }
    }

    async deleteContext(contextId) {
        const validation = this.validateSession();
        if (!validation.success) return validation;

        try {
            if (!contextId) {
                return {
                    success: false,
                    error: 'Context ID is required'
                };
            }

            // Delete from database (cascade will handle profile_contexts)
            const { error } = await this.getSupabaseClient()
                .from('contexts')
                .delete()
                .eq('id', contextId)
                .eq('user_id', this.session.user.id); // Ensure user owns this context

            if (error) {
                console.error('❌ Failed to delete context:', error);
                return {
                    success: false,
                    error: error.message || 'Failed to delete context',
                    code: error.code
                };
            }

            // Clear relevant caches
            this.contextCache.delete(contextId);
            this.contextCache.delete(`user-${this.session.user.id}`);
            this.profileContextsCache.clear(); // Clear all profile caches

            console.log('✅ Context deleted:', contextId);
            return { success: true };

        } catch (error) {
            console.error('❌ Delete context error:', error);
            return {
                success: false,
                error: error.message || 'Failed to delete context'
            };
        }
    }

    async getContext(contextId) {
        const validation = this.validateSession();
        if (!validation.success) return validation;

        try {
            if (!contextId) {
                return {
                    success: false,
                    error: 'Context ID is required'
                };
            }

            // Check cache first
            if (this.contextCache.has(contextId)) {
                const cached = this.contextCache.get(contextId);
                if (cached.timestamp > Date.now() - this.cacheTimeout) {
                    console.log('📦 Context from cache:', contextId);
                    return { success: true, data: cached.data };
                }
            }

            // Fetch from database
            const { data, error } = await this.getSupabaseClient()
                .from('contexts')
                .select('*')
                .eq('id', contextId)
                .eq('user_id', this.session.user.id) // Ensure user owns this context
                .single();

            if (error) {
                if (error.code === 'PGRST116') {
                    return {
                        success: false,
                        error: 'Context not found'
                    };
                }
                console.error('❌ Failed to get context:', error);
                return {
                    success: false,
                    error: error.message || 'Failed to get context',
                    code: error.code
                };
            }

            // Update cache
            this.contextCache.set(contextId, {
                data,
                timestamp: Date.now()
            });

            console.log('✅ Context retrieved:', contextId);
            return { success: true, data };

        } catch (error) {
            console.error('❌ Get context error:', error);
            return {
                success: false,
                error: error.message || 'Failed to get context'
            };
        }
    }

    async getUserContexts() {
        const validation = this.validateSession();
        if (!validation.success) return validation;

        try {
            const cacheKey = `user-${this.session.user.id}`;

            // Check cache first
            if (this.contextCache.has(cacheKey)) {
                const cached = this.contextCache.get(cacheKey);
                if (cached.timestamp > Date.now() - this.cacheTimeout) {
                    console.log('📦 User contexts from cache');
                    return { success: true, data: cached.data };
                }
            }

            // Fetch from database
            const { data, error } = await this.getSupabaseClient()
                .from('contexts')
                .select('*')
                .eq('user_id', this.session.user.id)
                .order('name');

            if (error) {
                console.error('❌ Failed to get user contexts:', error);
                return {
                    success: false,
                    error: error.message || 'Failed to get user contexts',
                    code: error.code
                };
            }

            // Update cache
            this.contextCache.set(cacheKey, {
                data: data || [],
                timestamp: Date.now()
            });

            console.log(`✅ Retrieved ${data?.length || 0} user contexts`);
            return { success: true, data: data || [] };

        } catch (error) {
            console.error('❌ Get user contexts error:', error);
            return {
                success: false,
                error: error.message || 'Failed to get user contexts'
            };
        }
    }

    async searchContexts(query = '', filters = {}) {
        const validation = this.validateSession();
        if (!validation.success) return validation;

        try {
            // Build query
            let supabaseQuery = this.getSupabaseClient()
                .from('contexts')
                .select('*')
                .eq('user_id', this.session.user.id);

            // Apply filters
            if (filters.type) {
                supabaseQuery = supabaseQuery.eq('type', filters.type);
            }

            if (filters.is_active !== undefined) {
                supabaseQuery = supabaseQuery.eq('is_active', filters.is_active);
            }

            if (filters.tags && filters.tags.length > 0) {
                // Search for contexts that contain ANY of the specified tags
                supabaseQuery = supabaseQuery.contains('tags', filters.tags);
            }

            // Text search in name and content
            if (query) {
                supabaseQuery = supabaseQuery.or(`name.ilike.%${query}%,content.ilike.%${query}%`);
            }

            // Sort by usage for relevance
            supabaseQuery = supabaseQuery.order('usage_count', { ascending: false });
            supabaseQuery = supabaseQuery.order('name');

            const { data, error } = await supabaseQuery;

            if (error) {
                console.error('❌ Failed to search contexts:', error);
                return {
                    success: false,
                    error: error.message || 'Failed to search contexts',
                    code: error.code
                };
            }

            console.log(`✅ Found ${data?.length || 0} matching contexts`);
            return { success: true, data: data || [] };

        } catch (error) {
            console.error('❌ Search contexts error:', error);
            return {
                success: false,
                error: error.message || 'Failed to search contexts'
            };
        }
    }

    // ============================================================================
    // PROFILE-CONTEXT ASSOCIATION MANAGEMENT
    // ============================================================================

    async linkContextToProfile(profileId, contextId, isIncluded = false, orderPosition = 999) {
        const validation = this.validateSession();
        if (!validation.success) return validation;

        try {
            if (!profileId || !contextId) {
                return {
                    success: false,
                    error: 'Profile ID and Context ID are required'
                };
            }

            // Upsert the profile-context relationship
            const { data, error } = await this.getSupabaseClient()
                .from('profile_contexts')
                .upsert({
                    profile_id: profileId,
                    context_id: contextId,
                    is_included: isIncluded,
                    order_position: orderPosition
                }, {
                    onConflict: 'profile_id,context_id'
                })
                .select()
                .single();

            if (error) {
                console.error('❌ Failed to link context to profile:', error);
                return {
                    success: false,
                    error: error.message || 'Failed to link context to profile',
                    code: error.code
                };
            }

            // Clear profile cache
            this.profileContextsCache.delete(profileId);

            console.log('✅ Context linked to profile:', { profileId, contextId });
            return { success: true, data };

        } catch (error) {
            console.error('❌ Link context error:', error);
            return {
                success: false,
                error: error.message || 'Failed to link context to profile'
            };
        }
    }

    async unlinkContextFromProfile(profileId, contextId) {
        const validation = this.validateSession();
        if (!validation.success) return validation;

        try {
            if (!profileId || !contextId) {
                return {
                    success: false,
                    error: 'Profile ID and Context ID are required'
                };
            }

            // Delete the profile-context relationship
            const { error } = await this.getSupabaseClient()
                .from('profile_contexts')
                .delete()
                .eq('profile_id', profileId)
                .eq('context_id', contextId);

            if (error) {
                console.error('❌ Failed to unlink context from profile:', error);
                return {
                    success: false,
                    error: error.message || 'Failed to unlink context from profile',
                    code: error.code
                };
            }

            // Clear profile cache
            this.profileContextsCache.delete(profileId);

            console.log('✅ Context unlinked from profile:', { profileId, contextId });
            return { success: true };

        } catch (error) {
            console.error('❌ Unlink context error:', error);
            return {
                success: false,
                error: error.message || 'Failed to unlink context from profile'
            };
        }
    }

    async getProfileContexts(profileId) {
        const validation = this.validateSession();
        if (!validation.success) return validation;

        try {
            if (!profileId) {
                return {
                    success: false,
                    error: 'Profile ID is required'
                };
            }

            // Check cache first
            if (this.profileContextsCache.has(profileId)) {
                const cached = this.profileContextsCache.get(profileId);
                if (cached.timestamp > Date.now() - this.cacheTimeout) {
                    console.log('📦 Profile contexts from cache:', profileId);
                    return { success: true, data: cached.data };
                }
            }

            // Use the database function for optimized query
            const { data, error } = await this.getSupabaseClient()
                .rpc('get_profile_contexts', { profile_id_param: profileId });

            if (error) {
                console.error('❌ Failed to get profile contexts:', error);
                return {
                    success: false,
                    error: error.message || 'Failed to get profile contexts',
                    code: error.code
                };
            }

            // Update cache
            this.profileContextsCache.set(profileId, {
                data: data || [],
                timestamp: Date.now()
            });

            console.log(`✅ Retrieved ${data?.length || 0} contexts for profile`);
            return { success: true, data: data || [] };

        } catch (error) {
            console.error('❌ Get profile contexts error:', error);
            return {
                success: false,
                error: error.message || 'Failed to get profile contexts'
            };
        }
    }

    async getAllUserContextsWithProfileState(profileId) {
        const validation = this.validateSession();
        if (!validation.success) return validation;

        try {
            if (!profileId) {
                return {
                    success: false,
                    error: 'Profile ID is required'
                };
            }

            // Get ALL user contexts with profile-specific checkbox state
            const { data, error } = await this.getSupabaseClient()
                .rpc('get_all_user_contexts_with_profile_state', {
                    user_id_param: this.session.user.id,
                    profile_id_param: profileId
                });

            if (error) {
                console.error('❌ Failed to get contexts with profile state:', error);
                return {
                    success: false,
                    error: error.message || 'Failed to get contexts with profile state',
                    code: error.code
                };
            }

            console.log(`✅ Retrieved ${data?.length || 0} contexts with profile state`);
            return { success: true, data: data || [] };

        } catch (error) {
            console.error('❌ Get contexts with profile state error:', error);
            return {
                success: false,
                error: error.message || 'Failed to get contexts with profile state'
            };
        }
    }

    async updateContextOrder(profileId, contextIds) {
        const validation = this.validateSession();
        if (!validation.success) return validation;

        try {
            if (!profileId || !contextIds || !Array.isArray(contextIds)) {
                return {
                    success: false,
                    error: 'Profile ID and context IDs array are required'
                };
            }

            // Build batch update operations
            const updates = contextIds.map((contextId, index) => ({
                profile_id: profileId,
                context_id: contextId,
                order_position: index
            }));

            // Batch upsert
            const { data, error } = await this.getSupabaseClient()
                .from('profile_contexts')
                .upsert(updates, {
                    onConflict: 'profile_id,context_id'
                })
                .select();

            if (error) {
                console.error('❌ Failed to update context order:', error);
                return {
                    success: false,
                    error: error.message || 'Failed to update context order',
                    code: error.code
                };
            }

            // Clear profile cache
            this.profileContextsCache.delete(profileId);

            console.log('✅ Context order updated for profile:', profileId);
            return { success: true, data };

        } catch (error) {
            console.error('❌ Update context order error:', error);
            return {
                success: false,
                error: error.message || 'Failed to update context order'
            };
        }
    }

    async toggleContextInclusion(profileId, contextId) {
        const validation = this.validateSession();
        if (!validation.success) return validation;

        try {
            if (!profileId || !contextId) {
                return {
                    success: false,
                    error: 'Profile ID and Context ID are required'
                };
            }

            // First, get current state
            const { data: current, error: fetchError } = await this.getSupabaseClient()
                .from('profile_contexts')
                .select('is_included')
                .eq('profile_id', profileId)
                .eq('context_id', contextId)
                .single();

            if (fetchError && fetchError.code !== 'PGRST116') {
                console.error('❌ Failed to fetch current state:', fetchError);
                return {
                    success: false,
                    error: fetchError.message || 'Failed to fetch current state',
                    code: fetchError.code
                };
            }

            // Toggle the state or create new link
            const newState = current ? !current.is_included : true;

            const { data, error } = await this.getSupabaseClient()
                .from('profile_contexts')
                .upsert({
                    profile_id: profileId,
                    context_id: contextId,
                    is_included: newState
                }, {
                    onConflict: 'profile_id,context_id'
                })
                .select()
                .single();

            if (error) {
                console.error('❌ Failed to toggle context inclusion:', error);
                return {
                    success: false,
                    error: error.message || 'Failed to toggle context inclusion',
                    code: error.code
                };
            }

            // Clear profile cache
            this.profileContextsCache.delete(profileId);

            console.log('✅ Context inclusion toggled:', { profileId, contextId, included: newState });
            return { success: true, data };

        } catch (error) {
            console.error('❌ Toggle context inclusion error:', error);
            return {
                success: false,
                error: error.message || 'Failed to toggle context inclusion'
            };
        }
    }

    // ============================================================================
    // USAGE TRACKING
    // ============================================================================

    async trackContextUsage(contextId) {
        const validation = this.validateSession();
        if (!validation.success) return validation;

        try {
            if (!contextId) {
                return {
                    success: false,
                    error: 'Context ID is required'
                };
            }

            // Use the database function to increment usage
            const { error } = await this.getSupabaseClient()
                .rpc('increment_context_usage', { context_id_param: contextId });

            if (error) {
                console.error('❌ Failed to track context usage:', error);
                return {
                    success: false,
                    error: error.message || 'Failed to track context usage',
                    code: error.code
                };
            }

            // Clear context cache to ensure fresh data
            this.contextCache.delete(contextId);

            console.log('📊 Context usage tracked:', contextId);
            return { success: true };

        } catch (error) {
            console.error('❌ Track context usage error:', error);
            return {
                success: false,
                error: error.message || 'Failed to track context usage'
            };
        }
    }

    async getContextUsageStats() {
        const validation = this.validateSession();
        if (!validation.success) return validation;

        try {
            // Get usage statistics for user's contexts
            const { data, error } = await this.getSupabaseClient()
                .from('contexts')
                .select('id, name, type, usage_count, last_used')
                .eq('user_id', this.session.user.id)
                .order('usage_count', { ascending: false })
                .limit(20); // Top 20 most used

            if (error) {
                console.error('❌ Failed to get usage stats:', error);
                return {
                    success: false,
                    error: error.message || 'Failed to get usage stats',
                    code: error.code
                };
            }

            // Calculate aggregate stats
            const stats = {
                topContexts: data || [],
                totalContexts: 0,
                totalUsage: 0,
                averageUsage: 0,
                mostUsedType: null
            };

            if (data && data.length > 0) {
                stats.totalContexts = data.length;
                stats.totalUsage = data.reduce((sum, ctx) => sum + ctx.usage_count, 0);
                stats.averageUsage = Math.round(stats.totalUsage / stats.totalContexts);

                // Find most used type
                const typeCounts = data.reduce((acc, ctx) => {
                    acc[ctx.type] = (acc[ctx.type] || 0) + ctx.usage_count;
                    return acc;
                }, {});

                stats.mostUsedType = Object.entries(typeCounts)
                    .sort(([,a], [,b]) => b - a)[0]?.[0] || null;
            }

            console.log('📊 Usage statistics retrieved');
            return { success: true, data: stats };

        } catch (error) {
            console.error('❌ Get usage stats error:', error);
            return {
                success: false,
                error: error.message || 'Failed to get usage stats'
            };
        }
    }
}

// Export for global access
window.ContextManager = new ContextManager();

// Also export class for potential instantiation
window.ContextManagerClass = ContextManager;

console.log('✨ Context Manager module loaded and available as window.ContextManager');