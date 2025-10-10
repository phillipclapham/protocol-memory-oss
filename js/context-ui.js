/**
 * Context UI Manager
 * Handles the user interface for context management in Operate mode
 */

class ContextUI {
    constructor() {
        this.contexts = [];
        this.filteredContexts = [];
        this.currentProfileId = null;
        this.searchDebounceTimeout = null;
        this.contextDisplayLimit = 50;
        this.initialize();
    }

    initialize() {
        // Cache DOM elements
        this.elements = {
            list: document.getElementById('contexts-list'),
            searchInput: document.getElementById('context-search'),
            typeFilter: document.getElementById('context-type-filter'),
            createBtn: document.getElementById('create-context-btn'),
            // Modal elements
            modal: document.getElementById('context-editor-modal'),
            modalTitle: document.getElementById('context-modal-title'),
            modalClose: document.getElementById('context-modal-close'),
            contextName: document.getElementById('context-name'),
            contextType: document.getElementById('context-type'),
            referenceFields: document.getElementById('reference-fields'),
            commandFields: document.getElementById('command-fields'),
            referenceContent: document.getElementById('reference-content'),
            commandSyntax: document.getElementById('command-syntax'),
            commandPreview: document.getElementById('command-preview'),
            commandDefinition: document.getElementById('command-definition'),
            commandContent: document.getElementById('command-content'),
            contextTags: document.getElementById('context-tags'),
            contextCategory: document.getElementById('context-category'),
            saveBtn: document.getElementById('context-save'),
            cancelBtn: document.getElementById('context-cancel')
        };

        // Track if contexts have been loaded for the first time
        this.contextsLoaded = false;

        // Initialize with fallback categories - NEVER empty
        this.categories = [
            { id: null, slug: 'uncategorized', name: 'Uncategorized', icon: '' },
            { id: 'prof-uuid', slug: 'professional', name: 'Professional', icon: '💼' },
            { id: 'crea-uuid', slug: 'creative', name: 'Creative', icon: '🎨' },
            { id: 'tech-uuid', slug: 'technical', name: 'Technical', icon: '⚙️' },
            { id: 'pers-uuid', slug: 'personal', name: 'Personal', icon: '👤' },
            { id: 'cogn-uuid', slug: 'cognitive', name: 'Cognitive', icon: '🧠' }
        ];

        // Set up event delegation for buttons (works even when tab is hidden)
        this.setupEventDelegation();

        // Always load categories for dropdown (needed for modal)
        this.loadCategories().then(() => {
            // Only set up list-specific things if list exists
            if (this.elements.list) {
                this.setupEventListeners();
                this.loadContexts();
            }
        });

        // Set up modal listeners if modal exists
        if (this.elements.modal) {
            this.setupModalListeners();
        }

        // Listen for tab changes to load contexts when tab is shown
        this.setupTabChangeListener();

        // Listen for Commands tab changes to update command display
        this.setupCommandsTabListener();

        // Listen for profile changes to reload contexts
        this.setupProfileChangeListener();

        // Check if Commands tab is already active on page load
        // Need to wait for contexts to load first
        setTimeout(() => {
            const commandsTab = document.getElementById('tab-commands');
            if (commandsTab && commandsTab.checked) {
                this.updateCommandsDisplay();
            }
        }, 200);
    }

    setupEventDelegation() {
        // Use event delegation on document to catch all button clicks
        document.addEventListener('click', (e) => {
            // Check if clicked element is the browse templates button
            const browseBtn = e.target.closest('#browse-templates-btn');
            if (browseBtn) {
                e.preventDefault();
                this.showTemplateLibrary();
                return;
            }

            // Check if clicked element is the create button or inside it
            const createBtn = e.target.closest('#create-context-btn');
            if (createBtn) {
                e.preventDefault();
                this.showCreateModal();
                return;
            }

            // Check for empty state button
            if (e.target.matches('.empty-state button')) {
                e.preventDefault();
                this.showCreateModal();
                return;
            }

            // Check for edit/delete buttons in context items
            if (e.target.closest('.edit-context')) {
                const contextId = e.target.closest('.context-item').dataset.contextId;
                this.showEditModal(contextId);
                return;
            }

            if (e.target.closest('.delete-context')) {
                const contextId = e.target.closest('.context-item').dataset.contextId;
                this.deleteContext(contextId);
                return;
            }

            // Check for share recipe button
            if (e.target.closest('.share-recipe')) {
                const contextId = e.target.closest('.context-item').dataset.contextId;
                this.shareContextRecipe(contextId);
                return;
            }

            // Check for unlock template button
            if (e.target.closest('.unlock-template')) {
                e.preventDefault();
                this.showUnlockTemplateModal();
                return;
            }
        });

        // Handle checkbox changes for context inclusion
        document.addEventListener('change', (e) => {
            if (e.target.matches('.context-include')) {
                const contextId = e.target.dataset.contextId;
                const included = e.target.checked;
                this.toggleContextInclusion(contextId, included);
            }

            // Handle public profile checkbox toggle
            if (e.target.matches('.context-public-toggle')) {
                const contextId = e.target.dataset.contextId;
                const isChecked = e.target.checked;

                if (window.publicContentSelector) {
                    window.publicContentSelector.handleContextToggle(contextId, isChecked);
                }
            }
        });
    }

    setupEventListeners() {
        // Search functionality with debouncing
        if (this.elements.searchInput) {
            this.elements.searchInput.addEventListener('input', (e) => {
                clearTimeout(this.searchDebounceTimeout);
                this.searchDebounceTimeout = setTimeout(() => {
                    this.filterContexts();
                }, 300);
            });
        }

        // Type filter
        if (this.elements.typeFilter) {
            this.elements.typeFilter.addEventListener('change', (e) => {
                this.filterContexts();
            });
        }

        // Note: Create button is handled by event delegation
    }

    setupModalListeners() {
        // Close modal handlers
        if (this.elements.modalClose) {
            this.elements.modalClose.addEventListener('click', () => this.closeModal());
        }
        if (this.elements.cancelBtn) {
            this.elements.cancelBtn.addEventListener('click', () => this.closeModal());
        }

        // Type selector change
        if (this.elements.contextType) {
            this.elements.contextType.addEventListener('change', (e) => {
                this.setFormType(e.target.value);
            });
        }

        // Command syntax builder - allow more flexible naming
        if (this.elements.commandSyntax) {
            this.elements.commandSyntax.addEventListener('input', (e) => {
                // Allow letters, numbers, underscores, hyphens, and dots
                // This permits names like "git.commit", "deep-dive", "step_1"
                const syntax = e.target.value.replace(/[^a-zA-Z0-9_\-\.]/g, '');
                e.target.value = syntax;
                if (this.elements.commandPreview) {
                    this.elements.commandPreview.textContent = `[!${syntax || 'command_name'}]`;
                }
            });
        }

        // Save button
        if (this.elements.saveBtn) {
            this.elements.saveBtn.addEventListener('click', () => this.saveContext());
        }

        // Click outside modal to close
        if (this.elements.modal) {
            this.elements.modal.addEventListener('click', (e) => {
                if (e.target === this.elements.modal) {
                    this.closeModal();
                }
            });
        }
    }

    setupTabChangeListener() {
        // Listen for tab changes to load contexts when Contexts tab is shown
        document.addEventListener('change', (e) => {
            if (e.target.matches('input[name="tabs"]') && e.target.id === 'tab-contexts' && e.target.checked) {
                // Load contexts when the Contexts tab is selected
                if (!this.contextsLoaded || this.contexts.length === 0) {
                    // Loading contexts for display
                    this.loadContexts();
                }
            }
        });
    }

    setupCommandsTabListener() {
        // Listen for tab changes to update Commands tab when shown
        document.addEventListener('change', (e) => {
            if (e.target.matches('input[name="tabs"]') && e.target.id === 'tab-commands' && e.target.checked) {
                // Update commands display when Commands tab is selected
                this.updateCommandsDisplay();
            }
        });
    }

    setupProfileChangeListener() {
        // Listen for profile changes to reload contexts
        window.addEventListener('profile-changed', (e) => {
            // Reloading contexts for new profile
            this.loadContexts();
        });

        // FIX (Session 22C): Listen for public profile state changes to re-render contexts
        // This ensures checkboxes appear/disappear immediately when toggling public ON/OFF
        window.addEventListener('profile-public-state-changed', () => {
            console.log('🔔 Context UI received profile-public-state-changed event, re-rendering...');
            this.renderContextList();
        });
    }

    // Public method to reload categories (can be called after auth)
    async reloadCategories() {
        return this.loadCategories();
    }

    async loadCategories() {
        try {
            // Check if Supabase is available
            if (!window.supabase) {
                console.warn('⚠️ Supabase not available, keeping default categories');
                this.populateCategoryDropdown();
                return;
            }

            // Fetch categories from database
            const { data: categories, error } = await window.supabase
                .from('context_categories')
                .select('id, slug, name, icon')
                .order('display_order');

            if (error) {
                console.error('❌ Error loading categories:', error);
                console.warn('⚠️ Keeping default categories due to query error');
                this.populateCategoryDropdown();
                return;
            }

            // CRITICAL FIX: Only overwrite if we got actual categories
            if (categories && categories.length > 0) {
                this.categories = [
                    { id: null, slug: 'uncategorized', name: 'Uncategorized', icon: '' },
                    ...categories
                ];
                console.log('✅ Categories loaded from database:', this.categories.length);
            } else {
                console.warn('⚠️ No categories from database, keeping defaults');
                // Keep the defaults that were initialized in constructor
            }

            this.populateCategoryDropdown();

            // Populate category IDs in templates after categories are loaded
            if (window.populateCategoryIds) {
                await window.populateCategoryIds();
            }
        } catch (error) {
            console.error('❌ Error in loadCategories:', error);
            // Keep defaults on error
            this.populateCategoryDropdown();
        }
    }

    populateCategoryDropdown() {
        // ALWAYS re-query the element fresh - don't rely on cached reference
        const contextCategory = document.getElementById('context-category');

        if (!contextCategory) {
            // Element not in DOM yet, that's fine - it will be populated when modal opens
            return;
        }

        // Clear existing options and rebuild
        contextCategory.innerHTML = '<option value="">Uncategorized</option>';

        // Add categories as options
        this.categories.forEach(category => {
            if (category.id) { // Skip uncategorized (null id)
                const option = document.createElement('option');
                option.value = category.id;
                option.textContent = `${category.icon} ${category.name}`;
                contextCategory.appendChild(option);
            }
        });

        console.log('✅ Dropdown populated with', this.categories.length, 'categories');
    }

    async loadContexts() {
        // Prevent multiple simultaneous load attempts
        if (this.loadingContexts) return;
        this.loadingContexts = true;

        try {
            // Get current profile ID from storage manager
            if (!window.ProtocolMemoryApp || !window.ProtocolMemoryApp.storage) {
                // Waiting for storage manager
                // Single retry attempt after delay
                if (!this.retryAttempted) {
                    this.retryAttempted = true;
                    setTimeout(() => {
                        this.loadingContexts = false;
                        this.loadContexts();
                    }, 100);
                }
                this.loadingContexts = false;
                return;
            }

            this.currentProfileId = window.ProtocolMemoryApp.storage.currentProfileId;

            // Load ALL user contexts with profile-specific checkbox state
            // This gets all contexts but with is_included state from profile_contexts junction table
            const contextResult = await window.ProtocolMemoryApp.storage.getAllUserContextsWithProfileState();

            if (contextResult.success && contextResult.data) {
                this.contexts = contextResult.data;
                this.filteredContexts = [...this.contexts];
                this.renderContextList();
                this.contextsLoaded = true; // Mark contexts as loaded
                // Contexts loaded with profile state

                // Update Commands tab if it's currently visible
                const commandsTab = document.getElementById('tab-commands');
                if (commandsTab && commandsTab.checked) {
                    this.updateCommandsDisplay();
                }
            }
        } catch (error) {
            console.error('Error loading contexts:', error);
            this.showError('Failed to load contexts');
        } finally {
            this.loadingContexts = false;
        }
    }

    filterContexts() {
        const searchTerm = this.elements.searchInput.value.toLowerCase();
        const typeFilter = this.elements.typeFilter.value;

        this.filteredContexts = this.contexts.filter(context => {
            const matchesSearch = !searchTerm ||
                context.name.toLowerCase().includes(searchTerm) ||
                (context.tags && context.tags.some(tag => tag.toLowerCase().includes(searchTerm)));

            const matchesType = !typeFilter || context.type === typeFilter;

            return matchesSearch && matchesType;
        });

        // Reset display limit when filtering
        this.contextDisplayLimit = 50;
        this.renderContextList();
    }

    renderContextList() {
        if (!this.elements.list) return;

        // Lazy loading for large context lists
        const contextsToShow = this.filteredContexts.length > this.contextDisplayLimit
            ? this.filteredContexts.slice(0, this.contextDisplayLimit)
            : this.filteredContexts;

        if (this.filteredContexts.length === 0) {
            // Check if we're filtering or truly empty
            const isFiltered = this.elements.searchInput?.value ||
                              (this.elements.typeFilter?.value && this.elements.typeFilter.value !== 'all');

            this.elements.list.innerHTML = `
                <div class="empty-state">
                    <span class="empty-icon">${isFiltered ? '🔍' : '📝'}</span>
                    <h3 class="empty-title">${isFiltered ? 'No matching contexts' : 'No contexts yet'}</h3>
                    <p class="empty-description">${isFiltered
                        ? 'Try adjusting your search or filter to find what you\'re looking for.'
                        : 'Contexts are reusable snippets you can inject into prompts. Create your first context to get started.'
                    }</p>
                    ${!isFiltered ? '<button class="btn-secondary">Create your first context</button>' : ''}
                </div>
            `;
            return;
        }

        // Define categories with their display properties
        const categories = [
            { id: 'professional', name: 'Professional', icon: '💼', order: 1 },
            { id: 'creative', name: 'Creative', icon: '🎨', order: 2 },
            { id: 'technical', name: 'Technical', icon: '⚙️', order: 3 },
            { id: 'personal', name: 'Personal', icon: '👤', order: 4 },
            { id: 'cognitive', name: 'Cognitive', icon: '🧠', order: 5 },
            { id: 'uncategorized', name: 'Uncategorized', icon: '📦', order: 6 }
        ];

        // Group contexts by category
        const contextsByCategory = {};
        categories.forEach(cat => {
            contextsByCategory[cat.id] = [];
        });

        // Sort contexts into categories based on their category_id
        contextsToShow.forEach(context => {
            // Check if context has a category_id
            if (context.category_id) {
                // Find the matching category
                const category = this.categories.find(cat => cat.id === context.category_id);
                if (category && contextsByCategory[category.slug]) {
                    contextsByCategory[category.slug].push(context);
                } else {
                    // If category not found, put in uncategorized
                    contextsByCategory['uncategorized'].push(context);
                }
            } else {
                // No category_id, put in uncategorized
                contextsByCategory['uncategorized'].push(context);
            }
        });

        // Build HTML with category sections
        let html = '';
        categories.forEach(category => {
            const contexts = contextsByCategory[category.id];
            if (contexts.length === 0 && category.id === 'uncategorized') {
                // Don't show empty uncategorized section
                return;
            }

            html += `
                <div class="context-category-section" data-category="${category.id}">
                    <div class="context-category-header">
                        <span class="category-icon">${category.icon}</span>
                        <span class="category-name">${category.name}</span>
                        <span class="category-count">${contexts.length}</span>
                    </div>
                    <div class="category-contexts">
                        ${contexts.map(context => this.renderContextItem(context)).join('')}
                    </div>
                </div>
            `;
        });

        // Add "Load More" button if there are more contexts
        if (this.filteredContexts.length > this.contextDisplayLimit) {
            html += `
                <div class="load-more-section">
                    <button class="btn-secondary load-more-btn" onclick="window.contextUI.loadMoreContexts()">
                        Load More (${this.filteredContexts.length - this.contextDisplayLimit} remaining)
                    </button>
                </div>
            `;
        }

        this.elements.list.innerHTML = html;

        // Event listeners are handled by event delegation, no need to attach individually
    }

    renderContextItem(context) {
        const typeClass = context.type === 'command' ? 'command' : 'reference';
        // is_included is NULL if context not linked to profile, treat as unchecked
        const isIncluded = context.is_included === true; // Only checked if explicitly true

        // Check if this is a template and user is demo
        const isAuthenticated = window.ProtocolMemoryApp?.profileManager?.isAuthenticated() || false;
        const isTemplate = context.is_template || (context.tags && context.tags.includes('template'));
        const isLocked = isTemplate && !isAuthenticated;

        // Check if current profile is public (for conditional checkbox display)
        const isPublic = window.profileManager?.currentProfile?.is_public === true;
        const isSelectedForPublic = window.publicContentSelector?.selectedContexts?.includes(context.id) || false;

        // Conditional public profile checkbox (only show if profile is public and context not locked)
        const publicCheckbox = (isPublic && !isLocked) ? `
            <label class="public-checkbox">
                <input
                    type="checkbox"
                    class="context-public-toggle"
                    data-context-id="${context.id}"
                    ${isSelectedForPublic ? 'checked' : ''}
                />
                <span>Include in public profile</span>
            </label>
        ` : '';

        return `
            <div class="context-item ${isLocked ? 'template-locked' : ''}" data-context-id="${context.id}">
                ${isLocked ? '<span class="context-lock-icon">🔒</span>' : ''}
                <input type="checkbox"
                       class="context-include"
                       ${isIncluded ? 'checked' : ''}
                       ${isLocked ? 'disabled' : ''}
                       data-context-id="${context.id}">
                <div class="context-info">
                    <span class="context-name">${this.escapeHtml(context.name)}</span>
                    <span class="context-type-badge ${typeClass}">${context.type}</span>
                    ${isTemplate ? '<span class="template-badge">Template</span>' : ''}
                    ${context.usage_count ? `<span class="context-usage">Used ${context.usage_count} times</span>` : ''}
                </div>
                <div class="context-actions">
                    ${isLocked ?
                        '<button class="unlock-template" data-context-id="' + context.id + '">Unlock</button>' :
                        `<button class="share-recipe" data-context-id="${context.id}" title="Copy recipe to clipboard">📋</button>
                         <button class="edit-context" data-context-id="${context.id}">Edit</button>
                         <button class="delete-context" data-context-id="${context.id}">Delete</button>`
                    }
                </div>
                ${publicCheckbox}
            </div>
        `;
    }

    async toggleContextInclusion(contextId, included) {
        try {
            if (!window.ContextManager || typeof window.ContextManager.toggleContextInclusion !== 'function') {
                console.error('Context Manager or toggleContextInclusion method not available');
                this.showError('Unable to update context. Please refresh the page.');
                return;
            }

            if (!this.currentProfileId) {
                console.error('No profile selected');
                this.showError('Please select a profile first');
                return;
            }

            const result = await window.ContextManager.toggleContextInclusion(
                this.currentProfileId,
                contextId
            );

            if (!result.success) {
                console.error('Failed to toggle context inclusion:', result.error);
                // Revert checkbox state
                const checkbox = document.querySelector(`.context-include[data-context-id="${contextId}"]`);
                if (checkbox) {
                    checkbox.checked = !included;
                }
            } else {
                // Update local context data
                const context = this.contexts.find(c => c.id === contextId);
                if (context) {
                    context.is_included = included;
                }
                // Context inclusion updated

                // Update commands display if context is command type
                await this.updateCommandsDisplay();
            }
        } catch (error) {
            console.error('Error toggling context inclusion:', error);
        }
    }

    async updateCommandsDisplay() {
        // Get commands container
        const commandsContainer = document.getElementById('commands-content');
        if (!commandsContainer) return;

        // Get all active command contexts for current profile
        const activeContexts = this.contexts.filter(c =>
            c.is_included && c.type === 'command'
        );

        // Remove existing dynamic commands section
        let contextSection = commandsContainer.querySelector('.context-commands-section');

        if (activeContexts.length === 0) {
            // No active command contexts, remove section if it exists
            if (contextSection) {
                contextSection.remove();
            }
            return;
        }

        // Create or update context commands section
        if (!contextSection) {
            // Create new section
            contextSection = document.createElement('div');
            contextSection.className = 'commands-section context-commands-section';
            contextSection.innerHTML = '<h4>Context Commands (Active)</h4>';

            // Insert before Command Chaining section using stable ID
            const chainingSection = document.getElementById('command-chaining-section');
            const commandsReference = commandsContainer.querySelector('.commands-reference');

            if (chainingSection && commandsReference) {
                // Insert before the chaining section within commands-reference
                commandsReference.insertBefore(contextSection, chainingSection);
            } else if (commandsReference) {
                // Fallback: append to commands-reference
                commandsReference.appendChild(contextSection);
            } else {
                // Last resort: append to commandsContainer
                commandsContainer.appendChild(contextSection);
            }
        } else {
            // Section already exists, just clear the commands (keep header)
            const header = contextSection.querySelector('h4');
            contextSection.innerHTML = '';
            if (header) {
                contextSection.appendChild(header);
            } else {
                contextSection.innerHTML = '<h4>Context Commands (Active)</h4>';
            }
        }

        // Inject active context commands
        activeContexts.forEach(context => {
            const commandDiv = document.createElement('div');
            commandDiv.className = 'command dynamic';
            // Format command syntax with brackets if not already present
            const commandSyntax = context.command_syntax
                ? (context.command_syntax.startsWith('[!') ? context.command_syntax : `[!${context.command_syntax}]`)
                : '[!unknown]';
            commandDiv.innerHTML = `
                <code>${commandSyntax}</code>
                <p>${context.command_definition || context.command_content || 'No description'}</p>
                <small class="context-source">From context: ${context.name}</small>
            `;
            contextSection.appendChild(commandDiv);
        });
    }

    async deleteContext(contextId) {
        const confirmed = await window.confirmModal.show(
            'Delete Context?',
            'Delete this context? It\'ll be removed from all profiles that use it. No undo button here.',
            'Delete',
            'Cancel'
        );

        if (!confirmed) {
            return;
        }

        try {
            const result = await window.ProtocolMemoryApp.storage.deleteContext(contextId);

            if (result.success) {
                // Reload all contexts from database to ensure fresh data
                // Reloading contexts after deletion
                await this.loadContexts();
            } else {
                this.showError('Failed to delete context');
            }
        } catch (error) {
            console.error('Error deleting context:', error);
            this.showError('Failed to delete context');
        }
    }

    shareContextRecipe(contextId) {
        const context = this.contexts.find(c => c.id === contextId);
        if (!context) return;

        // Get category name for the recipe
        const categoryName = this.getCategoryName(context.category_id) || 'Uncategorized';

        let recipe = `## Context Recipe: ${context.name}\n`;
        recipe += `Type: ${context.type}\n`;
        recipe += `Category: ${categoryName}\n`;

        if (context.type === 'command') {
            recipe += `Command Syntax: [!${context.command_syntax}]\n`;
            recipe += `\n### Command Definition:\n${context.command_definition}\n`;
        }

        recipe += `\n### Content:\n${context.content}\n`;

        if (context.tags && context.tags.length > 0) {
            recipe += `\n### Tags:\n${context.tags.join(', ')}\n`;
        }

        recipe += `\n---\n`;
        recipe += `To use this context:\n`;
        recipe += `1. Create new ${context.type} context\n`;
        recipe += `2. Set name to: "${context.name}"\n`;
        recipe += `3. Set category to: ${categoryName}\n`;

        if (context.type === 'command') {
            recipe += `4. Set command syntax to: ${context.command_syntax}\n`;
            recipe += `5. Paste the definition and content above\n`;
        } else {
            recipe += `4. Paste the content above\n`;
        }

        // Copy to clipboard
        navigator.clipboard.writeText(recipe).then(() => {
            // Show toast notification
            if (window.ProtocolMemoryApp?.showToast) {
                window.ProtocolMemoryApp.showToast('📋 Recipe copied! Share it anywhere.');
            } else {
                // Fallback if toast function doesn't exist
                this.showNotification('Recipe copied to clipboard!');
            }
        }).catch(error => {
            console.error('Failed to copy recipe:', error);
            this.showError('Failed to copy recipe to clipboard');
        });
    }

    getCategoryName(categoryId) {
        // Map category IDs to names - this could be improved by storing categories
        const categoryMap = {
            'professional': 'Professional',
            'creative': 'Creative',
            'technical': 'Technical',
            'personal': 'Personal',
            'cognitive': 'Cognitive'
        };

        // If categoryId is a UUID, we need to look it up from loaded categories
        // For now, return the ID or a default
        return categoryMap[categoryId] || categoryId || 'Uncategorized';
    }

    showCreateModal() {
        // Check authentication first
        const isAuthenticated = window.ProtocolMemoryApp?.profileManager?.isAuthenticated();

        if (!isAuthenticated) {
            this.showAuthRequiredModal();
            return;
        }

        this.currentEditingId = null;
        this.openModal('Create Context');
        this.clearForm();
        this.setFormType('reference');
    }

    showEditModal(contextId) {
        const context = this.contexts.find(c => c.id === contextId);
        if (!context) {
            this.showError('Context not found');
            return;
        }

        this.currentEditingId = contextId;
        this.openModal('Edit Context');
        this.populateForm(context);
    }

    // Modal Management Functions
    openModal(title) {
        if (!this.elements.modal) return;
        if (!this.elements.modalTitle) return;

        this.elements.modalTitle.textContent = title;
        this.elements.modal.classList.add('visible');
        document.body.style.overflow = 'hidden'; // Prevent background scroll

        // Don't cache the element - just populate directly
        // This ensures fresh reference every time modal opens
        this.populateCategoryDropdown();
    }

    closeModal() {
        if (!this.elements.modal) return;

        this.elements.modal.classList.remove('visible');
        document.body.style.overflow = ''; // Restore scrolling
        this.currentEditingId = null;
    }

    clearForm() {
        if (this.elements.contextName) this.elements.contextName.value = '';
        if (this.elements.contextType) this.elements.contextType.value = 'reference';

        // Use fresh reference for category dropdown
        const contextCategory = document.getElementById('context-category');
        if (contextCategory) contextCategory.value = ''; // Clear category

        if (this.elements.referenceContent) this.elements.referenceContent.value = '';
        if (this.elements.commandSyntax) this.elements.commandSyntax.value = '';
        if (this.elements.commandDefinition) this.elements.commandDefinition.value = '';
        if (this.elements.commandContent) this.elements.commandContent.value = '';
        if (this.elements.contextTags) this.elements.contextTags.value = '';
        if (this.elements.commandPreview) this.elements.commandPreview.textContent = '[!command_name]';
        this.templateSource = null; // Clear template source
    }

    setFormType(type) {
        if (type === 'command') {
            if (this.elements.referenceFields) this.elements.referenceFields.style.display = 'none';
            if (this.elements.commandFields) this.elements.commandFields.style.display = 'block';
        } else {
            if (this.elements.referenceFields) this.elements.referenceFields.style.display = 'block';
            if (this.elements.commandFields) this.elements.commandFields.style.display = 'none';
        }
    }

    populateForm(context) {
        if (this.elements.contextName) this.elements.contextName.value = context.name || '';
        if (this.elements.contextType) this.elements.contextType.value = context.type || 'reference';

        // Set the category dropdown - use a fresh element reference
        const contextCategory = document.getElementById('context-category');
        if (contextCategory) {
            contextCategory.value = context.category_id || '';
        }

        // Set the correct fields based on type
        this.setFormType(context.type);

        if (context.type === 'command') {
            if (this.elements.commandSyntax) this.elements.commandSyntax.value = context.command_syntax || '';
            if (this.elements.commandDefinition) this.elements.commandDefinition.value = context.command_definition || '';
            if (this.elements.commandContent) this.elements.commandContent.value = context.content || '';
            if (this.elements.commandPreview) {
                this.elements.commandPreview.textContent = `[!${context.command_syntax || 'command_name'}]`;
            }
        } else {
            if (this.elements.referenceContent) this.elements.referenceContent.value = context.content || '';
        }

        if (this.elements.contextTags && context.tags) {
            this.elements.contextTags.value = context.tags.join(', ');
        }
    }

    async saveContext() {
        // Check authentication first
        if (!window.ProtocolMemoryApp?.profileManager?.isAuthenticated()) {
            this.showError('Please sign in to save contexts. Your work will be lost if you close this modal.');
            // Also show a sign-in button in the modal
            const modalFooter = this.elements.modal?.querySelector('.modal-footer');
            if (modalFooter && !modalFooter.querySelector('.auth-prompt')) {
                const authPrompt = document.createElement('button');
                authPrompt.className = 'btn-primary auth-prompt';
                authPrompt.textContent = '🔐 Sign In to Save';
                authPrompt.style.marginRight = 'auto';
                authPrompt.onclick = () => window.ProtocolMemoryApp.showAuthModal();
                modalFooter.insertBefore(authPrompt, modalFooter.firstChild);
            }
            return;
        }

        // Validate form
        const name = this.elements.contextName?.value.trim();
        if (!name) {
            this.showError('Context name is required');
            return;
        }

        const type = this.elements.contextType?.value;
        let content, commandData;

        if (type === 'command') {
            const syntax = this.elements.commandSyntax?.value.trim();
            if (!syntax) {
                this.showError('Command syntax is required');
                return;
            }

            const definition = this.elements.commandDefinition?.value.trim();
            if (!definition) {
                this.showError('Command definition is required. Please describe what this command does.');
                return;
            }

            content = this.elements.commandContent?.value.trim();
            if (!content) {
                this.showError('Command content is required. Please provide the instructions for this command.');
                return;
            }

            commandData = {
                syntax: syntax,
                definition: definition
            };
        } else {
            content = this.elements.referenceContent?.value.trim();
            if (!content) {
                this.showError('Context content is required');
                return;
            }
        }

        // Parse tags
        const tagString = this.elements.contextTags?.value.trim();
        const tags = tagString ? tagString.split(',').map(t => t.trim()).filter(Boolean) : [];

        // Get category - the value is already the category ID
        const categoryId = this.elements.contextCategory?.value || null;

        try {
            // Log current session state for debugging
            // Attempting to save context

            let result;
            if (this.currentEditingId) {
                // Update existing context
                const updates = {
                    name,
                    type,
                    content,
                    tags,
                    category_id: categoryId // Add category_id
                };

                if (type === 'command') {
                    updates.command_syntax = commandData.syntax;
                    updates.command_definition = commandData.definition;
                }

                result = await window.ProtocolMemoryApp.storage.updateContext(this.currentEditingId, updates);
            } else {
                // Create new context
                // Include template_source if creating from template
                const contextData = {
                    name,
                    type,
                    content,
                    tags,
                    category_id: categoryId, // Add category_id
                    template_source: this.templateSource || null
                };

                if (type === 'command' && commandData) {
                    contextData.command_syntax = commandData.syntax;
                    contextData.command_definition = commandData.definition;
                }

                result = await window.ProtocolMemoryApp.storage.createContext(
                    contextData.name,
                    contextData.type,
                    contextData.content,
                    type === 'command' ? commandData : null,
                    tags,
                    categoryId // Pass category_id as parameter
                );
            }

            // Context save completed

            if (result.success) {
                this.closeModal();
                await this.loadContexts(); // Reload the list
            } else {
                // Make error messages more user-friendly
                let errorMessage = result.error || 'Failed to save context';
                if (errorMessage.includes('No authenticated session')) {
                    errorMessage = 'Please sign in to save contexts';
                }
                this.showError(errorMessage);
            }
        } catch (error) {
            console.error('❌ Error saving context:', error);
            this.showError('Failed to save context. Please check console for details.');
        }
    }

    showError(message) {
        // Enhanced error display
        const errorDiv = document.createElement('div');
        errorDiv.className = 'error-message';
        errorDiv.style.cssText = 'background: #fee2e2; color: #991b1b; padding: 12px; margin: 10px 0; border-radius: 6px; border: 1px solid #fca5a5; font-weight: 500;';
        errorDiv.innerHTML = `
            <div style="display: flex; align-items: center; gap: 8px;">
                <span style="font-size: 18px;">⚠️</span>
                <span>${message}</span>
            </div>
        `;

        // Check if modal is open and visible
        if (this.elements.modal?.classList.contains('visible')) {
            // Show error inside modal body
            const modalBody = this.elements.modal.querySelector('.modal-body');
            if (modalBody) {
                // Remove any existing error messages in modal
                modalBody.querySelectorAll('.error-message').forEach(el => el.remove());

                // Insert error at the top of modal body
                modalBody.insertBefore(errorDiv, modalBody.firstChild);

                // Auto-remove after 5 seconds
                setTimeout(() => errorDiv.remove(), 5000);
                return;
            }
        }

        // Fallback to showing error in page (current behavior)
        const targetElement = this.elements.list?.parentElement ||
                            document.querySelector('#contexts-content') ||
                            document.querySelector('.contexts-container');

        if (targetElement) {
            // Remove any existing error messages first
            targetElement.querySelectorAll('.error-message').forEach(el => el.remove());

            // Insert new error at the top
            targetElement.insertBefore(errorDiv, targetElement.firstChild);

            // Keep error visible for longer (5 seconds instead of 3)
            setTimeout(() => errorDiv.remove(), 5000);
        } else {
            // Fallback to console if no suitable element found
            console.error('UI Error:', message);
        }
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // Template Library Methods
    showTemplateLibrary() {
        const modal = document.getElementById('template-library-modal');
        if (!modal) {
            console.error('Template library modal not found');
            return;
        }

        // Populate templates for each category
        this.populateTemplates();

        // Show the modal
        modal.classList.add('visible');

        // Set up close handlers
        const closeBtn = document.getElementById('template-modal-close');
        if (closeBtn) {
            closeBtn.onclick = () => this.hideTemplateLibrary();
        }

        // Close on background click
        modal.onclick = (e) => {
            if (e.target === modal) {
                this.hideTemplateLibrary();
            }
        };
    }

    hideTemplateLibrary() {
        const modal = document.getElementById('template-library-modal');
        if (modal) {
            modal.classList.remove('visible');
        }
    }

    populateTemplates() {
        if (!window.contextTemplates) {
            console.error('Context templates not loaded');
            return;
        }

        const categories = ['professional', 'creative', 'technical', 'personal', 'cognitive'];

        categories.forEach(category => {
            const container = document.getElementById(`${category}-templates`);
            if (!container) return;

            // Get templates for this category
            const templates = Object.entries(window.contextTemplates)
                .filter(([key, template]) => template.category === category)
                .map(([key, template]) => ({ key, ...template }));

            // Clear existing content
            container.innerHTML = '';

            // Create template cards
            templates.forEach(template => {
                const card = this.createTemplateCard(template);
                container.appendChild(card);
            });
        });
    }

    createTemplateCard(template) {
        const card = document.createElement('div');
        card.className = 'template-card';
        card.dataset.templateKey = template.key;

        // Check if user is authenticated
        const isAuthenticated = window.ProtocolMemoryApp?.profileManager?.isAuthenticated() || false;

        if (!isAuthenticated) {
            card.classList.add('locked');
        }

        card.innerHTML = `
            ${!isAuthenticated ? '<span class="template-lock">🔒</span>' : ''}
            <div class="template-icon">${template.icon || '📝'}</div>
            <div class="template-name">${template.name}</div>
            <div class="template-type">${template.type === 'command' ? '⚡ Command' : '📚 Reference'}</div>
        `;

        // Add click handler
        card.onclick = () => {
            if (!isAuthenticated) {
                this.showSignupPrompt();
            } else {
                this.useTemplate(template.key);
            }
        };

        return card;
    }

    async useTemplate(templateKey) {
        const template = window.contextTemplates[templateKey];
        if (!template) {
            console.error('Template not found:', templateKey);
            return;
        }

        // Hide template library
        this.hideTemplateLibrary();

        // Create context from template
        const newContext = window.createContextFromTemplate(templateKey, this.currentProfileId);
        if (!newContext) {
            this.showError('Failed to create context from template');
            return;
        }

        // Show the context editor modal with pre-filled data
        this.showEditModalWithData(newContext, true);
    }

    showEditModalWithData(contextData, isNew = false) {
        // Reset form
        this.clearForm();

        // Set modal title
        if (this.elements.modalTitle) {
            this.elements.modalTitle.textContent = isNew ? 'Create Context from Template' : 'Edit Context';
        }

        // Populate form fields
        if (this.elements.contextName) {
            this.elements.contextName.value = contextData.name || '';
        }

        if (this.elements.contextType) {
            this.elements.contextType.value = contextData.type || 'reference';
            // Trigger type change to show correct fields
            this.setFormType(contextData.type || 'reference');
        }

        // Populate type-specific fields
        if (contextData.type === 'command') {
            if (this.elements.commandSyntax) {
                this.elements.commandSyntax.value = contextData.command_syntax || '';
                // Update command preview
                if (this.elements.commandPreview) {
                    this.elements.commandPreview.textContent = `[!${contextData.command_syntax || 'command_name'}]`;
                }
            }
            if (this.elements.commandDefinition) {
                this.elements.commandDefinition.value = contextData.command_definition || '';
            }
            if (this.elements.commandContent) {
                this.elements.commandContent.value = contextData.content || '';
            }
        } else {
            if (this.elements.referenceContent) {
                this.elements.referenceContent.value = contextData.content || '';
            }
        }

        // Set tags if present
        if (this.elements.contextTags && contextData.tags) {
            this.elements.contextTags.value = contextData.tags.join(', ');
        }

        // Set category if present
        if (this.elements.contextCategory) {
            if (contextData.category_id) {
                // Direct category ID from database
                this.elements.contextCategory.value = contextData.category_id;
            } else if (contextData.categoryId) {
                // From templates
                this.elements.contextCategory.value = contextData.categoryId;
            } else if (contextData.category) {
                // For templates with category slug - find the ID
                const category = this.categories.find(cat => cat.slug === contextData.category);
                this.elements.contextCategory.value = category?.id || '';
            } else {
                this.elements.contextCategory.value = '';
            }
        }

        // Store context data for saving
        this.currentContextData = isNew ? null : contextData;
        this.templateSource = contextData.template_source;

        // Show the modal
        if (this.elements.modal) {
            this.elements.modal.classList.add('visible');
        }
    }

    showSignupPrompt() {
        // Create signup prompt modal
        const modal = document.createElement('div');
        modal.className = 'signup-prompt-modal visible';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>🚀 Ready to Use Templates?</h3>
                    <button class="modal-close" onclick="this.parentElement.parentElement.parentElement.remove()">&times;</button>
                </div>
                <div class="modal-body">
                    <p>Create a free account to access all 19 cognitive templates and start building your AI workspaces.</p>
                    <div class="signup-benefits">
                        <div class="benefit">✓ 1 free profile with unlimited contexts</div>
                        <div class="benefit">✓ All 19 starter templates included</div>
                        <div class="benefit">✓ Full context creation & management</div>
                        <div class="benefit">✓ Cloud sync across devices</div>
                    </div>
                    <div class="modal-actions">
                        <button class="btn-primary" onclick="window.ProtocolMemoryApp.showAuthModal()">
                            Create Free Account
                        </button>
                        <button class="btn-secondary" onclick="this.parentElement.parentElement.parentElement.parentElement.remove()">
                            Browse More Templates
                        </button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }

    showAuthRequiredModal() {
        // Create authentication required modal
        const modal = document.createElement('div');
        modal.className = 'signup-prompt-modal visible';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>🔐 Sign In Required</h3>
                    <button class="modal-close" onclick="this.parentElement.parentElement.parentElement.remove()">&times;</button>
                </div>
                <div class="modal-body">
                    <p>You need to be signed in to create custom contexts. Sign in to unlock:</p>
                    <div class="signup-benefits">
                        <div class="benefit">✓ Create unlimited custom contexts</div>
                        <div class="benefit">✓ Access 19 starter templates</div>
                        <div class="benefit">✓ Organize contexts by profile</div>
                        <div class="benefit">✓ Sync across all your devices</div>
                    </div>
                    <div class="modal-actions">
                        <button class="btn-primary" onclick="window.ProtocolMemoryApp.showAuthModal()">
                            Sign In / Create Account
                        </button>
                        <button class="btn-secondary" onclick="window.contextUI.showTemplateLibrary(); this.parentElement.parentElement.parentElement.parentElement.remove()">
                            Browse Templates Instead
                        </button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }

    // Show modal for demo users trying to unlock templates
    showUnlockTemplateModal() {
        // Create modal if it doesn't exist
        let modal = document.getElementById('unlock-template-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'unlock-template-modal';
            modal.className = 'modal-overlay';
            modal.innerHTML = `
                <div class="modal-content modal-compact">
                    <div class="modal-header">
                        <h3>🔒 Premium Templates</h3>
                        <button class="modal-close" onclick="this.parentElement.parentElement.parentElement.classList.remove('visible')">&times;</button>
                    </div>
                    <div class="modal-body">
                        <p style="margin-bottom: 20px;">
                            Sign in to unlock all templates and create unlimited custom contexts.
                        </p>

                        <h4 style="margin-bottom: 12px;">✨ With a free account you get:</h4>
                        <ul style="list-style: none; padding: 0; margin-bottom: 24px;">
                            <li style="margin-bottom: 8px;">✅ All 19 professional templates</li>
                            <li style="margin-bottom: 8px;">✅ Create unlimited custom contexts</li>
                            <li style="margin-bottom: 8px;">✅ Sync across devices</li>
                            <li style="margin-bottom: 8px;">✅ Automatic backups</li>
                        </ul>
                    </div>
                    <div class="modal-footer">
                        <button class="btn-secondary" onclick="this.parentElement.parentElement.parentElement.classList.remove('visible')">
                            Continue Browsing
                        </button>
                        <button class="btn-primary" onclick="window.ProtocolMemoryApp.showAuthModal(); this.parentElement.parentElement.parentElement.classList.remove('visible')">
                            Sign In Free
                        </button>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);
        }

        modal.classList.add('visible');
    }

    // Refresh the context list (called when profile changes, etc.)
    async refresh() {
        await this.loadContexts();
    }

    // Load more contexts when limit is reached
    loadMoreContexts() {
        // Increase the display limit by 50
        this.contextDisplayLimit += 50;
        // Re-render with more contexts
        this.renderContextList();
    }
}

// Initialize after app is ready
function initializeContextUI() {
    if (window.ProtocolMemoryApp && window.ProtocolMemoryApp.storage) {
        window.contextUI = new ContextUI();
        // Context UI initialized successfully
    } else {
        // Wait for app to be ready
        setTimeout(initializeContextUI, 100);
    }
}

// Start initialization when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeContextUI);
} else {
    initializeContextUI();
}