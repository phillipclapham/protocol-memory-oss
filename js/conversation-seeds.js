// Protocol Memory - Conversation Seeds Manager
// Session 18a: Core conversation continuity system

class ConversationSeedsManager {
    constructor() {
        this.storageManager = null; // Will be set by app.js
        this.seedsCache = new Map();
        this.cacheTimeout = 5 * 60 * 1000; // 5 minutes

        // Bind methods
        this.createSeed = this.createSeed.bind(this);
        this.updateSeed = this.updateSeed.bind(this);
        this.deleteSeed = this.deleteSeed.bind(this);
        this.getAllSeeds = this.getAllSeeds.bind(this);
        this.getSeedsByType = this.getSeedsByType.bind(this);
        this.getSeedsByEnergy = this.getSeedsByEnergy.bind(this);
        this.getSeedsByStatus = this.getSeedsByStatus.bind(this);
        this.toggleSeedStatus = this.toggleSeedStatus.bind(this);
        this.parseSeedText = this.parseSeedText.bind(this);
        this.getSeedsForPrompt = this.getSeedsForPrompt.bind(this);
        this.autoMaintenance = this.autoMaintenance.bind(this);
        this.clearCache = this.clearCache.bind(this);

        // Listen for profile changes to clear cache
        window.addEventListener('profile-changed', () => {
            this.clearCache();
        });

    }

    // Clear cache
    clearCache() {
        this.seedsCache.clear();
    }

    // Get seeds from storage
    getStoredSeeds() {
        if (!this.storageManager || !this.storageManager.data) {
            console.warn('⚠️ Storage manager not available');
            return [];
        }

        return this.storageManager.data.base?.workspace?.conversation_seeds || [];
    }

    // Save seeds to storage
    // BUG FIX (Dec 25, 2025): Also clears chat context cache so AI sees changes immediately
    saveSeeds(seeds) {
        if (!this.storageManager) {
            console.error('❌ Cannot save seeds - storage manager not initialized');
            return false;
        }

        // Ensure workspace exists
        if (!this.storageManager.data.base.workspace) {
            this.storageManager.data.base.workspace = {
                activeProjects: "",
                conversation_seeds: [],
                decisions: ""
            };
        }

        // Update seeds
        this.storageManager.data.base.workspace.conversation_seeds = seeds;

        // Save to storage
        const result = this.storageManager.save();

        // Clear chat context cache so AI sees updated seeds immediately
        // Without this, AI continues using cached system prompt with old seed data
        if (result && window.ProtocolMemoryApp?.chatManager?.clearContextCache) {
            window.ProtocolMemoryApp.chatManager.clearContextCache();
            console.log('🌱 Seeds changed - chat context cache cleared');
        }

        return result;
    }

    // Parse text input for smart seed creation
    parseSeedText(text) {
        if (!text || typeof text !== 'string') {
            return {
                text: '',
                type: 'action',
                status: 'active',
                priority: 'medium',
                energy: null,
                notes: null,
                tags: []
            };
        }

        const parsed = {
            text: text.trim(),
            type: 'action',
            status: 'active',
            priority: 'medium',
            energy: null,
            notes: null,
            tags: []
        };

        // Check for priority marker (! at start)
        if (parsed.text.startsWith('!')) {
            parsed.priority = 'high';
            parsed.text = parsed.text.substring(1).trim();
        }

        // Check for question marker (? at start or end)
        if (parsed.text.startsWith('?') || parsed.text.endsWith('?')) {
            parsed.type = 'question';
            if (parsed.text.startsWith('?')) {
                parsed.text = parsed.text.substring(1).trim();
            }
        }

        // Check for blocked status
        if (parsed.text.includes('[blocked]')) {
            parsed.status = 'blocked';
            parsed.text = parsed.text.replace('[blocked]', '').trim();
        }

        // Check for energy levels (#h, #m, #l)
        const energyMatch = parsed.text.match(/#([hml])\b/i);
        if (energyMatch) {
            parsed.energy = energyMatch[1].toLowerCase();
            parsed.text = parsed.text.replace(energyMatch[0], '').trim();
        }

        // Check for thought indicator
        if (parsed.text.toLowerCase().startsWith('thought:') ||
            parsed.text.toLowerCase().startsWith('note:') ||
            parsed.text.toLowerCase().startsWith('idea:')) {
            parsed.type = 'thought';
            parsed.text = parsed.text.substring(parsed.text.indexOf(':') + 1).trim();
        }

        // Extract hashtags as tags
        const tagMatches = parsed.text.match(/#\w+/g);
        if (tagMatches) {
            parsed.tags = tagMatches.map(tag => tag.substring(1).toLowerCase());
            // Remove tags from text
            tagMatches.forEach(tag => {
                parsed.text = parsed.text.replace(tag, '').trim();
            });
        }

        return parsed;
    }

    // Create a new seed
    createSeed(text, type = null, priority = null, energy = null) {
        // Parse the text for smart defaults
        const parsed = this.parseSeedText(text);

        // Override with explicit parameters if provided
        if (type) parsed.type = type;
        if (priority) parsed.priority = priority;
        if (energy) parsed.energy = energy;

        // Create seed object (Phase 6B D-Wrap-2: Added notes field)
        const seed = {
            id: `seed_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            text: parsed.text,
            type: parsed.type,
            status: parsed.status,
            priority: parsed.priority,
            energy: parsed.energy,
            notes: parsed.notes || null,  // Optional notes field
            created_at: new Date().toISOString(),
            completed_at: null,
            tags: parsed.tags
        };

        // Get current seeds
        const seeds = this.getStoredSeeds();

        // Add new seed
        seeds.push(seed);

        // Save
        if (this.saveSeeds(seeds)) {
            this.clearCache();

            // Delta injection: Inform AI of new seed mid-conversation
            if (window.ProtocolMemoryApp?.chatManager?.injectDeltaMessage) {
                window.ProtocolMemoryApp.chatManager.injectDeltaMessage('seed_created', {
                    text: seed.text
                });
            }

            return seed;
        }

        return null;
    }

    // Update an existing seed
    updateSeed(seedId, updates) {
        if (!seedId || !updates) return false;

        const seeds = this.getStoredSeeds();
        const index = seeds.findIndex(s => s.id === seedId);

        if (index === -1) {
            console.warn('⚠️ Seed not found:', seedId);
            return false;
        }

        // Capture original for delta message
        const originalSeed = seeds[index];

        // Update seed
        seeds[index] = { ...seeds[index], ...updates };

        // Update completed_at if status changed to completed
        if (updates.status === 'completed' && !seeds[index].completed_at) {
            seeds[index].completed_at = new Date().toISOString();
        }

        // Save
        if (this.saveSeeds(seeds)) {
            this.clearCache();

            // Delta injection: Inform AI of updated seed mid-conversation
            if (window.ProtocolMemoryApp?.chatManager?.injectDeltaMessage) {
                // Build a human-readable changes description
                const changeDescriptions = [];
                if (updates.status && updates.status !== originalSeed.status) {
                    changeDescriptions.push(`status → ${updates.status}`);
                }
                if (updates.priority && updates.priority !== originalSeed.priority) {
                    changeDescriptions.push(`priority → ${updates.priority}`);
                }
                if (updates.text && updates.text !== originalSeed.text) {
                    changeDescriptions.push(`text updated`);
                }

                window.ProtocolMemoryApp.chatManager.injectDeltaMessage('seed_updated', {
                    text: originalSeed.text,
                    changes: changeDescriptions.length > 0 ? changeDescriptions.join(', ') : null
                });
            }

            return true;
        }

        return false;
    }

    // Delete a seed
    deleteSeed(seedId) {
        if (!seedId) return false;

        const seeds = this.getStoredSeeds();

        // Capture the seed text BEFORE deleting for delta message
        const deletedSeed = seeds.find(s => s.id === seedId);
        const filteredSeeds = seeds.filter(s => s.id !== seedId);

        if (seeds.length === filteredSeeds.length) {
            console.warn('⚠️ Seed not found:', seedId);
            return false;
        }

        // Save
        if (this.saveSeeds(filteredSeeds)) {
            this.clearCache();

            // Delta injection: Inform AI of deleted seed mid-conversation
            if (deletedSeed && window.ProtocolMemoryApp?.chatManager?.injectDeltaMessage) {
                window.ProtocolMemoryApp.chatManager.injectDeltaMessage('seed_deleted', {
                    text: deletedSeed.text
                });
            }

            return true;
        }

        return false;
    }

    // Get all seeds
    getAllSeeds() {
        const cacheKey = 'all_seeds';

        // Check cache
        if (this.seedsCache.has(cacheKey)) {
            const cached = this.seedsCache.get(cacheKey);
            if (cached.timestamp > Date.now() - this.cacheTimeout) {
                return cached.data;
            }
        }

        // Get from storage
        const seeds = this.getStoredSeeds();

        // Update cache
        this.seedsCache.set(cacheKey, {
            data: seeds,
            timestamp: Date.now()
        });

        return seeds;
    }

    // Get all unique tags across all seeds (for autocomplete and filter UI)
    // Returns sorted by count (most used first), then alphabetically
    getAllTags() {
        const seeds = this.getAllSeeds();
        const tagCounts = new Map();

        seeds.forEach(seed => {
            if (seed.tags && Array.isArray(seed.tags)) {
                seed.tags.forEach(tag => {
                    tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
                });
            }
        });

        return Array.from(tagCounts.entries())
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
            .map(([tag, count]) => ({ tag, count }));
    }

    // Get seeds by type
    getSeedsByType(type) {
        const seeds = this.getAllSeeds();
        return seeds.filter(s => s.type === type);
    }

    // Get seeds by energy level
    getSeedsByEnergy(energy) {
        const seeds = this.getAllSeeds();

        if (!energy) {
            // Return seeds without energy requirement
            return seeds.filter(s => !s.energy);
        }

        // Map energy levels for filtering
        const energyLevels = {
            'h': ['h'],           // High energy only
            'm': ['h', 'm'],      // Medium or high
            'l': ['h', 'm', 'l', null]  // Any energy level
        };

        const acceptableLevels = energyLevels[energy] || [];
        return seeds.filter(s => acceptableLevels.includes(s.energy));
    }

    // Get seeds by status
    getSeedsByStatus(status) {
        const seeds = this.getAllSeeds();
        return seeds.filter(s => s.status === status);
    }

    // Toggle seed status between active/completed/blocked
    toggleSeedStatus(seedId) {
        const seeds = this.getStoredSeeds();
        const seed = seeds.find(s => s.id === seedId);

        if (!seed) {
            console.warn('⚠️ Seed not found:', seedId);
            return false;
        }

        // Status progression: active -> completed -> blocked -> active
        const statusProgression = {
            'active': 'completed',
            'completed': 'blocked',
            'blocked': 'active'
        };

        const newStatus = statusProgression[seed.status] || 'active';

        return this.updateSeed(seedId, {
            status: newStatus,
            completed_at: newStatus === 'completed' ? new Date().toISOString() : seed.completed_at
        });
    }

    // Get seeds formatted for prompt generation
    // Emergency Bugfix (Dec 11, 2025): Removed energy filtering
    // Design: Show ALL seeds to AI with energy annotations. AI applies gate logic:
    // - User energy HIGH: AI can suggest any task (h, m, l)
    // - User energy MEDIUM: AI should focus on m/l tasks, mention h exists
    // - User energy LOW: AI should focus on l tasks only
    // This gives AI full context + flexibility for nuanced recommendations
    getSeedsForPrompt(includeCompleted = false, currentEnergy = null) {
        let seeds = this.getAllSeeds();

        // Filter by status only - show active and blocked seeds
        // Completed seeds excluded by default (can be included via parameter)
        if (!includeCompleted) {
            seeds = seeds.filter(s => s.status === 'active' || s.status === 'blocked');
        }

        // NO energy filtering - AI sees ALL seeds with their energy annotations
        // AI uses user's current energy level to prioritize appropriately

        // Group by type and status
        const grouped = {
            actions: seeds.filter(s => s.type === 'action' && s.status === 'active'),
            questions: seeds.filter(s => s.type === 'question' && s.status === 'active'),
            thoughts: seeds.filter(s => s.type === 'thought' && s.status === 'active'),
            blocked: seeds.filter(s => s.status === 'blocked')
        };

        // Format for prompt
        const formatted = [];

        if (grouped.actions.length > 0) {
            formatted.push('**Active Tasks:**');
            grouped.actions.forEach(seed => {
                const prefix = seed.priority === 'high' ? '🔴' : seed.priority === 'low' ? '🔵' : '⚪';
                const energy = seed.energy ? ` [${seed.energy.toUpperCase()}]` : '';
                const tags = seed.tags?.length > 0 ? ` [${seed.tags.map(t => '#' + t).join(' ')}]` : '';
                const notes = seed.notes ? ` — ${seed.notes}` : '';
                formatted.push(`- ${prefix} ${seed.text}${energy}${tags}${notes}`);
            });
        }

        if (grouped.questions.length > 0) {
            formatted.push('\n**Open Questions:**');
            grouped.questions.forEach(seed => {
                const tags = seed.tags?.length > 0 ? ` [${seed.tags.map(t => '#' + t).join(' ')}]` : '';
                const notes = seed.notes ? ` — ${seed.notes}` : '';
                formatted.push(`- ❓ ${seed.text}${tags}${notes}`);
            });
        }

        if (grouped.thoughts.length > 0) {
            formatted.push('\n**Thoughts & Notes:**');
            grouped.thoughts.forEach(seed => {
                const tags = seed.tags?.length > 0 ? ` [${seed.tags.map(t => '#' + t).join(' ')}]` : '';
                const notes = seed.notes ? ` — ${seed.notes}` : '';
                formatted.push(`- 💭 ${seed.text}${tags}${notes}`);
            });
        }

        if (grouped.blocked.length > 0) {
            formatted.push('\n**Blocked Items:**');
            grouped.blocked.forEach(seed => {
                const tags = seed.tags?.length > 0 ? ` [${seed.tags.map(t => '#' + t).join(' ')}]` : '';
                const notes = seed.notes ? ` — ${seed.notes}` : '';
                formatted.push(`- 🚫 ${seed.text}${tags}${notes}`);
            });
        }

        return formatted.join('\n');
    }

    // Auto-maintenance: clean up old completed seeds
    autoMaintenance() {
        const seeds = this.getStoredSeeds();
        const now = Date.now();
        const sevenDaysAgo = now - (7 * 24 * 60 * 60 * 1000);

        // Filter out completed seeds older than 7 days
        const maintained = seeds.filter(seed => {
            if (seed.status !== 'completed') return true;
            if (!seed.completed_at) return true;

            const completedTime = new Date(seed.completed_at).getTime();
            return completedTime > sevenDaysAgo;
        });

        if (maintained.length < seeds.length) {
            const removed = seeds.length - maintained.length;
            this.saveSeeds(maintained);
            this.clearCache();
        }
    }
}

// Export for global access
window.ConversationSeedsManager = ConversationSeedsManager;

