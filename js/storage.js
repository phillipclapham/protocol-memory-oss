// Protocol Memory - Data Storage Module

// Protocol Memory data structure
let protocolMemory = {
    base: {
        identity: {
            identity: "",
            currentRole: "",
            displayName: "",
            philosophy: "",
            tagline: "",
            communicationPreferences: "",
            currentFocus: "",
            activeInterests: "",
            about_public: "",
            about_private: ""
        },
        thinking_style: {
            analyticalMethod: "read_the_room",
            voice: "professional_clarity",
            informationDensity: "medium",
            responseDepth: "standard",
            challengeLevel: "balanced",
            useProfanity: false,
            cognitiveMode: "custom"
        },
        settings: {
            contextWindowMonitoring: true
        },
        workspace: {
            activeProjects: "",
            conversation_seeds: [],
            decisions: ""
        },
        commands: {
            available: [
                { name: "[!quick]", description: "Just the answer, no analysis" },
                { name: "[!first]", description: "First principles, ONE thing that matters" },
                { name: "[!creative]", description: "Lateral thinking, break assumptions" },
                { name: "[!deeper]", description: "Comprehensive recursive analysis" },
                { name: "[!breakthrough]", description: "Synthesize multiple approaches" }
            ]
        },
        current_state: {
            energy: "m",                  // SESSION 22D.9: Single energy level
            energy_updated_at: null,      // SESSION 22D.10: Timestamp for freshness tracking
            location: "",
            availability: "",
            focus: "",
            energy_history: []            // SESSION 22D.9: Simplified history
        },
        relationship: {
            ai_perspective: "",
            collaboration_notes: ""
        }
    },
    customInstructions: "",
    metadata: {
        version: "0.4",
        lastUpdated: null,
        exportCount: 0
    }
};

// Migration function for backwards compatibility
function migrateOldStructure(data) {
    // Clone data to avoid modifying original
    const migrated = JSON.parse(JSON.stringify(data));

    if (!migrated.base) return migrated;

    // Migrate profile -> identity
    if (migrated.base.profile && !migrated.base.identity) {
        migrated.base.identity = migrated.base.profile;
        delete migrated.base.profile;
    }

    // Migrate preferences -> thinking_style
    if (migrated.base.preferences && !migrated.base.thinking_style) {
        migrated.base.thinking_style = migrated.base.preferences;
        delete migrated.base.preferences;
    }

    // Migrate active -> current_work and merge inbox
    if (migrated.base.active && !migrated.base.current_work) {
        migrated.base.current_work = {
            active_projects: migrated.base.active.projects || "",
            recent_decisions: migrated.base.active.recentHistory || "",
            next_actions: ""
        };
        delete migrated.base.active;
    }

    // Merge inbox into current_work.next_actions
    if (migrated.base.inbox) {
        if (!migrated.base.current_work) {
            migrated.base.current_work = { active_projects: "", recent_decisions: "", next_actions: "" };
        }
        const inboxData = [
            migrated.base.inbox.today ? `Today: ${migrated.base.inbox.today}` : "",
            migrated.base.inbox.thisWeek ? `This Week: ${migrated.base.inbox.thisWeek}` : "",
            migrated.base.inbox.backlog ? `Backlog: ${migrated.base.inbox.backlog}` : ""
        ].filter(item => item).join("\n\n");

        migrated.base.current_work.next_actions = inboxData;
        delete migrated.base.inbox;
    }

    // Migrate current_work -> workspace
    if (migrated.base.current_work && !migrated.base.workspace) {
        migrated.base.workspace = {
            activeProjects: migrated.base.current_work.active_projects || "",
            conversation_seeds: [],
            decisions: migrated.base.current_work.recent_decisions || ""
        };
        // Also migrate next_actions to decisions if decisions is empty
        if (!migrated.base.workspace.decisions && migrated.base.current_work.next_actions) {
            migrated.base.workspace.decisions = migrated.base.current_work.next_actions;
        }
        delete migrated.base.current_work;
    }

    // Migrate tasks -> conversation_seeds (Session 18 migration)
    if (migrated.base.workspace && migrated.base.workspace.tasks && !migrated.base.workspace.conversation_seeds) {
        migrated.base.workspace.conversation_seeds = [];

        // Convert each task to a conversation seed
        if (Array.isArray(migrated.base.workspace.tasks)) {
            migrated.base.workspace.tasks.forEach(task => {
                const seed = {
                    id: `seed_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                    text: task.text || task.title || task,
                    type: 'action',
                    status: task.completed ? 'completed' : 'active',
                    priority: 'medium',
                    energy: null,
                    created_at: task.created_at || new Date().toISOString(),
                    completed_at: task.completed_at || (task.completed ? new Date().toISOString() : null),
                    tags: []
                };
                migrated.base.workspace.conversation_seeds.push(seed);
            });
        }

        delete migrated.base.workspace.tasks;
    }

    // Migrate session_notes -> conversation_seeds as thoughts
    if (migrated.base.session_notes && migrated.base.session_notes.notes) {
        if (!migrated.base.workspace) {
            migrated.base.workspace = {
                activeProjects: "",
                conversation_seeds: [],
                decisions: ""
            };
        }
        if (!migrated.base.workspace.conversation_seeds) {
            migrated.base.workspace.conversation_seeds = [];
        }

        // Convert each note to a thought-type seed
        if (Array.isArray(migrated.base.session_notes.notes)) {
            migrated.base.session_notes.notes.forEach(note => {
                const seed = {
                    id: `seed_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                    text: note.text || note,
                    type: 'thought',
                    status: 'active',
                    priority: null,
                    energy: null,
                    created_at: note.timestamp || note.created_at || new Date().toISOString(),
                    completed_at: null,
                    tags: []
                };
                migrated.base.workspace.conversation_seeds.push(seed);
            });
        }

        // Remove session_notes entirely
        delete migrated.base.session_notes;
    }

    // Migrate energy_state -> current_state
    if (migrated.base.energy_state && !migrated.base.current_state) {
        migrated.base.current_state = migrated.base.energy_state;
        // Rename field for clarity
        if (migrated.base.current_state.available !== undefined) {
            migrated.base.current_state.availability = migrated.base.current_state.available;
            delete migrated.base.current_state.available;
        }
        delete migrated.base.energy_state;
    }

    // Migrate operations -> settings (reduced scope)
    if (migrated.base.operations && !migrated.base.settings) {
        migrated.base.settings = {
            contextWindowMonitoring: migrated.base.operations.contextWindowMonitoring || true
        };
        // Note: commands array is dropped - now static reference
        // Note: metaCommunication removed as of v0.4
        delete migrated.base.operations;
    }

    // Add missing fields for complete structure
    if (migrated.base.identity && !migrated.base.identity.activeInterests) {
        migrated.base.identity.activeInterests = "";
    }

    if (!migrated.base.commands) {
        migrated.base.commands = {
            available: [
                { name: "[!quick]", description: "Just the answer, no analysis" },
                { name: "[!first]", description: "First principles, ONE thing that matters" },
                { name: "[!creative]", description: "Lateral thinking, break assumptions" },
                { name: "[!deeper]", description: "Comprehensive recursive analysis" },
                { name: "[!breakthrough]", description: "Synthesize multiple approaches" }
            ]
        };
    }

    // Migrate communicationBus -> conversation_seeds as thoughts
    if (migrated.base.communicationBus) {
        if (!migrated.base.workspace) {
            migrated.base.workspace = {
                activeProjects: "",
                conversation_seeds: [],
                decisions: ""
            };
        }
        if (!migrated.base.workspace.conversation_seeds) {
            migrated.base.workspace.conversation_seeds = [];
        }

        const entries = migrated.base.communicationBus.entries || "";
        if (entries.trim()) {
            // Split by lines and create thought-type seeds
            const lines = entries.split('\n').filter(line => line.trim());
            lines.forEach((line, index) => {
                const seedId = `seed_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 9)}`;
                migrated.base.workspace.conversation_seeds.push({
                    id: seedId,
                    text: line.trim(),
                    type: 'thought',
                    status: 'active',
                    priority: null,
                    energy: null,
                    created_at: new Date().toISOString(),
                    completed_at: null,
                    tags: []
                });
            });
        }
        delete migrated.base.communicationBus;
    }

    // Migrate networkStatus -> energy_state
    if (migrated.base.networkStatus && !migrated.base.energy_state) {
        const oldEnergy = migrated.base.networkStatus.energy || "mmm";
        migrated.base.energy_state = {
            physical: oldEnergy[0] || "m",
            mental: oldEnergy[1] || "m",
            social: oldEnergy[2] || "m",
            location: migrated.base.networkStatus.location || "",
            available: migrated.base.networkStatus.available || "",
            focus: migrated.base.networkStatus.focus || ""
        };
        delete migrated.base.networkStatus;
    }

    // Add relationship section if missing
    if (!migrated.base.relationship) {
        migrated.base.relationship = {
            ai_perspective: "",
            collaboration_notes: ""
        };
    }

    // Add customInstructions if missing
    if (!migrated.customInstructions) {
        migrated.customInstructions = "";
    }

    // Session 9 Migration: Update preference structure (v0.3 -> v0.4)
    if (migrated.base && migrated.base.thinking_style) {
        const ts = migrated.base.thinking_style;

        // Migrate deprecated beCritical and challengeIdeas to challengeLevel
        if (ts.beCritical !== undefined || ts.challengeIdeas !== undefined) {
            if (!ts.challengeLevel) {
                // Determine challenge level based on deprecated fields
                if (ts.beCritical && ts.challengeIdeas) {
                    ts.challengeLevel = "adversarial";
                } else if (ts.beCritical || ts.challengeIdeas) {
                    ts.challengeLevel = "balanced";
                } else {
                    ts.challengeLevel = "supportive";
                }
            }
            // Remove deprecated fields
            delete ts.beCritical;
            delete ts.challengeIdeas;
        }

        // Add responseDepth if missing
        if (!ts.responseDepth) {
            ts.responseDepth = "standard";
        }

        // Add challengeLevel if missing
        if (!ts.challengeLevel) {
            ts.challengeLevel = "balanced";
        }

        // Migrate old voice values to new naming convention
        const voiceMapping = {
            "professional": "professional_clarity",
            "casual": "casual_friendly",
            "irreverent": "irreverent_straight_talk",
            "academic": "academic_precision",
            "creative": "creative_flair"
        };
        if (ts.voice && voiceMapping[ts.voice]) {
            ts.voice = voiceMapping[ts.voice];
        }

        // Ensure analyticalMethod uses proper values
        if (ts.analyticalMethod === "read_the_room_creative" && !ts.analyticalMethod.includes("read_the_room")) {
            // Keep the existing value as it's already correct
        } else if (ts.analyticalMethod && !["read_the_room", "read_the_room_creative", "read_the_room_analytical", "quick", "deeper", "maximum_chaos"].includes(ts.analyticalMethod)) {
            // Default unknown values to read_the_room
            ts.analyticalMethod = "read_the_room";
        }
    }

    // Remove deprecated metaCommunication from settings
    if (migrated.base && migrated.base.settings && migrated.base.settings.metaCommunication !== undefined) {
        delete migrated.base.settings.metaCommunication;
    }

    // SESSION 22D.9: Migrate energy data from 3-dimension to single-dimension
    if (migrated.base && migrated.base.current_state) {
        const currentState = migrated.base.current_state;

        // Check if old 3-dimension format exists
        if (currentState.physical && !currentState.energy) {
            console.log('🔄 Migrating energy data from 3-dimension to single-dimension format');

            // Calculate average level (take most common level, or 'm' if tie)
            const levels = [
                currentState.physical || 'm',
                currentState.mental || 'm',
                currentState.social || 'm'
            ];

            const levelCounts = { l: 0, m: 0, h: 0 };
            levels.forEach(level => levelCounts[level]++);

            const avgLevel = Object.keys(levelCounts).reduce((a, b) =>
                levelCounts[a] >= levelCounts[b] ? a : b
            );

            // Set new format
            currentState.energy = avgLevel;
            currentState.energy_updated_at = new Date().toISOString(); // SESSION 22D.10: Set current time

            // Simplify history if it exists
            if (currentState.energy_history && currentState.energy_history.length > 0) {
                currentState.energy_history = currentState.energy_history
                    .slice(-10) // Keep last 10
                    .map(entry => ({
                        timestamp: entry.timestamp,
                        level: entry.physical || avgLevel // Use physical as representative
                    }));
            } else {
                currentState.energy_history = [];
            }

            // Clean up old fields
            delete currentState.physical;
            delete currentState.mental;
            delete currentState.social;
            delete currentState.energy_trends; // plural, old format
            delete currentState.energy_trend;  // SESSION 22D.10: Remove singular trend too

            console.log('✅ Energy data migrated:', currentState.energy);
        }

        // SESSION 22D.10: Ensure all profiles have energy_updated_at
        if (currentState.energy && !currentState.energy_updated_at) {
            currentState.energy_updated_at = new Date().toISOString();
        }
    }

    // Update version
    if (migrated.metadata) {
        migrated.metadata.version = "0.4";
    }

    return migrated;
}

// Storage Manager
const ProtocolMemory = {
    data: protocolMemory,
    
    // Provide a deep-cloned default structure for consumers that need a baseline
    getDefaultData() {
        return JSON.parse(JSON.stringify(protocolMemory));
    },
    
    // Load data from localStorage
    load(storageKey = 'protocolMemory', replace = false) {
        try {
            const stored = localStorage.getItem(storageKey);
            if (stored) {
                const parsed = JSON.parse(stored);
                // Migrate old structure if needed
                const migrated = migrateOldStructure(parsed);

                // When replace=true, directly assign instead of merging
                if (replace) {
                    this.data = migrated;
                } else {
                    // Deep merge to preserve structure
                    this.data = this.deepMerge(this.data, migrated);
                }

                console.log(`📚 Loaded from ${storageKey}${replace ? ' (replaced)' : ''}`);
                return true;
            }
            // No stored data - ensure we have valid default structure
            if (!this.data || !this.data.base) {
                console.log('🌱 Initializing with default memory structure');
                this.data = this.getDefaultData();
            }
            return false;
        } catch (e) {
            console.error(`💔 Memory slipped from ${storageKey}:`, e);
            // On error, ensure we have valid default structure
            if (!this.data || !this.data.base) {
                this.data = this.getDefaultData();
            }
            return false;
        }
    },
    
    // Save data to localStorage
    save(storageKey = 'protocolMemory') {
        try {
            this.data.metadata.lastUpdated = new Date().toISOString();
            localStorage.setItem(storageKey, JSON.stringify(this.data));

            // Save count milestone tracking (global across all profiles)
            const saveCount = parseInt(localStorage.getItem('pm_save_count') || '0') + 1;
            localStorage.setItem('pm_save_count', saveCount);
            console.log(
                saveCount === 1 ? '🎉 First memory! Welcome to Protocol Memory' :
                saveCount === 100 ? '🏆 100th save! You\'re building something special' :
                saveCount === 1000 ? '🌟 1000 memories! You absolute legend' :
                `💾 Memory #${saveCount} crystallized to ${storageKey}`
            );

            return true;
        } catch (e) {
            console.error(`💾 Failed to crystallize memory to ${storageKey}:`, e);
            return false;
        }
    },
    
    // Update data from form inputs
    updateFromForms() {
        // CRITICAL FIX: Preserve dynamic arrays before form processing
        // These arrays are managed by app.js directly and aren't form fields
        const preservedArrays = {
            conversationSeeds: this.data.base.workspace?.conversation_seeds || []
        };

        // Text inputs and textareas
        document.querySelectorAll('input[type="text"], textarea').forEach(input => {
            const section = input.dataset.section;
            const field = input.dataset.field;
            if (section && field) {
                if (field === 'commands') {
                    // Special handling for commands array
                    this.data.base[section][field] = input.value
                        .split(',')
                        .map(cmd => cmd.trim())
                        .filter(cmd => cmd);
                } else {
                    this.data.base[section][field] = input.value;
                }
            }
        });

        // Select dropdowns
        document.querySelectorAll('select').forEach(select => {
            const section = select.dataset.section;
            const field = select.dataset.field;
            if (section && field) {
                // Store ALL select values including cognitiveMode
                this.data.base[section][field] = select.value;
            }
        });

        // Checkboxes
        document.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
            const section = checkbox.dataset.section;
            const field = checkbox.dataset.field;
            if (section && field) {
                this.data.base[section][field] = checkbox.checked;
            }
        });

        // SESSION 22D.9: Energy button - single dimension only
        const energyBtn = document.querySelector('.energy-btn.active');
        if (energyBtn && this.data.base.current_state) {
            const level = energyBtn.dataset.level;
            if (level) {
                this.data.base.current_state.energy = level;
            }
        }

        // Custom instructions field
        const customInstructionsField = document.getElementById('custom-instructions');
        if (customInstructionsField) {
            this.data.customInstructions = customInstructionsField.value;
        }

        // CRITICAL FIX: Restore preserved dynamic arrays after form processing
        // Ensure workspace object exists
        if (!this.data.base.workspace) {
            this.data.base.workspace = { activeProjects: '', conversation_seeds: [], decisions: '' };
        }

        // Restore the preserved arrays
        this.data.base.workspace.conversation_seeds = preservedArrays.conversationSeeds;
    },
    
    // Populate form fields from data
    populateForms() {
        // Safety check: ensure data structure exists
        if (!this.data || !this.data.base) {
            console.warn('⚠️ Cannot populate forms - data structure not initialized');
            // Initialize with default data if missing
            this.data = this.getDefaultData();
        }

        // Text inputs and textareas
        document.querySelectorAll('input[type="text"], textarea').forEach(input => {
            const section = input.dataset.section;
            const field = input.dataset.field;
            if (section && field) {
                const value = this.data.base[section]?.[field];
                if (Array.isArray(value)) {
                    input.value = value.join(', ');
                } else {
                    input.value = value || '';
                }
            }
        });

        // Select dropdowns
        document.querySelectorAll('select').forEach(select => {
            const section = select.dataset.section;
            const field = select.dataset.field;
            if (section && field) {
                const value = this.data.base[section]?.[field];
                if (value) {
                    select.value = value;
                }
            }
        });

        // Checkboxes
        document.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
            const section = checkbox.dataset.section;
            const field = checkbox.dataset.field;
            if (section && field) {
                checkbox.checked = this.data.base[section]?.[field] || false;
            }
        });

        // SESSION 22D.9: Energy button - single dimension only
        if (this.data.base.current_state) {
            document.querySelectorAll('.energy-btn').forEach(btn => {
                btn.classList.remove('active');
                const level = btn.dataset.level;
                if (level && this.data.base.current_state.energy === level) {
                    btn.classList.add('active');
                }
            });
        }

        // Custom instructions field
        const customInstructionsField = document.getElementById('custom-instructions');
        if (customInstructionsField) {
            customInstructionsField.value = this.data.customInstructions || '';
        }

        // SAFEGUARD: Trigger dynamic content rendering after form population
        // This ensures tasks and notes are displayed when data is loaded
        if (window.ProtocolMemoryApp) {
            // Use setTimeout to ensure DOM is ready
            setTimeout(() => {
                if (window.ProtocolMemoryApp.renderTasks) {
                    window.ProtocolMemoryApp.renderTasks();
                }
                if (window.ProtocolMemoryApp.renderNotes) {
                    window.ProtocolMemoryApp.renderNotes();
                }
            }, 10);
        }
    },
    
    // Export context to JSON file
    export() {
        this.updateFromForms();
        this.data.metadata.exportCount++;
        this.save();
        
        const dataStr = JSON.stringify(this.data, null, 2);
        const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
        
        const exportFileDefaultName = `protocol-memory-${new Date().toISOString().split('T')[0]}.json`;
        
        const linkElement = document.createElement('a');
        linkElement.setAttribute('href', dataUri);
        linkElement.setAttribute('download', exportFileDefaultName);
        linkElement.click();
        
        return this.data.metadata.exportCount;
    },
    
    // Import context from JSON
    import(jsonData, replace = false) {
        try {
            const imported = typeof jsonData === 'string' ? JSON.parse(jsonData) : jsonData;
            // Migrate old structure if needed
            const migrated = migrateOldStructure(imported);

            if (replace) {
                this.data = migrated;
            } else {
                this.data = this.deepMerge(this.data, migrated);
            }

            this.populateForms();
            this.save();
            return true;
        } catch (err) {
            console.error('📦 Import spell misfired:', err);
            return false;
        }
    },
    
    // Deep merge helper
    deepMerge(target, source) {
        const output = Object.assign({}, target);
        if (this.isObject(target) && this.isObject(source)) {
            Object.keys(source).forEach(key => {
                if (this.isObject(source[key])) {
                    if (!(key in target))
                        Object.assign(output, { [key]: source[key] });
                    else
                        output[key] = this.deepMerge(target[key], source[key]);
                } else {
                    Object.assign(output, { [key]: source[key] });
                }
            });
        }
        return output;
    },
    
    // Helper to check if item is object
    isObject(item) {
        return item && typeof item === 'object' && !Array.isArray(item);
    }
};

// Make it available globally for now (will be managed by app.js later)
window.ProtocolMemory = ProtocolMemory;
