// Protocol Memory - Public Profile Viewer
// Session 21d: Bug Fix - Public Profile Viewer Page
// Fetches and displays public profiles at /u/:username

class PublicProfileViewer {
    constructor() {
        // WORKAROUND: Edge Function not deployed, use direct RPC instead
        this.supabase = window.supabase;
        this.username = this.extractUsername();
        this.init();
    }

    extractUsername() {
        // Extract username from URL path
        const pathParts = window.location.pathname.split('/').filter(Boolean);

        // Production (Cloudflare Pages Function): /u/username
        // pathParts = ['u', 'username']
        if (pathParts[0] === 'u' && pathParts[1]) {
            return pathParts[1];
        }

        // Fallback for local dev: /public-profile.html?u=username
        const urlParams = new URLSearchParams(window.location.search);
        return urlParams.get('u') || urlParams.get('username');
    }

    async init() {
        if (!this.username) {
            this.showError('No username provided');
            return;
        }

        await this.loadProfile();
    }

    async loadProfile() {
        const loading = document.getElementById('profile-loading');
        const content = document.getElementById('profile-content');
        const error = document.getElementById('profile-error');

        try {
            // SESSION 22G.3: Use Edge Function (includes Gravatar generation server-side)
            const EDGE_FUNCTION_URL = 'https://urfuxifxphtqsrkuoifn.supabase.co/functions/v1/public-profile';
            const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVyZnV4aWZ4cGh0cXNya3VvaWZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTgwNTY5NzUsImV4cCI6MjA3MzYzMjk3NX0.i_OioOUbgn6BN-38-ps26siSY4_iRH6Ac3boAHywPng';

            const response = await fetch(`${EDGE_FUNCTION_URL}/${this.username.toLowerCase()}`, {
                headers: {
                    'apikey': SUPABASE_ANON_KEY,
                    'Authorization': `Bearer ${SUPABASE_ANON_KEY}`
                }
            });

            if (!response.ok) {
                console.error('Edge Function error:', response.status);
                throw new Error('Profile not found');
            }

            const data = await response.json();

            // Hide loading, show content
            loading.style.display = 'none';
            content.style.display = 'block';

            // Render profile
            this.renderProfile(data);

            // Update SEO meta tags
            this.updateMetaTags(data);

        } catch (err) {
            console.error('Failed to load profile:', err);
            loading.style.display = 'none';
            error.style.display = 'flex';
        }
    }

    renderProfile(data) {
        const { username, fields, custom_bio, last_updated, member_since, profile_type, seeds, contexts, avatar_url } = data;

        // Profile name - show @username from URL
        const profileName = document.getElementById('profile-name');
        if (profileName) {
            profileName.textContent = `@${this.username}`;
        }

        // Profile role (from identity section if available)
        const profileRole = document.getElementById('profile-role');
        if (profileRole && fields.identity?.role) {
            profileRole.textContent = fields.identity.role;
        }

        // Render avatar (Gravatar if available, otherwise keep emoji)
        this.renderAvatar(avatar_url);

        // Profile metadata (member since, type)
        this.renderMetadata(member_since, profile_type);

        // Render sections
        const sectionsContainer = document.getElementById('profile-sections');
        if (sectionsContainer) {
            sectionsContainer.innerHTML = '';

            // Render each included section
            if (fields.identity) {
                this.renderIdentitySection(fields.identity, sectionsContainer);
            }

            if (fields.current_state) {
                this.renderCurrentStateSection(fields.current_state, sectionsContainer);
            }

            if (fields.about) {
                this.renderAboutSection(fields.about, sectionsContainer);
            }

            // SESSION 22E.1: Render custom bio after About section
            if (custom_bio) {
                this.renderBioSection(custom_bio, sectionsContainer);
            }

            // SESSION 22E: Render seeds as "Active Notes"
            if (seeds && seeds.length > 0) {
                this.displaySeeds(seeds, sectionsContainer);
            }

            // SESSION 22E.1: Render contexts as "Expertise & Insights"
            if (contexts && contexts.length > 0) {
                this.displayContexts(contexts, sectionsContainer);
            }
        }

        // Last updated
        const lastUpdatedEl = document.getElementById('last-updated');
        if (lastUpdatedEl && last_updated) {
            const date = new Date(last_updated);
            lastUpdatedEl.textContent = this.formatDate(date);
        }
    }

    renderIdentitySection(identity, container) {
        const section = document.createElement('div');
        section.className = 'profile-section';
        section.innerHTML = `
            <h2>Identity</h2>
            <div class="section-content">
                ${identity.name ? `<p><strong>Name:</strong> ${this.escapeHtml(identity.name)}</p>` : ''}
                ${identity.role ? `<p><strong>Role:</strong> ${this.escapeHtml(identity.role)}</p>` : ''}
                ${identity.philosophy ? `<p><strong>Philosophy:</strong> ${this.escapeHtml(identity.philosophy)}</p>` : ''}
            </div>
        `;
        container.appendChild(section);
    }

    renderCurrentStateSection(state, container) {
        const section = document.createElement('div');
        section.className = 'profile-section current-state';

        // Render rich energy display if dimensions are available
        let energyHTML = '';
        if (state.energy) {
            if (state.energy.physical && state.energy.mental && state.energy.social) {
                energyHTML = this.renderEnergyDisplay(state.energy);
            } else if (state.energy.display) {
                // SESSION 22D.10: Add timestamp to simplified energy display
                const timestampText = state.energy.updated_at
                    ? ` <small style="color: var(--text-secondary); font-style: italic;">(Updated: ${this.formatRelativeTime(state.energy.updated_at)})</small>`
                    : '';
                energyHTML = `<p><strong>Energy:</strong> ${this.escapeHtml(state.energy.display)}${timestampText}</p>`;
            }
        }

        section.innerHTML = `
            <h2>Current State</h2>
            <div class="section-content">
                ${state.focus ? `<p><strong>Focus:</strong> ${this.escapeHtml(state.focus)}</p>` : ''}
                ${energyHTML}
                ${state.location ? `<p><strong>Location:</strong> ${this.escapeHtml(state.location)}</p>` : ''}
                ${state.availability ? `<p><strong>Availability:</strong> ${this.escapeHtml(state.availability)}</p>` : ''}
            </div>
        `;
        container.appendChild(section);
    }

    renderEnergyDisplay(energy) {
        const levels = {
            'l': 'Low',
            'm': 'Medium',
            'h': 'High',
            '?': 'Unknown'
        };

        const trends = {
            'up': 'Climbing',
            'stable': 'Stable',
            'down': 'Declining'
        };

        return `
            <div class="energy-breakdown">
                <p><strong>Energy:</strong></p>
                <div class="energy-dimensions">
                    <div class="energy-item">
                        <span class="energy-label">Physical:</span>
                        <span class="energy-value">${levels[energy.physical] || levels['?']}</span>
                        ${energy.trends?.physical ? `<span class="energy-trend">(${trends[energy.trends.physical]})</span>` : ''}
                    </div>
                    <div class="energy-item">
                        <span class="energy-label">Mental:</span>
                        <span class="energy-value">${levels[energy.mental] || levels['?']}</span>
                        ${energy.trends?.mental ? `<span class="energy-trend">(${trends[energy.trends.mental]})</span>` : ''}
                    </div>
                    <div class="energy-item">
                        <span class="energy-label">Social:</span>
                        <span class="energy-value">${levels[energy.social] || levels['?']}</span>
                        ${energy.trends?.social ? `<span class="energy-trend">(${trends[energy.trends.social]})</span>` : ''}
                    </div>
                </div>
            </div>
        `;
    }

    renderAboutSection(about, container) {
        const section = document.createElement('div');
        section.className = 'profile-section';
        section.innerHTML = `
            <h2>About</h2>
            <div class="section-content">
                ${about.tagline ? `<p class="tagline">${this.escapeHtml(about.tagline)}</p>` : ''}
                ${about.current_work ? `<p><strong>Current Work:</strong> ${this.escapeHtml(about.current_work)}</p>` : ''}
            </div>
        `;
        container.appendChild(section);
    }

    renderBioSection(custom_bio, container) {
        const section = document.createElement('div');
        section.className = 'profile-section';
        section.innerHTML = `
            <h2>Bio</h2>
            <div class="section-content bio-content">${this.escapeHtml(custom_bio)}</div>
        `;
        container.appendChild(section);
    }

    renderAvatar(avatar_url) {
        const avatarCircle = document.getElementById('profile-avatar');
        const avatarIcon = document.getElementById('profile-icon');

        if (!avatarCircle) return;

        if (avatar_url) {
            // Gravatar available - set as background image and hide emoji
            avatarCircle.style.backgroundImage = `url('${avatar_url}')`;
            avatarCircle.style.backgroundSize = 'cover';
            avatarCircle.style.backgroundPosition = 'center';
            if (avatarIcon) {
                avatarIcon.style.display = 'none';
            }
        } else {
            // No Gravatar - keep emoji visible
            avatarCircle.style.backgroundImage = 'none';
            if (avatarIcon) {
                avatarIcon.style.display = 'block';
            }
        }
    }

    renderMetadata(member_since, profile_type) {
        const metadataContainer = document.getElementById('profile-metadata');
        const memberSinceEl = document.getElementById('member-since');

        if (!metadataContainer) return;

        let hasMetadata = false;

        // Member since
        if (member_since && memberSinceEl) {
            const date = new Date(member_since);
            const monthYear = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
            memberSinceEl.textContent = `Member since ${monthYear}`;
            document.getElementById('member-since-meta').style.display = 'flex';
            hasMetadata = true;
        }

        // Show metadata container if we have any metadata
        if (hasMetadata) {
            metadataContainer.style.display = 'flex';
        }
    }

    updateMetaTags(data) {
        const { username, fields } = data;

        // Update page title with profile name (not username)
        const profileName = fields?.identity?.name || username || this.username;
        document.title = `${profileName} - [!Protocol_Memory]`;

        // Update meta description
        const description = fields.about?.tagline || `${username}'s AI personality profile on [!Protocol_Memory]`;
        const metaDescription = document.querySelector('meta[name="description"]');
        if (metaDescription) {
            metaDescription.setAttribute('content', description);
        }

        // Update OG tags
        const ogTitle = document.querySelector('meta[property="og:title"]');
        if (ogTitle) {
            ogTitle.setAttribute('content', `${username} - [!Protocol_Memory]`);
        }

        const ogDescription = document.querySelector('meta[property="og:description"]');
        if (ogDescription) {
            ogDescription.setAttribute('content', description);
        }

        const ogUrl = document.querySelector('meta[property="og:url"]');
        if (ogUrl) {
            ogUrl.setAttribute('content', window.location.href);
        }
    }

    formatDate(date) {
        const now = new Date();
        const diff = now - date;
        const seconds = Math.floor(diff / 1000);
        const minutes = Math.floor(seconds / 60);
        const hours = Math.floor(minutes / 60);
        const days = Math.floor(hours / 24);

        if (days > 7) {
            return date.toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric'
            });
        } else if (days > 0) {
            return `${days} day${days === 1 ? '' : 's'} ago`;
        } else if (hours > 0) {
            return `${hours} hour${hours === 1 ? '' : 's'} ago`;
        } else if (minutes > 0) {
            return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
        } else {
            return 'Just now';
        }
    }

    // SESSION 22D.10: Format relative time for energy timestamp (compact format)
    formatRelativeTime(isoTimestamp) {
        if (!isoTimestamp) return null;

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

    /**
     * SESSION 22E: Display conversation seeds as "Active Projects"
     *
     * @param {Array} seeds - Array of seed objects from profile
     * @param {HTMLElement} container - Container to append section to
     */
    displaySeeds(seeds, container) {
        const section = document.createElement('div');
        section.className = 'profile-section seeds-section';

        // Priority badge helper
        const getPriorityBadge = (priority) => {
            const badges = {
                'high': '<span class="priority-badge high">High</span>',
                'medium': '<span class="priority-badge medium">Medium</span>',
                'low': '<span class="priority-badge low">Low</span>'
            };
            return badges[priority] || badges['medium'];
        };

        // Status badge helper
        const getStatusBadge = (status) => {
            const badges = {
                'active': '<span class="status-badge active">Active</span>',
                'blocked': '<span class="status-badge blocked">Blocked</span>',
                'completed': '<span class="status-badge completed">Done</span>'
            };
            return badges[status] || badges['active'];
        };

        section.innerHTML = `
            <h2>Active Notes</h2>
            <div class="seeds-grid">
                ${seeds.map(seed => `
                    <div class="seed-card-public">
                        <div class="seed-header">
                            <h3 class="seed-title">${this.escapeHtml(seed.text || seed.title || 'Untitled')}</h3>
                            <div class="seed-badges">
                                ${getPriorityBadge(seed.priority)}
                                ${getStatusBadge(seed.status)}
                            </div>
                        </div>
                        ${seed.description ? `
                            <p class="seed-description">${this.escapeHtml(seed.description)}</p>
                        ` : ''}
                        ${seed.tags && seed.tags.length > 0 ? `
                            <div class="seed-tags">
                                ${seed.tags.map(tag => `<span class="tag">${this.escapeHtml(tag)}</span>`).join('')}
                            </div>
                        ` : ''}
                    </div>
                `).join('')}
            </div>
        `;

        container.appendChild(section);
    }

    /**
     * SESSION 22E.1: Display contexts as "Expertise & Insights" (with expandable content)
     *
     * @param {Array} contexts - Array of context objects from profile
     * @param {HTMLElement} container - Container to append section to
     */
    displayContexts(contexts, container) {
        const section = document.createElement('div');
        section.className = 'profile-section contexts-section';

        // Type badge helper
        const getTypeBadge = (type) => {
            const badges = {
                'reference': '<span class="type-badge reference">📚 Reference</span>',
                'command': '<span class="type-badge command">⚡ Command</span>'
            };
            return badges[type] || badges['reference'];
        };

        const PREVIEW_LENGTH = 500;

        section.innerHTML = `
            <h2>Expertise & Insights</h2>
            <div class="contexts-grid">
                ${contexts.map((context, index) => {
                    const needsExpansion = context.content && context.content.length > PREVIEW_LENGTH;
                    const previewText = needsExpansion
                        ? context.content.substring(0, PREVIEW_LENGTH)
                        : context.content;
                    const contextId = `context-${index}`;

                    return `
                        <div class="context-card-public" data-context-id="${contextId}">
                            <div class="context-header">
                                <h3 class="context-name">${this.escapeHtml(context.name)}</h3>
                                ${getTypeBadge(context.type)}
                            </div>
                            ${context.content ? `
                                <div class="context-preview" data-full-content="${this.escapeHtmlAttribute(context.content)}">
                                    <p class="preview-text">${this.escapeHtml(previewText)}${needsExpansion ? '...' : ''}</p>
                                    ${needsExpansion ? `<button class="show-more-btn" data-expanded="false">Show more ▼</button>` : ''}
                                </div>
                            ` : ''}
                            ${context.command_syntax ? `
                                <div class="context-command">
                                    <code>[!${this.escapeHtml(context.command_syntax)}]</code>
                                    ${context.command_definition ? `
                                        <p class="command-definition">${this.escapeHtml(context.command_definition)}</p>
                                    ` : ''}
                                </div>
                            ` : ''}
                            ${context.tags && context.tags.length > 0 ? `
                                <div class="context-tags">
                                    ${context.tags.map(tag => `<span class="tag">${this.escapeHtml(tag)}</span>`).join('')}
                                </div>
                            ` : ''}
                        </div>
                    `;
                }).join('')}
            </div>
        `;

        container.appendChild(section);

        // Add event listeners for expand/collapse buttons
        const buttons = section.querySelectorAll('.show-more-btn');
        console.log(`🔍 [DEBUG] Found ${buttons.length} show-more buttons`);

        buttons.forEach((button, index) => {
            console.log(`🔍 [DEBUG] Attaching listener to button ${index}:`, button);
            button.addEventListener('click', (e) => {
                console.log('🔍 [DEBUG] Button clicked!', e.target);
                const btn = e.target;
                const previewDiv = btn.closest('.context-preview');
                const previewText = previewDiv.querySelector('.preview-text');
                const fullContent = previewDiv.dataset.fullContent;
                const isExpanded = btn.dataset.expanded === 'true';

                // Detailed debugging
                console.log('🔍 [DEBUG] fullContent length:', fullContent?.length);
                console.log('🔍 [DEBUG] fullContent (first 200 chars):', fullContent?.substring(0, 200));
                console.log('🔍 [DEBUG] current textContent length:', previewText?.textContent?.length);
                console.log('🔍 [DEBUG] isExpanded:', isExpanded);
                console.log('🔍 [DEBUG] PREVIEW_LENGTH:', PREVIEW_LENGTH);

                if (isExpanded) {
                    // Collapse
                    previewText.textContent = fullContent.substring(0, PREVIEW_LENGTH) + '...';
                    btn.textContent = 'Show more ▼';
                    btn.dataset.expanded = 'false';
                    previewDiv.classList.remove('expanded');
                } else {
                    // Expand
                    previewText.textContent = fullContent;
                    btn.textContent = 'Show less ▲';
                    btn.dataset.expanded = 'true';
                    previewDiv.classList.add('expanded');
                }
            });
        });
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // Escape for use in HTML attributes (escapes quotes too)
    escapeHtmlAttribute(text) {
        if (!text) return '';
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    showError(message) {
        const loading = document.getElementById('profile-loading');
        const error = document.getElementById('profile-error');

        if (loading) loading.style.display = 'none';
        if (error) error.style.display = 'flex';

        console.error('Profile viewer error:', message);
    }
}

// Initialize viewer on page load
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => new PublicProfileViewer());
} else {
    new PublicProfileViewer();
}
