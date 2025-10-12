// Protocol Memory - Main Application Controller

class App {
    constructor() {
        // Initialize modules
        this.storage = new window.ProtocolStorageManager();
        this.profileManager = new window.ProfileManager();
        this.publicProfilesManager = new window.PublicProfilesManager();

        // Expose profileManager globally (needed by render methods in Session 22b)
        window.profileManager = this.profileManager;

        // Connect managers
        this.profileManager.setStorageManager(this.storage);
        this.publicProfilesManager.setProfileManager(this.profileManager);

        // Initialize public content selector (Session 22b)
        // Will be initialized after Supabase is ready
        this.publicContentSelector = null;

        // Ensure storage data is available before initializing prompt engine
        if (!this.storage.data || Object.keys(this.storage.data).length === 0) {
            console.warn('🌱 Fresh slate detected - initializing Protocol Memory...');
            // Let storage manager handle the data initialization
        }

        this.promptEngine = new window.PromptEngine(this.storage.data);
        this.parser = new window.ResponseParser();
        this.authManager = null;
        this.profileModal = null; // Will be initialized after DOM is ready
        this.profileSwitchingInitialized = false; // Track if profile event listeners are attached

        // Mode management
        this.modes = {
            configure: {
                name: 'Configure',
                tabs: ['identity', 'thinking-style', 'settings'],
                defaultTab: 'identity'
            },
            operate: {
                name: 'Operate',
                tabs: ['seeds', 'commands', 'contexts'],
                defaultTab: 'seeds'
            },
            relate: {
                name: 'Relate',
                tabs: ['current-state', 'relationship'],
                defaultTab: 'current-state'
            }
        };
        this.currentMode = 'configure';
        
        // Bind methods to preserve context
        this.generatePrompt = this.generatePrompt.bind(this);
        this.generateContinuation = this.generateContinuation.bind(this);
        this.copyPrompt = this.copyPrompt.bind(this);
        this.exportContext = this.exportContext.bind(this);
        this.importContext = this.importContext.bind(this);
        this.parseResponse = this.parseResponse.bind(this);
        this.switchMode = this.switchMode.bind(this);

        // Energy history tracking debounce timer
        this.energyHistoryTimer = null;

        this.init();
    }
    
    // Initialize the application
    async init() {
        // Time-based greeting
        const hour = new Date().getHours();
        const greeting = hour < 5 ? '🦉 Night owl awakening...' :
                        hour < 12 ? '☕ Morning consciousness emerging...' :
                        hour < 17 ? '☀️ Afternoon clarity manifesting...' :
                        '🌙 Evening reflection beginning...';
        // App initializing with time-based greeting

        // Initialize demo profile first (before loading data)
        // This ensures we have a profile context for storage
        await this.profileManager.initializeForUser();

        // Load data first (forms will be populated after profile is determined in initAuth)
        const loaded = await this.storage.load();
        if (loaded) {
            this.updateStatus('Loaded from localStorage');
        }

        // Update prompt engine with current data
        this.promptEngine.data = this.storage.data;

        // Migrate old about_public/about_private fields to additionalContext
        await this.migratePublicPrivateFields();

        // Set up event listeners
        this.bindEvents();
        
        // Set up auto-save
        this.setupAutoSave();

        // Initialize mobile navigation active state
        this.initializeMobileNav();

        // Initialize conversation seeds manager
        this.seedsManager = new ConversationSeedsManager();
        this.seedsManager.storageManager = this.storage;

        // Initialize conversation seeds UI
        this.seedsUI = new ConversationSeedsUI();
        this.seedsUI.seedsManager = this.seedsManager;
        window.seedsUI = this.seedsUI; // Expose globally for PublicContentSelector

        // Initialize public profile UI
        this.publicProfileUI = new window.PublicProfileUI(this);

        // Initialize conversation seeds
        this.initConversationSeeds();

        // Initialize responsive energy button text handling
        this.setupEnergyButtonResponsive();

        // Note: Energy trends and history are initialized AFTER data loads in initAuth()

        // Initialize profile creation modal
        this.initProfileModal();

        // Initialize authentication
        await this.initAuth();

        // Initialize persona system for cognitive mode selector
        if (window.PersonaPresets && window.PersonaPresets.initializePersonaSystem) {
            window.PersonaPresets.initializePersonaSystem();
        }

        // Initialize profile template system
        if (window.ProfileTemplates && window.ProfileTemplates.initializeTemplateSystem) {
            window.ProfileTemplates.initializeTemplateSystem();
        }
        this.bindAuthEvents();  // Always bind auth events regardless of auth module status

        // Initialize profile switching
        this.initProfileSwitching();

        this.updateStatus('Ready');
    }
    
    // Bind all event listeners
    bindEvents() {
        // Button events
        const generateBtn = document.getElementById('generate-prompt');
        if (generateBtn) {
            generateBtn.addEventListener('click', this.generatePrompt);
        }
        
        // Add continuation button if it exists (for future implementation)
        const generateContinuationBtn = document.getElementById('generate-continuation');
        if (generateContinuationBtn) {
            generateContinuationBtn.addEventListener('click', this.generateContinuation);
        }
        
        const copyBtn = document.getElementById('copy-prompt');
        if (copyBtn) {
            copyBtn.addEventListener('click', this.copyPrompt);
        }
        
        // Backup & Restore buttons
        const backupBtn = document.getElementById('backup-everything');
        if (backupBtn) {
            backupBtn.addEventListener('click', () => this.backupEverything());
        }

        const restoreBtn = document.getElementById('restore-trigger');
        if (restoreBtn) {
            restoreBtn.addEventListener('click', () => {
                document.getElementById('restore-file').click();
            });
        }

        // Settings dropdown toggle
        const settingsBtn = document.getElementById('settings-button');
        const settingsMenu = document.getElementById('settings-menu');
        if (settingsBtn && settingsMenu) {
            settingsBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                settingsMenu.style.display = settingsMenu.style.display === 'none' ? 'block' : 'none';
            });

            // Close dropdown when clicking outside
            document.addEventListener('click', (e) => {
                if (!e.target.closest('#settings-dropdown')) {
                    settingsMenu.style.display = 'none';
                }
            });

            // Close dropdown when clicking menu items
            settingsMenu.querySelectorAll('.settings-menu-item').forEach(item => {
                item.addEventListener('click', () => {
                    settingsMenu.style.display = 'none';
                });
            });
        }

        // About button
        const aboutBtn = document.getElementById('settings-about');
        if (aboutBtn) {
            aboutBtn.addEventListener('click', () => {
                this.showToast(`[!Protocol_Memory] v1.0 - Your cognitive OS for AI conversations.

The missing layer between humans and AI. Maintain context, state, and relationship across all interactions. Multiple workspaces for work, creative, personal. Commands that inject capabilities. Memory that persists.

Built by Adaptive Human | adapthuman.com`);
            });
        }

        // Help button handlers
        const helpBtnDemo = document.getElementById('help-button-demo');
        if (helpBtnDemo) {
            helpBtnDemo.addEventListener('click', () => {
                if (window.helpModal) {
                    window.helpModal.show();
                }
            });
        }

        const helpBtnUser = document.getElementById('help-button-user');
        if (helpBtnUser) {
            helpBtnUser.addEventListener('click', () => {
                if (window.helpModal) {
                    window.helpModal.show();
                }
            });
        }

        const parseBtn = document.getElementById('parse-response');
        if (parseBtn) {
            parseBtn.addEventListener('click', this.parseResponse);
        }
        
        // Mode switching event listeners
        document.querySelectorAll('input[name="modes"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                if (e.target.checked) {
                    const mode = e.target.id.replace('mode-', '');
                    this.switchMode(mode);
                }
            });
        });

        // Tab switching event listeners
        document.querySelectorAll('input[name="tabs"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                if (e.target.checked) {
                    const tabId = e.target.id;
                    this.updateStatus(`Switched to ${tabId.replace('tab-', '').replace('-', ' ')} tab`);
                }
            });
        });
        
        // Mobile bottom navigation event listeners
        document.querySelectorAll('.nav-button').forEach(button => {
            button.addEventListener('click', (e) => {
                const mode = e.target.getAttribute('data-mode');
                if (mode) {
                    this.switchMode(mode);
                }
            });
        });
        
        // Dead-simple swipe gesture detection
        this.setupSwipeGestures();
    }

    // Migrate old about_public/about_private fields to new additionalContext field
    async migratePublicPrivateFields() {
        const data = this.storage.data;

        if (!data.identity) return;

        // Check if old fields exist
        if (data.identity.about_public || data.identity.about_private) {
            console.log('📦 Migrating about_public/about_private to additionalContext...');

            // Merge old fields
            const parts = [];

            if (data.identity.about_public) {
                parts.push(data.identity.about_public);
            }

            if (data.identity.about_private) {
                parts.push(data.identity.about_private);
            }

            // Set new field
            data.identity.additionalContext = parts.join('\n\n');

            // Remove old fields
            delete data.identity.about_public;
            delete data.identity.about_private;

            // Save migrated data
            await this.storage.save();

            console.log('✅ Migration complete');
        }
    }

    // Set up auto-save functionality
    setupAutoSave() {
        // Handle regular inputs, textareas, and selects
        document.querySelectorAll('input, textarea, select').forEach(input => {
            // Skip public profile settings fields (these require manual save)
            const isPublicProfileSetting = input.closest('#public-profile-settings');
            if (isPublicProfileSetting) {
                return; // Skip auto-save for public profile settings
            }

            // Immediate save on change (for checkboxes, selects, etc.)
            input.addEventListener('change', async () => {
                this.storage.updateFromForms();
                const saved = await this.storage.save();
                if (saved) {
                    this.updateStatus('Saved');
                    // Auto-update public profile if enabled
                    await this.autoUpdatePublicProfile();
                }
            });

            // Debounced save on input for text fields
            if (input.type === 'text' || input.tagName === 'TEXTAREA') {
                let timeout;
                input.addEventListener('input', () => {
                    clearTimeout(timeout);
                    timeout = setTimeout(async () => {
                        this.storage.updateFromForms();
                        const saved = await this.storage.save();
                        if (saved) {
                            this.updateStatus('Saved');
                            // Auto-update public profile if enabled
                            await this.autoUpdatePublicProfile();
                        }
                    }, 500);
                });
            }
        });

        // Handle energy buttons with debounced history tracking
        document.querySelectorAll('.energy-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const dim = btn.dataset.dim;
                const level = btn.dataset.level;

                // Remove active class from siblings in same dimension
                document.querySelectorAll(`.energy-btn[data-dim="${dim}"]`).forEach(sibling => {
                    sibling.classList.remove('active');
                });

                // Add active class to clicked button
                btn.classList.add('active');

                // Save immediately (always save to update UI state)
                this.storage.updateFromForms();
                this.storage.save().then(async (saved) => {
                    if (saved) {
                        this.updateStatus('Saved');
                        // Auto-update public profile if enabled
                        await this.autoUpdatePublicProfile();
                    }
                });

                // Debounce energy history tracking - wait 800ms after last click
                // This prevents multiple history entries when user clicks through buttons
                clearTimeout(this.energyHistoryTimer);
                this.energyHistoryTimer = setTimeout(() => {
                    // Track energy history after user is done clicking
                    this.trackEnergyHistory();

                    // Update trends based on history
                    this.updateEnergyTrends();
                }, 800);
            });
        });

        // Handle energy trend clicks (cycle through up → stable → down)
        document.querySelectorAll('.energy-trend').forEach(indicator => {
            indicator.addEventListener('click', () => {
                const dim = indicator.dataset.dim;
                const currentTrend = indicator.getAttribute('data-trend') || 'stable';

                // Cycle: up → stable → down → up
                const trendCycle = { 'up': 'stable', 'stable': 'down', 'down': 'up' };
                const newTrend = trendCycle[currentTrend] || 'stable';

                // Update UI
                indicator.setAttribute('data-trend', newTrend);

                // Update data
                if (!this.storage.data.base.current_state.energy_trends) {
                    this.storage.data.base.current_state.energy_trends = {};
                }
                this.storage.data.base.current_state.energy_trends[dim] = newTrend;

                // Save
                this.storage.save().then(saved => {
                    if (saved) {
                        this.updateStatus('Trend updated');
                    }
                });
            });
        });
    }

    // Track energy history for pattern analysis
    trackEnergyHistory() {
        const currentState = this.storage.data.base.current_state;

        // Initialize history array if needed
        if (!currentState.energy_history) {
            currentState.energy_history = [];
        }

        // Create history entry
        const historyEntry = {
            timestamp: new Date().toISOString(),
            physical: currentState.physical,
            mental: currentState.mental,
            social: currentState.social,
            trends: { ...currentState.energy_trends }
        };

        // Add to history
        currentState.energy_history.push(historyEntry);

        // Keep only last 60 entries (rolling buffer)
        if (currentState.energy_history.length > 60) {
            currentState.energy_history.shift(); // Remove oldest
        }

        // Update history summary display
        this.updateEnergyHistorySummary();
    }

    // Update energy trends based on historical pattern
    updateEnergyTrends() {
        const history = this.storage.data.base.current_state?.energy_history || [];
        if (history.length < 2) return; // Need at least 2 entries to determine trend

        const currentState = this.storage.data.base.current_state;
        const previous = history[history.length - 2];
        const current = history[history.length - 1];

        // Calculate trends for each dimension
        ['physical', 'mental', 'social'].forEach(dim => {
            const prevLevel = previous[dim];
            const currLevel = current[dim];

            let trend = 'stable';
            if (prevLevel === 'l' && currLevel === 'm') trend = 'up';
            else if (prevLevel === 'l' && currLevel === 'h') trend = 'up';
            else if (prevLevel === 'm' && currLevel === 'h') trend = 'up';
            else if (prevLevel === 'h' && currLevel === 'm') trend = 'down';
            else if (prevLevel === 'h' && currLevel === 'l') trend = 'down';
            else if (prevLevel === 'm' && currLevel === 'l') trend = 'down';

            // Update trend in storage
            if (!currentState.energy_trends) {
                currentState.energy_trends = {};
            }
            currentState.energy_trends[dim] = trend;

            // Update UI trend indicator
            const indicator = document.querySelector(`[data-dim="${dim}"] .trend-indicator`);
            if (indicator) {
                indicator.setAttribute('data-trend', trend);
            }
        });
    }

    // Update energy history summary display
    updateEnergyHistorySummary() {
        const history = this.storage.data.base.current_state?.energy_history || [];

        // Get last 7 days
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

        const recentHistory = history.filter(entry =>
            new Date(entry.timestamp) > sevenDaysAgo
        );

        // Progressive disclosure: Hide if < 3 entries
        if (recentHistory.length < 3) {
            const summaryContainer = document.querySelector('.energy-history-summary');
            if (summaryContainer) {
                summaryContainer.style.display = 'none';
            }
            return;
        }

        // Show summary container
        const summaryContainer = document.querySelector('.energy-history-summary');
        if (summaryContainer) {
            summaryContainer.style.display = 'block';
        }

        // Calculate summary for each dimension
        ['physical', 'mental', 'social'].forEach(dim => {
            const counts = { h: 0, m: 0, l: 0 };
            recentHistory.forEach(entry => {
                counts[entry[dim]]++;
            });

            const total = recentHistory.length;
            let summary;

            // Progressive disclosure based on data quantity
            if (total <= 10) {
                // 3-10 entries: Simple count format
                const parts = [];
                if (counts.h > 0) parts.push(`High (${counts.h}x)`);
                if (counts.m > 0) parts.push(`Med (${counts.m}x)`);
                if (counts.l > 0) parts.push(`Low (${counts.l}x)`);
                summary = parts.join(', ');
            } else {
                // 10+ entries: Pattern insight with confidence
                const highPct = Math.round((counts.h / total) * 100);
                const medPct = Math.round((counts.m / total) * 100);
                const lowPct = Math.round((counts.l / total) * 100);

                // Determine dominant pattern (>60% = strong signal)
                if (highPct >= 60) {
                    summary = `Typically high energy (${highPct}%)`;
                } else if (lowPct >= 60) {
                    summary = `Typically low energy (${lowPct}%)`;
                } else if (medPct >= 60) {
                    summary = `Typically medium energy (${medPct}%)`;
                } else {
                    // Variable pattern - show distribution
                    summary = `Variable (H:${highPct}% M:${medPct}% L:${lowPct}%)`;
                }
            }

            const element = document.getElementById(`${dim}-history-trend`);
            if (element) {
                element.textContent = summary;
            }
        });
    }

    // Initialize mobile navigation active state
    initializeMobileNav() {
        // Set the initial active state for mobile navigation
        const activeButton = document.querySelector(`.nav-button[data-mode="${this.currentMode}"]`);
        if (activeButton) {
            activeButton.classList.add('active');
        }
    }
    
    // Dead-simple swipe gesture detection
    setupSwipeGestures() {
        let touchStartX = null;
        let touchStartY = null;
        
        document.addEventListener('touchstart', (e) => {
            const touch = e.touches[0];
            touchStartX = touch.clientX;
            touchStartY = touch.clientY;
        }, { passive: true });
        
        document.addEventListener('touchend', (e) => {
            if (touchStartX === null || touchStartY === null) return;
            
            const touch = e.changedTouches[0];
            const touchEndX = touch.clientX;
            const touchEndY = touch.clientY;
            
            const deltaX = touchStartX - touchEndX;
            const deltaY = Math.abs(touchStartY - touchEndY);
            
            // Simple threshold: >50px horizontal, <30px vertical = swipe
            if (Math.abs(deltaX) > 50 && deltaY < 30) {
                const modes = ['configure', 'operate', 'relate'];
                const currentIndex = modes.indexOf(this.currentMode);
                
                if (deltaX > 0) {
                    // Left swipe: next mode
                    const nextIndex = (currentIndex + 1) % modes.length;
                    this.switchMode(modes[nextIndex]);
                } else {
                    // Right swipe: previous mode
                    const prevIndex = (currentIndex - 1 + modes.length) % modes.length;
                    this.switchMode(modes[prevIndex]);
                }
            }
            
            // Reset touch tracking
            touchStartX = null;
            touchStartY = null;
        }, { passive: true });
    }


    // Show profile management modal
    showProfileManagement() {
        if (this.profileManagementModal) {
            this.profileManagementModal.open();
        } else {
            // Initialize if not already done
            this.profileManagementModal = new ProfileManagementModal(this);
            this.profileManagementModal.open();
        }
    }

    // Generate initial prompt
    generatePrompt() {
        try {
            const prompt = this.promptEngine.generateInitial();
            const textarea = document.getElementById('generated-prompt');
            const tokenInfo = document.getElementById('token-info');
            
            if (textarea) {
                textarea.value = prompt;
            }
            
            if (tokenInfo && this.promptEngine.lastGeneratedInfo) {
                const info = this.promptEngine.lastGeneratedInfo;
                tokenInfo.innerHTML = `<strong>Initial Prompt</strong> • ${info.tokenCount.toLocaleString()} tokens`;
                tokenInfo.className = 'token-info initial';
            }
            
            this.updateStatus('Prompt generated');
        } catch (error) {
            console.error('🎭 Prompt generation spell misfired:', error);
            this.updateStatus('Error generating prompt: ' + error.message);
        }
    }
    
    // Generate continuation prompt for progressive context loading
    generateContinuation() {
        try {
            const prompt = this.promptEngine.generateContinuation();
            const textarea = document.getElementById('generated-prompt');
            const tokenInfo = document.getElementById('token-info');
            
            if (textarea) {
                textarea.value = prompt;
            }
            
            if (tokenInfo && this.promptEngine.lastGeneratedInfo) {
                const info = this.promptEngine.lastGeneratedInfo;
                if (info.savings > 0) {
                    tokenInfo.innerHTML = `<strong>Continuation</strong> • ${info.tokenCount.toLocaleString()} tokens • <span class="savings">${info.savings}% savings (${info.tokensSaved.toLocaleString()} tokens not resent)</span>`;
                } else {
                    tokenInfo.innerHTML = `<strong>Continuation</strong> • ${info.tokenCount.toLocaleString()} tokens`;
                }
                tokenInfo.className = 'token-info continuation';
            }
            
            // Status emphasizes ADDING to conversation
            if (prompt.includes('No changes detected and no custom instructions')) {
                this.updateStatus('No new information to add - continue with existing context');
            } else {
                this.updateStatus('Continuation ready - adds new information to conversation');
            }
        } catch (error) {
            console.error('🔄 Continuation weaving failed:', error);
            this.updateStatus('Error generating continuation: ' + error.message);
        }
    }
    
    // Copy prompt to clipboard
    async copyPrompt() {
        try {
            const promptText = document.getElementById('generated-prompt')?.value;
            const message = await this.promptEngine.copyToClipboard(promptText);
            this.updateStatus(message);
        } catch (error) {
            console.error('📋 Copy ritual interrupted:', error);
            this.updateStatus('Error: ' + error.message);
        }
    }
    
    // Export context
    exportContext() {
        try {
            const exportCount = this.storage.export();
            this.updateStatus(`Exported (count: ${exportCount})`);
        } catch (error) {
            console.error('📤 Export journey failed:', error);
            this.updateStatus('Export failed: ' + error.message);
        }
    }
    
    // Import context
    importContext(event) {
        const file = event.target.files[0];
        if (!file) return;
        
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const replace = await window.confirmModal.show(
                    'Import Data',
                    'Replace everything with imported data? Your current data will be overwritten. (You did back it up first, right?)',
                    'Replace',
                    'Cancel'
                );
                const success = this.storage.import(e.target.result, replace);
                
                if (success) {
                    // Update prompt engine with new data
                    this.promptEngine.data = this.storage.data;
                    this.updateStatus('Import successful');
                } else {
                    this.updateStatus('Import failed');
                }
            } catch (err) {
                console.error('📥 Import spell misfired:', err);
                this.updateStatus('Import failed - invalid JSON');
            }
        };
        reader.readAsText(file);
        
        // Reset file input
        event.target.value = '';
    }

    // Backup everything - all profiles, contexts, and data
    async backupEverything() {
        try {
            // Get all contexts from storage
            const contextsResult = await this.storage.getAllContexts();
            const contexts = contextsResult.success ? contextsResult.data : [];

            const backup = {
                version: '1.0',
                created: new Date().toISOString(),
                app: 'protocol-memory',
                data: {
                    profiles: this.profileManager.getAllProfiles(),
                    contexts: contexts,
                    localStorage: this.storage.legacyStorage.data,  // Get data from the actual storage object
                    currentProfileId: this.profileManager.currentProfileId,
                    metadata: {
                        profileCount: this.profileManager.getAllProfiles().length,
                        contextCount: contexts.length
                    }
                }
            };

            const blob = new Blob([JSON.stringify(backup, null, 2)], {
                type: 'application/json'
            });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `protocol-memory-backup-${Date.now()}.json`;
            a.click();
            URL.revokeObjectURL(url);

            this.showToast('✅ Backup complete! Your data is safe.');
        } catch (error) {
            console.error('Backup failed:', error);
            this.showToast('❌ Backup failed: ' + error.message);
        }
    }

    // Restore from backup
    async restoreBackup(event) {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const backup = JSON.parse(e.target.result);

                // Verify backup format
                if (backup.app !== 'protocol-memory' || !backup.data) {
                    throw new Error('Invalid backup file');
                }

                const confirmed = await window.confirmModal.show(
                    'Restore Backup?',
                    `Restore from backup? This will replace ALL current data with the backup from ${new Date(backup.created).toLocaleDateString()}. Make sure you're cool with that.`,
                    'Restore',
                    'Cancel'
                );

                if (!confirmed) {
                    event.target.value = '';
                    return;
                }

                // For demo/unauthenticated users, we can only restore localStorage data
                // Profiles and contexts are managed differently for authenticated users
                const isAuthenticated = this.profileManager.isAuthenticated();

                if (!isAuthenticated) {
                    // Demo mode: Only restore the localStorage data (base memory)
                    if (backup.data.localStorage) {
                        // IMPORTANT: Update the legacyStorage data, not the outer storage data
                        this.storage.legacyStorage.data = backup.data.localStorage;
                        // Save using the storage manager which handles profile-specific keys
                        await this.storage.save();
                        this.showToast('✅ Memory data restored! Refreshing...');
                    } else {
                        this.showToast('⚠️ No memory data found in backup');
                    }
                } else {
                    // Authenticated mode: Restore profiles and contexts
                    let profilesRestored = 0;
                    let contextsRestored = 0;

                    // Restore profiles (create new ones with the backed up data)
                    if (backup.data.profiles && backup.data.profiles.length > 0) {
                        for (const profile of backup.data.profiles) {
                            try {
                                // Skip the demo profile if it exists
                                if (profile.id === 'demo-profile') continue;

                                // Create a new profile with the backed up data
                                await this.profileManager.createProfile(
                                    profile.name || 'Restored Profile',
                                    profile.type || 'custom',
                                    {
                                        avatarColor: profile.avatar_color || profile.color,
                                        avatarIcon: profile.avatar_icon || profile.icon,
                                        preferences: profile.preferences
                                    }
                                );
                                profilesRestored++;
                            } catch (err) {
                                console.error('Failed to restore profile:', err);
                            }
                        }
                    }

                    // Restore contexts
                    if (backup.data.contexts && backup.data.contexts.length > 0) {
                        for (const context of backup.data.contexts) {
                            try {
                                const commandData = context.type === 'command' ? {
                                    syntax: context.command_syntax,
                                    definition: context.command_definition
                                } : null;

                                await this.storage.createContext(
                                    context.name,
                                    context.type,
                                    context.content,
                                    commandData,
                                    context.tags,
                                    context.category_id
                                );
                                contextsRestored++;
                            } catch (err) {
                                console.error('Failed to restore context:', err);
                            }
                        }
                    }

                    // Restore localStorage data
                    if (backup.data.localStorage) {
                        // IMPORTANT: Update the legacyStorage data, not the outer storage data
                        this.storage.legacyStorage.data = backup.data.localStorage;
                        // Save using the storage manager which handles profile-specific keys
                        await this.storage.save();
                    }

                    this.showToast(`✅ Restored ${profilesRestored} profiles, ${contextsRestored} contexts. Refreshing...`);
                }

                setTimeout(() => location.reload(), 1500);

            } catch (error) {
                this.showToast('❌ Restore failed: ' + error.message);
                console.error('Restore failed:', error);
            }
        };
        reader.readAsText(file);
        event.target.value = '';
    }

    // Show toast notification
    showToast(message, duration = 3000) {
        const existing = document.querySelector('.toast-notification');
        if (existing) existing.remove();

        const toast = document.createElement('div');
        toast.className = 'toast-notification';
        toast.textContent = message;
        document.body.appendChild(toast);

        // Trigger animation
        setTimeout(() => toast.classList.add('visible'), 10);

        // Remove after duration
        setTimeout(() => {
            toast.classList.remove('visible');
            setTimeout(() => toast.remove(), 300);
        }, duration);
    }

    // Parse AI response
    parseResponse() {
        try {
            const responseText = document.getElementById('ai-response')?.value;
            if (!responseText) {
                this.updateStatus('No response to parse');
                return;
            }
            
            const updates = this.parser.parseAndApply(responseText, this.storage);
            
            // Update prompt engine with new data
            this.promptEngine.data = this.storage.data;
            
            this.updateStatus('Response parsed and applied');
        } catch (error) {
            console.error('🤔 AI response speaks in tongues:', error);
            this.updateStatus('Parse failed: ' + error.message);
        }
    }
    
    // Switch to a different mode and auto-select appropriate tab
    switchMode(mode) {
        this.currentMode = mode;
        const modeConfig = this.modes[mode];
        
        if (modeConfig) {
            // Check the mode radio button
            const modeRadio = document.getElementById(`mode-${mode}`);
            if (modeRadio) {
                modeRadio.checked = true;
            }
            
            // Update mobile navigation active states
            document.querySelectorAll('.nav-button').forEach(button => {
                button.classList.remove('active');
                if (button.getAttribute('data-mode') === mode) {
                    button.classList.add('active');
                }
            });
            
            // Auto-select first tab in the mode
            const firstTabRadio = document.getElementById(`tab-${modeConfig.defaultTab}`);
            if (firstTabRadio) {
                firstTabRadio.checked = true;
            }

            // Populate forms when switching modes
            this.storage.populateForms();

            this.updateStatus(`Switched to ${modeConfig.name} mode`);
        }
    }

    initConversationSeeds() {
        // Seeds system is initialized via UI manager
        // Load any existing seeds
        if (this.seedsUI) {
            this.seedsUI.loadSeeds();
        }
    }

    // Authentication methods
    async initAuth() {
        try {
            const { AuthManager } = await import('./auth.js');
            this.authManager = new AuthManager();

            // Check initial session and set storage mode accordingly
            const session = await this.authManager.getSession();
            if (session) {
                // User is already authenticated, initialize profiles first
                this.profileManager.setSession(session);
                this.publicProfilesManager.setSession(session);

                // CRITICAL FIX (Session 22C): Set storage mode BEFORE initializing profiles
                // This ensures storage.load() has session when called by initializeForUser()
                // Fatal flaw was: initializeForUser() → switchProfile() → storage.load()
                // but storage.mode was still 'demo' and session was null, so cloud check never ran
                await this.storage.setMode('cloud', session);

                // Initialize public content selector (Session 22b)
                if (window.PublicContentSelector && window.supabase) {
                    this.publicContentSelector = new window.PublicContentSelector(
                        this.profileManager,
                        window.supabase
                    );
                    window.publicContentSelector = this.publicContentSelector;
                    console.log('🎯 PublicContentSelector initialized');

                    // Set initial UI state (fix for Session 22b bug)
                    this.publicContentSelector.updateAllUIVisibility();
                    this.publicContentSelector.loadSelections();
                }

                // Initialize profiles for user (now that storage mode is set with session)
                const profileInitialized = await this.profileManager.initializeForUser();

                // CRITICAL: Update UI with restored profile (event listener not ready yet)
                const currentProfile = this.profileManager.getCurrentProfile();
                if (currentProfile) {
                    this.updateProfileUI(currentProfile);
                }

                // Set session on ContextManager directly to ensure it's available
                if (window.ContextManager) {
                    window.ContextManager.setSession(session);
                    // ContextManager session initialized
                }

                // Reload context categories now that we're authenticated
                if (window.contextUI) {
                    await window.contextUI.reloadCategories();
                    console.log('📚 Context categories reloaded after authentication');
                }

                // Initialize energy trends now that data is loaded
                this.initializeEnergyTrends();

                // Update energy history summary
                this.updateEnergyHistorySummary();

                // CRITICAL: Reload public profile UI with restored profile
                if (this.publicProfileUI) {
                    await this.publicProfileUI.loadPublicSettings();
                    console.log('🔄 Public profile UI reloaded after profile restore');
                }

                if (profileInitialized) {
                    this.updateStatus('Profile loaded - data synced');
                } else {
                    this.updateStatus('Loaded from cloud storage');
                }
            } else {
                // Demo mode - data already loaded from localStorage
                // Initialize energy trends for demo mode
                this.initializeEnergyTrends();
                this.updateEnergyHistorySummary();
            }
            this.updateAuthBar(session);

            // Listen for auth changes
            this.authManager.onAuthStateChange(async (event, session) => {
                this.updateAuthBar(session);

                // Mode switching integration
                if (event === 'SIGNED_IN' && session) {
                    this.updateStatus('Signing in - establishing session...');
                    this.updateSyncStatus(); // Show syncing state

                    try {
                        // Small delay to ensure session is fully established
                        await new Promise(resolve => setTimeout(resolve, 250));

                        this.updateStatus('Session established - setting up profiles...');

                        // Initialize profile manager with session
                        this.profileManager.setSession(session);
                        this.publicProfilesManager.setSession(session);

                        // CRITICAL FIX (Session 22C): Set storage mode BEFORE initializing profiles
                        // This ensures storage.load() has session when called by initializeForUser()
                        const success = await this.storage.setMode('cloud', session);

                        // Initialize public content selector (Session 22b)
                        if (window.PublicContentSelector && window.supabase && !this.publicContentSelector) {
                            this.publicContentSelector = new window.PublicContentSelector(
                                this.profileManager,
                                window.supabase
                            );
                            window.publicContentSelector = this.publicContentSelector;
                            console.log('🎯 PublicContentSelector initialized on sign-in');

                            // Set initial UI state (fix for Session 22b bug)
                            this.publicContentSelector.updateAllUIVisibility();
                            this.publicContentSelector.loadSelections();
                        }

                        // Initialize profiles for user (now that storage mode is set with session)
                        const profileInitialized = await this.profileManager.initializeForUser();

                        // CRITICAL: Reload public profile UI with authenticated profile
                        if (this.publicProfileUI) {
                            await this.publicProfileUI.loadPublicSettings();
                            console.log('🔄 Public profile UI reloaded after signin');
                        }

                        // Set session on ContextManager directly after authentication
                        if (window.ContextManager) {
                            window.ContextManager.setSession(session);
                            // ContextManager session updated after sign-in
                        }

                        // Reload context categories now that we're authenticated
                        if (window.contextUI) {
                            await window.contextUI.reloadCategories();
                            console.log('📚 Context categories reloaded after sign-in');
                        }

                        // Initialize energy trends after sign-in
                        this.initializeEnergyTrends();
                        this.updateEnergyHistorySummary();

                        if (success) {
                            if (profileInitialized) {
                                this.updateStatus('Signed in - profile data synced successfully');
                            } else {
                                await this.storage.load();
                                this.updateStatus('Signed in - data synced successfully');
                                this.storage.populateForms();
                            }
                        } else {
                            this.updateStatus('Signed in - sync error (your data is safe locally)');
                        }
                        this.updateSyncStatus(); // Update to synced/error state

                        // Refresh profile UI now that user is authenticated
                        this.initProfileSwitching();
                    } catch (error) {
                        console.error('🌊 Sign-in turbulence encountered:', error);

                        // Provide specific user feedback based on error type
                        if (error.message.includes('406') || error.message.includes('Not Acceptable')) {
                            this.updateStatus('Signed in - database error (data safe locally)');
                        } else if (error.message.includes('No authenticated user session')) {
                            this.updateStatus('Signed in - session error (retrying...)');
                            // Retry once after a longer delay
                            setTimeout(async () => {
                                try {
                                    const retrySuccess = await this.storage.setMode('cloud', session);
                                    if (retrySuccess) {
                                        await this.storage.load();
                                        this.updateStatus('Signed in - data synced successfully (retry)');
                                        this.storage.populateForms();
                                        this.updateSyncStatus();
                                    }
                                } catch (retryError) {
                                    console.error('🎪 Even chaos needs a retry:', retryError);
                                    this.updateStatus('Signed in - sync failed (data safe locally)');
                                    this.updateSyncStatus();
                                }
                            }, 1000);
                        } else if (error.message.includes('Cloud save failed')) {
                            this.updateStatus('Signed in - sync failed (data safe locally)');
                        } else if (error.message.includes('network') || error.message.includes('offline')) {
                            this.updateStatus('Signed in - offline (will sync when online)');
                        } else {
                            this.updateStatus('Signed in - sync error (data safe locally)');
                        }

                        this.updateSyncStatus();
                    }
                }

                if (event === 'SIGNED_OUT') {
                    // CRITICAL FIX (Session 22C): Don't save on sign-out
                    // Bug was: SIGNED_OUT fires AFTER session is revoked
                    // Trying to save() attempts cloud sync with null session
                    // RLS check fails: auth.uid() = null → "row violates RLS policy"
                    // Fix: Skip save - data already synced (offline-first = localStorage is primary)
                    console.log('👋 Signing out - data already in localStorage (no cloud save needed)');

                    // Switch to demo mode
                    this.profileManager.setSession(null);
                    this.publicProfilesManager.setSession(null);
                    this.storage.setMode('demo', null);

                    // Set storage to demo profile and load demo data
                    this.storage.setCurrentProfile('demo-profile');
                    await this.storage.load(); // Load demo data
                    this.storage.populateForms(); // Show demo data on screen

                    this.updateStatus('Signed out - using local storage');

                    // Hide profile UI when signing out
                    const profileWrapper = document.querySelector('.profile-wrapper');
                    if (profileWrapper) {
                        profileWrapper.style.display = 'none';
                    }

                    // Reset profile switching initialization flag
                    this.profileSwitchingInitialized = false;
                }
            });

            // Ensure DOM is ready before binding events
            setTimeout(() => {
                this.bindAuthEvents();
            }, 100);
        } catch (error) {
            // Demo mode initialized
            // Still bind auth events even if auth module fails
            setTimeout(() => {
                this.bindAuthEvents();
            }, 100);
        }
    }

    bindAuthEvents() {
        // Sign In button - shows placeholder modal for now (Sessions 21-23 will add real auth)
        const signInBtn = document.getElementById('sign-in-button');
        if (signInBtn) {
            // Remove existing listeners first to prevent double-binding
            signInBtn.replaceWith(signInBtn.cloneNode(true));
            const newSignInBtn = document.getElementById('sign-in-button');

            newSignInBtn.addEventListener('click', () => {
                this.showSignInModal();
            });
        }

        // Sign out functionality
        const signOutBtn = document.getElementById('sign-out');
        if (signOutBtn) {
            signOutBtn.addEventListener('click', async () => {
                await this.authManager.signOut();
            });
        }

        // Account management - Change Email
        const changeEmailBtn = document.getElementById('change-email-btn');
        const saveEmailBtn = document.getElementById('save-email-btn');
        const cancelEmailBtn = document.getElementById('cancel-email-btn');
        const newEmailInput = document.getElementById('new-email-input');
        const currentEmailDisplay = document.getElementById('current-email-display');

        if (changeEmailBtn) {
            changeEmailBtn.addEventListener('click', () => {
                currentEmailDisplay.style.display = 'none';
                changeEmailBtn.style.display = 'none';
                newEmailInput.style.display = 'block';
                saveEmailBtn.style.display = 'inline-block';
                cancelEmailBtn.style.display = 'inline-block';
            });
        }

        if (cancelEmailBtn) {
            cancelEmailBtn.addEventListener('click', () => {
                currentEmailDisplay.style.display = 'block';
                changeEmailBtn.style.display = 'inline-block';
                newEmailInput.style.display = 'none';
                saveEmailBtn.style.display = 'none';
                cancelEmailBtn.style.display = 'none';
                newEmailInput.value = '';
            });
        }

        if (saveEmailBtn) {
            saveEmailBtn.addEventListener('click', async () => {
                const newEmail = newEmailInput.value.trim();
                if (!newEmail || !newEmail.includes('@')) {
                    this.showToast('Please enter a valid email address', 'error');
                    return;
                }

                try {
                    saveEmailBtn.disabled = true;
                    saveEmailBtn.textContent = 'Updating...';

                    const result = await this.authManager.updateEmail(newEmail);

                    // Helper to mask email addresses (e.g., p***@gmail.com)
                    const maskEmail = (email) => {
                        const [local, domain] = email.split('@');
                        if (!domain) return email;
                        const maskedLocal = local.length > 2 ? local[0] + '***' : local;
                        return `${maskedLocal}@${domain}`;
                    };

                    if (!result.success) {
                        // Check for rate limiting
                        if (result.error === 'RATE_LIMIT') {
                            // Rate limiting is expected - emails are still sent
                            // Show helpful modal instead of error toast
                            const currentUser = this.authManager.getCurrentUser();
                            const currentEmail = currentUser?.email || 'your current email';
                            const maskedCurrent = maskEmail(currentEmail);
                            const maskedNew = maskEmail(newEmail);

                            await window.confirmModal.show(
                                '✉️ Email Change in Progress',
                                `We've sent confirmation links to:\n\n` +
                                `• Current email: ${maskedCurrent}\n` +
                                `• New email: ${maskedNew}\n\n` +
                                `Please check BOTH inboxes and click the confirmation links. ` +
                                `Your email will be updated once both are confirmed.\n\n` +
                                `Why both? This security measure prevents unauthorized email changes.`,
                                'Got it',
                                '', // No cancel button
                                { isHtml: false }
                            );
                        } else {
                            this.showToast(`Failed to update email: ${result.error}`, 'error');
                        }
                        return;
                    }

                    // Success - show informative modal
                    const currentUser = this.authManager.getCurrentUser();
                    const currentEmail = currentUser?.email || 'your current email';
                    const maskedCurrent = maskEmail(currentEmail);
                    const maskedNew = maskEmail(newEmail);

                    await window.confirmModal.show(
                        '✉️ Email Change Confirmation Sent',
                        `We've sent confirmation links to:\n\n` +
                        `• Current email: ${maskedCurrent}\n` +
                        `• New email: ${maskedNew}\n\n` +
                        `Please check BOTH inboxes and click the confirmation links. ` +
                        `Your email will be updated once both are confirmed.\n\n` +
                        `Why both? This security measure prevents unauthorized email changes.`,
                        'Got it',
                        '', // No cancel button
                        { isHtml: false }
                    );

                    // Reset UI
                    currentEmailDisplay.style.display = 'block';
                    changeEmailBtn.style.display = 'inline-block';
                    newEmailInput.style.display = 'none';
                    saveEmailBtn.style.display = 'none';
                    cancelEmailBtn.style.display = 'none';
                    newEmailInput.value = '';
                } catch (error) {
                    this.showToast(`Failed to update email: ${error.message}`, 'error');
                } finally {
                    saveEmailBtn.disabled = false;
                    saveEmailBtn.textContent = 'Save Email';
                }
            });
        }

        // Account management - Delete Account
        const deleteAccountBtn = document.getElementById('delete-account-btn');
        if (deleteAccountBtn) {
            // Remove existing listeners first to prevent double-binding
            deleteAccountBtn.replaceWith(deleteAccountBtn.cloneNode(true));
            const newDeleteAccountBtn = document.getElementById('delete-account-btn');

            newDeleteAccountBtn.addEventListener('click', async () => {
                const confirmText = prompt(
                    '⚠️ PERMANENT DELETION WARNING\n\n' +
                    'This will permanently delete:\n' +
                    '• All your profiles\n' +
                    '• All your conversation seeds\n' +
                    '• All your contexts\n' +
                    '• All your data\n' +
                    '• Your account\n\n' +
                    'This action CANNOT be undone!\n\n' +
                    'Type DELETE (all caps) to confirm:'
                );

                if (confirmText !== 'DELETE') {
                    if (confirmText !== null) {
                        this.showToast('Account deletion cancelled', 'info');
                    }
                    return;
                }

                try {
                    newDeleteAccountBtn.disabled = true;
                    newDeleteAccountBtn.textContent = 'Deleting...';

                    const result = await this.authManager.deleteAccount();

                    if (!result.success) {
                        throw new Error(result.error || 'Failed to delete account');
                    }

                    this.showToast('Account deleted successfully', 'success');

                    // Redirect to home after brief delay
                    setTimeout(() => {
                        window.location.reload();
                    }, 2000);
                } catch (error) {
                    this.showToast(`Failed to delete account: ${error.message}`, 'error');
                    newDeleteAccountBtn.disabled = false;
                    newDeleteAccountBtn.textContent = 'Delete Account';
                }
            });
        }
    }

    showSignInModal() {
        // Show sign-in modal
        // Sessions 21-23 will add conversion copy and Pro tier messaging
        if (window.signInModal) {
            window.signInModal.show();
        } else {
            console.error('Sign-in modal not loaded');
        }
    }

    updateAuthBar(session) {
        const demoBar = document.getElementById('demo-mode-bar');
        const userBar = document.getElementById('user-bar');
        const userEmail = document.getElementById('user-email');

        // Add auth bar padding class to body
        document.body.classList.add('has-auth-bar');

        if (session) {
            // Show authenticated state
            demoBar.style.display = 'none';
            userBar.style.display = 'flex';
            userEmail.textContent = session.user.email;

            // Update current email display in account management
            const currentEmailDisplay = document.getElementById('current-email-display');
            if (currentEmailDisplay) {
                currentEmailDisplay.textContent = session.user.email;
            }

            // Update sync status when authenticated
            this.updateSyncStatus();
        } else {
            // Show demo mode
            demoBar.style.display = 'flex';
            userBar.style.display = 'none';
        }
    }

    updateSyncStatus() {
        const syncStatusElement = document.getElementById('sync-status');
        if (!syncStatusElement) return;

        const status = this.storage.getStatus();
        const syncIcon = syncStatusElement.querySelector('.sync-icon');

        // Update based on sync status - replace entire content
        switch (status.syncStatus) {
            case 'syncing':
                syncIcon.textContent = '⏳';
                syncStatusElement.innerHTML = '<span class="sync-icon">⏳</span> Syncing...';
                syncStatusElement.style.color = '#f59e0b'; // yellow
                break;
            case 'synced':
                syncIcon.textContent = '✓';
                syncStatusElement.innerHTML = '<span class="sync-icon">✓</span> Synced';
                syncStatusElement.style.color = '#10b981'; // green
                break;
            case 'error':
                syncIcon.textContent = '❌';
                syncStatusElement.innerHTML = '<span class="sync-icon">❌</span> Sync Error';
                syncStatusElement.style.color = '#ef4444'; // red
                break;
            case 'offline':
            default:
                syncIcon.textContent = '⚠️';
                syncStatusElement.innerHTML = '<span class="sync-icon">⚠️</span> Offline';
                syncStatusElement.style.color = '#6b7280'; // gray
                break;
        }
    }

    // Wrapper for storage save that updates sync status
    async saveWithSyncUpdate(message = 'Saved') {
        const saved = await this.storage.save();
        if (saved) {
            this.updateStatus(message);
            this.updateSyncStatus(); // Update sync indicator
        }
        return saved;
    }


    // Update status message with smart toast system
    // Auto-update public profile when profile data changes
    async autoUpdatePublicProfile() {
        // Only auto-update if user has a public profile enabled
        if (!this.publicProfilesManager || !this.profileManager) {
            console.log('🔄 Auto-update skipped: managers not initialized');
            return;
        }

        const currentProfile = this.profileManager.getCurrentProfile();
        console.log('🔄 Auto-update check - Current profile:', currentProfile?.name, 'is_public:', currentProfile?.is_public);

        if (!currentProfile || !currentProfile.is_public) {
            console.log('🔄 Auto-update skipped: profile not public');
            return; // Profile isn't public, skip
        }

        console.log('🔄 Auto-updating public profile...');

        // Get the current public profile settings
        const result = await this.publicProfilesManager.getCurrentPublicProfile();
        console.log('🔄 getCurrentPublicProfile result:', result);

        if (!result.profile) {
            console.log('🔄 Auto-update skipped: no public profile found');
            return; // No public profile or error, skip
        }

        const publicProfile = result.profile;

        // Rebuild public fields from current profile data
        const profileData = this.storage.data;
        const selectedSections = {};

        // Parse which sections are selected from public_fields
        if (publicProfile.public_fields) {
            selectedSections.identity = !!publicProfile.public_fields.identity;
            selectedSections.current_state = !!publicProfile.public_fields.current_state;
            selectedSections.about = !!publicProfile.public_fields.about;
            selectedSections.recent_activity = !!publicProfile.public_fields.recent_activity;
        }

        console.log('🔄 Selected sections:', selectedSections);

        // Build updated public fields
        const updatedFields = this.publicProfilesManager.buildPublicFields(profileData, selectedSections);
        console.log('🔄 Updated fields:', updatedFields);

        // Update public fields in database
        const updateResult = await this.publicProfilesManager.updatePublicFields(currentProfile.id, updatedFields);
        console.log('🔄 Auto-update result:', updateResult);

        if (updateResult.success) {
            console.log('✅ Public profile auto-updated successfully');
        } else {
            console.error('❌ Public profile auto-update failed:', updateResult.error);
        }
    }

    updateStatus(message) {
        const statusElement = document.getElementById('status');
        if (!statusElement) return;

        // Skip "Ready" messages - toast should be hidden by default
        if (message === 'Ready' || message.toLowerCase() === 'ready') {
            statusElement.classList.remove('active', 'syncing', 'success', 'error');
            statusElement.textContent = '';
            return;
        }

        // Set message (remove "Status:" prefix if present)
        statusElement.textContent = message.replace(/^Status:\s*/i, '');

        // Determine toast type and apply appropriate classes
        const isError = message.toLowerCase().includes('error') || message.toLowerCase().includes('failed');
        const isSyncing = message.toLowerCase().includes('sync') || message.toLowerCase().includes('saving');
        const isSuccess = message.toLowerCase().includes('saved') || message.toLowerCase().includes('success');

        // Reset all state classes
        statusElement.classList.remove('syncing', 'success', 'error');

        // Add appropriate state class
        if (isError) {
            statusElement.classList.add('error');
        } else if (isSyncing) {
            statusElement.classList.add('syncing');
        } else if (isSuccess) {
            statusElement.classList.add('success');
        }

        // Show the toast
        statusElement.classList.add('active');

        // Auto-dismiss after delay (errors stay longer)
        const dismissDelay = isError ? 5000 : 2000;
        if (this.statusTimeout) clearTimeout(this.statusTimeout);

        this.statusTimeout = setTimeout(() => {
            statusElement.classList.remove('active', 'syncing', 'success', 'error');
        }, dismissDelay);
    }

    // Initialize profile creation modal
    initProfileModal() {
        try {
            this.profileModal = new ProfileCreationModal(this);
            this.profileManagementModal = new ProfileManagementModal(this);
            // Profile modals initialized
        } catch (error) {
            console.error('❌ Failed to initialize profile modal:', error);
        }
    }

    // Profile Switching Methods
    initProfileSwitching() {
        // Check if profile UI should be shown
        if (!this.profileManager?.shouldShowProfileUI()) {
            // Hide profile UI in demo mode
            const profileWrapper = document.querySelector('.profile-wrapper');
            if (profileWrapper) {
                profileWrapper.style.display = 'none';
            }
            return; // Exit early for demo mode
        }

        // Show profile UI for authenticated users
        const profileWrapper = document.querySelector('.profile-wrapper');
        if (profileWrapper) {
            profileWrapper.style.display = 'flex';
        }

        // If already initialized, still need to show UI and update content
        if (this.profileSwitchingInitialized) {
            // Profile switching UI updated
            // Still need to show the profile wrapper for authenticated users
            const profileWrapper = document.querySelector('.profile-wrapper');
            if (profileWrapper) {
                profileWrapper.style.display = 'flex';
            }
            this.updateProfileDropdown();
            return;
        }

        const profileButton = document.getElementById('profile-button');
        const profileDropdown = document.getElementById('profile-dropdown');
        const createProfileBtn = document.getElementById('create-profile-btn');

        if (profileButton && profileDropdown) {
            // Toggle dropdown
            profileButton.addEventListener('click', (e) => {
                e.stopPropagation();
                const isOpen = profileDropdown.classList.contains('open');

                if (isOpen) {
                    this.closeProfileDropdown();
                } else {
                    this.openProfileDropdown();
                }
            });

            // Close dropdown when clicking outside
            document.addEventListener('click', () => {
                this.closeProfileDropdown();
            });

            // Prevent dropdown from closing when clicking inside
            profileDropdown.addEventListener('click', (e) => {
                e.stopPropagation();
            });
        }

        if (createProfileBtn) {
            createProfileBtn.addEventListener('click', () => {
                this.showCreateProfileDialog();
            });
        }

        // Add manage profiles button listener
        const manageProfilesBtn = document.getElementById('manage-profiles-btn');
        if (manageProfilesBtn) {
            manageProfilesBtn.addEventListener('click', () => {
                this.closeProfileDropdown();
                this.profileManagementModal?.open();
            });
        }

        // Listen for profile changes
        window.addEventListener('profile-changed', (e) => {
            this.updateProfileUI(e.detail.profile);
            this.updateProfileDropdown(e.detail.profiles);
        });

        // Initial render if profiles are available
        this.updateProfileDropdown();

        // Mark as initialized to prevent duplicate event listeners
        this.profileSwitchingInitialized = true;
        // Profile switching system ready
    }

    openProfileDropdown() {
        const profileButton = document.getElementById('profile-button');
        const profileDropdown = document.getElementById('profile-dropdown');

        if (profileButton && profileDropdown) {
            profileButton.classList.add('open');
            profileDropdown.classList.add('open');

            // Update dropdown content
            this.updateProfileDropdown();
        }
    }

    closeProfileDropdown() {
        const profileButton = document.getElementById('profile-button');
        const profileDropdown = document.getElementById('profile-dropdown');

        if (profileButton && profileDropdown) {
            profileButton.classList.remove('open');
            profileDropdown.classList.remove('open');
        }
    }

    async updateProfileDropdown() {
        const profileList = document.getElementById('profile-list');
        if (!profileList) return;

        try {
            const profiles = await this.profileManager.getUserProfiles();
            const currentProfile = this.profileManager.getCurrentProfile();

            if (profiles.length === 0) {
                profileList.innerHTML = '<div class="no-profiles">No profiles available</div>';
                return;
            }

            profileList.innerHTML = profiles.map((profile, index) => {
                const isActive = currentProfile?.id === profile.id;
                const avatarClass = `profile-item-avatar ${profile.type}`;
                const itemClass = `profile-item ${profile.type} ${isActive ? 'active' : ''}`;

                return `
                    <button class="${itemClass}"
                            onclick="window.ProtocolMemoryApp.switchToProfile('${profile.id}')">
                        <div class="${avatarClass}" style="background-color: ${profile.avatar_color}">
                            ${this.getProfileIcon(profile.avatar_icon)}
                        </div>
                        <div class="profile-item-info">
                            <div class="profile-item-name">${profile.name}</div>
                            <div class="profile-item-type">${this.formatProfileType(profile.type)}</div>
                        </div>
                    </button>
                `;
            }).join('');
        } catch (error) {
            console.error('🎭 Mask inventory update failed:', error);
            profileList.innerHTML = '<div class="profile-error">Error loading profiles</div>';
        }
    }

    async switchToProfile(profileId) {
        try {
            // Add visual feedback
            const profileButton = document.getElementById('profile-button');
            if (profileButton) {
                profileButton.classList.add('switching');
            }

            this.updateStatus('Switching profiles...');

            const profile = await this.profileManager.switchProfile(profileId);

            this.updateProfileUI(profile);
            this.closeProfileDropdown();

            // Update prompt engine with new data
            this.promptEngine.data = this.storage.data;

            // Enhanced debugging: Verify forms are populated with new profile data
            // Switching to profile
            console.log('  - Storage data keys:', Object.keys(this.storage.data));
            console.log('  - Data.base keys:', this.storage.data.base ? Object.keys(this.storage.data.base) : 'undefined');
            console.log('  - Identity at data.identity:', this.storage.data.identity?.content?.substring(0, 50) + '...');
            console.log('  - Identity at data.base.identity:', this.storage.data.base?.identity?.content?.substring(0, 50) + '...');

            // Force form population to ensure UI is updated
            console.log('  - Force-populating forms...');
            this.storage.populateForms();

            // Reinitialize energy trends for new profile
            this.initializeEnergyTrends();

            // Update energy history summary for new profile
            this.updateEnergyHistorySummary();

            // Update commands display if context UI is available
            if (window.contextUI) {
                await window.contextUI.updateCommandsDisplay();
            }

            // Reload public profile settings for new profile
            if (this.publicProfileUI) {
                await this.publicProfileUI.loadPublicSettings();
            }

            // Success feedback
            if (profileButton) {
                profileButton.classList.remove('switching');
                profileButton.classList.add('switched');

                setTimeout(() => {
                    profileButton.classList.remove('switched');
                }, 500);
            }

            this.updateStatus(`Switched to ${profile.name}`);
        } catch (error) {
            console.error('🔄 Identity shift malfunction:', error);

            // Remove switching class on error
            const profileButton = document.getElementById('profile-button');
            if (profileButton) {
                profileButton.classList.remove('switching');
            }

            this.updateStatus('Error switching profiles');
        }
    }

    updateProfileUI(profile) {
        const profileName = document.getElementById('profile-name');
        const profileAvatar = document.getElementById('profile-avatar');
        const profileIcon = profileAvatar?.querySelector('.profile-icon');

        if (profileName) {
            profileName.textContent = profile.name;
        }

        if (profileAvatar) {
            profileAvatar.className = `profile-avatar ${profile.type}`;
            profileAvatar.style.backgroundColor = profile.avatar_color;
        }

        if (profileIcon) {
            profileIcon.textContent = this.getProfileIcon(profile.avatar_icon);
        }
    }

    async showCreateProfileDialog() {
        // Use the beautiful modal interface if available
        if (this.profileModal) {
            this.profileModal.show();
            return;
        }

        // Fallback to basic creation if modal isn't available
        console.warn('📚 Profile modal not available, falling back to basic creation');
        return this.showBasicCreateProfileDialog();
    }

    // Fallback method for basic profile creation (if templates not available)
    async showBasicCreateProfileDialog() {
        const name = prompt('Profile name:');
        if (!name || !name.trim()) return;

        const type = prompt('Profile type (personal/work/creative/custom):', 'personal') || 'personal';

        try {
            const createBtn = document.getElementById('create-profile-btn');
            if (createBtn) createBtn.classList.add('creating');

            this.updateStatus('Creating profile...');

            const profile = await this.profileManager.createProfile(name.trim(), type, {
                avatarColor: this.getRandomAvatarColor(),
                avatarIcon: this.getDefaultIconForType(type)
            });

            if (createBtn) createBtn.classList.remove('creating');
            await this.switchToProfile(profile.id);
            this.updateStatus(`Created profile: ${profile.name}`);
        } catch (error) {
            console.error('✨ Basic identity manifestation failed:', error);
            const createBtn = document.getElementById('create-profile-btn');
            if (createBtn) createBtn.classList.remove('creating');
            this.updateStatus(`Error: ${error.message}`);
        }
    }

    // Convert template data structure to storage format
    convertTemplateDataToStorageFormat(templateData) {
        if (!templateData) return {};

        const converted = {};

        // Convert identity from template structure to storage structure
        if (templateData.identity) {
            converted.identity = {
                identity: `${templateData.identity.role || ''}\n${templateData.identity.style || ''}\n${templateData.identity.background || ''}\n${templateData.identity.goals || ''}`.trim()
            };
        }

        // Convert thinking_style from template structure to storage structure
        if (templateData.thinking_style) {
            converted.thinking_style = {
                thinking_style: `${templateData.thinking_style.approach || ''}\n${templateData.thinking_style.depth || ''}\n${templateData.thinking_style.style || ''}`.trim()
            };
        }

        return converted;
    }

    // Apply template default data to current profile forms
    applyTemplateDefaultData(defaultData) {
        if (!defaultData) return;

        console.log('📚 Applying template default data to forms');

        try {
            // Apply identity data
            if (defaultData.identity) {
                const identityFields = {
                    'identity': `${defaultData.identity.role || ''}\n${defaultData.identity.style || ''}\n${defaultData.identity.background || ''}\n${defaultData.identity.goals || ''}`
                };

                Object.entries(identityFields).forEach(([fieldId, value]) => {
                    const field = document.getElementById(fieldId);
                    if (field && value.trim()) {
                        field.value = value.trim();
                        field.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                });
            }

            // Save the applied changes
            if (this.storage) {
                this.storage.save();
            }

            console.log('📚 Template default data applied successfully');
        } catch (error) {
            console.error('📚 Error applying template default data:', error);
        }
    }

    getProfileIcon(iconName) {
        const icons = {
            home: '🏠',
            user: '👤',
            work: '💼',
            creative: '🎨',
            science: '🔬',
            book: '📚',
            gear: '⚙️',
            star: '⭐',
            briefcase: '💼',
            palette: '🎨',
            rocket: '🚀',
            brain: '🧠',
            lightbulb: '💡',
            target: '🎯',
            heart: '❤️',
            crown: '👑',
            diamond: '💎',
            fire: '🔥'
        };
        return icons[iconName] || '👤';
    }

    formatProfileType(type) {
        const types = {
            personal: 'Personal',
            work: 'Work',
            creative: 'Creative',
            custom: 'Custom'
        };
        return types[type] || 'Custom';
    }

    getRandomAvatarColor() {
        const colors = ['#10b981', '#3b82f6', '#8b5cf6', '#f59e0b', '#ef4444', '#6366f1'];
        return colors[Math.floor(Math.random() * colors.length)];
    }

    getDefaultIconForType(type) {
        const icons = {
            personal: 'home',
            work: 'work',
            creative: 'creative',
            custom: 'user'
        };
        return icons[type] || 'user';
    }

    // Get current application state (for debugging)
    getState() {
        return {
            data: this.storage.data,
            conversationMetadata: this.promptEngine.conversationMetadata,
            modules: {
                storage: !!this.storage,
                promptEngine: !!this.promptEngine,
                parser: !!this.parser
            }
        };
    }

    // Handle responsive energy button text abbreviation
    handleEnergyButtonText() {
        try {
            const energyButtons = document.querySelectorAll('.energy-btn');
            const viewportWidth = window.innerWidth;
            const narrow = viewportWidth <= 400;

            energyButtons.forEach(button => {
                // Store original text if not already stored
                if (!button.dataset.originalText) {
                    button.dataset.originalText = button.textContent.trim();
                }

                // Apply abbreviated or full text based on viewport width
                if (narrow) {
                    const originalText = button.dataset.originalText;
                    let abbreviatedText;

                    switch (originalText) {
                        case 'Low':
                            abbreviatedText = 'L';
                            break;
                        case 'Medium':
                            abbreviatedText = 'M';
                            break;
                        case 'High':
                            abbreviatedText = 'H';
                            break;
                        default:
                            abbreviatedText = originalText; // Fallback
                    }

                    if (button.textContent !== abbreviatedText) {
                        button.textContent = abbreviatedText;
                    }
                } else {
                    // Restore original text for wider screens
                    const originalText = button.dataset.originalText;
                    if (originalText && button.textContent !== originalText) {
                        button.textContent = originalText;
                    }
                }
            });
        } catch (error) {
            console.error('Energy button text handling failed:', error);
        }
    }

    setupEnergyButtonResponsive() {
        // Handle text on initial load with delay to ensure DOM is ready
        setTimeout(() => {
            this.handleEnergyButtonText();
        }, 100);

        // Handle text on window resize with debouncing
        let resizeTimeout;
        const handleResize = () => {
            clearTimeout(resizeTimeout);
            resizeTimeout = setTimeout(() => {
                this.handleEnergyButtonText();
            }, 250); // 250ms debounce for stability
        };

        window.addEventListener('resize', handleResize, { passive: true });
    }

    // Track energy history (keeps exactly 5 states)
    trackEnergyHistory() {
        // Get current energy state
        const currentState = {
            timestamp: new Date().toISOString(),
            p: this.storage.data.base.current_state?.physical || 'm',
            m: this.storage.data.base.current_state?.mental || 'm',
            s: this.storage.data.base.current_state?.social || 'm'
        };

        // Initialize history array if it doesn't exist
        if (!this.storage.data.base.current_state.energy_history) {
            this.storage.data.base.current_state.energy_history = [];
        }

        const history = this.storage.data.base.current_state.energy_history;

        // Don't add if the state hasn't changed from the most recent entry
        if (history.length > 0) {
            const lastState = history[0];
            if (lastState.p === currentState.p &&
                lastState.m === currentState.m &&
                lastState.s === currentState.s) {
                return; // No change, don't add duplicate
            }
        }

        // Add new state at the beginning
        history.unshift(currentState);

        // Keep only 5 most recent states
        if (history.length > 5) {
            history.splice(5);
        }
    }

    // Calculate and update energy trends based on history
    updateEnergyTrends() {
        const history = this.storage.data.base.current_state?.energy_history || [];

        if (history.length < 2) {
            // Not enough history to determine trends
            this.setTrendIndicators('stable', 'stable', 'stable');
            return;
        }

        // Compare current state (index 0) to previous state (index 1)
        const current = history[0];
        const previous = history[1];

        const trends = {
            physical: this.calculateTrend(current.p, previous.p),
            mental: this.calculateTrend(current.m, previous.m),
            social: this.calculateTrend(current.s, previous.s)
        };

        // Store trends in data
        if (!this.storage.data.base.current_state.energy_trends) {
            this.storage.data.base.current_state.energy_trends = {};
        }
        Object.assign(this.storage.data.base.current_state.energy_trends, trends);

        // Update UI indicators
        this.setTrendIndicators(trends.physical, trends.mental, trends.social);
    }

    // Calculate trend between two energy levels
    calculateTrend(current, previous) {
        const levelMap = { 'l': 1, 'm': 2, 'h': 3 };
        const currentNum = levelMap[current] || 2;
        const previousNum = levelMap[previous] || 2;

        if (currentNum > previousNum) return 'up';
        if (currentNum < previousNum) return 'down';
        return 'stable';
    }

    // Set trend indicators in UI
    setTrendIndicators(physical, mental, social) {
        const physicalIndicator = document.querySelector('.energy-trend[data-dim="physical"]');
        const mentalIndicator = document.querySelector('.energy-trend[data-dim="mental"]');
        const socialIndicator = document.querySelector('.energy-trend[data-dim="social"]');

        console.log('🎯 Setting trend indicators:', { physical, mental, social });
        console.log('🎯 Found elements:', { physicalIndicator, mentalIndicator, socialIndicator });

        if (physicalIndicator) physicalIndicator.setAttribute('data-trend', physical);
        if (mentalIndicator) mentalIndicator.setAttribute('data-trend', mental);
        if (socialIndicator) socialIndicator.setAttribute('data-trend', social);
    }

    // Initialize trend indicators on load
    initializeEnergyTrends() {
        const trends = this.storage.data.base.current_state?.energy_trends || {};
        console.log('🔄 Initializing energy trends:', trends);
        this.setTrendIndicators(
            trends.physical || 'stable',
            trends.mental || 'stable',
            trends.social || 'stable'
        );
    }
}

/**
 * Profile Creation Modal
 * Handles the beautiful modal interface for template-based profile creation
 */
class ProfileCreationModal {
    constructor(app) {
        this.app = app;
        this.selectedTemplate = null;
        this.selectedColor = null;
        this.selectedIcon = null;
        this.step = 'template'; // 'template' or 'customize'

        // Get DOM elements with null checks
        this.modal = document.getElementById('profile-creation-modal');
        this.templateCards = document.getElementById('template-cards');
        this.customizationSection = document.getElementById('profile-customization');
        this.colorPicker = document.getElementById('color-picker');
        this.iconPicker = document.getElementById('icon-picker');
        this.profileNameInput = document.getElementById('profile-name-input');

        this.modalBack = document.getElementById('modal-back');
        this.modalCancel = document.getElementById('modal-cancel');
        this.modalCreate = document.getElementById('modal-create');
        this.modalClose = document.getElementById('modal-close');

        // Only initialize if all required elements exist
        if (this.modal && this.templateCards && this.customizationSection) {
            this.initializeEventListeners();
            this.initializeColorOptions();
            this.initializeIconOptions();
        } else {
            console.error('❌ Profile modal elements not found in DOM');
        }
    }

    initializeEventListeners() {
        // Close modal events
        if (this.modalClose) {
            this.modalClose.addEventListener('click', () => this.close());
        }
        if (this.modalCancel) {
            this.modalCancel.addEventListener('click', () => this.close());
        }

        // Navigation events
        if (this.modalBack) {
            this.modalBack.addEventListener('click', () => this.goToTemplateSelection());
        }
        if (this.modalCreate) {
            this.modalCreate.addEventListener('click', () => this.createProfile());
        }

        // Add real-time name validation
        if (this.profileNameInput) {
            this.profileNameInput.addEventListener('input', async () => {
                await this.validateProfileName();
            });
        }

        // Click outside to close
        if (this.modal) {
            this.modal.addEventListener('click', (e) => {
                if (e.target === this.modal) {
                    this.close();
                }
            });
        }

        // Escape key to close
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.modal && this.modal.classList.contains('visible')) {
                this.close();
            }
        });
    }

    initializeColorOptions() {
        if (!this.colorPicker) return;

        const colors = [
            '#10b981', // Emerald
            '#3b82f6', // Blue
            '#8b5cf6', // Purple
            '#f59e0b', // Amber
            '#ef4444', // Red
            '#06b6d4', // Cyan
            '#84cc16', // Lime
            '#f97316', // Orange
            '#ec4899', // Pink
            '#6366f1'  // Indigo
        ];

        this.colorPicker.innerHTML = colors.map(color =>
            `<div class="color-option" data-color="${color}" style="background-color: ${color}"></div>`
        ).join('');

        // Add color selection listeners
        this.colorPicker.addEventListener('click', (e) => {
            if (e.target.classList.contains('color-option')) {
                this.selectColor(e.target.dataset.color);
            }
        });
    }

    initializeIconOptions() {
        if (!this.iconPicker) return;

        const icons = [
            { value: 'home', emoji: '🏠' },
            { value: 'briefcase', emoji: '💼' },
            { value: 'palette', emoji: '🎨' },
            { value: 'star', emoji: '⭐' },
            { value: 'rocket', emoji: '🚀' },
            { value: 'brain', emoji: '🧠' },
            { value: 'lightbulb', emoji: '💡' },
            { value: 'target', emoji: '🎯' },
            { value: 'heart', emoji: '❤️' },
            { value: 'crown', emoji: '👑' },
            { value: 'diamond', emoji: '💎' },
            { value: 'fire', emoji: '🔥' }
        ];

        this.iconPicker.innerHTML = icons.map(icon =>
            `<div class="icon-option" data-icon="${icon.value}">${icon.emoji}</div>`
        ).join('');

        // Add icon selection listeners
        this.iconPicker.addEventListener('click', (e) => {
            if (e.target.classList.contains('icon-option')) {
                this.selectIcon(e.target.dataset.icon);
            }
        });
    }

    show() {
        if (!this.modal) {
            console.error('❌ Modal element not found');
            return;
        }

        this.loadTemplates();
        this.modal.classList.add('visible');
        document.body.style.overflow = 'hidden';
    }

    close() {
        this.modal.classList.remove('visible');
        document.body.style.overflow = '';
        this.reset();
    }

    reset() {
        this.selectedTemplate = null;
        this.selectedColor = null;
        this.selectedIcon = null;
        this.step = 'template';
        this.goToTemplateSelection();
        this.profileNameInput.value = '';
    }

    loadTemplates() {
        if (!window.ProfileTemplates) {
            console.error('❌ ProfileTemplates not available');
            return;
        }

        if (!this.templateCards) {
            console.error('❌ Template cards container not found');
            return;
        }

        const templates = window.ProfileTemplates.getProfileTemplates();

        this.templateCards.innerHTML = Object.keys(templates).map(key => {
            const template = templates[key];
            return `
                <div class="template-card" data-template="${key}">
                    <div class="template-card-header">
                        <div class="template-icon" style="background-color: ${template.avatarColor}">
                            ${this.getIconEmoji(template.avatarIcon || template.icon)}
                        </div>
                        <h5 class="template-name">${template.name}</h5>
                    </div>
                    <p class="template-description-text">${template.description}</p>
                    <p class="template-use-case">${template.useCase}</p>
                </div>
            `;
        }).join('');

        // Add template selection listeners (remove existing first to prevent duplicates)
        const existingListener = this.templateCards._clickListener;
        if (existingListener) {
            this.templateCards.removeEventListener('click', existingListener);
        }

        const clickListener = (e) => {
            const card = e.target.closest('.template-card');
            if (card) {
                this.selectTemplate(card.dataset.template);
            }
        };

        this.templateCards._clickListener = clickListener;
        this.templateCards.addEventListener('click', clickListener);
    }

    selectTemplate(templateKey) {
        // Remove previous selection
        document.querySelectorAll('.template-card').forEach(card => {
            card.classList.remove('selected');
        });

        // Add selection to clicked card
        const selectedCard = document.querySelector(`[data-template="${templateKey}"]`);
        selectedCard.classList.add('selected');

        this.selectedTemplate = templateKey;

        // Auto-advance to customization after short delay
        setTimeout(async () => {
            await this.goToCustomization();
        }, 300);
    }

    async generateUniqueName(baseName) {
        // Get existing profiles to check for name collisions
        const existingProfiles = await this.app.profileManager.getUserProfiles();
        const existingNames = existingProfiles.map(p => p.name.toLowerCase());

        // If base name doesn't exist, use it
        if (!existingNames.includes(baseName.toLowerCase())) {
            return baseName;
        }

        // Generate a unique variant (e.g., "Personal 2", "Personal 3")
        let counter = 2;
        let uniqueName = `${baseName} ${counter}`;

        while (existingNames.includes(uniqueName.toLowerCase())) {
            counter++;
            uniqueName = `${baseName} ${counter}`;
        }

        return uniqueName;
    }

    async validateProfileName() {
        const name = this.profileNameInput.value.trim();

        // Remove any existing validation message
        const existingMessage = document.querySelector('.profile-name-validation');
        if (existingMessage) {
            existingMessage.remove();
        }

        if (!name) {
            this.modalCreate.disabled = true;
            return;
        }

        // Enable create button - validation will happen on create
        this.modalCreate.disabled = false;

        // Check if name already exists and show a warning (but don't prevent creation)
        const existingProfiles = await this.app.profileManager.getUserProfiles();
        const nameExists = existingProfiles.some(p => p.name.toLowerCase() === name.toLowerCase());

        if (nameExists) {
            // Show validation warning
            const validationMessage = document.createElement('div');
            validationMessage.className = 'profile-name-validation warning';
            validationMessage.style.cssText = 'color: #f59e0b; font-size: 0.875rem; margin-top: 0.25rem;';

            // Generate suggestion
            const suggestion = await this.generateUniqueName(name);
            validationMessage.textContent = `Note: This name already exists. Consider using "${suggestion}" instead.`;

            this.profileNameInput.parentNode.appendChild(validationMessage);
        }
    }

    async goToCustomization() {
        if (!this.selectedTemplate) return;

        const template = window.ProfileTemplates.getProfileTemplate(this.selectedTemplate);

        // Generate unique name if template name already exists
        const uniqueName = await this.generateUniqueName(template.name);

        // Set default values from template (user can change these)
        this.profileNameInput.value = uniqueName;
        this.selectColor(template.avatarColor);
        this.selectIcon(template.avatarIcon || template.icon);

        // Show customization section
        document.querySelector('.template-selection').style.display = 'none';
        this.customizationSection.style.display = 'block';

        // Update footer buttons
        this.modalBack.style.display = 'inline-block';
        this.modalCreate.style.display = 'inline-block';

        // Focus on name input for easy editing
        setTimeout(() => {
            this.profileNameInput.focus();
            this.profileNameInput.select();
        }, 100);

        this.step = 'customize';
    }

    goToTemplateSelection() {
        // Show template selection
        document.querySelector('.template-selection').style.display = 'block';
        this.customizationSection.style.display = 'none';

        // Update footer buttons
        this.modalBack.style.display = 'none';
        this.modalCreate.style.display = 'none';

        this.step = 'template';
    }

    selectColor(color) {
        // Remove previous selection
        document.querySelectorAll('.color-option').forEach(option => {
            option.classList.remove('selected');
        });

        // Add selection to clicked color
        const selectedOption = document.querySelector(`[data-color="${color}"]`);
        if (selectedOption) {
            selectedOption.classList.add('selected');
        }

        this.selectedColor = color;
    }

    selectIcon(icon) {
        // Remove previous selection
        document.querySelectorAll('.icon-option').forEach(option => {
            option.classList.remove('selected');
        });

        // Add selection to clicked icon
        const selectedOption = document.querySelector(`[data-icon="${icon}"]`);
        if (selectedOption) {
            selectedOption.classList.add('selected');
        }

        this.selectedIcon = icon;
    }

    getIconEmoji(iconName) {
        const iconMap = {
            'home': '🏠',
            'briefcase': '💼',
            'palette': '🎨',
            'star': '⭐',
            'rocket': '🚀',
            'brain': '🧠',
            'lightbulb': '💡',
            'target': '🎯',
            'heart': '❤️',
            'crown': '👑',
            'diamond': '💎',
            'fire': '🔥'
        };
        return iconMap[iconName] || '⭐';
    }

    async createProfile() {
        if (!this.selectedTemplate || !this.profileNameInput.value.trim()) {
            return;
        }

        try {
            // Show loading state
            this.modalCreate.classList.add('loading');
            this.modalCreate.disabled = true;

            // Get template for defaults only
            const template = window.ProfileTemplates.getProfileTemplate(this.selectedTemplate);
            if (!template) {
                throw new Error('Failed to get template configuration');
            }

            // Get the actual user input values
            const customName = this.profileNameInput.value.trim();
            const customIcon = this.selectedIcon || template.avatarIcon || template.icon;
            const customColor = this.selectedColor || template.avatarColor;

            console.log('Creating profile with:', {
                name: customName,
                icon: customIcon,
                color: customColor,
                type: template.type
            });

            const profile = await this.app.profileManager.createProfile(
                customName,
                template.type,
                {
                    avatarColor: customColor,
                    avatarIcon: customIcon,
                    isDefault: false
                }
            );

            // Switch to new profile
            await this.app.switchToProfile(profile.id);

            // Apply template's default data if available
            if (template.defaultData && this.app.storage) {
                setTimeout(() => {
                    this.app.applyTemplateDefaultData(template.defaultData);
                }, 500);
            }

            this.app.updateStatus(`Created profile: ${profile.name} (${template.description})`);
            this.close();

        } catch (error) {
            console.error('Profile creation failed:', error);
            this.app.updateStatus(`Error: ${error.message}`);
        } finally {
            this.modalCreate.classList.remove('loading');
            this.modalCreate.disabled = false;
        }
    }
}

/**
 * Profile Management Modal
 * Handles profile editing, renaming, color/icon changes, and deletion
 */
class ProfileManagementModal {
    constructor(app) {
        this.app = app;
        this.profiles = [];
        this.currentProfileId = null;
        this.editingProfile = null;
        this.profileToDelete = null;

        this.initializeElements();
        this.attachEventListeners();
    }

    initializeElements() {
        // Management Modal
        this.modalOverlay = document.getElementById('profile-management-modal');
        this.modalClose = document.getElementById('management-modal-close');
        this.modalDone = document.getElementById('management-modal-done');
        this.profileList = document.getElementById('profile-management-list');

        // Edit Modal
        this.editModalOverlay = document.getElementById('profile-edit-modal');
        this.editModalClose = document.getElementById('edit-modal-close');
        this.editModalCancel = document.getElementById('edit-modal-cancel');
        this.editModalSave = document.getElementById('edit-modal-save');
        this.editProfileName = document.getElementById('edit-profile-name');
        this.editColorPicker = document.getElementById('edit-color-picker');
        this.editIconPicker = document.getElementById('edit-icon-picker');

        // Delete Modal
        this.deleteModalOverlay = document.getElementById('delete-confirmation-modal');
        this.deleteProfileName = document.getElementById('delete-profile-name');
        this.deleteCancel = document.getElementById('delete-cancel');
        this.deleteConfirm = document.getElementById('delete-confirm');

        // Import Modal
        this.importBtn = document.getElementById('import-profile-btn');
        this.importModalOverlay = document.getElementById('profile-import-modal');
        this.importModalClose = document.getElementById('import-modal-close');
        this.importModalCancel = document.getElementById('import-modal-cancel');
        this.importModalConfirm = document.getElementById('import-modal-confirm');
        this.importFileInput = document.getElementById('import-file-input');
        this.importFileSelect = document.getElementById('import-file-select');
        this.importFileName = document.getElementById('import-file-name');
        this.importPreview = document.getElementById('import-preview');
        this.importPreviewIcon = document.getElementById('import-preview-icon');
        this.importPreviewName = document.getElementById('import-preview-name');
        this.importPreviewType = document.getElementById('import-preview-type');
        this.importProfileName = document.getElementById('import-profile-name');
        this.importNameError = document.getElementById('import-name-error');

        this.importData = null;

        // Initialize color and icon options for edit modal
        this.initializeEditOptions();
    }

    attachEventListeners() {
        // Management Modal
        this.modalClose?.addEventListener('click', () => this.close());
        this.modalDone?.addEventListener('click', () => this.close());

        // Edit Modal
        this.editModalClose?.addEventListener('click', () => this.closeEditModal());
        this.editModalCancel?.addEventListener('click', () => this.closeEditModal());
        this.editModalSave?.addEventListener('click', () => this.saveProfileChanges());

        // Delete Modal
        this.deleteCancel?.addEventListener('click', () => this.closeDeleteModal());
        this.deleteConfirm?.addEventListener('click', () => this.confirmDelete());

        // Import Modal
        this.importBtn?.addEventListener('click', () => this.openImportModal());
        this.importModalClose?.addEventListener('click', () => this.closeImportModal());
        this.importModalCancel?.addEventListener('click', () => this.closeImportModal());
        this.importModalConfirm?.addEventListener('click', () => this.confirmImport());
        this.importFileSelect?.addEventListener('click', () => this.importFileInput?.click());
        this.importFileInput?.addEventListener('change', (e) => this.handleFileSelect(e));
        this.importProfileName?.addEventListener('input', () => this.validateImportName());

        // Click outside to close
        this.modalOverlay?.addEventListener('click', (e) => {
            if (e.target === this.modalOverlay) {
                this.close();
            }
        });

        this.editModalOverlay?.addEventListener('click', (e) => {
            if (e.target === this.editModalOverlay) {
                this.closeEditModal();
            }
        });

        this.deleteModalOverlay?.addEventListener('click', (e) => {
            if (e.target === this.deleteModalOverlay) {
                this.closeDeleteModal();
            }
        });
    }

    initializeEditOptions() {
        // Colors
        const colors = [
            '#10b981', '#3b82f6', '#8b5cf6', '#f59e0b', '#ef4444',
            '#06b6d4', '#84cc16', '#f97316', '#ec4899', '#6366f1'
        ];

        this.editColorPicker.innerHTML = '';
        colors.forEach(color => {
            const option = document.createElement('div');
            option.className = 'color-option';
            option.style.backgroundColor = color;
            option.dataset.color = color;
            option.addEventListener('click', () => this.selectEditColor(color));
            this.editColorPicker.appendChild(option);
        });

        // Icons
        const icons = [
            'home', 'briefcase', 'palette', 'rocket', 'brain', 'lightbulb',
            'heart', 'star', 'code', 'book', 'music', 'camera'
        ];

        const iconEmojis = {
            home: '🏠', briefcase: '💼', palette: '🎨', rocket: '🚀',
            brain: '🧠', lightbulb: '💡', heart: '❤️', star: '⭐',
            code: '💻', book: '📚', music: '🎵', camera: '📷'
        };

        this.editIconPicker.innerHTML = '';
        icons.forEach(icon => {
            const option = document.createElement('div');
            option.className = 'icon-option';
            option.dataset.icon = icon;
            option.textContent = iconEmojis[icon];
            option.addEventListener('click', () => this.selectEditIcon(icon));
            this.editIconPicker.appendChild(option);
        });
    }

    async open() {
        await this.loadProfiles();
        this.renderProfileList();
        this.modalOverlay?.classList.add('visible');
    }

    close() {
        this.modalOverlay?.classList.remove('visible');
    }

    async loadProfiles() {
        if (!this.app.profileManager) return;

        this.profiles = await this.app.profileManager.getUserProfiles();
        this.currentProfileId = this.app.profileManager.currentProfile?.id;
    }

    renderProfileList() {
        if (!this.profileList) return;

        this.profileList.innerHTML = '';

        this.profiles.forEach(profile => {
            const item = document.createElement('div');
            item.className = 'profile-management-item';
            if (profile.id === this.currentProfileId) {
                item.classList.add('current');
            }

            // Profile info section
            const info = document.createElement('div');
            info.className = 'profile-info';

            const avatar = document.createElement('div');
            avatar.className = 'profile-avatar-management';
            avatar.style.backgroundColor = profile.avatar_color || '#10b981';
            avatar.innerHTML = `<span>${this.app.getProfileIcon(profile.avatar_icon)}</span>`;

            const details = document.createElement('div');
            details.className = 'profile-details';

            const name = document.createElement('div');
            name.className = 'profile-name-display';
            name.textContent = profile.name;
            if (profile.id === this.currentProfileId) {
                name.innerHTML += '<span class="profile-current-badge">Current</span>';
            }

            const meta = document.createElement('div');
            meta.className = 'profile-meta';
            const createdDate = new Date(profile.created_at);
            meta.textContent = `Created ${createdDate.toLocaleDateString()}`;

            details.appendChild(name);
            details.appendChild(meta);
            info.appendChild(avatar);
            info.appendChild(details);

            // Actions section
            const actions = document.createElement('div');
            actions.className = 'profile-actions-group';

            const editBtn = document.createElement('button');
            editBtn.className = 'profile-action-btn';
            editBtn.textContent = 'Edit';
            editBtn.addEventListener('click', () => this.editProfile(profile));


            const deleteBtn = document.createElement('button');
            deleteBtn.className = 'profile-action-btn delete';
            deleteBtn.textContent = 'Delete';
            deleteBtn.disabled = this.profiles.length === 1;
            deleteBtn.addEventListener('click', () => this.deleteProfile(profile));

            actions.appendChild(editBtn);
            actions.appendChild(deleteBtn);

            item.appendChild(info);
            item.appendChild(actions);
            this.profileList.appendChild(item);
        });
    }

    editProfile(profile) {
        this.editingProfile = profile;

        // Set current values
        this.editProfileName.value = profile.name;

        // Clear previous selections
        this.editColorPicker.querySelectorAll('.color-option').forEach(opt => {
            opt.classList.remove('selected');
        });
        this.editIconPicker.querySelectorAll('.icon-option').forEach(opt => {
            opt.classList.remove('selected');
        });

        // Set selected color
        const colorOption = this.editColorPicker.querySelector(`[data-color="${profile.avatar_color}"]`);
        if (colorOption) {
            colorOption.classList.add('selected');
            this.selectedEditColor = profile.avatar_color;
        }

        // Set selected icon
        const iconOption = this.editIconPicker.querySelector(`[data-icon="${profile.avatar_icon}"]`);
        if (iconOption) {
            iconOption.classList.add('selected');
            this.selectedEditIcon = profile.avatar_icon;
        }

        this.editModalOverlay?.classList.add('visible');
    }

    closeEditModal() {
        this.editModalOverlay?.classList.remove('visible');
        this.editingProfile = null;
    }

    selectEditColor(color) {
        this.editColorPicker.querySelectorAll('.color-option').forEach(opt => {
            opt.classList.remove('selected');
        });

        const option = this.editColorPicker.querySelector(`[data-color="${color}"]`);
        if (option) {
            option.classList.add('selected');
            this.selectedEditColor = color;
        }
    }

    selectEditIcon(icon) {
        this.editIconPicker.querySelectorAll('.icon-option').forEach(opt => {
            opt.classList.remove('selected');
        });

        const option = this.editIconPicker.querySelector(`[data-icon="${icon}"]`);
        if (option) {
            option.classList.add('selected');
            this.selectedEditIcon = icon;
        }
    }

    async saveProfileChanges() {
        if (!this.editingProfile || !this.app.profileManager) return;

        const newName = this.editProfileName.value.trim();
        if (!newName) {
            alert('Profile name cannot be empty');
            return;
        }

        // Check for duplicate names (excluding current profile)
        const duplicate = this.profiles.find(p =>
            p.name.toLowerCase() === newName.toLowerCase() &&
            p.id !== this.editingProfile.id
        );

        if (duplicate) {
            alert('A profile with this name already exists');
            return;
        }

        try {
            this.editModalSave.disabled = true;
            this.editModalSave.textContent = 'Saving...';

            const updates = {
                name: newName,
                avatar_color: this.selectedEditColor || this.editingProfile.avatar_color,
                avatar_icon: this.selectedEditIcon || this.editingProfile.avatar_icon
            };

            await this.app.profileManager.updateProfile(this.editingProfile.id, updates);

            // Reload profiles and refresh UI
            await this.loadProfiles();
            this.renderProfileList();

            // Update main UI if this was the current profile
            if (this.editingProfile.id === this.currentProfileId) {
                this.app.updateProfileUI({
                    ...this.editingProfile,
                    ...updates
                });
            }

            // Update dropdown
            await this.app.updateProfileDropdown();

            this.closeEditModal();
        } catch (error) {
            console.error('Failed to update profile:', error);
            alert('Failed to update profile. Please try again.');
        } finally {
            this.editModalSave.disabled = false;
            this.editModalSave.textContent = 'Save Changes';
        }
    }

    async exportProfile(profile) {
        try {
            // Get the profile data
            const exportData = await this.app.profileManager.exportProfile(profile.id);

            // Add additional metadata
            exportData.version = '1.0';
            exportData.profileMetadata = {
                ...exportData.profileMetadata,
                avatar_color: profile.avatar_color || '#10b981',
                avatar_icon: profile.avatar_icon || 'home'
            };

            // Create download
            const dataStr = JSON.stringify(exportData, null, 2);
            const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);

            const exportFileDefaultName = `protocol-memory-${profile.name.toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().split('T')[0]}.json`;

            const linkElement = document.createElement('a');
            linkElement.setAttribute('href', dataUri);
            linkElement.setAttribute('download', exportFileDefaultName);
            linkElement.click();

            console.log(`✨ Profile "${profile.name}" exported successfully`);
        } catch (error) {
            console.error('Failed to export profile:', error);
            alert('Failed to export profile. Please try again.');
        }
    }

    deleteProfile(profile) {
        this.profileToDelete = profile;
        this.deleteProfileName.textContent = profile.name;

        // If this is a public profile, show enhanced warning
        const deleteWarning = document.getElementById('delete-profile-warning');
        if (profile.is_public && profile.public_username) {
            if (deleteWarning) {
                deleteWarning.innerHTML = `
                    <p><strong>⚠️ This profile is currently PUBLIC</strong></p>
                    <p>Public URL: <code>protocolmemory.com/u/${profile.public_username}</code></p>
                    <p>Deleting it will:</p>
                    <ul style="margin-left: 20px; text-align: left;">
                        <li>Remove your public profile from the web</li>
                        <li>Free up the username "${profile.public_username}"</li>
                        <li>Allow you to make a different profile public</li>
                    </ul>
                `;
                deleteWarning.style.display = 'block';
            }
        } else {
            if (deleteWarning) {
                deleteWarning.style.display = 'none';
            }
        }

        this.deleteModalOverlay?.classList.add('visible');
    }

    closeDeleteModal() {
        this.deleteModalOverlay?.classList.remove('visible');
        this.profileToDelete = null;
    }

    async confirmDelete() {
        if (!this.profileToDelete || !this.app.profileManager) return;

        try {
            this.deleteConfirm.disabled = true;
            this.deleteConfirm.textContent = 'Deleting...';

            const wasPublic = this.profileToDelete.is_public;
            const publicUsername = this.profileToDelete.public_username;

            await this.app.profileManager.deleteProfile(this.profileToDelete.id);

            // Reload profiles and refresh UI
            await this.loadProfiles();
            this.renderProfileList();

            // Update dropdown
            await this.app.updateProfileDropdown();

            this.closeDeleteModal();

            // Show success message
            if (wasPublic && publicUsername) {
                this.app.updateStatus(`✅ Public profile deleted. Username "${publicUsername}" is now available. You can make another profile public.`);
            } else {
                this.app.updateStatus('✅ Profile deleted');
            }
        } catch (error) {
            console.error('Failed to delete profile:', error);
            alert(error.message || 'Failed to delete profile. Please try again.');
        } finally {
            this.deleteConfirm.disabled = false;
            this.deleteConfirm.textContent = 'Delete';
        }
    }

    // Import Modal Methods
    openImportModal() {
        this.importModalOverlay?.classList.add('visible');
        this.resetImportModal();
    }

    closeImportModal() {
        this.importModalOverlay?.classList.remove('visible');
        this.resetImportModal();
    }

    resetImportModal() {
        this.importData = null;
        this.importFileInput.value = '';
        this.importFileName.textContent = '';
        this.importPreview.style.display = 'none';
        this.importProfileName.value = '';
        this.importNameError.textContent = '';
        this.importModalConfirm.disabled = true;
    }

    handleFileSelect(event) {
        const file = event.target.files[0];
        if (!file) return;

        if (!file.name.endsWith('.json')) {
            alert('Please select a JSON file');
            this.importFileInput.value = '';
            return;
        }

        this.importFileName.textContent = file.name;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = JSON.parse(e.target.result);
                this.validateAndPreviewImport(data);
            } catch (error) {
                alert('Invalid JSON file. Please select a valid Protocol Memory export file.');
                this.resetImportModal();
            }
        };
        reader.readAsText(file);
    }

    validateAndPreviewImport(data) {
        // Validate structure
        if (!data.profileMetadata || !data.data) {
            alert('Invalid profile format. Please select a valid Protocol Memory export file.');
            this.resetImportModal();
            return;
        }

        this.importData = data;

        // Show preview
        this.importPreview.style.display = 'block';
        this.importPreviewIcon.textContent = this.app.getProfileIcon(data.profileMetadata.avatar_icon || data.profileMetadata.icon || 'home');
        this.importPreviewIcon.style.backgroundColor = data.profileMetadata.avatar_color || data.profileMetadata.color || '#10b981';
        this.importPreviewName.textContent = data.profileMetadata.name || 'Unknown Profile';
        this.importPreviewType.textContent = `Type: ${data.profileMetadata.type || 'custom'}`;

        // Set suggested name
        this.importProfileName.value = this.generateImportName(data.profileMetadata.name);
        this.validateImportName();
    }

    generateImportName(baseName) {
        const existingNames = this.profiles.map(p => p.name.toLowerCase());
        let name = baseName;
        let counter = 1;

        while (existingNames.includes(name.toLowerCase())) {
            name = `${baseName} (${counter})`;
            counter++;
        }

        return name;
    }

    async validateImportName() {
        const name = this.importProfileName.value.trim();

        if (!name) {
            this.importNameError.textContent = 'Name is required';
            this.importModalConfirm.disabled = true;
            return false;
        }

        const existingNames = this.profiles.map(p => p.name.toLowerCase());
        if (existingNames.includes(name.toLowerCase())) {
            this.importNameError.textContent = 'A profile with this name already exists';
            this.importModalConfirm.disabled = true;
            return false;
        }

        this.importNameError.textContent = '';
        this.importModalConfirm.disabled = false;
        return true;
    }

    async confirmImport() {
        if (!this.importData || !await this.validateImportName()) return;

        try {
            this.importModalConfirm.disabled = true;
            this.importModalConfirm.textContent = 'Importing...';

            const profileName = this.importProfileName.value.trim();
            const profileType = this.importData.profileMetadata.type || 'custom';

            // Create new profile
            const newProfile = await this.app.profileManager.createProfile(profileName, profileType, {
                avatarColor: this.importData.profileMetadata.avatar_color || this.importData.profileMetadata.color || '#10b981',
                avatarIcon: this.importData.profileMetadata.avatar_icon || this.importData.profileMetadata.icon || 'home'
            });

            // Switch to new profile to load data
            await this.app.profileManager.switchProfile(newProfile.id);

            // Import the data
            const importSuccess = this.app.profileManager.storageManager.legacyStorage.import(this.importData.data, true);

            if (importSuccess) {
                // Save the imported data
                await this.app.profileManager.storageManager.save();

                // Reload profiles and refresh UI
                await this.loadProfiles();
                this.renderProfileList();
                await this.app.updateProfileDropdown();

                // Update main UI
                this.app.updateProfileUI(newProfile);

                this.closeImportModal();
                console.log(`✨ Profile "${profileName}" imported successfully`);
            } else {
                throw new Error('Failed to import profile data');
            }
        } catch (error) {
            console.error('Import failed:', error);
            alert('Failed to import profile. Please try again.');
        } finally {
            this.importModalConfirm.disabled = false;
            this.importModalConfirm.textContent = 'Import Profile';
        }
    }
}

// Start the app when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        window.ProtocolMemoryApp = new App();

        // Initialize theme manager
        const themeManager = new window.ThemeManager();

        // Wire up theme toggle button
        const themeToggle = document.getElementById('theme-toggle');
        if (themeToggle) {
            themeToggle.addEventListener('click', () => {
                themeManager.toggle();
            });
        }

        // Show welcome modal for first-time visitors
        if (window.welcomeModal && window.welcomeModal.constructor.shouldShow()) {
            setTimeout(() => {
                window.welcomeModal.show();
            }, 500);
        }
    });
} else {
    window.ProtocolMemoryApp = new App();

    // Initialize theme manager
    const themeManager = new window.ThemeManager();

    // Wire up theme toggle button
    const themeToggle = document.getElementById('theme-toggle');
    if (themeToggle) {
        themeToggle.addEventListener('click', () => {
            themeManager.toggle();
        });
    }

    // Show welcome modal for first-time visitors
    if (window.welcomeModal && window.welcomeModal.constructor.shouldShow()) {
        setTimeout(() => {
            window.welcomeModal.show();
        }, 500);
    }
}