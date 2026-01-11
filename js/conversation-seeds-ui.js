// Protocol Memory - Conversation Seeds UI Manager
// Session 18b: UI implementation for conversation continuity system

class ConversationSeedsUI {
    constructor() {
        this.seedsManager = null; // Will be set by app.js
        this.currentFilter = 'all';
        this.selectedTags = new Set(); // Session 12: Tag filter state
        this.editingSeedId = null;
        this.initialize();
    }

    initialize() {
        // Cache DOM elements
        this.elements = {
            // Main containers
            list: document.getElementById('seeds-list'),
            quickAddInput: document.getElementById('seeds-quick-add-input'),
            quickAddBtn: document.getElementById('seeds-quick-add-btn'),
            createBtn: document.getElementById('create-seed-btn'),

            // Filter pills
            filterPills: document.querySelectorAll('.filter-pill'),

            // Modal elements
            modal: document.getElementById('seed-detail-modal'),
            modalTitle: document.getElementById('seed-modal-title'),
            modalClose: document.getElementById('seed-modal-close'),
            seedText: document.getElementById('seed-text'),
            seedType: document.getElementById('seed-type'),
            seedPriority: document.getElementById('seed-priority'),
            seedEnergy: document.getElementById('seed-energy'),
            seedStatus: document.getElementById('seed-status'),
            seedTags: document.getElementById('seed-tags'),
            seedNotes: document.getElementById('seed-notes'),           // Phase 6B D-Wrap-2
            seedNotesLabel: document.getElementById('seed-notes-label'), // Phase 6B D-Wrap-2
            saveBtn: document.getElementById('seed-save'),
            cancelBtn: document.getElementById('seed-cancel'),

            // Session 12: Tag filter elements
            tagFilterBtn: document.getElementById('tag-filter-btn'),
            tagFilterDropdown: document.getElementById('tag-filter-dropdown'),
            tagFilterList: document.getElementById('tag-filter-list'),
            tagFilterCount: document.getElementById('tag-filter-count'),
            tagFilterClear: document.getElementById('tag-filter-clear')
        };

        // Only set up if elements exist (we're in Seeds tab)
        if (this.elements.list) {
            this.setupEventListeners();
            this.setupModalListeners();
            this.setupTagFilterListeners(); // Session 12: Tag filter
            this.loadSeeds();
        }

        // Set up tab change listener to load seeds when tab is shown
        this.setupTabChangeListener();

        // Check if Seeds tab is already visible on load
        const seedsTab = document.getElementById('tab-seeds');
        if (seedsTab && seedsTab.checked) {
            // Seeds tab is already selected, load seeds immediately
            this.loadSeeds();
        }

        // Listen for profile changes to reload seeds
        window.addEventListener('profile-changed', () => {
            // Clear cache in the manager to ensure fresh data
            if (window.ProtocolMemoryApp?.seedsManager) {
                window.ProtocolMemoryApp.seedsManager.clearCache();
            }
            // Session 12: Clear tag filter on profile change
            this.selectedTags.clear();
            this.updateTagFilterButton();
            // Clear current seeds display and reload from new profile
            this.loadSeeds();
            this.updateCounts();
        });
    }

    setupEventListeners() {
        // Quick add
        if (this.elements.quickAddBtn) {
            this.elements.quickAddBtn.addEventListener('click', () => this.quickAddSeed());
        }

        if (this.elements.quickAddInput) {
            this.elements.quickAddInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    this.quickAddSeed();
                }
            });
        }

        // Create button
        if (this.elements.createBtn) {
            this.elements.createBtn.addEventListener('click', () => this.showCreateModal());
        }

        // Filter pills
        this.elements.filterPills.forEach(pill => {
            pill.addEventListener('click', (e) => {
                this.setFilter(e.target.closest('.filter-pill').dataset.filter);
            });
        });

        // Event delegation for dynamic seed items
        if (this.elements.list) {
            this.elements.list.addEventListener('click', (e) => {
                // Edit button
                if (e.target.closest('.edit-seed')) {
                    const seedId = e.target.closest('.seed-item').dataset.seedId;
                    this.showEditModal(seedId);
                    return;
                }

                // Delete button
                if (e.target.closest('.delete-seed')) {
                    const seedId = e.target.closest('.seed-item').dataset.seedId;
                    this.deleteSeed(seedId);
                    return;
                }

                // Status toggle
                if (e.target.closest('.seed-status')) {
                    const seedId = e.target.closest('.seed-item').dataset.seedId;
                    this.toggleStatus(seedId);
                    return;
                }
            });
        }
    }

    setupModalListeners() {
        if (!this.elements.modal) return;

        // Close button
        if (this.elements.modalClose) {
            this.elements.modalClose.addEventListener('click', () => this.closeModal());
        }

        // Cancel button
        if (this.elements.cancelBtn) {
            this.elements.cancelBtn.addEventListener('click', () => this.closeModal());
        }

        // Save button
        if (this.elements.saveBtn) {
            this.elements.saveBtn.addEventListener('click', () => this.saveSeed());
        }

        // Click outside to close
        this.elements.modal.addEventListener('click', (e) => {
            if (e.target === this.elements.modal) {
                this.closeModal();
            }
        });

        // ESC key to close
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.elements.modal.classList.contains('visible')) {
                this.closeModal();
            }
        });

        // Phase 6B D-Wrap-2: Update notes placeholder when status changes
        if (this.elements.seedStatus) {
            this.elements.seedStatus.addEventListener('change', (e) => {
                this.updateNotesPlaceholder(e.target.value);
            });
        }
    }

    // Session 12: Tag filter dropdown listeners
    setupTagFilterListeners() {
        // Toggle dropdown on button click
        this.elements.tagFilterBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            this.toggleTagDropdown();
        });

        // Clear button
        this.elements.tagFilterClear?.addEventListener('click', () => {
            this.clearTagFilter();
        });

        // Close on outside click
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.tag-filter-container')) {
                this.closeTagDropdown();
            }
        });
    }

    toggleTagDropdown() {
        const isOpen = this.elements.tagFilterDropdown?.classList.contains('open');
        if (isOpen) {
            this.closeTagDropdown();
        } else {
            this.openTagDropdown();
        }
    }

    openTagDropdown() {
        this.populateTagFilter();
        this.elements.tagFilterDropdown?.classList.add('open');
    }

    closeTagDropdown() {
        this.elements.tagFilterDropdown?.classList.remove('open');
    }

    populateTagFilter() {
        if (!this.elements.tagFilterList || !this.seedsManager) return;

        const tags = this.seedsManager.getAllTags();

        if (tags.length === 0) {
            this.elements.tagFilterList.innerHTML = '<div class="tag-filter-empty">No tags yet</div>';
            return;
        }

        this.elements.tagFilterList.innerHTML = tags.map(({ tag, count }) => `
            <label class="tag-filter-item">
                <input type="checkbox" value="${this.escapeAttr(tag)}" ${this.selectedTags.has(tag) ? 'checked' : ''}>
                <span class="tag-name">#${this.escapeHtml(tag)}</span>
                <span class="tag-count">${count}</span>
            </label>
        `).join('');

        // Add change listeners to checkboxes
        this.elements.tagFilterList.querySelectorAll('input').forEach(input => {
            input.addEventListener('change', (e) => {
                if (e.target.checked) {
                    this.selectedTags.add(e.target.value);
                } else {
                    this.selectedTags.delete(e.target.value);
                }
                this.updateTagFilterButton();
                this.renderSeeds();
            });
        });
    }

    updateTagFilterButton() {
        const count = this.selectedTags.size;
        if (this.elements.tagFilterCount) {
            this.elements.tagFilterCount.textContent = count > 0 ? count : '';
        }
        if (this.elements.tagFilterBtn) {
            if (count > 0) {
                this.elements.tagFilterBtn.classList.add('active');
            } else {
                this.elements.tagFilterBtn.classList.remove('active');
            }
        }
    }

    clearTagFilter() {
        this.selectedTags.clear();
        this.updateTagFilterButton();
        this.renderSeeds();
        this.closeTagDropdown();
    }

    // Session 12: Populate datalist with existing tags for autocomplete
    populateTagSuggestions() {
        const datalist = document.getElementById('tag-suggestions');
        if (!datalist || !this.seedsManager) return;

        const tags = this.seedsManager.getAllTags();
        datalist.innerHTML = tags.map(({ tag }) =>
            `<option value="${this.escapeAttr(tag)}">`
        ).join('');
    }

    setupTabChangeListener() {
        // Listen for when Seeds tab is shown
        const seedsTab = document.getElementById('tab-seeds');
        if (seedsTab) {
            seedsTab.addEventListener('change', () => {
                if (seedsTab.checked) {
                    this.loadSeeds();
                }
            });
        }
    }

    quickAddSeed() {
        const input = this.elements.quickAddInput;
        if (!input || !input.value.trim()) return;

        if (!this.seedsManager) {
            console.error('Seeds manager not initialized');
            return;
        }

        // Create seed using smart parsing
        const seed = this.seedsManager.createSeed(input.value);

        if (seed) {
            input.value = '';
            this.loadSeeds();
            this.showNotification('Seed added successfully');
        }
    }

    showCreateModal() {
        this.editingSeedId = null;
        this.elements.modalTitle.textContent = 'Create Seed';

        // Clear form
        this.elements.seedText.value = '';
        this.elements.seedType.value = 'action';
        this.elements.seedPriority.value = 'medium';
        this.elements.seedEnergy.value = '';
        this.elements.seedStatus.value = 'active';
        this.elements.seedTags.value = '';
        if (this.elements.seedNotes) this.elements.seedNotes.value = '';  // Phase 6B D-Wrap-2

        // Update notes placeholder based on status (Phase 6B D-Wrap-2)
        this.updateNotesPlaceholder('active');

        // Session 12: Populate tag suggestions
        this.populateTagSuggestions();

        this.elements.modal.classList.add('visible');
        this.elements.seedText.focus();
    }

    // Phase 6B D-Wrap-2: Update notes placeholder based on seed status
    updateNotesPlaceholder(status) {
        if (!this.elements.seedNotes) return;

        const placeholders = {
            active: 'Additional details (optional)',
            blocked: 'Why is this blocked?',
            completed: 'Resolution notes (optional)'
        };

        this.elements.seedNotes.placeholder = placeholders[status] || placeholders.active;
    }

    showEditModal(seedId) {
        const seeds = this.seedsManager.getAllSeeds();
        const seed = seeds.find(s => s.id === seedId);

        if (!seed) return;

        this.editingSeedId = seedId;
        this.elements.modalTitle.textContent = 'Edit Seed';

        // Populate form
        this.elements.seedText.value = seed.text;
        this.elements.seedType.value = seed.type;
        this.elements.seedPriority.value = seed.priority;
        this.elements.seedEnergy.value = seed.energy || '';
        this.elements.seedStatus.value = seed.status;
        this.elements.seedTags.value = seed.tags ? seed.tags.join(', ') : '';
        if (this.elements.seedNotes) this.elements.seedNotes.value = seed.notes || '';  // Phase 6B D-Wrap-2

        // Update notes placeholder based on status (Phase 6B D-Wrap-2)
        this.updateNotesPlaceholder(seed.status);

        // Session 12: Populate tag suggestions
        this.populateTagSuggestions();

        this.elements.modal.classList.add('visible');
        this.elements.seedText.focus();
    }

    closeModal() {
        this.elements.modal.classList.remove('visible');
        this.editingSeedId = null;
    }

    saveSeed() {
        const text = this.elements.seedText.value.trim();
        if (!text) {
            this.showNotification('Please enter seed text', 'error');
            return;
        }

        const tags = this.elements.seedTags.value
            .split(',')
            .map(tag => tag.trim())
            .filter(tag => tag);

        // Phase 6B D-Wrap-2: Get notes value
        const notes = this.elements.seedNotes?.value.trim() || null;

        if (this.editingSeedId) {
            // Update existing seed (Phase 6B D-Wrap-2: Added notes)
            const updated = this.seedsManager.updateSeed(this.editingSeedId, {
                text: text,
                type: this.elements.seedType.value,
                priority: this.elements.seedPriority.value,
                energy: this.elements.seedEnergy.value || null,
                status: this.elements.seedStatus.value,
                tags: tags,
                notes: notes  // Phase 6B D-Wrap-2
            });

            if (updated) {
                this.showNotification('Seed updated successfully');
            }
        } else {
            // Create new seed
            const seed = this.seedsManager.createSeed(
                text,
                this.elements.seedType.value,
                this.elements.seedPriority.value,
                this.elements.seedEnergy.value || null
            );

            if (seed) {
                // BUG FIX (Dec 25, 2025): Apply status, tags, and notes after creation
                // createSeed() doesn't accept these parameters, so we update after
                const updates = {};
                const status = this.elements.seedStatus.value;
                if (status && status !== 'active') {
                    updates.status = status;
                }
                if (tags.length > 0) {
                    updates.tags = tags;
                }
                if (notes) {  // Phase 6B D-Wrap-2
                    updates.notes = notes;
                }
                if (Object.keys(updates).length > 0) {
                    this.seedsManager.updateSeed(seed.id, updates);
                }
                this.showNotification('Seed created successfully');
            }
        }

        this.closeModal();
        this.loadSeeds();
    }

    async deleteSeed(seedId) {
        const confirmed = await window.confirmModal.show(
            'Delete Seed?',
            'Delete this seed? Once deleted, it\'s gone forever. (But you probably have it written down somewhere, right?)',
            'Delete',
            'Cancel'
        );

        if (confirmed) {
            if (this.seedsManager.deleteSeed(seedId)) {
                this.showNotification('Seed deleted');
                this.loadSeeds();
            }
        }
    }

    toggleStatus(seedId) {
        if (this.seedsManager.toggleSeedStatus(seedId)) {
            this.loadSeeds();
        }
    }

    setFilter(filter) {
        this.currentFilter = filter;

        // Update pill active states
        this.elements.filterPills.forEach(pill => {
            if (pill.dataset.filter === filter) {
                pill.classList.add('active');
            } else {
                pill.classList.remove('active');
            }
        });

        this.renderSeeds();
    }

    getEmptyStateMessage() {
        // Return different messages based on active filter
        const messages = {
            all: {
                icon: '🌱',
                title: 'No seeds yet',
                description: 'Seeds help you track tasks, questions, and thoughts. Use the quick add above to create your first seed.'
            },
            actions: {
                icon: '✓',
                title: 'No action seeds',
                description: 'Action seeds track things you need to do. Create one to get started.'
            },
            questions: {
                icon: '?',
                title: 'No question seeds',
                description: 'Question seeds capture things you want to explore. Add one to begin your inquiry.'
            },
            thoughts: {
                icon: '💭',
                title: 'No thought seeds',
                description: 'Thought seeds preserve ideas and insights. Record your first thought.'
            },
            blocked: {
                icon: '🚧',
                title: 'No blocked seeds',
                description: 'When seeds get stuck, mark them blocked. Nothing is blocked right now - nice work!'
            }
        };

        return messages[this.currentFilter] || messages.all;
    }

    loadSeeds() {
        if (!this.seedsManager) return;

        // Run auto-maintenance
        this.seedsManager.autoMaintenance();

        // Update counts
        this.updateCounts();

        // Render seeds
        this.renderSeeds();
    }

    updateCounts() {
        const seeds = this.seedsManager.getAllSeeds();

        const counts = {
            all: seeds.length,
            actions: seeds.filter(s => s.type === 'action').length,
            questions: seeds.filter(s => s.type === 'question').length,
            thoughts: seeds.filter(s => s.type === 'thought').length,
            blocked: seeds.filter(s => s.status === 'blocked').length
        };

        this.elements.filterPills.forEach(pill => {
            const filter = pill.dataset.filter;
            const countSpan = pill.querySelector('.count');
            if (countSpan) {
                countSpan.textContent = counts[filter] || 0;
            }
        });
    }

    renderSeeds() {
        if (!this.elements.list || !this.seedsManager) return;

        let seeds = this.seedsManager.getAllSeeds();

        // Apply type/status filter
        if (this.currentFilter !== 'all') {
            if (this.currentFilter === 'blocked') {
                seeds = seeds.filter(s => s.status === 'blocked');
            } else {
                seeds = seeds.filter(s => s.type === this.currentFilter.slice(0, -1)); // Remove 's' from plurals
            }
        }

        // Session 12: Apply tag filter (OR logic - match ANY selected tag)
        if (this.selectedTags.size > 0) {
            seeds = seeds.filter(s =>
                s.tags && s.tags.some(tag => this.selectedTags.has(tag))
            );
        }

        if (seeds.length === 0) {
            const emptyMessage = this.getEmptyStateMessage();
            this.elements.list.innerHTML = `
                <div class="empty-state">
                    <span class="empty-icon">${emptyMessage.icon}</span>
                    <h3 class="empty-title">${emptyMessage.title}</h3>
                    <p class="empty-description">${emptyMessage.description}</p>
                </div>
            `;
            return;
        }

        // Sort seeds: active first, then by priority
        const priorityOrder = { high: 0, medium: 1, low: 2 };
        seeds.sort((a, b) => {
            if (a.status !== b.status) {
                if (a.status === 'active') return -1;
                if (b.status === 'active') return 1;
                if (a.status === 'blocked') return -1;
                if (b.status === 'blocked') return 1;
            }
            return priorityOrder[a.priority] - priorityOrder[b.priority];
        });

        this.elements.list.innerHTML = seeds.map(seed => this.renderSeedItem(seed)).join('');
    }

    renderSeedsList() {
        this.renderSeeds();
    }

    renderSeedItem(seed) {
        const typeIcon = {
            action: '⚡',
            question: '❓',
            thought: '💭'
        }[seed.type];

        const priorityClass = `priority-${seed.priority}`;
        const statusClass = `status-${seed.status}`;

        const energyBadge = seed.energy ?
            `<span class="energy-badge energy-${seed.energy}">${seed.energy.toUpperCase()}</span>` : '';

        const tags = seed.tags && seed.tags.length > 0 ?
            seed.tags.map(tag => `<span class="seed-tag">#${tag}</span>`).join(' ') : '';

        // Phase 6B D-Wrap-2: Show notes indicator if seed has notes
        // BUG FIX (Dec 29, 2025): Use escapeAttr to handle quotes/newlines in tooltip
        const notesPreview = seed.notes ?
            (seed.notes.length > 100 ? seed.notes.substring(0, 100) + '...' : seed.notes) : '';
        const notesIndicator = seed.notes ?
            `<span class="seed-notes-indicator" title="${this.escapeAttr(notesPreview)}">📝</span>` : '';

        return `
            <div class="seed-item ${priorityClass} ${statusClass}" data-seed-id="${seed.id}">
                <button class="seed-status" title="Toggle status">
                    ${seed.status === 'completed' ? '✓' : seed.status === 'blocked' ? '⚠' : '○'}
                </button>
                <div class="seed-content">
                    <span class="seed-type-icon">${typeIcon}</span>
                    <span class="seed-text">${this.escapeHtml(seed.text)}</span>
                    ${notesIndicator}
                    ${energyBadge}
                    ${tags}
                </div>
                <div class="seed-actions">
                    <button class="edit-seed">Edit</button>
                    <button class="delete-seed">Delete</button>
                </div>
            </div>
        `;
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    /**
     * Escape text for use in HTML attributes (like title="...")
     * Escapes quotes and newlines in addition to HTML entities
     * @param {string} text
     * @returns {string}
     */
    escapeAttr(text) {
        if (!text) return '';
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;')
            .replace(/\n/g, '&#10;')  // Preserve newlines in tooltip
            .replace(/\r/g, '');
    }

    showNotification(message, type = 'success') {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.textContent = message;

        // Add to page
        document.body.appendChild(notification);

        // Animate in
        setTimeout(() => notification.classList.add('visible'), 10);

        // Remove after 3 seconds
        setTimeout(() => {
            notification.classList.remove('visible');
            setTimeout(() => notification.remove(), 300);
        }, 3000);
    }
}

// Export for global access
window.ConversationSeedsUI = ConversationSeedsUI;