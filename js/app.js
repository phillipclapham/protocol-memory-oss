// Protocol Memory - Main Application Controller

/**
 * SESSION 22G.3: Gravatar Helper
 * Generates Gravatar URLs from email addresses using SHA-256 hashing
 */
class GravatarHelper {
    static async getAvatarUrl(email, size = 256, defaultImage = 'identicon') {
        if (!email || typeof email !== 'string') {
            return null;
        }

        const normalized = email.toLowerCase().trim();
        const hash = await this.sha256(normalized);
        return `https://www.gravatar.com/avatar/${hash}?s=${size}&d=${defaultImage}`;
    }

    static async sha256(string) {
        const msgBuffer = new TextEncoder().encode(string);
        const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
        return hashHex;
    }
}

class App {
    constructor() {
        // Initialize modules
        this.storage = new window.ProtocolStorageManager();
        this.profileManager = new window.ProfileManager();
        this.publicProfilesManager = new window.PublicProfilesManager();

        // Expose profileManager globally (needed by render methods)
        window.profileManager = this.profileManager;

        // Connect managers
        this.profileManager.setStorageManager(this.storage);
        this.publicProfilesManager.setProfileManager(this.profileManager);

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
        this.fullyInitialized = false; // SESSION 22D Part 8: Track if init completed (for magic link auth)
        this.isLoggingOut = false; // SESSION 22D Part 8: Prevent recursive logout calls
        this.chatManager = null; // Phase 6B: AI Chat system
        this.chatUI = null; // Phase 6B-B2: Chat UI

        // Update drawer two-screen flow state (Dec 28, 2025)
        this.updateDrawerInputScreen = null;
        this.updateDrawerPreviewScreen = null;
        this.updateDrawerBackBtn = null;
        this.updateDrawerTitle = null;
        this.updatePreviewBody = null;
        this.pendingWrapParseResult = null; // Stores parsed result until user confirms apply
        this.pendingWrapContent = null; // Original wrap content for re-parsing if needed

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
        this.copyPrompt = this.copyPrompt.bind(this);
        this.exportContext = this.exportContext.bind(this);
        this.importContext = this.importContext.bind(this);
        this.parseResponse = this.parseResponse.bind(this);
        this.switchMode = this.switchMode.bind(this);

        // Update drawer two-screen flow bindings (Dec 28, 2025)
        this.showWrapPreview = this.showWrapPreview.bind(this);
        this.showUpdateInput = this.showUpdateInput.bind(this);
        this.applyPendingWrap = this.applyPendingWrap.bind(this);
        this.closeUpdateDrawer = this.closeUpdateDrawer.bind(this);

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

        // SESSION 22D: Require authentication FIRST (no demo mode)
        // Load auth module early to check session
        try {
            const { AuthManager } = await import('./auth.js');
            this.authManager = new AuthManager();

            // SESSION 22D Part 8: Set up auth state listener BEFORE checking session
            // This catches SIGNED_IN events when magic link tokens are processed
            this.authManager.onAuthStateChange(async (event, session) => {
                if (event === 'SIGNED_OUT') {
                    // SESSION 22D Part 8: Only handle SIGNED_OUT if:
                    // 1. App is fully initialized (not during load/reload)
                    // 2. We're not already logging out (prevent recursion)
                    if (this.fullyInitialized && !this.isLoggingOut) {
                        sessionStorage.removeItem('pm_auth_reload'); // Clear flag on logout
                        await this.handleLogout();
                    } else {
                        console.log('⏸️ Ignoring SIGNED_OUT event (app not ready or already logging out)');
                    }
                } else if (event === 'SIGNED_IN') {
                    // Check if we just reloaded for auth (prevents infinite loop)
                    const justReloaded = sessionStorage.getItem('pm_auth_reload');

                    if (justReloaded) {
                        // We just reloaded - clear flag and let initialization continue
                        sessionStorage.removeItem('pm_auth_reload');
                        console.log('✅ Auth reload complete, continuing initialization');
                        return;
                    }

                    // Check for pending notification preference (from signup)
                    const pendingPref = localStorage.getItem('pending-notification-preference');
                    if (pendingPref === 'true' && session) {
                        try {
                            // Store notification preference in user metadata
                            await supabase.auth.updateUser({
                                data: {
                                    notify_on_launch: true,
                                    subscribed_at: new Date().toISOString()
                                }
                            });
                            localStorage.removeItem('pending-notification-preference');
                            console.log('✅ Launch notification preference saved');
                        } catch (error) {
                            console.error('Failed to save notification preference:', error);
                            // Don't block auth flow if this fails
                        }
                    }

                    // Check if we're in partial initialization state (no session when init started)
                    if (!this.fullyInitialized) {
                        // Magic link auth completed but app not initialized - reload once
                        console.log('✅ Authentication completed via magic link, reloading...');
                        sessionStorage.setItem('pm_auth_reload', 'true');
                        // Small delay to let Supabase save tokens to localStorage
                        setTimeout(() => {
                            window.location.reload();
                        }, 100);
                    } else {
                        // Session 13c: Re-authentication while app running (e.g., session expired)
                        // Set user ID and migrate any legacy keys
                        if (window.ApiKeyManager && session?.user?.id) {
                            window.ApiKeyManager.setUserId(session.user.id);
                            window.ApiKeyManager.migrateKeys();
                        }
                    }
                }
            });

            const session = await this.authManager.getSession();
            if (!session) {
                // No session - require authentication to use app
                console.log('🔒 Authentication required to use Protocol Memory');
                this.updateStatus('Please sign in to continue');

                // Show sign-in modal
                setTimeout(() => {
                    this.showSignInModal();
                }, 500);

                // Bind auth events so sign-in modal works
                this.bindAuthEvents();

                // STOP HERE - don't initialize app until authenticated
                return;
            }

            // User is authenticated - continue with initialization
            console.log('✅ Session validated, initializing app...');
            this.updateStatus('Initializing...');

            // Session 13c: Set user ID on ApiKeyManager and migrate legacy keys
            if (window.ApiKeyManager && session.user?.id) {
                window.ApiKeyManager.setUserId(session.user.id);
                window.ApiKeyManager.migrateKeys();
            }

        } catch (error) {
            console.error('❌ Auth initialization failed:', error);
            this.updateStatus('Authentication error - please refresh');
            return;
        }

        // AUTHENTICATED INITIALIZATION CONTINUES HERE
        // No demo mode - we now have a real session

        // Update prompt engine with current data (will be loaded from cloud)
        this.promptEngine.data = this.storage.data;

        // Migrate old about_public/about_private fields to additionalContext
        await this.migratePublicPrivateFields();

        // Set up event listeners
        this.bindEvents();
        
        // Set up auto-save
        this.setupAutoSave();

        // NEW (Session 22K.1): Set up relationship field edit handlers
        this.storage.setupRelationshipEditHandlers();

        // Phase 6B: Initialize ChatManager and ChatUI
        if (window.ChatManager) {
            this.chatManager = new window.ChatManager();
            window.chatManager = this.chatManager;
            console.log('💬 ChatManager initialized');

            // Initialize ChatUI after ChatManager
            if (window.ChatUI) {
                this.chatUI = new window.ChatUI(this.chatManager);
                this.chatUI.init();
                window.chatUI = this.chatUI;
                console.log('💬 ChatUI initialized');
            }
        }

        // Initialize mobile navigation active state
        this.initializeMobileNav();

        // Initialize conversation seeds manager
        this.seedsManager = new ConversationSeedsManager();
        this.seedsManager.storageManager = this.storage;

        // Initialize conversation seeds UI
        this.seedsUI = new ConversationSeedsUI();
        this.seedsUI.seedsManager = this.seedsManager;
        window.seedsUI = this.seedsUI;

        // Initialize public profile UI
        this.publicProfileUI = new window.PublicProfileUI(this);

        // Initialize conversation seeds
        this.initConversationSeeds();

        // Initialize responsive energy button text handling
        this.setupEnergyButtonResponsive();

        // Note: Energy trends and history are initialized after data loads from cloud (see below)

        // Initialize profile creation modal
        this.initProfileModal();

        // SESSION 22D: Inline authenticated initialization (no initAuth() call needed)
        // We already validated session at the start of init()
        const session = await this.authManager.getSession();

        // Set sessions on managers
        this.profileManager.setSession(session);
        this.publicProfilesManager.setSession(session);

        // SESSION 22D NOTE: storage.setMode() will be removed in Part 2
        // For now, keep it to avoid breaking changes mid-refactor
        await this.storage.setMode('cloud', session);

        // Connect ModelSettings to storage manager for cloud sync (Jan 6, 2026)
        // Must happen before profile init so settings load from metadata.modelSettings
        if (window.modelSettings) {
            window.modelSettings.setStorageManager(this.storage);
        }

        // Initialize profiles for authenticated user (loads from cloud)
        const profileInitialized = await this.profileManager.initializeForUser();

        // Update UI with restored profile
        const currentProfile = this.profileManager.getCurrentProfile();
        if (currentProfile) {
            this.updateProfileUI(currentProfile);
        }

        // Set session on ContextManager
        if (window.ContextManager) {
            window.ContextManager.setSession(session);
        }

        // Reload context categories
        if (window.contextUI) {
            await window.contextUI.reloadCategories();
            console.log('📚 Context categories loaded');
        }

        // SESSION 22D.10: Refresh energy timestamp after cloud data loads
        this.updateEnergyTimestamp();
        this.updateEnergyHistorySummary();

        // NEW (Session 22K.1): Populate relationship tab after data loads
        if (this.storage.data.relationship) {
            this.storage.populateRelationshipTab();
        }

        // Reload public profile UI
        if (this.publicProfileUI) {
            await this.publicProfileUI.loadPublicSettings();
            console.log('🔄 Public profile UI loaded');
        }

        if (profileInitialized) {
            this.updateStatus('Profile loaded - data synced');
        } else {
            this.updateStatus('Loaded from cloud storage');
        }

        // SESSION 22D Part 8: Auth state listener moved earlier (line 86-95)
        // No longer needed here - already set up before session check

        // Initialize persona system for cognitive mode selector
        if (window.PersonaPresets && window.PersonaPresets.initializePersonaSystem) {
            window.PersonaPresets.initializePersonaSystem();
        }

        // Initialize profile purpose system
        if (window.ProfileTemplates && window.ProfileTemplates.initializeTemplateSystem) {
            window.ProfileTemplates.initializeTemplateSystem();
        }
        this.bindAuthEvents();  // Bind auth UI events

        // Initialize profile switching
        this.initProfileSwitching();

        this.updateStatus('Ready');

        // SESSION 22D Part 8: Show UI after successful authenticated initialization
        // 1. Hide sign-in modal (if visible)
        if (window.signInModal && window.signInModal.overlay.style.display !== 'none') {
            window.signInModal.close();
            console.log('🚪 Sign-in modal closed after successful auth');
        }

        // 2. Show main content (profile-wrapper)
        const profileWrapper = document.querySelector('.profile-wrapper');
        if (profileWrapper) {
            profileWrapper.style.display = 'block';
            console.log('✨ Main UI shown after successful auth');
        }

        // 3. Update auth bar to show authenticated state
        const authSession = await this.authManager.getSession();
        if (authSession) {
            this.updateAuthBar(authSession);
            console.log('🔄 Auth bar updated with user email');
        }

        // SESSION 22D Part 8: Start background polling for multi-device sync
        if (this.storage && this.storage.startBackgroundPolling) {
            this.storage.startBackgroundPolling();
            console.log('🔄 Multi-device sync polling started');
        }

        // Mark initialization as complete
        this.fullyInitialized = true;

        // Phase 6B D-Wrap-3: Check for pending wraps and show toast if found
        this.checkPendingWraps();

        // Session 23: Handle Stripe checkout callback (success/cancel)
        this.handleCheckoutCallback();

        // Part 8: Dispatch ready event for hero state management
        // Includes flag for whether user has meaningful data (for empty vs ready state)
        const hasUserData = this.storage?.data?.base?.identity?.identity?.trim()?.length > 0;
        document.dispatchEvent(new CustomEvent('protocolmemory:ready', {
            detail: { hasUserData }
        }));
        console.log('✅ App ready, dispatching event', { hasUserData });
    }

    // SESSION 22D: Defensive logout - always works even if Supabase fails
    async handleLogout() {
        // SESSION 22D Part 8: Prevent recursive logout calls
        if (this.isLoggingOut) {
            console.log('⏸️ Logout already in progress, skipping');
            return;
        }
        this.isLoggingOut = true;

        console.log('👋 Signing out...');
        try {
            await this.authManager.signOut();
            console.log('✅ Supabase signout successful');
        } catch (error) {
            console.warn('⚠️ Supabase signout failed (session may be expired):', error.message);
        } finally {
            // ALWAYS clean up local state, even if Supabase fails
            this.forceLocalLogout();
        }
    }

    // SESSION 22D: Force local logout - clean up UI even if server fails
    forceLocalLogout() {
        console.log('🧹 Cleaning up local session...');

        // Clear sessions from all managers
        this.profileManager.setSession(null);
        this.publicProfilesManager.setSession(null);
        if (this.storage.setSession) {
            this.storage.setSession(null);
        }

        // SESSION 22D Part 8: Stop background polling on logout
        if (this.storage && this.storage.stopBackgroundPolling) {
            this.storage.stopBackgroundPolling();
            console.log('⏸️ Background polling stopped on logout');
        }

        // Update UI
        this.updateStatus('Signed out');
        const profileWrapper = document.querySelector('.profile-wrapper');
        if (profileWrapper) {
            profileWrapper.style.display = 'none';
        }

        // Reload for fresh start
        console.log('🔄 Reloading for fresh start...');
        setTimeout(() => window.location.reload(), 100);
    }

    // =========================================================================
    // Phase 6B D-Wrap-3: Pending Wrap Check
    // =========================================================================

    /**
     * Check for pending wraps on app init and show toast if found
     * Checks localStorage first (fast), then Supabase (cross-device)
     */
    async checkPendingWraps() {
        // Skip if no ChatManager
        if (!this.chatManager) {
            console.log('💾 No ChatManager, skipping pending wrap check');
            return;
        }

        // 1. Check localStorage first (same-device, fast)
        try {
            const stored = localStorage.getItem('pm-pending-wrap');
            if (stored) {
                const pendingData = JSON.parse(stored);
                const currentProfileId = this.storage?.currentProfileId;

                // Only show if it's for the current profile
                if (pendingData.profileId === currentProfileId && pendingData.conversationId) {
                    console.log('💾 Found pending wrap in localStorage:', pendingData.conversationId);
                    this.showPendingWrapToast(pendingData.conversationId, 'localStorage');
                    return;
                }
            }
        } catch (e) {
            console.warn('💾 Error checking localStorage for pending wrap:', e);
        }

        // 2. Check Supabase (cross-device fallback)
        try {
            const result = await this.chatManager.getPendingWrapConversations();
            if (result.success && result.conversations?.length > 0) {
                // Show toast for most recent pending wrap
                const conv = result.conversations[0];
                console.log('💾 Found pending wrap in Supabase:', conv.id, conv.title);
                this.showPendingWrapToast(conv.id, 'supabase', conv.title);
            }
        } catch (e) {
            console.warn('💾 Error checking Supabase for pending wraps:', e);
        }
    }

    /**
     * Show toast notification for pending wrap with View/Dismiss actions
     * @param {string} conversationId - The conversation with pending wrap
     * @param {string} source - 'localStorage' or 'supabase'
     * @param {string} [title] - Optional conversation title (from Supabase)
     */
    showPendingWrapToast(conversationId, source, title = null) {
        // Remove any existing pending wrap toast
        const existing = document.querySelector('.pending-wrap-toast');
        if (existing) existing.remove();

        // Create toast element
        const toast = document.createElement('div');
        toast.className = 'pending-wrap-toast toast-notification';

        // Create content
        const displayTitle = title ? `"${title.substring(0, 30)}${title.length > 30 ? '...' : ''}"` : 'a conversation';
        const message = document.createElement('span');
        message.className = 'pending-wrap-message';
        message.textContent = `💾 Unsaved session wrap in ${displayTitle}`;

        // Create button container
        const buttons = document.createElement('div');
        buttons.className = 'pending-wrap-buttons';

        // View button
        // BUG FIX (Dec 29, 2025): Use addEventListener instead of onclick for reliability
        const viewBtn = document.createElement('button');
        viewBtn.className = 'pending-wrap-btn pending-wrap-btn--view';
        viewBtn.textContent = 'View';
        viewBtn.type = 'button';  // Prevent form submission behavior

        // Capture reference for closure
        const chatUI = this.chatUI;

        viewBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            e.stopPropagation();

            toast.classList.remove('visible');
            setTimeout(() => toast.remove(), 300);

            // Switch to chat mode using the global hero mode toggle
            if (window.setHeroMode) {
                window.setHeroMode('chat');
            }

            // Load the conversation
            if (chatUI) {
                await chatUI.loadConversation(conversationId);
            }
        });

        // Dismiss button
        const dismissBtn = document.createElement('button');
        dismissBtn.className = 'pending-wrap-btn pending-wrap-btn--dismiss';
        dismissBtn.textContent = 'Dismiss';
        dismissBtn.type = 'button';
        const chatManager = this.chatManager;

        dismissBtn.addEventListener('click', async () => {
            toast.classList.remove('visible');
            setTimeout(() => toast.remove(), 300);

            // Clear pending wrap
            try { localStorage.removeItem('pm-pending-wrap'); } catch {}
            if (chatManager) {
                await chatManager.clearPendingWrap(conversationId);
            }
        });

        buttons.appendChild(viewBtn);
        buttons.appendChild(dismissBtn);

        toast.appendChild(message);
        toast.appendChild(buttons);
        document.body.appendChild(toast);

        // Trigger animation
        setTimeout(() => toast.classList.add('visible'), 10);

        // Auto-dismiss after 15 seconds if not interacted with
        setTimeout(() => {
            if (toast.parentNode) {
                toast.classList.remove('visible');
                setTimeout(() => toast.remove(), 300);
            }
        }, 15000);
    }

    // Session 23: Handle Stripe checkout callback from URL params
    handleCheckoutCallback() {
        const params = new URLSearchParams(window.location.search);
        const checkoutStatus = params.get('checkout');

        if (!checkoutStatus) return;

        // Clean up URL params (remove checkout status)
        const url = new URL(window.location);
        url.searchParams.delete('checkout');
        url.searchParams.delete('session_id');
        window.history.replaceState({}, '', url.pathname + url.search);

        if (checkoutStatus === 'success') {
            console.log('🎉 Checkout success detected');

            // Track subscription success
            if (window.Analytics) {
                window.Analytics.trackSubscriptionSuccess();
            }

            // Session 24: Show welcome modal instead of toast
            setTimeout(() => {
                window.welcomeProModal?.show();
            }, 500);

            // Refresh profile usage info (tier should be updated via webhook)
            if (this.profileManager?.getProfileUsage) {
                this.profileManager.getProfileUsage().then(usage => {
                    console.log('📊 Updated tier info:', usage);
                });
            }

            // Update subscription UI to reflect Pro status
            this.updateSubscriptionUI();
        } else if (checkoutStatus === 'canceled') {
            console.log('⏸️ Checkout canceled');
            this.showToast('Checkout canceled. No charges made.', 3000);
        }
    }

    // Session 23/24: Update subscription-related UI elements
    async updateSubscriptionUI() {
        if (!window.stripeManager) {
            console.log('⏸️ StripeManager not loaded yet');
            return;
        }

        try {
            const isPro = await window.stripeManager.isPro();

            // Pro users: show Manage Subscription
            const manageSubBtn = document.getElementById('manage-subscription');
            const subDivider = document.querySelector('.subscription-divider');
            if (manageSubBtn) {
                manageSubBtn.style.display = isPro ? 'flex' : 'none';
            }
            if (subDivider) {
                subDivider.style.display = isPro ? 'block' : 'none';
            }

            // Session 24: Free users: show Upgrade to Pro
            const upgradeBtn = document.getElementById('settings-upgrade');
            const upgradeDivider = document.querySelector('.upgrade-divider');
            if (upgradeBtn) {
                upgradeBtn.style.display = isPro ? 'none' : 'flex';
            }
            if (upgradeDivider) {
                upgradeDivider.style.display = isPro ? 'none' : 'block';
            }

            console.log('💎 Subscription UI updated:', isPro ? 'Pro' : 'Free');
        } catch (error) {
            console.error('Failed to update subscription UI:', error);
        }
    }

    // Session 24: Set up upgrade button click handler
    setupUpgradeButton() {
        const upgradeBtn = document.getElementById('settings-upgrade');
        if (upgradeBtn) {
            upgradeBtn.addEventListener('click', () => {
                // Close settings menu
                const settingsMenu = document.getElementById('settings-menu');
                if (settingsMenu) {
                    settingsMenu.style.display = 'none';
                }
                // Show upgrade modal
                window.upgradeModal?.show();
            });
        }
    }

    // Bind all event listeners
    bindEvents() {
        // Button events
        const generateBtn = document.getElementById('generate-prompt');
        if (generateBtn) {
            generateBtn.addEventListener('click', this.generatePrompt);
        }

        const copyBtn = document.getElementById('copy-prompt');
        if (copyBtn) {
            copyBtn.addEventListener('click', this.copyPrompt);
        }
        
        // Download My Data button (GDPR export)
        const backupBtn = document.getElementById('backup-everything');
        if (backupBtn) {
            backupBtn.addEventListener('click', () => this.backupEverything());
        }

        // Profile History button (Rollback UI - Settings menu entry point)
        const profileHistoryBtn = document.getElementById('settings-profile-history');
        if (profileHistoryBtn) {
            profileHistoryBtn.addEventListener('click', () => {
                // Close settings menu first
                const settingsMenu = document.getElementById('settings-menu');
                if (settingsMenu) settingsMenu.style.display = 'none';
                this.openHistoryDrawer();
            });
        }

        // Profile History button (Rollback UI - Relationship tab entry point)
        const historyBtn = document.getElementById('history-btn');
        if (historyBtn) {
            historyBtn.addEventListener('click', () => this.openHistoryDrawer());
        }

        // History drawer close handlers
        const historyDrawer = document.getElementById('history-drawer');
        if (historyDrawer) {
            // Close button and backdrop
            historyDrawer.querySelectorAll('[data-close-drawer]').forEach(el => {
                el.addEventListener('click', () => this.closeHistoryDrawer());
            });
        }

        // Phase 3: History preview event handlers
        const historyBack = document.getElementById('history-back');
        if (historyBack) {
            historyBack.addEventListener('click', () => this.hideSnapshotPreview());
        }

        // Phase 3: Toggle buttons (Snapshot/Current)
        const toggleBtns = document.querySelectorAll('.history-toggle__btn');
        toggleBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const viewMode = btn.dataset.view;
                this.handlePreviewToggle(viewMode);
            });
        });

        // Phase 3: Restore button in preview
        const previewRestoreBtn = document.getElementById('preview-restore-btn');
        if (previewRestoreBtn) {
            previewRestoreBtn.addEventListener('click', () => this.restoreFromPreview());
        }

        // Phase 4: Delete button in preview
        const previewDeleteBtn = document.getElementById('preview-delete-btn');
        if (previewDeleteBtn) {
            previewDeleteBtn.addEventListener('click', () => this.deleteFromPreview());
        }

        // Phase 4: Snapshot delete modal buttons
        const snapshotDeleteConfirm = document.getElementById('snapshot-delete-confirm');
        const snapshotDeleteCancel = document.getElementById('snapshot-delete-cancel');
        if (snapshotDeleteConfirm) {
            snapshotDeleteConfirm.addEventListener('click', () => this.executeSnapshotDelete());
        }
        if (snapshotDeleteCancel) {
            snapshotDeleteCancel.addEventListener('click', () => this.cancelSnapshotDelete());
        }

        // Phase 4: Close modal on backdrop click
        const snapshotDeleteModal = document.getElementById('snapshot-delete-modal');
        if (snapshotDeleteModal) {
            snapshotDeleteModal.addEventListener('click', (e) => {
                if (e.target === snapshotDeleteModal) {
                    this.cancelSnapshotDelete();
                }
            });
        }

        // Dec 2025: Manage History (Bulk Delete)
        const manageHistoryToggle = document.getElementById('history-manage-toggle');
        if (manageHistoryToggle) {
            manageHistoryToggle.addEventListener('click', () => this.toggleManageHistoryOptions());
        }

        const deleteOldHistoryBtn = document.getElementById('delete-old-history-btn');
        if (deleteOldHistoryBtn) {
            deleteOldHistoryBtn.addEventListener('click', () => this.confirmBulkHistoryDelete('old'));
        }

        const deleteAllHistoryBtn = document.getElementById('delete-all-history-btn');
        if (deleteAllHistoryBtn) {
            deleteAllHistoryBtn.addEventListener('click', () => this.confirmBulkHistoryDelete('all'));
        }

        // Dec 2025: Bulk history delete modal buttons
        const bulkDeleteConfirm = document.getElementById('bulk-delete-confirm');
        const bulkDeleteCancel = document.getElementById('bulk-delete-cancel');
        if (bulkDeleteConfirm) {
            bulkDeleteConfirm.addEventListener('click', () => this.executePendingBulkDelete());
        }
        if (bulkDeleteCancel) {
            bulkDeleteCancel.addEventListener('click', () => this.cancelBulkHistoryDelete());
        }

        // Close bulk delete modal on backdrop click
        const bulkDeleteModal = document.getElementById('bulk-history-delete-modal');
        if (bulkDeleteModal) {
            bulkDeleteModal.addEventListener('click', (e) => {
                if (e.target === bulkDeleteModal) {
                    this.cancelBulkHistoryDelete();
                }
            });
        }

        // NOTE: Restore functionality removed - cloud sync is the backup

        // Session 23: Manage Subscription button (Pro users only)
        const manageSubBtn = document.getElementById('manage-subscription');
        if (manageSubBtn) {
            manageSubBtn.addEventListener('click', async () => {
                try {
                    this.showToast('Opening billing portal...');
                    await window.stripeManager.openPortal();
                } catch (error) {
                    console.error('Portal error:', error);
                    this.showToast('Failed to open billing portal. Please try again.', 'error');
                }
            });
        }

        // Session 23: Check Pro status and show/hide subscription management
        this.updateSubscriptionUI()

        // Session 24: Set up upgrade button click handler
        this.setupUpgradeButton();

        // API key copy button (SESSION 22I)
        const copyApiKeyBtn = document.getElementById('copy-api-key-btn');
        if (copyApiKeyBtn) {
            copyApiKeyBtn.addEventListener('click', async () => {
                const apiKey = document.getElementById('api-key-value')?.textContent;
                if (apiKey) {
                    try {
                        await navigator.clipboard.writeText(apiKey);
                        this.showToast('API key copied to clipboard!');
                    } catch (err) {
                        console.error('Failed to copy API key:', err);
                        this.showToast('Failed to copy API key', 'error');
                    }
                }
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
                this.showToast(`Protocol Memory

Native AI memory is shallow and siloed.
This goes deeper. This goes everywhere.

Energy. Relationship. Context. Commands.
Your cognitive layer across all AI.

protocolmemory.com`);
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
            // Dec 28, 2025: Shows preview in drawer before applying
            parseBtn.addEventListener('click', this.showWrapPreview);
        }

        // Update drawer two-screen flow setup (Dec 28, 2025)
        this.updateDrawerInputScreen = document.getElementById('update-drawer-input');
        this.updateDrawerPreviewScreen = document.getElementById('update-drawer-preview');
        this.updateDrawerBackBtn = document.getElementById('update-drawer-back');
        this.updateDrawerTitle = document.getElementById('update-drawer-title');
        this.updatePreviewBody = document.getElementById('update-preview-body');

        // Back button returns to input screen
        if (this.updateDrawerBackBtn) {
            this.updateDrawerBackBtn.addEventListener('click', this.showUpdateInput);
        }

        // Preview screen buttons
        const previewCancelBtn = document.getElementById('update-preview-cancel');
        const previewApplyBtn = document.getElementById('update-preview-apply');

        if (previewCancelBtn) previewCancelBtn.addEventListener('click', this.showUpdateInput);
        if (previewApplyBtn) previewApplyBtn.addEventListener('click', this.applyPendingWrap);

        // Reset drawer state when closed via X, Done, or backdrop
        // This ensures drawer always opens in input state
        const updateDrawer = document.getElementById('update-drawer');
        if (updateDrawer) {
            const closeElements = updateDrawer.querySelectorAll('[data-close-drawer]');
            closeElements.forEach(el => {
                el.addEventListener('click', () => {
                    // Reset to input screen before drawer closes
                    this.showUpdateInput();
                });
            });
        }

        // Session 26h Phase B.6: Real-time [!wrap] detection indicator
        const aiResponseTextarea = document.getElementById('ai-response');
        const wrapIndicator = document.getElementById('wrap-detection-indicator');
        if (aiResponseTextarea && wrapIndicator) {
            let detectTimeout;
            const updateWrapIndicator = () => {
                const text = aiResponseTextarea.value;
                const indicatorText = wrapIndicator.querySelector('.indicator-text');

                if (!text || !text.trim()) {
                    // Empty - hide indicator (magical appearance on content)
                    wrapIndicator.classList.remove('visible', 'ready', 'warning');
                    return;
                }

                // Check for [!wrap] block
                const hasWrap = /\[!wrap\][\s\S]*?\[\/wrap\]/i.test(text);

                wrapIndicator.classList.add('visible');
                wrapIndicator.classList.remove('ready', 'warning');

                if (hasWrap) {
                    wrapIndicator.classList.add('ready');
                    if (indicatorText) indicatorText.textContent = '[!wrap] block detected — ready to parse';
                } else {
                    wrapIndicator.classList.add('warning');
                    if (indicatorText) indicatorText.textContent = 'No [!wrap] block detected';
                }
            };

            // Debounced input listener (150ms - feels instant, batches rapid changes)
            aiResponseTextarea.addEventListener('input', () => {
                clearTimeout(detectTimeout);
                detectTimeout = setTimeout(updateWrapIndicator, 150);
            });

            // Also check on paste (immediate feedback)
            aiResponseTextarea.addEventListener('paste', () => {
                // Small delay to let paste complete
                setTimeout(updateWrapIndicator, 10);
            });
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

        // SESSION 22D Part 8: Track user activity for idle detection (multi-device sync)
        // Mark user as active when they interact with any input field
        const trackActivity = () => {
            if (this.storage && this.storage.markUserActivity) {
                this.storage.markUserActivity();
            }
        };

        // Track activity on all input and textarea fields
        document.querySelectorAll('input, textarea').forEach(field => {
            field.addEventListener('input', trackActivity);
            field.addEventListener('keydown', trackActivity);
            field.addEventListener('focus', trackActivity);
        });

        console.log('🎯 User activity tracking enabled for idle detection');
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

            // SEEDS SYNC BUG FIX (Part 2): Exclude seeds/contexts from auto-save
            // These have explicit save logic (createSeed/updateSeed), not form-based
            const isSeedOrContextInput = input.closest('#seeds-content') ||
                                         input.closest('#context-editor-modal') ||
                                         input.closest('#seed-detail-modal');
            if (isSeedOrContextInput) {
                return; // Seeds/contexts have their own save logic
            }

            // Immediate save on change (for checkboxes, selects, etc.)
            input.addEventListener('change', async () => {
                // SEEDS SYNC BUG FIX: Skip if populating forms programmatically
                // Prevents background polling from triggering unwanted saves
                if (this.storage._isPopulating) {
                    console.log('⏭️  Skipping save: programmatic form update (not user action)');
                    return;
                }

                console.log('💾 User-initiated save: change event');
                this.storage.updateFromForms();
                const saved = await this.storage.save();
                if (saved) {
                    this.updateStatus('Saved');
                    // SESSION 22D.9: Auto-update public profile
                    await this.autoUpdatePublicProfile();
                }
            });

            // Debounced save on input for text fields
            if (input.type === 'text' || input.tagName === 'TEXTAREA') {
                // ARCHITECTURE: Exclude ai-response from auto-save
                // ai-response is parser INPUT, not a data field
                // Auto-saving it creates race condition with parseResponse()
                // Parse flow: user pastes → clicks Parse → parseAndApply() → atomic save
                if (input.id === 'ai-response') {
                    return; // Skip auto-save for parser input field
                }

                let timeout;
                input.addEventListener('input', () => {
                    // SEEDS SYNC BUG FIX: Skip if populating forms programmatically
                    // Prevents background polling from triggering unwanted saves
                    if (this.storage._isPopulating) {
                        return; // Early return, no need to log for every input event
                    }

                    clearTimeout(timeout);
                    timeout = setTimeout(async () => {
                        console.log('💾 User-initiated save: input event (debounced)');
                        this.storage.updateFromForms();
                        const saved = await this.storage.save();
                        if (saved) {
                            this.updateStatus('Saved');
                            // SESSION 22D.9: Auto-update public profile
                            await this.autoUpdatePublicProfile();
                        }
                    }, 500);
                });
            }
        });

        // SESSION 22D.9: Handle energy button (single dimension)
        document.querySelectorAll('.energy-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const level = btn.dataset.level;

                // Capture old energy for delta injection
                const oldEnergy = this.storage.data.base.current_state.energy;

                // Skip if clicking already-active level
                if (oldEnergy === level) return;

                // Remove active class from all energy buttons
                document.querySelectorAll('.energy-btn').forEach(sibling => {
                    sibling.classList.remove('active');
                });

                // Add active class to clicked button
                btn.classList.add('active');

                // Update storage
                this.storage.data.base.current_state.energy = level;
                this.storage.data.base.current_state.energy_updated_at = new Date().toISOString(); // SESSION 22D.10: Set timestamp

                // Save immediately
                this.storage.save().then(async (saved) => {
                    if (saved) {
                        this.updateStatus('Saved');
                        // SESSION 22D.10: Update timestamp display
                        this.updateEnergyTimestamp();
                        // SESSION 22D.9: Auto-update public profile
                        await this.autoUpdatePublicProfile();
                        // BUG FIX (Dec 25, 2025): Clear chat context cache so AI sees energy change
                        if (this.chatManager?.clearContextCache) {
                            this.chatManager.clearContextCache();
                            console.log('⚡ Energy changed - chat context cache cleared');
                        }
                        // Delta injection (Dec 25, 2025): Inform AI of energy change mid-conversation
                        if (this.chatManager?.injectDeltaMessage) {
                            this.chatManager.injectDeltaMessage('energy_changed', {
                                oldValue: oldEnergy,
                                newValue: level
                            });
                        }
                    }
                });

                // Debounced history tracking
                clearTimeout(this.energyHistoryTimer);
                this.energyHistoryTimer = setTimeout(() => {
                    this.trackSimpleEnergyHistory();
                }, 800);
            });
        });

        // SESSION 22D.9: Initialize energy UI on load
        this.initializeEnergyUI();
    }

    // SESSION 22D.9: Initialize simple energy UI on load
    initializeEnergyUI() {
        const currentState = this.storage.data.base.current_state;

        // Set active button
        const energyLevel = currentState.energy || 'm';
        const activeBtn = document.querySelector(`.energy-btn[data-level="${energyLevel}"]`);
        if (activeBtn) {
            activeBtn.classList.add('active');
        }

        // SESSION 22D.10: Display timestamp
        this.updateEnergyTimestamp();
    }

    // SESSION 22D.10: Helper to format relative time
    formatRelativeTime(isoTimestamp) {
        if (!isoTimestamp) return 'Never set';

        const now = new Date();
        const then = new Date(isoTimestamp);
        const diffMs = now - then;
        const diffMins = Math.floor(diffMs / 60000);

        if (diffMins < 1) return 'Just now';
        if (diffMins < 60) return `${diffMins}m ago`;

        const diffHours = Math.floor(diffMins / 60);
        if (diffHours < 24) return `${diffHours}h ago`;

        const diffDays = Math.floor(diffHours / 24);
        if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;

        return 'Over a week ago';
    }

    // SESSION 22D.10: Update energy timestamp display
    updateEnergyTimestamp() {
        const timestamp = this.storage.data.base.current_state.energy_updated_at;
        const display = this.formatRelativeTime(timestamp);
        const element = document.querySelector('.energy-timestamp');
        if (element) {
            element.textContent = `Updated: ${display}`;
        }
    }

    // SESSION 22D.9: Track simple energy history (single dimension)
    trackSimpleEnergyHistory() {
        const currentState = this.storage.data.base.current_state;

        // Initialize history array if needed
        if (!currentState.energy_history) {
            currentState.energy_history = [];
        }

        // Get current energy level
        const currentLevel = currentState.energy || 'm';

        // Don't add duplicate if level hasn't changed
        if (currentState.energy_history.length > 0) {
            const lastEntry = currentState.energy_history[currentState.energy_history.length - 1];
            if (lastEntry.level === currentLevel) {
                return; // No change, skip
            }
        }

        // Create history entry
        const historyEntry = {
            timestamp: new Date().toISOString(),
            level: currentLevel
        };

        // Add to history
        currentState.energy_history.push(historyEntry);

        // Keep only last 10 entries (simplified from 60)
        if (currentState.energy_history.length > 10) {
            currentState.energy_history.shift(); // Remove oldest
        }

        // Save updated history
        this.storage.save();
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

    // SESSION 22D.9: Auto-update public profile when profile data changes
    // This keeps profiles.public_fields in sync with profiles.data
    async autoUpdatePublicProfile() {
        // Guard: Managers must be initialized
        if (!this.publicProfilesManager || !this.profileManager) {
            console.log('⏭️ Auto-update skipped: managers not initialized');
            return;
        }

        // Guard: Must be authenticated
        if (!this.publicProfilesManager.isAuthenticated()) {
            console.log('⏭️ Auto-update skipped: not authenticated');
            return;
        }

        // Get current profile
        const currentProfile = this.profileManager.getCurrentProfile();
        if (!currentProfile) {
            console.log('⏭️ Auto-update skipped: no current profile');
            return;
        }

        // Only update if profile is public
        if (!currentProfile.is_public) {
            console.log('⏭️ Auto-update skipped: profile not public', currentProfile.name);
            return;
        }

        console.log('🚀 Auto-update starting for public profile:', currentProfile.name);

        try {
            // Get the current public profile settings from database
            const result = await this.publicProfilesManager.getCurrentPublicProfile();
            if (!result.profile) {
                return; // No public profile found
            }

            const publicProfile = result.profile;

            // CRITICAL FIX: Infer which sections user has selected from existing public_fields
            // BUT if public_fields is empty/undefined, use DEFAULT sections
            // This fixes the bug where toggling public without saving sections = no auto-update
            const hasExistingFields = publicProfile.public_fields &&
                                      Object.keys(publicProfile.public_fields).length > 0;

            const selectedSections = hasExistingFields ? {
                // User has explicitly saved sections - respect their choices
                identity: !!publicProfile.public_fields?.identity,
                current_state: !!publicProfile.public_fields?.current_state,
                about: !!publicProfile.public_fields?.about,
                recent_activity: !!publicProfile.public_fields?.recent_activity
            } : {
                // No saved sections yet - use sensible defaults (include everything except recent_activity)
                identity: true,
                current_state: true,
                about: true,
                recent_activity: false  // Exclude by default (requires seeds to be useful)
            };

            console.log('🔍 Auto-update public profile:', {
                hasExistingFields,
                selectedSections,
                profileName: publicProfile.name
            });

            // Build fresh public fields from current storage data
            const profileData = this.storage.data;
            const updatedFields = this.publicProfilesManager.buildPublicFields(
                profileData,
                selectedSections
            );

            // Update database
            const updateResult = await this.publicProfilesManager.updatePublicFields(
                currentProfile.id,
                updatedFields
            );

            if (updateResult.success) {
                console.log('✅ Public profile auto-updated');
            } else {
                console.warn('⚠️ Public profile auto-update failed:', updateResult.error);
            }

        } catch (error) {
            console.error('❌ Public profile auto-update error:', error);
            // Don't throw - fail gracefully
        }
    }

    // Initialize mobile navigation active state
    initializeMobileNav() {
        // Set the initial active state for mobile navigation
        const activeButton = document.querySelector(`.nav-button[data-mode="${this.currentMode}"]`);
        if (activeButton) {
            activeButton.classList.add('active');
        }
    }
    
    // Swipe gesture navigation for drawer tabs
    // Emergency Bugfix (Dec 11, 2025): Redesigned from mode-switching to flat tab navigation
    // Old behavior: Swipe switched modes (even when drawer open - confusing!)
    // New behavior: Swipe navigates through ALL tabs in flat sequence, wraps around
    // Only active when drawer is open - swipes on main screen do nothing
    setupSwipeGestures() {
        // Flat tab sequence - modes are visual grouping only, not navigation barriers
        const allTabs = [
            'tab-identity',        // Configure
            'tab-thinking-style',  // Configure
            'tab-settings',        // Configure
            'tab-seeds',           // Operate
            'tab-commands',        // Operate
            'tab-contexts',        // Operate
            'tab-current-state',   // Relate
            'tab-relationship'     // Relate
        ];

        // Map tabs to modes for updating mode indicator when crossing boundaries
        const tabToMode = {
            'tab-identity': 'configure',
            'tab-thinking-style': 'configure',
            'tab-settings': 'configure',
            'tab-seeds': 'operate',
            'tab-commands': 'operate',
            'tab-contexts': 'operate',
            'tab-current-state': 'relate',
            'tab-relationship': 'relate'
        };

        let touchStartX = null;
        let touchStartY = null;

        document.addEventListener('touchstart', (e) => {
            const touch = e.touches[0];
            touchStartX = touch.clientX;
            touchStartY = touch.clientY;
        }, { passive: true });

        document.addEventListener('touchend', (e) => {
            if (touchStartX === null || touchStartY === null) return;

            // Only work when drawer is open
            if (!document.body.classList.contains('drawer-open')) {
                touchStartX = null;
                touchStartY = null;
                return;
            }

            const touch = e.changedTouches[0];
            const touchEndX = touch.clientX;
            const touchEndY = touch.clientY;

            const deltaX = touchStartX - touchEndX;
            const deltaY = Math.abs(touchStartY - touchEndY);

            // DISABLED Dec 17, 2025: Swipe navigation between tabs
            // User feedback: Accidental swipes while scrolling caused unwanted tab switches
            // Keeping swipe-to-close (header drag) but removing horizontal tab navigation
            // Users prefer tap-based navigation which is more intentional
            //
            // Original threshold was: >50px horizontal, <30px vertical = swipe
            // if (Math.abs(deltaX) > 50 && deltaY < 30) { ... }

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
            // Part 8: Set generating state if hero state manager exists
            if (window.setHeroState && window.getHeroState && window.getHeroState() !== 'generating') {
                window.setHeroState('generating');
            }

            const prompt = this.promptEngine.generateInitial();
            const textarea = document.getElementById('generated-prompt');
            const tokenInfo = document.getElementById('token-info');

            if (textarea) {
                textarea.value = prompt;
            }

            // Check if prompt is empty (user has no profile data)
            const isEmptyProfile = !prompt || prompt.trim().length < 50;

            if (tokenInfo && this.promptEngine.lastGeneratedInfo) {
                const info = this.promptEngine.lastGeneratedInfo;
                tokenInfo.textContent = `${info.tokenCount.toLocaleString()} tokens`;
                tokenInfo.className = 'token-info initial';
            }

            // Show appropriate message based on profile state
            if (isEmptyProfile) {
                this.updateStatus('Nothing to regenerate—add info in Customize first');
                if (window.setHeroState) {
                    window.setHeroState('empty');
                }
            } else {
                this.updateStatus('Prompt generated');
                // Part 8: Set ready state after successful generation
                if (window.setHeroState) {
                    window.setHeroState('ready');
                }
            }
        } catch (error) {
            console.error('🎭 Prompt generation spell misfired:', error);
            this.updateStatus('Error generating prompt: ' + error.message);

            // Part 8: Set empty state on error
            if (window.setHeroState) {
                window.setHeroState('empty');
            }
        }
    }

    // Copy prompt to clipboard (auto-generates if empty)
    async copyPrompt() {
        const copyBtn = document.getElementById('copy-prompt');
        const originalText = copyBtn?.textContent || 'Copy Context';
        const textarea = document.getElementById('generated-prompt');

        try {
            let promptText = textarea?.value?.trim();

            // Auto-generate if prompt is empty (smart copy)
            if (!promptText) {
                if (copyBtn) {
                    copyBtn.textContent = 'Generating...';
                    copyBtn.disabled = true;
                }

                this.generatePrompt(); // Synchronous - populates textarea immediately
                promptText = textarea?.value?.trim();

                if (copyBtn) {
                    copyBtn.disabled = false;
                }
            }

            // If still no prompt after generation, user needs to configure profile
            if (!promptText) {
                if (copyBtn) copyBtn.textContent = originalText;
                this.updateStatus('Profile empty—open Customize to get started');
                return;
            }

            const message = await this.promptEngine.copyToClipboard(promptText);
            this.updateStatus(message);

            // Track successful copy
            if (window.Analytics) {
                window.Analytics.trackPromptCopied();
            }

            // Success feedback
            if (copyBtn) {
                copyBtn.textContent = 'Copied!';
                copyBtn.classList.add('success');

                // Part 8: Set hero state to copied (auto-transitions to ready after 2s)
                if (window.setHeroState) {
                    window.setHeroState('copied');
                }

                // Reset after animation completes
                setTimeout(() => {
                    copyBtn.classList.remove('success');
                    copyBtn.textContent = originalText;
                }, 2000);
            }
        } catch (error) {
            console.error('📋 Copy ritual interrupted:', error);
            this.updateStatus('Error: ' + error.message);

            // Reset button on error
            if (copyBtn) {
                copyBtn.textContent = originalText;
                copyBtn.disabled = false;
            }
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

    // Download My Data - comprehensive export of ALL profiles, contexts, and data
    // GDPR Article 20 compliant data portability export
    async backupEverything() {
        try {
            this.showToast('📦 Preparing your data export...');

            // Get all profiles metadata
            const allProfiles = this.profileManager.getAllProfiles();

            // For authenticated users, fetch complete data for ALL profiles from Supabase
            const isAuthenticated = this.profileManager.isAuthenticated();
            const profilesWithData = [];

            if (isAuthenticated && this.storage.supabaseStorage) {
                // Fetch data for each profile from Supabase
                for (const profile of allProfiles) {
                    try {
                        // Fetch protocol_memory data for this profile
                        const memoryResult = await this.storage.supabaseStorage.loadProtocolMemory(
                            this.storage.session.user.id,
                            profile.id
                        );

                        // Fetch relationship_memory data for this profile
                        const relationshipResult = await this.storage.supabaseStorage.loadRelationshipMemory(
                            profile.id
                        );

                        profilesWithData.push({
                            metadata: {
                                id: profile.id,
                                name: profile.name,
                                type: profile.type,
                                avatar_color: profile.avatar_color,
                                avatar_icon: profile.avatar_icon,
                                is_default: profile.is_default,
                                is_public: profile.is_public,
                                public_username: profile.public_username,
                                custom_bio: profile.custom_bio,
                                created_at: profile.created_at,
                                updated_at: profile.updated_at
                            },
                            protocolMemory: memoryResult.success && memoryResult.data ? {
                                base_data: memoryResult.data.base_data,
                                metadata: memoryResult.data.metadata
                            } : null,
                            relationshipMemory: relationshipResult.success && relationshipResult.data ? {
                                ai_observations: relationshipResult.data.ai_observations,
                                recent_work: relationshipResult.data.recent_work,
                                learned_principles: relationshipResult.data.learned_principles,
                                collaboration_notes: relationshipResult.data.collaboration_notes,
                                last_context_usage: relationshipResult.data.last_context_usage,
                                last_session_timestamp: relationshipResult.data.last_session_timestamp,
                                updated_at: relationshipResult.data.updated_at
                            } : null
                        });
                    } catch (err) {
                        console.error(`Failed to fetch data for profile ${profile.name}:`, err);
                        // Still include profile metadata even if data fetch fails
                        profilesWithData.push({
                            metadata: profile,
                            protocolMemory: null,
                            relationshipMemory: null,
                            _error: `Failed to fetch data: ${err.message}`
                        });
                    }
                }
            } else {
                // Demo mode: only have localStorage data for single profile
                profilesWithData.push({
                    metadata: allProfiles[0] || { name: 'Demo Profile' },
                    protocolMemory: {
                        base_data: this.storage.legacyStorage.data?.base || null,
                        metadata: this.storage.legacyStorage.data?.metadata || null
                    },
                    relationshipMemory: this.storage.legacyStorage.data?.relationship || null
                });
            }

            // Get all user contexts
            let contexts = [];
            if (isAuthenticated && this.storage.contextManager) {
                try {
                    const contextsResult = await this.storage.contextManager.getUserContexts();
                    if (contextsResult.success) {
                        contexts = contextsResult.data;
                    }
                } catch (err) {
                    console.error('Failed to fetch contexts:', err);
                }
            } else {
                // Demo mode: get contexts from localStorage
                contexts = this.storage.legacyStorage.data?.contexts || [];
            }

            // Build comprehensive export
            const exportData = {
                _note: 'This is your complete Protocol Memory data export. Keep it safe.',
                version: '2.0',
                exported_at: new Date().toISOString(),
                app: 'protocol-memory',
                user_email: this.storage.session?.user?.email || 'demo-user',
                profiles: profilesWithData,
                contexts: contexts,
                currentProfileId: this.profileManager.currentProfile?.id || null,
                summary: {
                    profile_count: profilesWithData.length,
                    context_count: contexts.length,
                    exported_by: 'Protocol Memory v2.0'
                }
            };

            // Download the file
            const blob = new Blob([JSON.stringify(exportData, null, 2)], {
                type: 'application/json'
            });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `protocol-memory-export-${new Date().toISOString().split('T')[0]}.json`;
            a.click();
            URL.revokeObjectURL(url);

            this.showToast(`✅ Export complete! ${profilesWithData.length} profile(s), ${contexts.length} context(s)`);
        } catch (error) {
            console.error('Export failed:', error);
            this.showToast('❌ Export failed: ' + error.message);
        }
    }

    // NOTE: Self-serve restore functionality removed (Dec 2025)
    // Data export exists for GDPR compliance and user peace of mind.
    // Cloud sync is the primary backup mechanism.
    // If manual restore is needed, contact support.

    // ============================================================================
    // Profile History / Time Travel (Rollback UI - Dec 2025)
    // Snapshots relationship state before each [!wrap] parse for rollback capability
    // ============================================================================

    // Get localStorage key for profile history (per-profile isolation)
    getHistoryKey() {
        const profileId = this.storage.currentProfileId;
        return profileId ? `pm_history_${profileId}` : null;
    }

    // Extract a human-readable session label from recent_work
    extractSessionLabel() {
        const recentWork = this.storage.data.relationship?.recent_work || '';
        // Try to extract "This Session:" content (first 50 chars)
        const match = recentWork.match(/This Session:\s*(.{0,50})/i);
        if (match && match[1]) {
            // Trim and add ellipsis if truncated
            let label = match[1].trim();
            if (label.length === 50) label += '...';
            return label;
        }
        return 'Session update';
    }

    // Snapshot relationship state before parse (for rollback)
    // Phase 2: Dual-write to localStorage (instant) + Supabase (persistent, async)
    snapshotBeforeParse(source = 'parse') {
        const historyKey = this.getHistoryKey();
        if (!historyKey) {
            console.log('⏸️ History snapshot skipped: no profile ID');
            return;
        }

        const relationship = this.storage.data.relationship;
        if (!relationship) {
            console.log('⏸️ History snapshot skipped: no relationship data');
            return;
        }

        // Create snapshot
        const snapshot = {
            timestamp: new Date().toISOString(),
            label: this.extractSessionLabel(),
            source: source, // 'parse' or 'restore' (for restore-before-restore snapshots)
            relationship: JSON.parse(JSON.stringify(relationship)) // Deep copy
        };

        // === STEP 1: Save to localStorage (instant, blocking) ===
        let history = [];
        try {
            history = JSON.parse(localStorage.getItem(historyKey) || '[]');
        } catch (e) {
            console.warn('Failed to parse history, starting fresh:', e);
            history = [];
        }

        // Add new snapshot at front
        history.unshift(snapshot);

        // Keep only last 10 snapshots in localStorage
        history = history.slice(0, 10);

        // Save to localStorage
        localStorage.setItem(historyKey, JSON.stringify(history));
        console.log(`📸 History snapshot saved locally: "${snapshot.label}" (${history.length} in localStorage)`);

        // === STEP 2: Save to Supabase cloud (async, non-blocking) ===
        // This runs in background - failures don't block the UI
        if (this.storage.supabaseStorage?.saveSnapshotToCloud) {
            this.storage.supabaseStorage.saveSnapshotToCloud(
                this.storage.currentProfileId,
                snapshot
            ).then(result => {
                if (result.success) {
                    console.log('☁️ Snapshot synced to cloud');
                } else {
                    console.warn('⚠️ Cloud sync failed (non-fatal):', result.error);
                }
            }).catch(err => {
                console.warn('⚠️ Cloud sync error (non-fatal):', err.message);
            });
        }
    }

    // Get history for current profile
    getProfileHistory() {
        const historyKey = this.getHistoryKey();
        if (!historyKey) return [];

        try {
            return JSON.parse(localStorage.getItem(historyKey) || '[]');
        } catch (e) {
            console.warn('Failed to load history:', e);
            return [];
        }
    }

    // Restore from a historical snapshot
    // Phase 2: Can restore from localStorage or cloud
    async restoreSnapshot(timestamp, cloudSnapshot = null) {
        let snapshot = null;

        // Try localStorage first
        const localHistory = this.getProfileHistory();
        snapshot = localHistory.find(s => s.timestamp === timestamp);

        // If not in localStorage, use provided cloud snapshot or fetch from cloud
        if (!snapshot && cloudSnapshot) {
            snapshot = cloudSnapshot;
        } else if (!snapshot && this.storage.supabaseStorage?.getSnapshotFromCloud) {
            // Fetch from cloud
            const result = await this.storage.supabaseStorage.getSnapshotFromCloud(
                this.storage.currentProfileId,
                timestamp
            );
            if (result.success && result.data) {
                snapshot = result.data;
            }
        }

        if (!snapshot) {
            this.showToast('Snapshot not found', 3000);
            return false;
        }

        // Save current state BEFORE restoring (so restore is undoable)
        this.snapshotBeforeParse('restore');

        // Apply the historical relationship data
        this.storage.data.relationship = JSON.parse(JSON.stringify(snapshot.relationship));

        // Save to cloud
        await this.storage.save();

        // Update UI
        this.promptEngine.data = this.storage.data;
        this.storage.populateForms();
        this.generatePrompt();

        // Update relationship tab display
        if (this.storage.updateRelationshipDisplay) {
            this.storage.updateRelationshipDisplay();
        }

        const relativeTime = this.formatRelativeTime(timestamp);
        this.showToast(`Restored to ${relativeTime}. Previous state saved.`, 4000);

        // Close history drawer
        this.closeHistoryDrawer();

        console.log(`⏪ Restored to snapshot from ${timestamp}`);
        return true;
    }

    // Open history drawer
    openHistoryDrawer() {
        const drawer = document.getElementById('history-drawer');
        if (!drawer) {
            console.warn('History drawer not found');
            return;
        }

        // Phase 3: Always start in list view (not preview)
        drawer.classList.remove('history-preview-active');
        this.selectedSnapshot = null;
        this.previewFieldDiffs = null;
        const title = document.getElementById('history-title');
        if (title) title.textContent = 'Profile History';

        // Update profile indicator to show which profile's history we're viewing
        const profileIndicator = document.getElementById('history-profile-indicator');
        if (profileIndicator && this.profileManager?.currentProfile) {
            const profile = this.profileManager.currentProfile;
            const colorDot = `<span class="profile-color-dot" style="background-color: ${profile.avatar_color || '#10b981'}"></span>`;
            profileIndicator.innerHTML = `Viewing: ${colorDot} ${profile.name}`;
        }

        // Populate history list immediately with localStorage data
        this.populateHistoryList();

        // Show drawer
        drawer.classList.add('open');
        document.body.classList.add('drawer-open');

        // Phase 2: Auto-load cloud history in background (silent, non-blocking)
        // This will re-render the list when cloud data arrives, adding cloud indicators
        // and showing any cloud-only snapshots that aren't in localStorage
        this.loadCloudHistory(true); // silent = true (no toast for auto-load)
    }

    // Close history drawer
    closeHistoryDrawer() {
        // Defensive blur: Release focus to prevent iOS touch event corruption
        document.activeElement?.blur();

        const drawer = document.getElementById('history-drawer');
        if (drawer) {
            drawer.classList.remove('open');
            document.body.classList.remove('drawer-open');

            // Phase 3: Reset preview state when closing drawer
            drawer.classList.remove('history-preview-active');
            this.selectedSnapshot = null;
            this.previewFieldDiffs = null;

            // Reset title
            const title = document.getElementById('history-title');
            if (title) title.textContent = 'Profile History';
        }
    }

    // Dec 2025: Toggle manage history options panel
    toggleManageHistoryOptions() {
        const optionsPanel = document.getElementById('history-manage-options');
        const toggleBtn = document.getElementById('history-manage-toggle');
        if (!optionsPanel) return;

        const isHidden = optionsPanel.style.display === 'none';
        optionsPanel.style.display = isHidden ? 'block' : 'none';
        toggleBtn.textContent = isHidden ? '⚙️ Hide Options' : '⚙️ Manage History';

        // Update tier note
        const tierNote = document.getElementById('history-tier-note');
        if (tierNote) {
            const isPro = window.stripeManager?.isPro?.() || false;
            tierNote.innerHTML = isPro
                ? '<span class="pro-badge">PRO</span> Unlimited history retention'
                : 'Free tier: History auto-cleans after 90 days';
        }
    }

    // Dec 2025: Confirm bulk history delete (show modal)
    confirmBulkHistoryDelete(type) {
        const modal = document.getElementById('bulk-history-delete-modal');
        const title = document.getElementById('bulk-delete-title');
        const message = document.getElementById('bulk-delete-message');

        if (!modal) return;

        // Store pending delete type
        this.pendingBulkDeleteType = type;

        // Set modal content
        if (type === 'all') {
            title.textContent = 'Delete All History?';
            message.innerHTML = 'This will delete <strong>all</strong> history snapshots for this profile.';
        } else {
            title.textContent = 'Delete Old History?';
            message.innerHTML = 'This will delete history snapshots <strong>older than 90 days</strong>.';
        }

        modal.classList.add('visible');
    }

    // Dec 2025: Execute pending bulk delete (called from modal confirm)
    executePendingBulkDelete() {
        const modal = document.getElementById('bulk-history-delete-modal');
        if (modal) modal.classList.remove('visible');

        if (this.pendingBulkDeleteType) {
            this.executeBulkHistoryDelete(this.pendingBulkDeleteType);
            this.pendingBulkDeleteType = null;
        }
    }

    // Dec 2025: Cancel bulk history delete (close modal)
    cancelBulkHistoryDelete() {
        const modal = document.getElementById('bulk-history-delete-modal');
        if (modal) modal.classList.remove('visible');
        this.pendingBulkDeleteType = null;
    }

    // Dec 2025: Execute bulk history delete
    async executeBulkHistoryDelete(type) {
        try {
            const profileId = this.profileManager?.currentProfile?.id;
            if (!profileId) {
                this.showToast('No profile selected', 'error');
                return;
            }

            // Calculate cutoff date (90 days ago)
            const cutoffDate = new Date();
            cutoffDate.setDate(cutoffDate.getDate() - 90);
            const cutoffTimestamp = cutoffDate.toISOString();

            let deletedCount = 0;

            // Delete from localStorage
            const historyKey = this.getHistoryKey();
            let localHistory = JSON.parse(localStorage.getItem(historyKey) || '[]');
            const originalLocalCount = localHistory.length;

            if (type === 'all') {
                localHistory = [];
            } else {
                localHistory = localHistory.filter(snap =>
                    new Date(snap.timestamp) > cutoffDate
                );
            }
            localStorage.setItem(historyKey, JSON.stringify(localHistory));
            deletedCount += originalLocalCount - localHistory.length;

            // Delete from Supabase (cloud)
            const { supabase } = window;
            if (supabase) {
                let query = supabase
                    .from('profile_history')
                    .delete()
                    .eq('profile_id', profileId);

                if (type === 'old') {
                    query = query.lt('created_at', cutoffTimestamp);
                }

                const { error, count } = await query;
                if (error) {
                    console.error('Cloud delete error:', error);
                    this.showToast('Local history cleared, but cloud cleanup had an error', 'warning');
                } else {
                    deletedCount += count || 0;
                }
            }

            // Update cloud cache to match deletion (not clear - prevents refetch showing deleted items)
            if (type === 'all') {
                this.cloudSnapshots = [];
                this.cloudHistoryTotal = 0;
            } else {
                // Filter cloud cache same as localStorage
                // Note: cloud snapshots use .timestamp (mapped from client_timestamp), not .created_at
                this.cloudSnapshots = this.cloudSnapshots.filter(snap =>
                    new Date(snap.timestamp) > cutoffDate
                );
                this.cloudHistoryTotal = this.cloudSnapshots.length;
            }
            // Keep cloudHistoryLoaded = true so UI stays coherent

            // Refresh the list
            this.populateHistoryList();

            const action = type === 'all' ? 'All history deleted' : 'Old history deleted';
            this.showToast(`${action} (${deletedCount} snapshots)`);

        } catch (error) {
            console.error('Bulk delete error:', error);
            this.showToast('Error deleting history', 'error');
        }
    }

    // Normalize timestamp for comparison (handles PostgreSQL vs JS format differences)
    // PostgreSQL: "2024-12-15T10:00:00.123+00:00"
    // JavaScript: "2024-12-15T10:00:00.123Z"
    normalizeTimestamp(ts) {
        return new Date(ts).getTime(); // Convert to milliseconds for reliable comparison
    }

    // Populate history list in drawer
    // Phase 2: Shows localStorage + cloud indicators + auto-merges cloud data
    populateHistoryList() {
        const listContainer = document.getElementById('history-list');
        if (!listContainer) return;

        const localHistory = this.getProfileHistory();

        // Track cloud snapshots (stored on instance)
        this.cloudSnapshots = this.cloudSnapshots || [];
        this.cloudHistoryTotal = this.cloudHistoryTotal || 0;
        this.cloudHistoryLoaded = this.cloudHistoryLoaded || false;

        // Create normalized timestamp set for localStorage items
        const localTimestampsNormalized = new Set(
            localHistory.map(s => this.normalizeTimestamp(s.timestamp))
        );

        // Create set of cloud timestamps for checking if localStorage items are synced
        const cloudTimestampsNormalized = new Set(
            this.cloudSnapshots.map(s => this.normalizeTimestamp(s.timestamp))
        );

        // Filter cloud snapshots to only those NOT in localStorage (cloud-only)
        const cloudOnly = this.cloudSnapshots.filter(s =>
            !localTimestampsNormalized.has(this.normalizeTimestamp(s.timestamp))
        );

        // Mark localStorage items that are also in cloud AND copy cloudId for deletion
        // Build a map of normalized timestamp → cloudId for quick lookup
        const cloudIdMap = new Map();
        this.cloudSnapshots.forEach(cs => {
            cloudIdMap.set(this.normalizeTimestamp(cs.timestamp), cs.cloudId);
        });

        const localHistoryWithCloudStatus = localHistory.map(s => {
            const normalizedTs = this.normalizeTimestamp(s.timestamp);
            const cloudId = cloudIdMap.get(normalizedTs);
            return {
                ...s,
                inCloud: cloudTimestampsNormalized.has(normalizedTs),
                cloudId: cloudId || s.cloudId // Copy cloudId from cloud snapshot if available
            };
        });

        // Combine: localStorage first (with cloud status), then cloud-only items
        const allHistory = [...localHistoryWithCloudStatus, ...cloudOnly];

        // Show loading state if cloud sync in progress
        if (this.cloudSyncInProgress) {
            const loadingIndicator = '<div class="cloud-sync-indicator">☁️ Syncing with cloud...</div>';
            if (allHistory.length === 0) {
                listContainer.innerHTML = `
                    <div class="history-empty">
                        <p>Checking history...</p>
                    </div>
                    ${loadingIndicator}
                `;
                return;
            }
            // If we have local history, show it with loading indicator at top
            // (will re-render when cloud load completes)
        }

        // Empty state
        if (allHistory.length === 0) {
            listContainer.innerHTML = `
                <div class="history-empty">
                    <p>No history yet</p>
                    <small>Snapshots are created automatically before each [!wrap] parse</small>
                </div>
            `;
            return;
        }

        // Build history list HTML
        // Phase 3: Cards are now clickable (no separate restore button)
        const html = allHistory.map((snapshot, index) => {
            const relativeTime = this.formatRelativeTime(snapshot.timestamp);
            const absoluteTime = this.formatDate(snapshot.timestamp);
            const sourceLabel = snapshot.source === 'restore' ? ' (before restore)' : '';

            // Cloud indicator: show if item is synced to cloud
            const cloudIndicator = snapshot.inCloud ? '<span class="cloud-indicator" title="Synced to cloud">☁️</span>' : '';

            // Cloud-only class: item exists only in cloud, not localStorage
            const isCloudOnly = snapshot.inCloud && !localTimestampsNormalized.has(this.normalizeTimestamp(snapshot.timestamp));
            const cloudOnlyClass = isCloudOnly ? ' cloud-only' : '';

            // Compute diff summary: how different is this snapshot from current state
            const diffSummary = this.computeSnapshotDiff(snapshot);

            // Phase 3: No restore button - whole card is clickable, chevron added via CSS
            return `
                <div class="history-item${cloudOnlyClass}" data-timestamp="${snapshot.timestamp}" data-cloud="${snapshot.inCloud || false}">
                    <div class="history-item__header">
                        <span class="history-item__time">${relativeTime}</span>
                        ${cloudIndicator}
                        <span class="history-item__absolute">${absoluteTime}</span>
                    </div>
                    <div class="history-item__label">${snapshot.label}${sourceLabel}</div>
                    ${diffSummary ? `<div class="history-item__diff">${diffSummary}</div>` : ''}
                </div>
            `;
        }).join('');

        // Only show "Load More" if cloud has more than we're displaying
        const hasMoreInCloud = this.cloudHistoryTotal > allHistory.length;
        const loadMoreBtn = hasMoreInCloud ? `
            <button class="load-cloud-history-btn" onclick="window.ProtocolMemoryApp.loadMoreCloudHistory()">
                ☁️ Load More (${this.cloudHistoryTotal - allHistory.length} older snapshots)
            </button>
        ` : '';

        listContainer.innerHTML = html + loadMoreBtn;

        // Phase 3: Bind click on entire history item card → opens preview
        listContainer.querySelectorAll('.history-item').forEach(item => {
            item.addEventListener('click', (e) => {
                const ts = item.dataset.timestamp;
                const isCloudOnly = item.classList.contains('cloud-only');

                // Find the snapshot data
                let snapshot = null;
                if (isCloudOnly) {
                    const normalizedTs = this.normalizeTimestamp(ts);
                    snapshot = this.cloudSnapshots.find(s =>
                        this.normalizeTimestamp(s.timestamp) === normalizedTs
                    );
                } else {
                    const localHistory = this.getProfileHistory();
                    snapshot = localHistory.find(s => s.timestamp === ts);
                    // If not in local, check cloud
                    if (!snapshot && this.cloudSnapshots) {
                        const normalizedTs = this.normalizeTimestamp(ts);
                        snapshot = this.cloudSnapshots.find(s =>
                            this.normalizeTimestamp(s.timestamp) === normalizedTs
                        );
                    }
                }

                if (snapshot) {
                    this.showSnapshotPreview(snapshot);
                } else {
                    this.showToast('Snapshot not found', 3000);
                }
            });
        });
    }

    // Phase 2: Load history from cloud (auto-loads when drawer opens)
    // silent: true = don't show toast (for auto-load), false = show toast (for manual)
    async loadCloudHistory(silent = false) {
        if (!this.storage.supabaseStorage?.getCloudHistory) {
            if (!silent) this.showToast('Cloud sync not available', 3000);
            return;
        }

        // Skip if already loaded this session (use cache)
        if (this.cloudHistoryLoaded) {
            return;
        }

        this.cloudSyncInProgress = true;

        try {
            const result = await this.storage.supabaseStorage.getCloudHistory(
                this.storage.currentProfileId,
                50, // Load up to 50 at a time
                0   // Start from beginning
            );

            if (result.success) {
                this.cloudSnapshots = result.data || [];
                this.cloudHistoryTotal = result.totalCount || 0;
                this.cloudHistoryLoaded = true;
                this.cloudSyncInProgress = false;

                // Re-render the list with merged data
                this.populateHistoryList();

                // Only show toast if manual load and found something new
                if (!silent && result.data.length > 0) {
                    console.log(`☁️ Synced ${result.data.length} snapshots from cloud`);
                }
            } else {
                throw new Error(result.error);
            }
        } catch (error) {
            console.error('Failed to load cloud history:', error);
            this.cloudSyncInProgress = false;

            if (!silent) {
                this.showToast('Failed to sync cloud history', 3000);
            }
        }
    }

    // Phase 2: Load more cloud history (pagination for >50 snapshots)
    async loadMoreCloudHistory() {
        if (!this.storage.supabaseStorage?.getCloudHistory) {
            this.showToast('Cloud sync not available', 3000);
            return;
        }

        const btn = document.querySelector('.load-cloud-history-btn');
        if (btn) {
            btn.disabled = true;
            btn.textContent = '☁️ Loading...';
        }

        try {
            // Calculate offset based on what we already have
            const currentOffset = this.cloudSnapshots.length;

            const result = await this.storage.supabaseStorage.getCloudHistory(
                this.storage.currentProfileId,
                50, // Load 50 more
                currentOffset
            );

            if (result.success) {
                // Append new snapshots to existing
                this.cloudSnapshots = [...this.cloudSnapshots, ...(result.data || [])];
                this.cloudHistoryTotal = result.totalCount || 0;

                // Re-render the list
                this.populateHistoryList();

                if (result.data.length > 0) {
                    this.showToast(`Loaded ${result.data.length} more snapshots`, 3000);
                }
            } else {
                throw new Error(result.error);
            }
        } catch (error) {
            console.error('Failed to load more cloud history:', error);
            this.showToast('Failed to load more history', 3000);

            if (btn) {
                btn.disabled = false;
                btn.textContent = '☁️ Retry';
            }
        }
    }

    // Compute simple diff summary between snapshot and current state
    // Phase 3: All fields use character count, no threshold (consistency > noise filtering)
    computeSnapshotDiff(snapshot) {
        const current = this.storage.data.relationship || {};
        const historic = snapshot.relationship || {};
        const diffs = [];

        // Helper: format field diff (show count if non-zero, just name if same length but different content)
        const formatDiff = (curr, hist, label) => {
            if (curr === hist) return null;
            const diff = curr.length - hist.length;
            return diff !== 0 ? `${diff > 0 ? '+' : ''}${diff} ${label}` : label;
        };

        // Compare all fields in UI order
        const obsDiff = formatDiff(
            (current.ai_observations || '').trim(),
            (historic.ai_observations || '').trim(),
            'obs'
        );
        if (obsDiff) diffs.push(obsDiff);

        const workDiff = formatDiff(
            (current.recent_work || '').trim(),
            (historic.recent_work || '').trim(),
            'work'
        );
        if (workDiff) diffs.push(workDiff);

        const princDiff = formatDiff(
            (current.learned_principles || '').trim(),
            (historic.learned_principles || '').trim(),
            'princ'
        );
        if (princDiff) diffs.push(princDiff);

        const notesDiff = formatDiff(
            (current.collaboration_notes || '').trim(),
            (historic.collaboration_notes || '').trim(),
            'notes'
        );
        if (notesDiff) diffs.push(notesDiff);

        return diffs.length > 0 ? diffs.join(', ') : '';
    }

    // =========================================================================
    // Phase 3: Snapshot Preview (Time Travel UI)
    // =========================================================================

    // Compute detailed field-level diffs for preview badges
    // All fields use character count for consistency
    computeFieldDiffs(snapshot) {
        const current = this.storage.data.relationship || {};
        const historic = snapshot.relationship || {};
        const diffs = {};

        // AI Observations
        const currObs = (current.ai_observations || '').trim();
        const histObs = (historic.ai_observations || '').trim();
        if (currObs === histObs) {
            diffs.ai_observations = { type: 'identical', label: 'Identical' };
        } else {
            const lenDiff = currObs.length - histObs.length;
            diffs.ai_observations = {
                type: 'changed',
                label: lenDiff !== 0 ? `Changed (${lenDiff > 0 ? '+' : ''}${lenDiff} chars)` : 'Changed'
            };
        }

        // Learned Principles - use char count for consistency with other fields
        const currPrinc = (current.learned_principles || '').trim();
        const histPrinc = (historic.learned_principles || '').trim();
        if (currPrinc === histPrinc) {
            diffs.learned_principles = { type: 'identical', label: 'Identical' };
        } else {
            const princDiff = currPrinc.length - histPrinc.length;
            diffs.learned_principles = {
                type: 'changed',
                label: princDiff !== 0 ? `Changed (${princDiff > 0 ? '+' : ''}${princDiff} chars)` : 'Changed'
            };
        }

        // Recent Work - add char count for consistency
        const currRecent = (current.recent_work || '').trim();
        const histRecent = (historic.recent_work || '').trim();
        if (currRecent === histRecent) {
            diffs.recent_work = { type: 'identical', label: 'Identical' };
        } else {
            const recentDiff = currRecent.length - histRecent.length;
            diffs.recent_work = {
                type: 'changed',
                label: recentDiff !== 0 ? `Changed (${recentDiff > 0 ? '+' : ''}${recentDiff} chars)` : 'Changed'
            };
        }

        // Collaboration Notes - add char count for consistency
        const currNotes = (current.collaboration_notes || '').trim();
        const histNotes = (historic.collaboration_notes || '').trim();
        if (currNotes === histNotes) {
            diffs.collaboration_notes = { type: 'identical', label: 'Identical' };
        } else {
            const notesDiff = currNotes.length - histNotes.length;
            diffs.collaboration_notes = {
                type: 'changed',
                label: notesDiff !== 0 ? `Changed (${notesDiff > 0 ? '+' : ''}${notesDiff} chars)` : 'Changed'
            };
        }

        return diffs;
    }

    // Show snapshot preview (replaces list view)
    showSnapshotPreview(snapshot) {
        // Store the selected snapshot for later use
        this.selectedSnapshot = snapshot;
        this.previewViewMode = 'snapshot'; // Default to showing snapshot content

        const drawer = document.getElementById('history-drawer');
        const title = document.getElementById('history-title');

        if (!drawer) return;

        // Update title to show snapshot time
        const relativeTime = this.formatRelativeTime(snapshot.timestamp);
        title.textContent = `Snapshot: ${relativeTime}`;

        // Compute field diffs
        this.previewFieldDiffs = this.computeFieldDiffs(snapshot);

        // Update badges
        this.updatePreviewBadges();

        // Populate preview content
        this.populatePreviewContent('snapshot');

        // Switch to preview state
        drawer.classList.add('history-preview-active');

        // Reset toggle to snapshot view
        const toggleBtns = document.querySelectorAll('.history-toggle__btn');
        toggleBtns.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.view === 'snapshot');
        });

        console.log(`👁️ Showing preview for snapshot from ${snapshot.timestamp}`);
    }

    // Hide snapshot preview (return to list view)
    hideSnapshotPreview() {
        const drawer = document.getElementById('history-drawer');
        const title = document.getElementById('history-title');

        if (!drawer) return;

        // Reset title
        title.textContent = 'Profile History';

        // Clear selected snapshot
        this.selectedSnapshot = null;
        this.previewFieldDiffs = null;

        // Switch back to list state
        drawer.classList.remove('history-preview-active');

        console.log('👁️ Returned to history list');
    }

    // Update badge elements based on computed diffs
    updatePreviewBadges() {
        const diffs = this.previewFieldDiffs;
        if (!diffs) return;

        const badgeMap = {
            'ai_observations': 'badge-observations',
            'learned_principles': 'badge-principles',
            'recent_work': 'badge-recent',
            'collaboration_notes': 'badge-notes'
        };

        for (const [field, elementId] of Object.entries(badgeMap)) {
            const badge = document.getElementById(elementId);
            if (badge && diffs[field]) {
                badge.textContent = diffs[field].label;
                badge.className = `history-field__badge ${diffs[field].type}`;
            }
        }
    }

    // Populate preview content based on toggle state (snapshot vs current)
    populatePreviewContent(viewMode) {
        const snapshot = this.selectedSnapshot;
        if (!snapshot) return;

        const isSnapshot = viewMode === 'snapshot';
        const source = isSnapshot ? snapshot.relationship : this.storage.data.relationship;

        // Content mapping
        const contentMap = {
            'content-observations': source?.ai_observations || '',
            'content-principles': source?.learned_principles || '',
            'content-recent': source?.recent_work || '',
            'content-notes': source?.collaboration_notes || ''
        };

        for (const [elementId, content] of Object.entries(contentMap)) {
            const el = document.getElementById(elementId);
            if (el) {
                el.textContent = content;
            }
        }

        this.previewViewMode = viewMode;
    }

    // Handle toggle button click
    handlePreviewToggle(viewMode) {
        // Update toggle button states
        const toggleBtns = document.querySelectorAll('.history-toggle__btn');
        toggleBtns.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.view === viewMode);
        });

        // Repopulate content
        this.populatePreviewContent(viewMode);
    }

    // Restore from preview (using selected snapshot)
    restoreFromPreview() {
        if (!this.selectedSnapshot) {
            this.showToast('No snapshot selected', 3000);
            return;
        }

        const timestamp = this.selectedSnapshot.timestamp;
        const relativeTime = this.formatRelativeTime(timestamp);

        // No additional confirm needed - preview IS the confirmation
        // User has already seen the content
        this.restoreSnapshot(timestamp, this.selectedSnapshot);
    }

    // Delete snapshot from preview (Phase 4) - Shows modal confirmation
    deleteFromPreview() {
        if (!this.selectedSnapshot) {
            this.showToast('No snapshot selected', 3000);
            return;
        }

        // Show the delete confirmation modal
        const modal = document.getElementById('snapshot-delete-modal');
        const timeSpan = document.getElementById('snapshot-delete-time');

        if (modal && timeSpan) {
            // Show relative time in the modal
            timeSpan.textContent = this.formatRelativeTime(this.selectedSnapshot.timestamp);
            modal.classList.add('visible');
        }
    }

    // Actually execute the delete (called from modal confirm)
    async executeSnapshotDelete() {
        if (!this.selectedSnapshot) return;

        const timestamp = this.selectedSnapshot.timestamp;
        const normalizedTs = this.normalizeTimestamp(timestamp);
        const cloudId = this.selectedSnapshot.cloudId;

        // Close modal immediately for responsiveness
        const modal = document.getElementById('snapshot-delete-modal');
        if (modal) modal.classList.remove('visible');

        // Disable delete button to prevent double-click
        const deleteBtn = document.getElementById('preview-delete-btn');
        if (deleteBtn) {
            deleteBtn.disabled = true;
            deleteBtn.textContent = '🗑️ Deleting...';
        }

        try {
            // 1. Remove from cloud FIRST (await to prevent race condition)
            if (cloudId && this.storage.supabaseStorage) {
                const result = await this.storage.supabaseStorage.deleteSnapshotFromCloud(cloudId);
                if (!result.success) {
                    console.warn('Cloud delete failed:', result.error);
                }
            }

            // 2. Remove from localStorage
            const historyKey = this.getHistoryKey();
            let history = JSON.parse(localStorage.getItem(historyKey) || '[]');
            history = history.filter(s => this.normalizeTimestamp(s.timestamp) !== normalizedTs);
            localStorage.setItem(historyKey, JSON.stringify(history));

            // 3. Remove from in-memory cloud cache AND decrement total
            this.cloudSnapshots = this.cloudSnapshots.filter(
                s => this.normalizeTimestamp(s.timestamp) !== normalizedTs
            );
            if (this.cloudHistoryTotal > 0) {
                this.cloudHistoryTotal--;
            }

            // 4. Return to list and show toast
            this.hideSnapshotPreview();
            this.populateHistoryList();
            this.showToast('Snapshot deleted');

        } catch (error) {
            console.error('Delete failed:', error);
            this.showToast('Failed to delete snapshot', 3000);
        } finally {
            // Re-enable button
            if (deleteBtn) {
                deleteBtn.disabled = false;
                deleteBtn.textContent = '🗑️ Delete Snapshot';
            }
        }
    }

    // Cancel snapshot delete (close modal)
    cancelSnapshotDelete() {
        const modal = document.getElementById('snapshot-delete-modal');
        if (modal) modal.classList.remove('visible');
    }

    // =========================================================================

    // Format date for display
    formatDate(isoTimestamp) {
        const date = new Date(isoTimestamp);
        return date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
        });
    }

    // Show restore confirmation
    // Phase 2: cloudSnapshot param for cloud-only restores
    confirmRestore(timestamp, cloudSnapshot = null) {
        // Try to find snapshot for display info
        let snapshot = null;
        const normalizedTs = this.normalizeTimestamp(timestamp);

        // Check localStorage first (with normalized comparison)
        const history = this.getProfileHistory();
        snapshot = history.find(s => this.normalizeTimestamp(s.timestamp) === normalizedTs);

        // If not found, check cloud snapshots
        if (!snapshot && cloudSnapshot) {
            snapshot = cloudSnapshot;
        } else if (!snapshot && this.cloudSnapshots) {
            snapshot = this.cloudSnapshots.find(s => this.normalizeTimestamp(s.timestamp) === normalizedTs);
        }

        if (!snapshot) {
            this.showToast('Snapshot not found', 3000);
            return;
        }

        const relativeTime = this.formatRelativeTime(timestamp);

        // Use existing confirmation modal pattern if available, otherwise simple confirm
        if (window.confirm(
            `Restore to ${relativeTime}?\n\n` +
            `This will replace your current:\n` +
            `• Learned Principles\n` +
            `• AI Observations\n` +
            `• Recent Work\n\n` +
            `Seeds and Contexts are NOT affected.\n\n` +
            `Your current state will be saved before restoring (so you can undo).`
        )) {
            this.restoreSnapshot(timestamp, cloudSnapshot);
        }
    }

    // ============================================================================

    // Show toast notification
    // Parser Hardening (Dec 15, 2025): Added type parameter for warning styling
    // type: 'info' (default), 'warning' (click-to-dismiss, amber styling)
    showToast(message, duration = 3000, type = 'info') {
        const existing = document.querySelector('.toast-notification');
        if (existing) existing.remove();

        const toast = document.createElement('div');
        toast.className = 'toast-notification';

        // Add type-specific styling
        if (type === 'warning') {
            toast.classList.add('warning');

            // Create close button for warnings (click-to-dismiss)
            const closeBtn = document.createElement('button');
            closeBtn.className = 'toast-close';
            closeBtn.innerHTML = '×';
            closeBtn.setAttribute('aria-label', 'Close');
            closeBtn.onclick = () => {
                toast.classList.remove('visible');
                setTimeout(() => toast.remove(), 300);
            };

            // Create message container
            const messageSpan = document.createElement('span');
            messageSpan.textContent = message;

            toast.appendChild(messageSpan);
            toast.appendChild(closeBtn);
        } else {
            toast.textContent = message;
        }

        document.body.appendChild(toast);

        // Trigger animation
        setTimeout(() => toast.classList.add('visible'), 10);

        // Auto-dismiss for non-warning toasts only
        // Warnings stay until user clicks close
        if (type !== 'warning') {
            setTimeout(() => {
                toast.classList.remove('visible');
                setTimeout(() => toast.remove(), 300);
            }, duration);
        }
    }

    /**
     * Show cognitive toolkit prompt after profile creation
     * Offers user the 4 cognitive commands as an integrated thinking system
     */
    showCognitiveToolkitPrompt(profileId) {
        // Check if user already has cognitive toolkit in this profile
        // Match by template name since template_source is a UUID FK
        const toolkitTemplateNames = [
            'Creative Thinking',
            'Deep Analysis',
            'Breakthrough Innovation',
            'Systematic Audit'
        ];
        const existingCount = toolkitTemplateNames.filter(name =>
            window.contextUI?.contexts?.some(c => c.name === name)
        ).length;

        if (existingCount === 4) {
            // Already has full toolkit - still dispatch event so completion modal can show
            window.dispatchEvent(new CustomEvent('cognitive-toolkit-closed', { detail: { action: 'already_complete' } }));
            return;
        }

        // Create and show the modal
        const modal = document.createElement('div');
        modal.id = 'cognitive-toolkit-prompt';
        modal.className = 'modal-overlay visible';

        modal.innerHTML = `
            <div class="modal-content toolkit-prompt-content">
                <div class="toolkit-prompt-header">
                    <span class="toolkit-prompt-icon">🧠</span>
                    <h3>Add Cognitive Toolkit?</h3>
                </div>
                <div class="toolkit-prompt-body">
                    <p>These 4 commands enhance how AI thinks with you:</p>
                    <ul class="toolkit-list">
                        <li><code>[!creative]</code> — Lateral thinking, pattern breaking</li>
                        <li><code>[!deeper]</code> — Maximum-depth analysis</li>
                        <li><code>[!breakthrough]</code> — Innovation synthesis</li>
                        <li><code>[!audit]</code> — Systematic evaluation</li>
                    </ul>
                    <p class="toolkit-stack-hint">
                        They work together: <code>[!audit] [!creative]</code> runs both.
                    </p>
                </div>
                <div class="toolkit-prompt-actions">
                    <button class="btn-primary toolkit-yes">Yes, add them</button>
                    <button class="btn-secondary toolkit-browse">Browse templates</button>
                    <button class="btn-tertiary toolkit-skip">Skip</button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        // Event handlers
        modal.querySelector('.toolkit-yes').onclick = async () => {
            const btn = modal.querySelector('.toolkit-yes');
            btn.textContent = 'Adding...';
            btn.disabled = true;

            await window.contextUI?.addCognitiveToolkit();
            modal.remove();
            window.dispatchEvent(new CustomEvent('cognitive-toolkit-closed', { detail: { action: 'accepted' } }));

            // Track analytics
            if (window.Analytics) {
                window.Analytics.track('toolkit_prompt_accepted');
            }
        };

        modal.querySelector('.toolkit-browse').onclick = () => {
            modal.remove();
            window.dispatchEvent(new CustomEvent('cognitive-toolkit-closed', { detail: { action: 'browse' } }));
            window.contextUI?.showTemplateLibrary();

            // Track analytics
            if (window.Analytics) {
                window.Analytics.track('toolkit_prompt_browse');
            }
        };

        modal.querySelector('.toolkit-skip').onclick = () => {
            modal.remove();
            window.dispatchEvent(new CustomEvent('cognitive-toolkit-closed', { detail: { action: 'skipped' } }));

            // Track analytics
            if (window.Analytics) {
                window.Analytics.track('toolkit_prompt_skipped');
            }
        };

        // Close on background click
        modal.onclick = (e) => {
            if (e.target === modal) {
                modal.remove();
                window.dispatchEvent(new CustomEvent('cognitive-toolkit-closed', { detail: { action: 'dismissed' } }));
                if (window.Analytics) {
                    window.Analytics.track('toolkit_prompt_dismissed');
                }
            }
        };
    }

    // Parse AI response (Session 26g: Now async with conflict handling)
    async parseResponse() {
        try {
            const responseTextArea = document.getElementById('ai-response');
            const responseText = responseTextArea?.value;
            if (!responseText) {
                this.updateStatus('No response to parse');
                return;
            }

            // SESSION 26g FIX: Force refresh from cloud BEFORE parsing
            // This ensures we have the latest version, preventing sync conflicts
            // Root cause: Local version can be stale due to background saves from other
            // parts of the app (energy history, form blurs, etc.)
            console.log('🔄 Refreshing from cloud before parsing...');
            await this.storage.load();

            // CRITICAL FIX (Session 22K.2): Refresh data reference before parsing
            // Parser accesses window.ProtocolMemoryApp.storage.data via getExistingSeeds()
            // Storage operations can replace data object, breaking parser's reference to current seeds
            // This prevents seeds from being appended correctly
            if (window.ProtocolMemoryApp?.storage) {
                window.ProtocolMemoryApp.storage.data = this.storage.data;
            }

            // Rollback UI (Dec 2025): Snapshot current state before parse
            // This enables time-travel / rollback if parse produces unwanted changes
            this.snapshotBeforeParse('parse');

            // Session 26g: Now await parseAndApply and handle conflicts
            const result = await this.parser.parseAndApply(responseText, this.storage);
            const { updates, success, conflict } = result;

            // Session 26h Phase B.6: Handle empty parse result (no [!wrap] block found)
            if (updates?.empty) {
                this.showToast('ℹ️ No [!wrap] block found — no changes applied', 4000);
                this.updateStatus('No [!wrap] block found in response');
                // Don't clear textarea - let user edit/retry
                return;
            }

            // Update prompt engine with new data
            this.promptEngine.data = this.storage.data;

            // CRITICAL FIX (Session 22K.2): Clear cache and refresh seeds UI after parsing
            // Parser updates storage.data directly via deepMerge, bypassing seedsManager.saveSeeds()
            // seedsManager.saveSeeds() normally calls clearCache(), but parser path doesn't
            // Result: getAllSeeds() returns stale cached data even though storage has new seeds
            // Fix: Explicitly clear cache before loadSeeds() to force fresh read from storage
            if (this.seedsManager) {
                this.seedsManager.clearCache();
            }
            if (this.seedsUI) {
                this.seedsUI.loadSeeds();
            }

            // FIX (Session 22K.2 Phase 4B.3f): Refresh energy timestamp UI after parsing
            // Parser sets energy_updated_at but UI wasn't being updated to reflect new timestamp
            this.updateEnergyTimestamp();

            // UX improvements (Session 22K.2):
            // 1. Clear the textarea (ready for next paste)
            if (responseTextArea) {
                responseTextArea.value = '';
                // Session 26h Phase B.6: Reset indicator when clearing textarea
                const wrapIndicator = document.getElementById('wrap-detection-indicator');
                if (wrapIndicator) {
                    wrapIndicator.classList.remove('visible', 'ready', 'warning');
                }
            }

            // Session 26g: Handle sync conflict case
            if (conflict) {
                this.showToast('⚠️ Sync conflict - data refreshed from cloud. Try again.', 5000);
                this.updateStatus('Sync conflict detected - data refreshed');
                return;
            }

            // Session 26h Phase B.5: Handle CONTEXT_CREATE
            // Emergency Fix (Dec 10, 2025): Now supports MULTIPLE CONTEXT_CREATE blocks
            // Parser extracts context data array; we handle async Supabase creation here
            let contextsCreated = 0;
            let contextsFailed = 0;
            if (updates.contextsToCreate && updates.contextsToCreate.length > 0) {
                for (const contextData of updates.contextsToCreate) {
                    const contextResult = await this.handleContextCreate(contextData);
                    if (contextResult.success) {
                        contextsCreated++;
                    } else if (contextResult.warning) {
                        console.warn('⚠️ Context creation skipped:', contextResult.warning);
                        contextsFailed++;
                    }
                }
                console.log(`📋 Contexts created: ${contextsCreated}, failed: ${contextsFailed}`);
            }

            // Parser Hardening (Dec 15, 2025): Handle lint results
            // Philosophy: "Graceful tolerance" - save what we got, but inform user of issues
            const lint = updates.lint;
            if (lint) {
                // If there are issues, show warning toast instead of success
                if (!lint.valid && lint.issues?.length > 0) {
                    const issueList = lint.issues.map(i => `• ${i}`).join('\n');
                    this.showToast(
                        `⚠️ Session recorded with issues:\n\n${issueList}\n\n💡 Ask your AI to regenerate [!wrap] with these corrections`,
                        0,  // Duration ignored for warnings (click-to-dismiss)
                        'warning'
                    );
                    this.updateStatus('Parsed with lint issues');

                    // Still regenerate prompt and update UI (data was saved)
                    if (window.updatePulseIndicator) {
                        window.updatePulseIndicator();
                    }
                    console.log('🔄 Auto-regenerating prompt after parse (with lint issues)...');
                    this.generatePrompt();
                    return;  // Exit early - warning toast shown instead of success
                }
            }

            // 2. Show success toast with details (Part 9: enhanced feedback)
            // Session 26g Phase B: Use stats from parser for accurate counts
            const stats = updates.stats || {};
            const rel = updates.relationship || {};

            // Build specific list of what was updated
            const parts = [];
            if (stats.seedsCreated > 0) {
                parts.push(`+${stats.seedsCreated} seed${stats.seedsCreated !== 1 ? 's' : ''}`);
            }
            if (stats.seedsEdited > 0) {
                parts.push(`${stats.seedsEdited} edited`);
            }
            if (contextsCreated > 0) {
                parts.push(`+${contextsCreated} context${contextsCreated !== 1 ? 's' : ''}`);
            }
            if (contextsFailed > 0) {
                parts.push(`${contextsFailed} context${contextsFailed !== 1 ? 's' : ''} failed`);
            }
            if (stats.currentStateFields?.length > 0) {
                parts.push('state updated');
            }
            if (rel.ai_observations) parts.push('Observations updated');
            if (rel.recent_work) parts.push('Recent work updated');
            if (rel.learned_principles) parts.push('Principles updated');
            if (rel.last_session_timestamp && parts.length === 0) {
                // Only show timestamp update if nothing else changed
                parts.push('Session timestamp recorded');
            }

            let message = '✅ Session recorded!';
            if (parts.length > 0) {
                message += ' ' + parts.join(' • ');
            }

            // Parser Hardening: Show warnings directly in toast (no console friction)
            const warnings = lint?.warnings || [];
            if (warnings.length > 0) {
                message += '\n\n⚠️ ' + warnings.join('\n⚠️ ');
            }

            this.showToast(message, warnings.length > 0 ? 6000 : 4000);
            this.updateStatus('Response parsed and applied');

            // Part 9: Update pulse indicator after successful parse
            if (window.updatePulseIndicator) {
                window.updatePulseIndicator();
            }

            // Emergency Bugfix (Dec 11, 2025): Auto-regenerate prompt after successful parse
            // User expectation: After parsing [!wrap], the generated prompt should reflect new data
            // Without this, users had to manually click Regenerate to see updated prompt
            // Visual feedback: Hero state transitions generating → ready, subtitle updates
            console.log('🔄 Auto-regenerating prompt after successful parse...');
            this.generatePrompt();

            // Additional visual feedback: Brief highlight on prompt textarea
            const promptTextarea = document.getElementById('generated-prompt');
            if (promptTextarea) {
                promptTextarea.classList.add('just-updated');
                setTimeout(() => {
                    promptTextarea.classList.remove('just-updated');
                }, 1500);
            }

            console.log('✅ Prompt regenerated with updated data');
        } catch (error) {
            console.error('🤔 AI response speaks in tongues:', error);
            this.showToast('❌ Parse failed: ' + error.message, 5000);
            this.updateStatus('Parse failed: ' + error.message);
        }
    }

    // =========================================================================
    // Generate Mode Wrap Preview (Dec 28, 2025)
    // Mirrors integrated chat's preview modal for consistent UX
    // Flow: Parse button → Preview modal → Review → Apply/Cancel
    // =========================================================================

    /**
     * Show wrap preview in drawer (transitions from input screen to preview screen)
     * Called when user clicks "Preview Changes" button
     */
    async showWrapPreview() {
        try {
            const responseTextArea = document.getElementById('ai-response');
            const responseText = responseTextArea?.value;
            if (!responseText) {
                this.updateStatus('No response to parse');
                return;
            }

            // Check for [!wrap] block first
            if (!/\[!wrap\][\s\S]*?\[\/wrap\]/i.test(responseText)) {
                this.showToast('ℹ️ No [!wrap] block found — nothing to preview', 4000);
                return;
            }

            console.log('📋 Parsing wrap for preview...');

            // Parse without applying (dry run)
            const result = this.parser.parse(responseText, this.storage.data);
            console.log('📋 Preview parse result:', result);

            // Check for empty result
            if (result.empty) {
                this.showToast('ℹ️ No extractable content found in wrap', 4000);
                return;
            }

            // Store pending data for later apply
            this.pendingWrapParseResult = result;
            this.pendingWrapContent = responseText;

            // Render preview content
            this.renderPreviewContent(result);

            // Transition to preview screen (same drawer, different content)
            this.showPreviewScreen();

        } catch (error) {
            console.error('📋 Preview parse error:', error);
            this.showToast('❌ Preview failed: ' + error.message, 5000);
        }
    }

    /**
     * Transition drawer to preview screen
     */
    showPreviewScreen() {
        if (this.updateDrawerInputScreen) {
            this.updateDrawerInputScreen.style.display = 'none';
        }
        if (this.updateDrawerPreviewScreen) {
            this.updateDrawerPreviewScreen.style.display = 'block';
        }
        if (this.updateDrawerBackBtn) {
            this.updateDrawerBackBtn.style.display = 'block';
        }
        if (this.updateDrawerTitle) {
            this.updateDrawerTitle.textContent = 'Preview Changes';
        }
        console.log('📋 Transitioned to preview screen');
    }

    /**
     * Transition drawer back to input screen
     * Called when user clicks back button or Cancel
     */
    showUpdateInput() {
        if (this.updateDrawerPreviewScreen) {
            this.updateDrawerPreviewScreen.style.display = 'none';
        }
        if (this.updateDrawerInputScreen) {
            this.updateDrawerInputScreen.style.display = 'block';
        }
        if (this.updateDrawerBackBtn) {
            this.updateDrawerBackBtn.style.display = 'none';
        }
        if (this.updateDrawerTitle) {
            this.updateDrawerTitle.textContent = 'Update Context';
        }
        console.log('📋 Returned to input screen');
    }

    /**
     * Close the update drawer completely
     */
    closeUpdateDrawer() {
        // Defensive blur: Release focus to prevent iOS touch event corruption
        document.activeElement?.blur();

        // First return to input screen (reset state)
        this.showUpdateInput();

        // Then close the drawer using the global drawer close mechanism
        const updateDrawer = document.getElementById('update-drawer');
        if (updateDrawer) {
            updateDrawer.classList.remove('open');
            document.body.classList.remove('drawer-open');
        }
        console.log('📋 Update drawer closed');
    }

    /**
     * Render preview content in the drawer preview body
     * Mirrors chat-ui.js renderPreviewContent logic
     */
    renderPreviewContent(result) {
        if (!this.updatePreviewBody) return;

        const sections = [];
        const updates = result || {};
        const stats = updates.stats || {};
        const lint = updates.lint || { valid: true, issues: [], warnings: [] };

        // Extract data from updates
        const base = updates.base || {};
        const relationship = updates.relationship || {};
        const currentState = base.current_state || {};
        const seeds = base.workspace?.conversation_seeds || [];
        const contextsToCreate = updates.contextsToCreate || [];

        // Seeds section - Show ONLY delta (created/edited seeds)
        const deltaSeeds = seeds.filter(s => s._isNew || s._isEdited);
        if (deltaSeeds.length > 0 || stats.seedsCreated > 0 || stats.seedsEdited > 0) {
            const seedItems = deltaSeeds.map(seed => {
                const isEdit = seed._isEdited;
                const icon = isEdit ? '✏️' : '+';
                const iconClass = isEdit ? 'chat-wrap-preview__seed-icon--edit' : 'chat-wrap-preview__seed-icon--create';
                const meta = [];
                if (seed.type) meta.push(seed.type);
                if (seed.status && seed.status !== 'active') meta.push(seed.status);
                if (seed.priority && seed.priority !== 'medium') meta.push(seed.priority);
                if (seed.notes) meta.push('has notes');

                return `
                    <li class="chat-wrap-preview__seed-item">
                        <span class="chat-wrap-preview__seed-icon ${iconClass}">${icon}</span>
                        <span class="chat-wrap-preview__seed-text">${this.escapeHtml(seed.text || '')}</span>
                        ${meta.length > 0 ? `<span class="chat-wrap-preview__seed-meta">(${meta.join(', ')})</span>` : ''}
                    </li>
                `;
            }).join('');

            const seedCount = deltaSeeds.length || (stats.seedsCreated || 0) + (stats.seedsEdited || 0);
            sections.push(`
                <div class="chat-wrap-preview__section">
                    <h4 class="chat-wrap-preview__section-title">Seeds (${seedCount} changed)</h4>
                    <ul class="chat-wrap-preview__seeds">
                        ${seedItems || '<li class="chat-wrap-preview__seed-item chat-wrap-preview__seed-item--empty">No seed changes in this wrap</li>'}
                    </ul>
                </div>
            `);
        }

        // Observations section
        if (relationship.ai_observations) {
            const fullText = relationship.ai_observations;
            const isLong = fullText.length > 300;
            const sectionId = `gen-obs-${Date.now()}`;
            sections.push(`
                <div class="chat-wrap-preview__section">
                    <h4 class="chat-wrap-preview__section-title">Observations</h4>
                    <div class="chat-wrap-preview__section-content ${isLong ? 'chat-wrap-preview__section-content--collapsed' : ''}" id="${sectionId}">${this.escapeHtml(fullText)}</div>
                    ${isLong ? `<button class="chat-wrap-preview__expand-btn" onclick="this.previousElementSibling.classList.toggle('chat-wrap-preview__section-content--collapsed'); this.textContent = this.textContent === 'Show more ↓' ? 'Show less ↑' : 'Show more ↓';">Show more ↓</button>` : ''}
                </div>
            `);
        }

        // Principles section
        if (relationship.learned_principles) {
            const fullText = relationship.learned_principles;
            const isLong = fullText.length > 300;
            const sectionId = `gen-prin-${Date.now()}`;
            sections.push(`
                <div class="chat-wrap-preview__section">
                    <h4 class="chat-wrap-preview__section-title">Principles</h4>
                    <div class="chat-wrap-preview__section-content ${isLong ? 'chat-wrap-preview__section-content--collapsed' : ''}" id="${sectionId}">${this.escapeHtml(fullText)}</div>
                    ${isLong ? `<button class="chat-wrap-preview__expand-btn" onclick="this.previousElementSibling.classList.toggle('chat-wrap-preview__section-content--collapsed'); this.textContent = this.textContent === 'Show more ↓' ? 'Show less ↑' : 'Show more ↓';">Show more ↓</button>` : ''}
                </div>
            `);
        }

        // Recent Work section
        if (relationship.recent_work) {
            const fullText = relationship.recent_work;
            const isLong = fullText.length > 300;
            const sectionId = `gen-work-${Date.now()}`;
            sections.push(`
                <div class="chat-wrap-preview__section">
                    <h4 class="chat-wrap-preview__section-title">Recent Work</h4>
                    <div class="chat-wrap-preview__section-content ${isLong ? 'chat-wrap-preview__section-content--collapsed' : ''}" id="${sectionId}">${this.escapeHtml(fullText)}</div>
                    ${isLong ? `<button class="chat-wrap-preview__expand-btn" onclick="this.previousElementSibling.classList.toggle('chat-wrap-preview__section-content--collapsed'); this.textContent = this.textContent === 'Show more ↓' ? 'Show less ↑' : 'Show more ↓';">Show more ↓</button>` : ''}
                </div>
            `);
        }

        // Energy section
        if (currentState.energy) {
            const energyLabels = { l: 'Low', m: 'Medium', h: 'High' };
            sections.push(`
                <div class="chat-wrap-preview__section">
                    <h4 class="chat-wrap-preview__section-title">Energy State</h4>
                    <div class="chat-wrap-preview__energy">
                        <span class="chat-wrap-preview__energy-label">Energy:</span>
                        <span class="chat-wrap-preview__energy-value">${energyLabels[currentState.energy] || currentState.energy}</span>
                    </div>
                </div>
            `);
        }

        // Current State fields (location, availability, focus)
        const stateFields = [];
        if (currentState.location) stateFields.push(`Location: ${currentState.location}`);
        if (currentState.availability) stateFields.push(`Availability: ${currentState.availability}`);
        if (currentState.focus) stateFields.push(`Focus: ${currentState.focus}`);

        if (stateFields.length > 0) {
            sections.push(`
                <div class="chat-wrap-preview__section">
                    <h4 class="chat-wrap-preview__section-title">State Updates</h4>
                    <div class="chat-wrap-preview__section-content">
                        ${stateFields.map(f => this.escapeHtml(f)).join('<br>')}
                    </div>
                </div>
            `);
        }

        // Contexts to create
        if (contextsToCreate.length > 0) {
            const contextItems = contextsToCreate.map(ctx => `
                <li class="chat-wrap-preview__seed-item">
                    <span class="chat-wrap-preview__seed-icon chat-wrap-preview__seed-icon--create">+</span>
                    <span class="chat-wrap-preview__seed-text">${this.escapeHtml(ctx.name || 'Unnamed context')}</span>
                    ${ctx.command ? `<span class="chat-wrap-preview__seed-meta">(/${ctx.command})</span>` : ''}
                </li>
            `).join('');

            sections.push(`
                <div class="chat-wrap-preview__section">
                    <h4 class="chat-wrap-preview__section-title">Contexts (${contextsToCreate.length})</h4>
                    <ul class="chat-wrap-preview__seeds">
                        ${contextItems}
                    </ul>
                </div>
            `);
        }

        // Warnings section
        if (!lint.valid || lint.issues?.length > 0 || lint.warnings?.length > 0) {
            const allWarnings = [...(lint.issues || []), ...(lint.warnings || [])];
            const warningItems = allWarnings.map(w => `
                <div class="chat-wrap-preview__warning-item">
                    <span class="chat-wrap-preview__warning-icon">⚠️</span>
                    <span>${this.escapeHtml(w)}</span>
                </div>
            `).join('');

            sections.push(`
                <div class="chat-wrap-preview__section">
                    <h4 class="chat-wrap-preview__section-title">Warnings</h4>
                    <div class="chat-wrap-preview__section-content chat-wrap-preview__warnings">
                        ${warningItems}
                    </div>
                </div>
            `);
        }

        // Empty state
        if (sections.length === 0) {
            this.updatePreviewBody.innerHTML = `
                <div class="chat-wrap-preview__empty">
                    <div class="chat-wrap-preview__empty-icon">📋</div>
                    <p>No extractable content found in this wrap.</p>
                    <p>Try asking your AI to regenerate the [!wrap] block.</p>
                </div>
            `;
        } else {
            this.updatePreviewBody.innerHTML = sections.join('');
        }
    }

    /**
     * Helper to escape HTML
     */
    escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    /**
     * Apply the pending wrap (called from preview screen Apply button)
     * Uses the original parseResponse logic but with pre-parsed result
     */
    async applyPendingWrap() {
        if (!this.pendingWrapContent) {
            console.warn('📋 No pending wrap to apply');
            return;
        }

        try {
            // Show loading state on apply button
            const applyBtn = document.getElementById('update-preview-apply');
            if (applyBtn) {
                applyBtn.disabled = true;
                applyBtn.textContent = 'Applying...';
            }

            // Follow the same flow as parseResponse but use stored content
            const responseTextArea = document.getElementById('ai-response');
            const responseText = this.pendingWrapContent;

            // SESSION 26g FIX: Force refresh from cloud BEFORE parsing
            console.log('🔄 Refreshing from cloud before applying...');
            await this.storage.load();

            // CRITICAL FIX (Session 22K.2): Refresh data reference before parsing
            if (window.ProtocolMemoryApp?.storage) {
                window.ProtocolMemoryApp.storage.data = this.storage.data;
            }

            // Rollback UI: Snapshot current state before parse
            this.snapshotBeforeParse('parse');

            // Session 26g: Parse and apply
            const result = await this.parser.parseAndApply(responseText, this.storage);
            const { updates, success, conflict } = result;

            // Session 26h: Handle empty parse result
            if (updates?.empty) {
                this.showToast('ℹ️ No [!wrap] block found — no changes applied', 4000);
                this.updateStatus('No [!wrap] block found in response');
                this.resetApplyButton();
                return;
            }

            // Update prompt engine with new data
            this.promptEngine.data = this.storage.data;

            // CRITICAL FIX (Session 22K.2): Clear cache and refresh seeds UI
            if (this.seedsManager) {
                this.seedsManager.clearCache();
            }
            if (this.seedsUI) {
                this.seedsUI.loadSeeds();
            }

            // FIX (Session 22K.2 Phase 4B.3f): Refresh energy timestamp UI
            this.updateEnergyTimestamp();

            // Clear the textarea (ready for next paste)
            if (responseTextArea) {
                responseTextArea.value = '';
                // Reset indicator
                const wrapIndicator = document.getElementById('wrap-detection-indicator');
                if (wrapIndicator) {
                    wrapIndicator.classList.remove('visible', 'ready', 'warning');
                }
            }

            // Session 26g: Handle sync conflict case
            if (conflict) {
                this.showToast('⚠️ Sync conflict - data refreshed from cloud. Try again.', 5000);
                this.updateStatus('Sync conflict detected - data refreshed');
                this.resetApplyButton();
                return;
            }

            // Session 26h Phase B.5: Handle CONTEXT_CREATE
            let contextsCreated = 0;
            let contextsFailed = 0;
            if (updates.contextsToCreate && updates.contextsToCreate.length > 0) {
                for (const contextData of updates.contextsToCreate) {
                    const contextResult = await this.handleContextCreate(contextData);
                    if (contextResult.success) {
                        contextsCreated++;
                    } else if (contextResult.warning) {
                        console.warn('⚠️ Context creation skipped:', contextResult.warning);
                        contextsFailed++;
                    }
                }
                console.log(`📋 Contexts created: ${contextsCreated}, failed: ${contextsFailed}`);
            }

            // Parser Hardening: Handle lint results
            const lint = updates.lint;
            if (lint) {
                if (!lint.valid && lint.issues?.length > 0) {
                    const issueList = lint.issues.map(i => `• ${i}`).join('\n');
                    this.showToast(
                        `⚠️ Session recorded with issues:\n\n${issueList}\n\n💡 Ask your AI to regenerate [!wrap] with these corrections`,
                        0,
                        'warning'
                    );
                    this.updateStatus('Parsed with lint issues');

                    if (window.updatePulseIndicator) {
                        window.updatePulseIndicator();
                    }
                    console.log('🔄 Auto-regenerating prompt after parse (with lint issues)...');
                    this.generatePrompt();
                    this.clearPendingWrap();
                    this.resetApplyButton();
                    return;
                }
            }

            // Build success toast with details
            const stats = updates.stats || {};
            const rel = updates.relationship || {};

            const parts = [];
            if (stats.seedsCreated > 0) {
                parts.push(`+${stats.seedsCreated} seed${stats.seedsCreated !== 1 ? 's' : ''}`);
            }
            if (stats.seedsEdited > 0) {
                parts.push(`${stats.seedsEdited} edited`);
            }
            if (contextsCreated > 0) {
                parts.push(`+${contextsCreated} context${contextsCreated !== 1 ? 's' : ''}`);
            }
            if (contextsFailed > 0) {
                parts.push(`${contextsFailed} context${contextsFailed !== 1 ? 's' : ''} failed`);
            }
            if (stats.currentStateFields?.length > 0) {
                parts.push('state updated');
            }
            if (rel.ai_observations) parts.push('Observations updated');
            if (rel.recent_work) parts.push('Recent work updated');
            if (rel.learned_principles) parts.push('Principles updated');
            if (rel.last_session_timestamp && parts.length === 0) {
                parts.push('Session timestamp recorded');
            }

            let message = '✅ Session recorded!';
            if (parts.length > 0) {
                message += ' ' + parts.join(' • ');
            }

            const warnings = lint?.warnings || [];
            if (warnings.length > 0) {
                message += '\n\n⚠️ ' + warnings.join('\n⚠️ ');
            }

            this.showToast(message, warnings.length > 0 ? 6000 : 4000);
            this.updateStatus('Response parsed and applied');

            // Update pulse indicator
            if (window.updatePulseIndicator) {
                window.updatePulseIndicator();
            }

            // Auto-regenerate prompt
            console.log('🔄 Auto-regenerating prompt after successful parse...');
            this.generatePrompt();

            // Visual feedback on prompt textarea
            const promptTextarea = document.getElementById('generated-prompt');
            if (promptTextarea) {
                promptTextarea.classList.add('just-updated');
                setTimeout(() => {
                    promptTextarea.classList.remove('just-updated');
                }, 1500);
            }

            console.log('✅ Wrap applied successfully via preview screen');

            // Clear pending state and close drawer
            this.clearPendingWrap();
            this.resetApplyButton();
            this.closeUpdateDrawer();

        } catch (error) {
            console.error('📋 Apply failed:', error);
            this.showToast('❌ Apply failed: ' + error.message, 5000);
            this.updateStatus('Apply failed: ' + error.message);
            this.resetApplyButton();
        }
    }

    /**
     * Clear pending wrap state
     */
    clearPendingWrap() {
        this.pendingWrapParseResult = null;
        this.pendingWrapContent = null;
    }

    /**
     * Reset apply button state
     */
    resetApplyButton() {
        const applyBtn = document.getElementById('update-preview-apply');
        if (applyBtn) {
            applyBtn.disabled = false;
            applyBtn.textContent = 'Apply to Profile';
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

    // SESSION 22D: Old initAuth() method removed - authentication now handled inline in init()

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

        // Session 24b: Account management moved to Account Settings modal
        // Old drawer handlers removed - now setup in modals below
        this.setupDeleteAccountModal();
        this.setupAccountSettingsModal();
    }

    // Session 24b: Delete Account Modal
    setupDeleteAccountModal() {
        const modal = document.getElementById('delete-account-modal');
        const input = document.getElementById('delete-account-input');
        const confirmBtn = document.getElementById('delete-account-confirm');
        const cancelBtn = document.getElementById('delete-account-cancel');

        if (!modal || !input || !confirmBtn || !cancelBtn) return;

        // Enable/disable confirm button based on input
        input.addEventListener('input', () => {
            confirmBtn.disabled = input.value !== 'DELETE';
        });

        // Cancel button
        cancelBtn.addEventListener('click', () => {
            this.closeDeleteAccountModal();
        });

        // Confirm button
        confirmBtn.addEventListener('click', async () => {
            if (input.value !== 'DELETE') return;

            try {
                confirmBtn.disabled = true;
                confirmBtn.textContent = 'Deleting...';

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
                confirmBtn.disabled = false;
                confirmBtn.textContent = 'Delete Account';
            }
        });

        // Close on overlay click
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                this.closeDeleteAccountModal();
            }
        });

        // Close on escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && modal.classList.contains('visible')) {
                this.closeDeleteAccountModal();
            }
        });
    }

    showDeleteAccountModal() {
        const modal = document.getElementById('delete-account-modal');
        const input = document.getElementById('delete-account-input');
        const confirmBtn = document.getElementById('delete-account-confirm');

        if (!modal) return;

        // Reset state
        if (input) {
            input.value = '';
        }
        if (confirmBtn) {
            confirmBtn.disabled = true;
            confirmBtn.textContent = 'Delete Account';
        }

        modal.classList.add('visible');
        input?.focus();
    }

    closeDeleteAccountModal() {
        const modal = document.getElementById('delete-account-modal');
        if (modal) {
            modal.classList.remove('visible');
        }
    }

    // Session 24b: Account Settings Modal
    setupAccountSettingsModal() {
        const modal = document.getElementById('account-settings-modal');
        const closeBtn = document.getElementById('account-settings-close');
        const settingsAccountBtn = document.getElementById('settings-account');

        // Email elements
        const emailDisplay = document.getElementById('account-email-display');
        const changeEmailBtn = document.getElementById('account-change-email-btn');
        const emailEditRow = modal?.querySelector('.email-edit-row');
        const emailDisplayRow = modal?.querySelector('.email-display-row');
        const newEmailInput = document.getElementById('account-new-email-input');
        const saveEmailBtn = document.getElementById('account-save-email-btn');
        const cancelEmailBtn = document.getElementById('account-cancel-email-btn');
        const deleteBtn = document.getElementById('account-delete-btn');

        if (!modal) return;

        // Open modal from settings menu
        if (settingsAccountBtn) {
            settingsAccountBtn.addEventListener('click', () => {
                const settingsMenu = document.getElementById('settings-menu');
                if (settingsMenu) settingsMenu.style.display = 'none';
                this.showAccountSettingsModal();
            });
        }

        // Close button
        if (closeBtn) {
            closeBtn.addEventListener('click', () => this.closeAccountSettingsModal());
        }

        // Close on overlay click
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                this.closeAccountSettingsModal();
            }
        });

        // Change email button - toggle to edit mode
        if (changeEmailBtn) {
            changeEmailBtn.addEventListener('click', () => {
                emailDisplayRow.style.display = 'none';
                emailEditRow.style.display = 'block';
                newEmailInput.value = '';
                newEmailInput.focus();
            });
        }

        // Cancel email change
        if (cancelEmailBtn) {
            cancelEmailBtn.addEventListener('click', () => {
                emailEditRow.style.display = 'none';
                emailDisplayRow.style.display = 'flex';
            });
        }

        // Save email - with better UX from original implementation
        if (saveEmailBtn) {
            saveEmailBtn.addEventListener('click', async () => {
                const newEmail = newEmailInput.value.trim();
                if (!newEmail || !newEmail.includes('@')) {
                    this.showToast('Please enter a valid email address', 'error');
                    return;
                }

                // Helper to mask email addresses (e.g., p***@gmail.com)
                const maskEmail = (email) => {
                    const [local, domain] = email.split('@');
                    if (!domain) return email;
                    const maskedLocal = local.length > 2 ? local[0] + '***' : local;
                    return `${maskedLocal}@${domain}`;
                };

                try {
                    saveEmailBtn.disabled = true;
                    saveEmailBtn.textContent = 'Saving...';

                    const result = await this.authManager.updateEmail(newEmail);

                    const currentUser = this.authManager.getCurrentUser();
                    const currentEmail = currentUser?.email || 'your current email';
                    const maskedCurrent = maskEmail(currentEmail);
                    const maskedNew = maskEmail(newEmail);

                    if (!result.success) {
                        // Rate limiting is expected - emails are still sent
                        if (result.error === 'RATE_LIMIT') {
                            await window.confirmModal?.show(
                                '✉️ Email Change in Progress',
                                `We've sent confirmation links to:\n\n` +
                                `• Current email: ${maskedCurrent}\n` +
                                `• New email: ${maskedNew}\n\n` +
                                `Please check BOTH inboxes and click the confirmation links.`,
                                'Got it',
                                '',
                                { isHtml: false }
                            );
                        } else {
                            this.showToast(`Failed to update email: ${result.error}`, 'error');
                        }
                        return;
                    }

                    // Success - show informative modal
                    await window.confirmModal?.show(
                        '✉️ Email Change Confirmation Sent',
                        `We've sent confirmation links to:\n\n` +
                        `• Current email: ${maskedCurrent}\n` +
                        `• New email: ${maskedNew}\n\n` +
                        `Please check BOTH inboxes and click the confirmation links.`,
                        'Got it',
                        '',
                        { isHtml: false }
                    );

                    emailEditRow.style.display = 'none';
                    emailDisplayRow.style.display = 'flex';
                } catch (error) {
                    this.showToast(`Failed to update email: ${error.message}`, 'error');
                } finally {
                    saveEmailBtn.disabled = false;
                    saveEmailBtn.textContent = 'Save';
                }
            });
        }

        // Delete account button - opens delete confirmation modal
        if (deleteBtn) {
            deleteBtn.addEventListener('click', () => {
                this.closeAccountSettingsModal();
                setTimeout(() => {
                    this.showDeleteAccountModal();
                }, 200);
            });
        }

        // Copy API key button
        const copyApiKeyBtn = document.getElementById('account-copy-api-key-btn');
        const apiKeyValue = document.getElementById('account-api-key-value');
        if (copyApiKeyBtn && apiKeyValue) {
            copyApiKeyBtn.addEventListener('click', async () => {
                try {
                    await navigator.clipboard.writeText(apiKeyValue.textContent);
                    const originalText = copyApiKeyBtn.textContent;
                    copyApiKeyBtn.textContent = '✓ Copied!';
                    setTimeout(() => {
                        copyApiKeyBtn.textContent = originalText;
                    }, 2000);
                } catch (error) {
                    this.showToast('Failed to copy API key', 'error');
                }
            });
        }

        // Note: Chat API key handlers (Claude, Tavily) are in index.html inline script (Phase 6B-B3)
    }

    showAccountSettingsModal() {
        const modal = document.getElementById('account-settings-modal');
        const emailDisplay = document.getElementById('account-email-display');
        const emailEditRow = modal?.querySelector('.email-edit-row');
        const emailDisplayRow = modal?.querySelector('.email-display-row');

        if (!modal) return;

        // Reset to display mode
        if (emailEditRow) emailEditRow.style.display = 'none';
        if (emailDisplayRow) emailDisplayRow.style.display = 'flex';

        // Update email display
        const currentUser = this.authManager?.getCurrentUser();
        if (emailDisplay && currentUser?.email) {
            emailDisplay.textContent = currentUser.email;
        }

        modal.classList.add('visible');
    }

    closeAccountSettingsModal() {
        const modal = document.getElementById('account-settings-modal');
        if (modal) {
            modal.classList.remove('visible');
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
            createProfileBtn.addEventListener('click', async () => {
                // Session 24: Check tier before allowing profile creation
                const canCreate = await this.profileManager.canCreateProfile();
                if (!canCreate) {
                    this.closeProfileDropdown();
                    window.upgradeModal?.show();
                    return;
                }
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

            // Check if user has a public profile (any profile with is_public && public_username)
            const publicProfile = profiles.find(p => p.is_public && p.public_username);
            const publicProfileLink = publicProfile
                ? `<a class="public-profile-link" href="/u/${publicProfile.public_username}" target="_blank" rel="noopener">
                       <span class="public-profile-link-icon">🌐</span>
                       <span class="public-profile-link-text">View Public Profile</span>
                       <span class="public-profile-link-arrow">↗</span>
                   </a>
                   <div class="profile-dropdown-divider"></div>`
                : '';

            profileList.innerHTML = publicProfileLink + profiles.map((profile, index) => {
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

            // Session 24: Update PRO badge on create button based on tier
            this.updateCreateProfileBadge();
        } catch (error) {
            console.error('🎭 Mask inventory update failed:', error);
            profileList.innerHTML = '<div class="profile-error">Error loading profiles</div>';
        }
    }

    /**
     * Session 24: Update PRO badge on create profile button based on tier
     */
    async updateCreateProfileBadge() {
        const createBtn = document.getElementById('create-profile-btn');
        if (!createBtn) return;

        try {
            const canCreate = await this.profileManager.canCreateProfile();
            const existingBadge = createBtn.querySelector('.pro-badge');

            if (!canCreate && !existingBadge) {
                // Add PRO badge for free users
                const badge = document.createElement('span');
                badge.className = 'pro-badge';
                badge.textContent = 'PRO';
                createBtn.appendChild(badge);
            } else if (canCreate && existingBadge) {
                // Remove badge for Pro users
                existingBadge.remove();
            }
        } catch (error) {
            console.warn('Failed to update create profile badge:', error);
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

            // Force form population to ensure UI is updated
            this.storage.populateForms();

            // SESSION 22D.10: Refresh energy timestamp for new profile
            this.updateEnergyTimestamp();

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

            // Clear history cache for new profile (prevents showing old profile's history)
            this.cloudSnapshots = [];
            this.cloudHistoryTotal = 0;
            this.cloudHistoryLoaded = false;

            // Close history drawer if open (clean break on profile switch)
            this.closeHistoryDrawer();

            // Success feedback
            if (profileButton) {
                profileButton.classList.remove('switching');
                profileButton.classList.add('switched');

                setTimeout(() => {
                    profileButton.classList.remove('switched');
                }, 500);
            }

            this.updateStatus(`Switched to ${profile.name}`);

            // Re-initialize hero state after profile switch (same logic as page load)
            // This ensures the prompt reflects the new profile's data

            // 1. Clear the prompt textarea (old profile's prompt)
            const textarea = document.getElementById('generated-prompt');
            if (textarea) {
                textarea.value = '';
            }

            // 2. Check if new profile has data
            const hasUserData = this.storage?.data?.base?.identity?.identity?.trim()?.length > 0;

            // 3. Update pulse indicator for new profile
            if (window.updatePulseIndicator) {
                window.updatePulseIndicator();
            }

            // 4. Show/hide Update Context card based on new profile's data
            const updateCard = document.getElementById('open-update-drawer');
            if (updateCard) {
                updateCard.style.display = hasUserData ? '' : 'none';
            }

            // 5. Generate prompt or show empty state
            if (hasUserData) {
                this.generatePrompt();
            } else if (window.setHeroState) {
                window.setHeroState('empty');
            }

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

    async updateProfileUI(profile) {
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

        // SESSION 22G.3: Display tiny Gravatar if available
        await this.updateProfileGravatar();
    }

    async updateProfileGravatar() {
        // Gravatar now lives INSIDE the profile button's avatar area
        // This creates a unified clickable element (no separate gravatar)
        const profileAvatar = document.getElementById('profile-avatar');
        const profileIcon = profileAvatar?.querySelector('.profile-icon');
        if (!profileAvatar) return;

        // Get or create gravatar img element inside profile-avatar
        let gravatarImg = profileAvatar.querySelector('.profile-gravatar');

        try {
            // Get current user's email
            const { data: { session } } = await supabase.auth.getSession();
            if (!session?.user?.email) {
                // No session - show emoji icon, hide gravatar
                if (gravatarImg) gravatarImg.style.display = 'none';
                if (profileIcon) profileIcon.style.display = '';
                return;
            }

            // Generate Gravatar URL using helper from protocol-integration.js
            const gravatarUrl = await GravatarHelper.getAvatarUrl(session.user.email, 48, 'identicon');

            if (gravatarUrl) {
                // Create gravatar img if it doesn't exist
                if (!gravatarImg) {
                    gravatarImg = document.createElement('img');
                    gravatarImg.className = 'profile-gravatar';
                    gravatarImg.alt = 'Your avatar';
                    profileAvatar.insertBefore(gravatarImg, profileIcon);
                }

                gravatarImg.src = gravatarUrl;
                gravatarImg.style.display = 'block';
                // Hide the emoji icon when gravatar is shown
                if (profileIcon) profileIcon.style.display = 'none';
            } else {
                // No gravatar URL - show emoji, hide gravatar
                if (gravatarImg) gravatarImg.style.display = 'none';
                if (profileIcon) profileIcon.style.display = '';
            }
        } catch (error) {
            console.error('Failed to load Gravatar:', error);
            // On error - show emoji, hide gravatar
            if (gravatarImg) gravatarImg.style.display = 'none';
            if (profileIcon) profileIcon.style.display = '';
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

        if (physicalIndicator) physicalIndicator.setAttribute('data-trend', physical);
        if (mentalIndicator) mentalIndicator.setAttribute('data-trend', mental);
        if (socialIndicator) socialIndicator.setAttribute('data-trend', social);
    }

    // ============================================================================
    // CONTEXT_CREATE Handling (Session 26h Phase B.5)
    // Parser extracts context data; these methods handle creation + profile linking
    // ============================================================================

    // Derive kebab-case command syntax from context name
    // "Code Review" → "code-review"
    deriveCommand(name) {
        return name
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9\s-]/g, '')  // Remove special chars except spaces/hyphens
            .replace(/\s+/g, '-')           // Spaces to hyphens
            .replace(/-+/g, '-')            // Collapse multiple hyphens
            .replace(/^-|-$/g, '');         // Trim leading/trailing hyphens
    }

    // Check for existing contexts and auto-increment name/command if collision
    async deduplicateContext(baseName, baseCommand) {
        // Use storage manager's getUserContexts wrapper
        const result = await this.storage.getUserContexts();
        if (!result.success) {
            // If we can't get contexts, just use the original name
            return { finalName: baseName, finalCommand: baseCommand || this.deriveCommand(baseName) };
        }

        const existingContexts = result.data || [];

        const existingNames = new Set(existingContexts.map(c => c.name.toLowerCase()));
        const existingCommands = new Set(
            existingContexts.filter(c => c.command_syntax).map(c => c.command_syntax.toLowerCase())
        );

        let finalName = baseName;
        let finalCommand = baseCommand || this.deriveCommand(baseName);
        let suffix = 1;

        while (
            existingNames.has(finalName.toLowerCase()) ||
            existingCommands.has(finalCommand.toLowerCase())
        ) {
            suffix++;
            finalName = `${baseName}-${suffix}`;
            finalCommand = baseCommand
                ? `${baseCommand}-${suffix}`
                : this.deriveCommand(finalName);

            if (suffix > 10) {
                console.warn('⚠️ Context deduplication exceeded 10 attempts');
                break;
            }
        }

        if (suffix > 1) {
            console.log(`📋 Context name deduplicated: "${baseName}" → "${finalName}"`);
        }

        return { finalName, finalCommand };
    }

    // Handle CONTEXT_CREATE from parser (async Supabase interaction)
    async handleContextCreate(contextData) {
        // Check authentication
        if (!this.storage.session?.user?.id) {
            console.warn('⚠️ CONTEXT_CREATE skipped - not authenticated');
            return { success: false, warning: 'Sign in to save AI-created contexts' };
        }

        // Deduplicate name/command
        const { finalName, finalCommand } = await this.deduplicateContext(
            contextData.name,
            contextData.command
        );

        // Determine type: command if command field present, otherwise reference
        const type = contextData.command ? 'command' : 'reference';
        const commandData = type === 'command' ? { syntax: finalCommand } : {};

        // Use storage manager's createContext - it handles:
        // 1. Creating the context in Supabase
        // 2. Auto-linking to current profile with is_included: true
        // 3. Refreshing local cache
        const createResult = await this.storage.createContext(
            finalName,
            type,
            contextData.content,
            commandData
        );

        if (!createResult.success) {
            console.warn('⚠️ Context creation failed:', createResult.error);
            return { success: false, warning: createResult.error };
        }

        console.log(`✅ Context "${finalName}" created via AI`);

        // Refresh context UI if available
        if (window.contextUI) {
            window.contextUI.loadContexts();
        }

        return {
            success: true,
            name: finalName,
            deduplicated: finalName !== contextData.name
        };
    }
}

/**
 * Profile Creation Modal
 * Handles the modal interface for purpose-based profile creation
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
        this.duplicateSourceProfile = null; // Clear duplication mode
        this.goToTemplateSelection();
        this.profileNameInput.value = '';
    }

    // Open modal in duplication mode (skip template selection)
    openForDuplication(sourceProfile) {
        if (!this.modal) {
            console.error('Modal element not found');
            return;
        }

        // Store source profile for data copying later
        this.duplicateSourceProfile = sourceProfile;

        // Pre-fill with source profile data
        this.selectedColor = sourceProfile.avatar_color || '#10b981';
        this.selectedIcon = sourceProfile.avatar_icon || 'home';

        // Set profile name with "(Copy)" suffix
        const baseName = sourceProfile.name || 'Profile';
        this.profileNameInput.value = `${baseName} (Copy)`;

        // Go directly to customization step (skip template selection)
        this.step = 'customize';
        this.goToCustomization();

        // Update header to indicate duplication mode
        const header = this.modal.querySelector('.modal-header h3');
        if (header) {
            header.textContent = 'Duplicate Profile';
        }

        // Show the modal
        this.modal.classList.add('visible');
        document.body.style.overflow = 'hidden';

        // Focus the name input
        setTimeout(() => {
            this.profileNameInput.focus();
            this.profileNameInput.select();
        }, 100);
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
            const guidanceHint = template.guidance?.identity || '';
            return `
                <div class="purpose-card" data-template="${key}">
                    <div class="purpose-card-header">
                        <div class="purpose-icon" style="background-color: ${template.avatarColor}">
                            ${this.getIconEmoji(template.avatarIcon || template.icon)}
                        </div>
                        <h5 class="purpose-name">${template.name}</h5>
                    </div>
                    <p class="purpose-description">${template.description}</p>
                    <p class="purpose-use-case">${template.useCase}</p>
                    ${guidanceHint ? `<p class="purpose-hint">${guidanceHint}</p>` : ''}
                </div>
            `;
        }).join('');

        // Add template selection listeners (remove existing first to prevent duplicates)
        const existingListener = this.templateCards._clickListener;
        if (existingListener) {
            this.templateCards.removeEventListener('click', existingListener);
        }

        const clickListener = (e) => {
            const card = e.target.closest('.purpose-card');
            if (card) {
                this.selectTemplate(card.dataset.template);
            }
        };

        this.templateCards._clickListener = clickListener;
        this.templateCards.addEventListener('click', clickListener);
    }

    selectTemplate(templateKey) {
        // Remove previous selection
        document.querySelectorAll('.purpose-card').forEach(card => {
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
        const isDuplication = !!this.duplicateSourceProfile;

        // In normal mode, require template selection
        if (!isDuplication && !this.selectedTemplate) return;

        // Set values - in duplication mode, values are already set by openForDuplication()
        if (!isDuplication) {
            const template = window.ProfileTemplates.getProfileTemplate(this.selectedTemplate);

            // Generate unique name if template name already exists
            const uniqueName = await this.generateUniqueName(template.name);

            // Set default values from template (user can change these)
            this.profileNameInput.value = uniqueName;
            this.selectColor(template.avatarColor);
            this.selectIcon(template.avatarIcon || template.icon);
        } else {
            // Duplication mode: select the pre-filled color and icon in the UI
            this.selectColor(this.selectedColor);
            this.selectIcon(this.selectedIcon);
        }

        // Show customization section
        document.querySelector('.template-selection').style.display = 'none';
        this.customizationSection.style.display = 'block';

        // Update footer buttons
        // In duplication mode, hide Back button (no template to go back to)
        this.modalBack.style.display = isDuplication ? 'none' : 'inline-block';
        this.modalCreate.style.display = 'inline-block';

        // Update create button text for duplication mode
        if (this.modalCreate) {
            this.modalCreate.textContent = isDuplication ? 'Duplicate Profile' : 'Create Profile';
        }

        // Focus on name input for easy editing (handled in openForDuplication for duplication mode)
        if (!isDuplication) {
            setTimeout(() => {
                this.profileNameInput.focus();
                this.profileNameInput.select();
            }, 100);
        }

        this.step = 'customize';
    }

    goToTemplateSelection() {
        // Show template selection
        document.querySelector('.template-selection').style.display = 'block';
        this.customizationSection.style.display = 'none';

        // Update footer buttons
        this.modalBack.style.display = 'none';
        this.modalCreate.style.display = 'none';

        // Reset header text
        const header = this.modal?.querySelector('.modal-header h3');
        if (header) {
            header.textContent = 'Create New Profile';
        }

        // Reset create button text
        if (this.modalCreate) {
            this.modalCreate.textContent = 'Create Profile';
        }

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
        // Validate: need either template (normal mode) or duplicateSourceProfile (duplication mode)
        const isDuplication = !!this.duplicateSourceProfile;
        if (!isDuplication && !this.selectedTemplate) {
            return;
        }
        if (!this.profileNameInput.value.trim()) {
            return;
        }

        try {
            // Show loading state
            this.modalCreate.classList.add('loading');
            this.modalCreate.disabled = true;

            // Get values - different source depending on mode
            const customName = this.profileNameInput.value.trim();
            let customIcon, customColor, profileType;

            if (isDuplication) {
                // Duplication mode: use source profile values
                customIcon = this.selectedIcon || this.duplicateSourceProfile.avatar_icon || 'home';
                customColor = this.selectedColor || this.duplicateSourceProfile.avatar_color || '#10b981';
                profileType = this.duplicateSourceProfile.type || 'custom';
            } else {
                // Normal mode: use template values
                const template = window.ProfileTemplates.getProfileTemplate(this.selectedTemplate);
                if (!template) {
                    throw new Error('Failed to get template configuration');
                }
                customIcon = this.selectedIcon || template.avatarIcon || template.icon;
                customColor = this.selectedColor || template.avatarColor;
                profileType = template.type;
            }

            console.log('Creating profile with:', {
                name: customName,
                icon: customIcon,
                color: customColor,
                type: profileType,
                isDuplication
            });

            const profile = await this.app.profileManager.createProfile(
                customName,
                profileType,
                {
                    avatarColor: customColor,
                    avatarIcon: customIcon,
                    isDefault: false
                }
            );

            // If duplicating, copy all data from source profile
            if (isDuplication) {
                await this.copyProfileData(this.duplicateSourceProfile.id, profile.id);
            }

            // Switch to new profile
            await this.app.switchToProfile(profile.id);

            if (isDuplication) {
                this.app.updateStatus(`Duplicated profile: ${profile.name}`);
                this.close();
                // Don't show cognitive toolkit prompt for duplicated profiles (they already have data)
                // Also: onboarding wizard won't show because profile has identity data from copy
            } else {
                // Note: Profiles are created empty - content must come from the user
                // This is by design: generic template text isn't useful to the AI
                this.app.updateStatus(`Created profile: ${profile.name}`);
                this.close();
                // Cognitive toolkit prompt is now triggered by onboarding wizard
                // (on complete or skip) to ensure proper modal sequencing
            }

        } catch (error) {
            console.error('Profile creation failed:', error);
            this.app.updateStatus(`Error: ${error.message}`);
        } finally {
            this.modalCreate.classList.remove('loading');
            this.modalCreate.disabled = false;
        }
    }

    // Copy all data from source profile to destination profile
    async copyProfileData(sourceProfileId, destProfileId) {
        const supabase = window.supabase;
        if (!supabase) {
            console.warn('Supabase not available for data copy');
            return;
        }

        const userId = this.app.profileManager.session?.user?.id;
        if (!userId) {
            console.warn('No user ID for data copy');
            return;
        }

        console.log(`📋 Copying profile data from ${sourceProfileId} to ${destProfileId}`);

        try {
            // 1. Copy protocol_memory data
            const { data: sourceMemory, error: memoryError } = await supabase
                .from('protocol_memory')
                .select('base_data, metadata')
                .eq('profile_id', sourceProfileId)
                .eq('user_id', userId)
                .maybeSingle();

            if (memoryError) {
                console.error('Failed to fetch source protocol_memory:', memoryError);
            } else if (sourceMemory) {
                const { error: updateMemoryError } = await supabase
                    .from('protocol_memory')
                    .update({
                        base_data: sourceMemory.base_data,
                        metadata: {
                            ...sourceMemory.metadata,
                            duplicatedFrom: sourceProfileId,
                            duplicatedAt: new Date().toISOString()
                        }
                    })
                    .eq('profile_id', destProfileId)
                    .eq('user_id', userId);

                if (updateMemoryError) {
                    console.error('Failed to copy protocol_memory:', updateMemoryError);
                } else {
                    console.log('✅ Copied protocol_memory');
                }
            }

            // 2. Copy relationship_memory data
            const { data: sourceRelationship, error: relError } = await supabase
                .from('relationship_memory')
                .select('ai_observations, recent_work, learned_principles, collaboration_notes')
                .eq('profile_id', sourceProfileId)
                .maybeSingle();

            if (relError && relError.code !== 'PGRST116') {
                console.error('Failed to fetch source relationship_memory:', relError);
            } else if (sourceRelationship) {
                // Insert new relationship_memory for dest profile
                const { error: insertRelError } = await supabase
                    .from('relationship_memory')
                    .upsert({
                        profile_id: destProfileId,
                        ai_observations: sourceRelationship.ai_observations || '',
                        recent_work: sourceRelationship.recent_work || '',
                        learned_principles: sourceRelationship.learned_principles || '',
                        collaboration_notes: sourceRelationship.collaboration_notes || '',
                        version: 1
                    }, { onConflict: 'profile_id' });

                if (insertRelError) {
                    console.error('Failed to copy relationship_memory:', insertRelError);
                } else {
                    console.log('✅ Copied relationship_memory');
                }
            }

            // 3. Copy context_items
            const { data: sourceContexts, error: contextsError } = await supabase
                .from('context_items')
                .select('command_name, content, category, description, is_default')
                .eq('profile_id', sourceProfileId)
                .eq('user_id', userId);

            if (contextsError) {
                console.error('Failed to fetch source contexts:', contextsError);
            } else if (sourceContexts && sourceContexts.length > 0) {
                const newContexts = sourceContexts.map(ctx => ({
                    user_id: userId,
                    profile_id: destProfileId,
                    command_name: ctx.command_name,
                    content: ctx.content,
                    category: ctx.category,
                    description: ctx.description,
                    is_default: ctx.is_default
                }));

                const { error: insertContextsError } = await supabase
                    .from('context_items')
                    .insert(newContexts);

                if (insertContextsError) {
                    console.error('Failed to copy contexts:', insertContextsError);
                } else {
                    console.log(`✅ Copied ${newContexts.length} contexts`);
                }
            }

            // 4. Copy conversation_seeds
            const { data: sourceSeeds, error: seedsError } = await supabase
                .from('conversation_seeds')
                .select('content, type, energy_level, is_completed, is_priority, completed_at')
                .eq('profile_id', sourceProfileId)
                .eq('user_id', userId);

            if (seedsError) {
                console.error('Failed to fetch source seeds:', seedsError);
            } else if (sourceSeeds && sourceSeeds.length > 0) {
                const newSeeds = sourceSeeds.map(seed => ({
                    user_id: userId,
                    profile_id: destProfileId,
                    content: seed.content,
                    type: seed.type,
                    energy_level: seed.energy_level,
                    is_completed: seed.is_completed,
                    is_priority: seed.is_priority,
                    completed_at: seed.completed_at
                }));

                const { error: insertSeedsError } = await supabase
                    .from('conversation_seeds')
                    .insert(newSeeds);

                if (insertSeedsError) {
                    console.error('Failed to copy seeds:', insertSeedsError);
                } else {
                    console.log(`✅ Copied ${newSeeds.length} seeds`);
                }
            }

            console.log('📋 Profile data copy complete');

        } catch (error) {
            console.error('Profile data copy failed:', error);
            // Don't throw - profile was created, just data copy failed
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

        // Check Pro status for duplicate button
        try {
            this.isPro = window.stripeManager ? await window.stripeManager.isPro() : false;
        } catch (error) {
            console.warn('Failed to check Pro status:', error);
            this.isPro = false;
        }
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

            // Duplicate button - enabled for Pro users, disabled with lock for free users
            const duplicateBtn = document.createElement('button');
            duplicateBtn.className = 'profile-action-btn duplicate';
            if (this.isPro) {
                duplicateBtn.textContent = 'Duplicate';
                duplicateBtn.title = 'Duplicate this profile';
                duplicateBtn.addEventListener('click', () => this.duplicateProfile(profile));
            } else {
                duplicateBtn.textContent = 'Duplicate 🔒';
                duplicateBtn.title = 'Upgrade to Pro to duplicate profiles';
                duplicateBtn.disabled = true;
            }

            const deleteBtn = document.createElement('button');
            deleteBtn.className = 'profile-action-btn delete';
            deleteBtn.textContent = 'Delete';
            deleteBtn.disabled = this.profiles.length === 1;
            deleteBtn.addEventListener('click', () => this.deleteProfile(profile));

            actions.appendChild(editBtn);
            actions.appendChild(duplicateBtn);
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

    // Duplicate a profile (called from Manage Profiles list)
    async duplicateProfile(profile) {
        if (!profile) {
            console.warn('No profile to duplicate');
            return;
        }

        // Check if user can create more profiles
        const canCreate = await this.app.profileManager.canCreateProfile();
        if (!canCreate) {
            // Show upgrade modal
            if (window.showUpgradeModal) {
                window.showUpgradeModal('profile_limit');
            } else {
                alert('You have reached your profile limit. Upgrade to Pro for unlimited profiles.');
            }
            return;
        }

        // Close the management modal
        this.close();

        // Open the profile creation modal in duplication mode
        if (this.app.profileModal) {
            this.app.profileModal.openForDuplication(profile);
        } else {
            console.error('Profile creation modal not available');
        }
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
            const wasCurrentProfile = this.app.profileManager.currentProfile?.id === this.profileToDelete.id;

            await this.app.profileManager.deleteProfile(this.profileToDelete.id);

            // Reload profiles and refresh UI
            await this.loadProfiles();
            this.renderProfileList();

            // Update dropdown
            await this.app.updateProfileDropdown();

            // Session 24b: If deleted profile was current, trigger full UI refresh for new profile
            // profileManager.deleteProfile() internally switches, but we need the full UI updates
            if (wasCurrentProfile && this.app.profileManager.currentProfile) {
                await this.app.switchToProfile(this.app.profileManager.currentProfile.id);
            }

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