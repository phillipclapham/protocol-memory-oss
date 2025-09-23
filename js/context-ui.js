/**
 * Context UI Manager
 * Handles the user interface for context management in Operate mode
 */

class ContextUI {
    constructor() {
        this.contexts = [];
        this.filteredContexts = [];
        this.currentProfileId = null;
        this.initialize();
    }

    initialize() {
        // Cache DOM elements
        this.elements = {
            list: document.getElementById('contexts-list'),
            searchInput: document.getElementById('context-search'),
            typeFilter: document.getElementById('context-type-filter'),
            createBtn: document.getElementById('create-context-btn')
        };

        // Only set up if elements exist (we're in Operate mode with Contexts tab)
        if (this.elements.list) {
            this.setupEventListeners();
            this.loadContexts();
        }
    }

    setupEventListeners() {
        // Search functionality
        if (this.elements.searchInput) {
            this.elements.searchInput.addEventListener('input', (e) => {
                this.filterContexts();
            });
        }

        // Type filter
        if (this.elements.typeFilter) {
            this.elements.typeFilter.addEventListener('change', (e) => {
                this.filterContexts();
            });
        }

        // Create button
        if (this.elements.createBtn) {
            this.elements.createBtn.addEventListener('click', () => {
                this.showCreateModal();
            });
        }
    }

    async loadContexts() {
        try {
            // Get current profile ID from storage manager
            if (!window.storageManager) {
                console.log('Storage manager not ready, waiting...');
                setTimeout(() => this.loadContexts(), 100);
                return;
            }

            this.currentProfileId = window.storageManager.currentProfileId;

            // Load contexts from storage manager
            const result = await window.storageManager.getActiveContexts();

            if (result) {
                this.contexts = result;
                this.filteredContexts = [...this.contexts];
                this.renderContextList();
            }
        } catch (error) {
            console.error('Error loading contexts:', error);
            this.showError('Failed to load contexts');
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

        this.renderContextList();
    }

    renderContextList() {
        if (!this.elements.list) return;

        if (this.filteredContexts.length === 0) {
            this.elements.list.innerHTML = `
                <div class="empty-state">
                    <p>No contexts found</p>
                    <button class="btn-secondary" onclick="window.contextUI.showCreateModal()">
                        Create your first context
                    </button>
                </div>
            `;
            return;
        }

        const html = this.filteredContexts.map(context => this.renderContextItem(context)).join('');
        this.elements.list.innerHTML = html;

        // Add event listeners to the newly created elements
        this.attachItemEventListeners();
    }

    renderContextItem(context) {
        const typeClass = context.type === 'command' ? 'command' : 'reference';
        const isIncluded = context.included_in_profile !== false; // Default to true if not set

        return `
            <div class="context-item" data-context-id="${context.id}">
                <input type="checkbox"
                       class="context-include"
                       ${isIncluded ? 'checked' : ''}
                       data-context-id="${context.id}">
                <div class="context-info">
                    <span class="context-name">${this.escapeHtml(context.name)}</span>
                    <span class="context-type-badge ${typeClass}">${context.type}</span>
                    ${context.usage_count ? `<span class="context-usage">Used ${context.usage_count} times</span>` : ''}
                </div>
                <div class="context-actions">
                    <button class="edit-context" data-context-id="${context.id}">Edit</button>
                    <button class="delete-context" data-context-id="${context.id}">Delete</button>
                </div>
            </div>
        `;
    }

    attachItemEventListeners() {
        // Checkbox toggles
        document.querySelectorAll('.context-include').forEach(checkbox => {
            checkbox.addEventListener('change', async (e) => {
                const contextId = e.target.dataset.contextId;
                await this.toggleContextInclusion(contextId, e.target.checked);
            });
        });

        // Edit buttons
        document.querySelectorAll('.edit-context').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const contextId = e.target.dataset.contextId;
                this.showEditModal(contextId);
            });
        });

        // Delete buttons
        document.querySelectorAll('.delete-context').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const contextId = e.target.dataset.contextId;
                await this.deleteContext(contextId);
            });
        });
    }

    async toggleContextInclusion(contextId, included) {
        try {
            if (!window.ContextManager) {
                console.error('Context Manager not available');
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
            }
        } catch (error) {
            console.error('Error toggling context inclusion:', error);
        }
    }

    async deleteContext(contextId) {
        if (!confirm('Are you sure you want to delete this context?')) {
            return;
        }

        try {
            const result = await window.storageManager.deleteContext(contextId);

            if (result.success) {
                // Remove from local arrays
                this.contexts = this.contexts.filter(c => c.id !== contextId);
                this.filteredContexts = this.filteredContexts.filter(c => c.id !== contextId);
                this.renderContextList();
            } else {
                this.showError('Failed to delete context');
            }
        } catch (error) {
            console.error('Error deleting context:', error);
            this.showError('Failed to delete context');
        }
    }

    showCreateModal() {
        // Placeholder - will be implemented in Session 15c
        console.log('Create context modal - to be implemented in Session 15c');
        alert('Context creation modal will be implemented in Session 15c');
    }

    showEditModal(contextId) {
        // Placeholder - will be implemented in Session 15c
        console.log('Edit context modal - to be implemented in Session 15c');
        alert('Context editing modal will be implemented in Session 15c');
    }

    showError(message) {
        // Simple error display for now
        const errorDiv = document.createElement('div');
        errorDiv.className = 'error-message';
        errorDiv.textContent = message;

        if (this.elements.list && this.elements.list.parentElement) {
            this.elements.list.parentElement.insertBefore(errorDiv, this.elements.list);
            setTimeout(() => errorDiv.remove(), 3000);
        }
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // Refresh the context list (called when profile changes, etc.)
    async refresh() {
        await this.loadContexts();
    }
}

// Initialize on DOM ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        window.contextUI = new ContextUI();
    });
} else {
    window.contextUI = new ContextUI();
}

// Export for use in other modules
export default ContextUI;