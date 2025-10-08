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
            // WORKAROUND: Call RPC function directly instead of Edge Function
            const { data: rpcData, error: rpcError } = await this.supabase
                .rpc('get_public_profile_by_username', { username: this.username.toLowerCase() });

            if (rpcError || !rpcData || rpcData.length === 0) {
                console.error('RPC error:', rpcError);
                throw new Error('Profile not found');
            }

            const profile = rpcData[0];
            console.log('📊 Profile data from RPC:', profile);

            // Transform to match Edge Function format
            const data = {
                username: profile.profile_name,
                fields: profile.public_fields || {},
                custom_bio: profile.custom_bio || '',
                last_updated: profile.last_updated,
                member_since: profile.member_since,
                profile_type: profile.profile_type
            };
            console.log('📊 Transformed data:', data);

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
        const { username, fields, custom_bio, last_updated, member_since, profile_type } = data;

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

            if (fields.recent_activity) {
                this.renderRecentActivitySection(fields.recent_activity, sectionsContainer);
            }
        }

        // Custom bio
        if (custom_bio) {
            const bioSection = document.getElementById('custom-bio-section');
            const bioContent = document.getElementById('custom-bio-content');
            if (bioSection && bioContent) {
                bioContent.textContent = custom_bio;
                bioSection.style.display = 'block';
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
                energyHTML = `<p><strong>Energy:</strong> ${this.escapeHtml(state.energy.display)}</p>`;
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

    renderRecentActivitySection(activity, container) {
        const section = document.createElement('div');
        section.className = 'profile-section';
        section.innerHTML = `
            <h2>Recent Activity</h2>
            <div class="section-content">
                ${activity.active_projects?.length ? `
                    <ul class="activity-list">
                        ${activity.active_projects.map(project =>
                            `<li>${this.escapeHtml(project)}</li>`
                        ).join('')}
                    </ul>
                ` : '<p>No recent activity</p>'}
            </div>
        `;
        container.appendChild(section);
    }

    renderMetadata(member_since, profile_type) {
        console.log('📊 renderMetadata called with:', { member_since, profile_type });

        const metadataContainer = document.getElementById('profile-metadata');
        const memberSinceEl = document.getElementById('member-since');
        const profileTypeEl = document.getElementById('profile-type');

        if (!metadataContainer) {
            console.warn('❌ metadataContainer not found');
            return;
        }

        let hasMetadata = false;

        // Member since
        if (member_since && memberSinceEl) {
            const date = new Date(member_since);
            const monthYear = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
            memberSinceEl.textContent = `Member since ${monthYear}`;
            document.getElementById('member-since-meta').style.display = 'flex';
            hasMetadata = true;
            console.log('✅ Member since rendered:', monthYear);
        }

        // Profile type
        if (profile_type && profileTypeEl) {
            const typeLabel = profile_type.charAt(0).toUpperCase() + profile_type.slice(1);
            profileTypeEl.textContent = `${typeLabel} Profile`;
            document.getElementById('profile-type-meta').style.display = 'flex';
            hasMetadata = true;
            console.log('✅ Profile type rendered:', typeLabel);
        }

        // Show metadata container if we have any metadata
        if (hasMetadata) {
            metadataContainer.style.display = 'flex';
            console.log('✅ Metadata container displayed');
        } else {
            console.warn('⚠️ No metadata to display');
        }
    }

    updateMetaTags(data) {
        const { username, fields } = data;

        // Update page title
        document.title = `${username || this.username} - [!Protocol_Memory]`;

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

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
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
