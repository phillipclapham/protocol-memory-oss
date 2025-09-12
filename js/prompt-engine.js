// Protocol Memory - Prompt Engine Module

class PromptEngine {
    constructor(data) {
        this.data = data;
        this.conversationMetadata = null;
    }
    
    // Generate initial prompt with full context
    generateInitial() {
        // Update data from forms first
        window.ProtocolMemory.updateFromForms();
        
        const prompt = this.buildFullPrompt();
        
        // Save metadata for continuation
        this.conversationMetadata = {
            timestamp: Date.now(),
            includedSections: Object.keys(this.data.base),
            tokenCount: prompt.length, // Simple estimate for now
            sentState: JSON.parse(JSON.stringify(this.data.base)) // Deep copy
        };
        
        localStorage.setItem('lastPromptMetadata', JSON.stringify(this.conversationMetadata));
        
        // Save data
        window.ProtocolMemory.save();
        
        return prompt;
    }
    
    // Generate continuation prompt with only changes
    generateContinuation() {
        // Load previous metadata if not available
        if (!this.conversationMetadata) {
            const stored = localStorage.getItem('lastPromptMetadata');
            if (stored) {
                this.conversationMetadata = JSON.parse(stored);
            } else {
                throw new Error('No initial prompt found. Generate initial prompt first.');
            }
        }
        
        // Update data from forms first
        window.ProtocolMemory.updateFromForms();
        
        const customInstructions = document.getElementById('custom-instructions')?.value || '';
        
        const prompt = `# Protocol Memory - Continuation

This is ADDITIONAL CONTEXT for our conversation started at ${new Date(this.conversationMetadata.timestamp).toLocaleString()}.

## What Was Already Provided:
- Base context (${this.conversationMetadata.tokenCount} tokens)
- Sections: ${this.conversationMetadata.includedSections.join(', ')}

## New/Updated Context:
${this.getChangedSections()}

## Additional Instructions:
${customInstructions || 'None'}

Please integrate this new context into our ongoing conversation. Update any changed information and continue from where we left off.`;

        // Save data
        window.ProtocolMemory.save();
        
        return prompt;
    }
    
    // Build the complete full prompt
    buildFullPrompt() {
        const data = this.data.base;
        const customInstructions = document.getElementById('custom-instructions')?.value || '';
        
        return `# Protocol Memory Context

## Profile
- **Identity**: ${data.profile.identity || 'Not specified'}
- **Current Role**: ${data.profile.currentRole || 'Not specified'}
- **Philosophy**: ${data.profile.philosophy || 'Not specified'}
- **Communication Preferences**: ${data.profile.communicationPreferences || 'Not specified'}
- **Current Focus**: ${data.profile.currentFocus || 'Not specified'}

## Preferences
- **Analytical Method**: ${data.preferences.analyticalMethod}
- **Voice**: ${data.preferences.voice}
- **Information Density**: ${data.preferences.informationDensity}
- **Use Profanity**: ${data.preferences.useProfanity}
- **Be Critical**: ${data.preferences.beCritical}
- **Challenge Ideas**: ${data.preferences.challengeIdeas}

## Operations
- **Commands**: ${data.operations.commands.join(', ')}
- **Context Window Monitoring**: ${data.operations.contextWindowMonitoring}
- **Meta Communication**: ${data.operations.metaCommunication}

## Active Context
- **Projects**: ${data.active.projects || 'None active'}
- **Recent History**: ${data.active.recentHistory || 'No recent history'}

## Inbox
- **Today**: ${data.inbox.today || 'No tasks'}
- **This Week**: ${data.inbox.thisWeek || 'No tasks'}
- **Backlog**: ${data.inbox.backlog || 'No tasks'}

## Communication Bus
- **Entries**: ${data.communicationBus.entries || 'No notes'}

## Network Status
- **Energy**: ${data.networkStatus.energy}
- **Energy Trend**: ${data.networkStatus.energyTrend}
- **Location**: ${data.networkStatus.location || 'Not specified'}
- **Available**: ${data.networkStatus.available || 'Not specified'}
- **Focus**: ${data.networkStatus.focus || 'Not specified'}

## Metadata
- **Version**: ${this.data.metadata.version}
- **Last Updated**: ${this.data.metadata.lastUpdated || 'Never'}

${customInstructions ? `## Additional Instructions
${customInstructions}

` : ''}---
*Please acknowledge this context and adapt your responses accordingly. If you need to update any of this information based on our conversation, provide the updates in a JSON code block.*`;
    }
    
    // Compare current state to what was sent and return only changes
    getChangedSections() {
        if (!this.conversationMetadata || !this.conversationMetadata.sentState) {
            return 'No previous state to compare against.';
        }
        
        const changes = [];
        const current = this.data.base;
        const sent = this.conversationMetadata.sentState;
        
        // Check each major section for changes
        const sections = ['profile', 'preferences', 'operations', 'active', 'inbox', 'communicationBus', 'networkStatus'];
        
        sections.forEach(sectionName => {
            const currentSection = current[sectionName];
            const sentSection = sent[sectionName];
            
            if (JSON.stringify(currentSection) !== JSON.stringify(sentSection)) {
                changes.push(this.formatSectionChanges(sectionName, currentSection, sentSection));
            }
        });
        
        // Always include bus entries if they exist (they're meant for continuation)
        if (current.communicationBus.entries && current.communicationBus.entries.trim()) {
            // Only add if not already included in changes
            if (!changes.some(change => change.includes('Communication Bus'))) {
                changes.push(this.formatSection('Communication Bus Updates', current.communicationBus.entries));
            }
        }
        
        return changes.length > 0 ? changes.join('\n\n') : 'No significant changes detected.';
    }
    
    // Format a section for output
    formatSection(title, content) {
        if (typeof content === 'object') {
            const items = Object.entries(content)
                .filter(([key, value]) => value)
                .map(([key, value]) => `- **${this.capitalize(key)}**: ${value}`)
                .join('\n');
            return `### ${title}\n${items || '- No content'}`;
        } else {
            return `### ${title}\n${content || '- No content'}`;
        }
    }
    
    // Format changes for a specific section
    formatSectionChanges(sectionName, current, sent) {
        const title = this.capitalize(sectionName) + ' Updates';
        
        if (typeof current === 'object') {
            const changes = [];
            Object.keys(current).forEach(key => {
                if (JSON.stringify(current[key]) !== JSON.stringify(sent[key])) {
                    if (Array.isArray(current[key])) {
                        changes.push(`- **${this.capitalize(key)}**: ${current[key].join(', ')}`);
                    } else {
                        changes.push(`- **${this.capitalize(key)}**: ${current[key] || 'Not specified'}`);
                    }
                }
            });
            return `### ${title}\n${changes.join('\n') || '- No changes'}`;
        } else {
            return this.formatSection(title, current);
        }
    }
    
    // Utility to capitalize first letter
    capitalize(str) {
        return str.replace(/([A-Z])/g, ' $1')
                 .replace(/^./, str => str.toUpperCase())
                 .replace(/([a-z])([A-Z])/g, '$1 $2');
    }
    
    // Copy prompt to clipboard
    async copyToClipboard(promptText) {
        if (!promptText) {
            throw new Error('Nothing to copy');
        }
        
        try {
            await navigator.clipboard.writeText(promptText);
            return 'Copied to clipboard';
        } catch (err) {
            // Fallback for older browsers
            const textarea = document.getElementById('generated-prompt');
            if (textarea) {
                textarea.select();
                document.execCommand('copy');
                return 'Copied to clipboard (fallback)';
            }
            throw new Error('Failed to copy to clipboard');
        }
    }
}

// Make it available globally for now
window.PromptEngine = PromptEngine;