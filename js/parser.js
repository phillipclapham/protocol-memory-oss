// Protocol Memory - Response Parser Module

class ResponseParser {
    constructor() {
        // No initialization needed
    }

    // Parse AI response - now with two-tier system
    parse(response) {
        if (!response || !response.trim()) {
            throw new Error('No response to parse');
        }

        // Tier 1: Check for structured [!wrap] blocks first
        const wrapMatch = response.match(/\[!wrap\]([\s\S]*?)\[\/wrap\]/i);
        if (wrapMatch) {
            console.log('🎯 Found [!wrap] block, parsing structured content');
            return this.parseWrapBlock(wrapMatch[1]);
        }

        // Check for [!observation] blocks
        const obsMatch = response.match(/\[!observation\]([\s\S]*?)\[\/observation\]/i);
        if (obsMatch) {
            console.log('👁️ Found [!observation] block');
            return this.parseObservation(obsMatch[1]);
        }

        // Tier 2: Try fuzzy parsing for any response
        const fuzzyResult = this.parseFuzzy(response);
        if (fuzzyResult && Object.keys(fuzzyResult).length > 0) {
            console.log('🎲 Using fuzzy parser, found some updates');
            return fuzzyResult;
        }

        // Fall back to original JSON parsing
        const jsonMatch = response.match(/```json\s*([\s\S]*?)```/) ||
                          response.match(/```\s*([\s\S]*?)```/) ||
                          response.match(/(\{[\s\S]*\})/);

        if (!jsonMatch) {
            // Even if no JSON, try to extract what we can
            return this.parseFuzzy(response);
        }

        const jsonStr = jsonMatch[1] || jsonMatch[0];

        try {
            const updates = JSON.parse(jsonStr);
            return updates;
        } catch (e) {
            console.error('🤔 AI response speaks in tongues:', e);
            // Try fuzzy parser as last resort
            return this.parseFuzzy(response);
        }
    }

    // Parse structured [!wrap] blocks
    parseWrapBlock(content) {
        const updates = {
            base: {}
        };

        // Parse SESSION_SUMMARY - creates reflection seed
        const summaryMatch = content.match(/SESSION_SUMMARY:\s*(.+?)(?=\n[A-Z_]+:|$)/s);
        if (summaryMatch && summaryMatch[1].trim()) {
            const summaryText = summaryMatch[1].trim();
            // Create reflection seed for summary
            if (!updates.base.workspace) updates.base.workspace = {};
            if (!updates.base.workspace.conversation_seeds) {
                updates.base.workspace.conversation_seeds = this.getExistingSeeds();
            }
            updates.base.workspace.conversation_seeds.push({
                id: `seed_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                text: summaryText,
                type: 'reflection',
                status: 'active',
                priority: 'normal',
                energy: null,
                created_at: new Date().toISOString(),
                completed_at: null,
                tags: ['wrap-summary']
            });
        }

        // Parse DECISIONS - append to workspace.decisions
        const decisionsMatch = content.match(/DECISIONS:\s*(.+?)(?=\n[A-Z_]+:|$)/s);
        if (decisionsMatch && decisionsMatch[1].trim() && decisionsMatch[1].trim().toLowerCase() !== 'none') {
            const decisionsText = decisionsMatch[1].trim();
            if (!updates.base.workspace) updates.base.workspace = {};
            const currentDecisions = window.ProtocolMemoryApp?.storage?.data?.base?.workspace?.decisions || '';
            updates.base.workspace.decisions = currentDecisions ?
                currentDecisions + '\n\n' + new Date().toISOString().split('T')[0] + ':\n' + decisionsText :
                new Date().toISOString().split('T')[0] + ':\n' + decisionsText;
        }

        // Parse ENERGY_STATE - format: p:l↓ m:m→ s:h↑
        const energyMatch = content.match(/ENERGY_STATE:\s*p:([lmh])([\↑→↓⬆⬇➡]?)\s*m:([lmh])([\↑→↓⬆⬇➡]?)\s*s:([lmh])([\↑→↓⬆⬇➡]?)/i);
        if (energyMatch) {
            if (!updates.base.current_state) updates.base.current_state = {};

            // Update energy levels
            updates.base.current_state.physical = energyMatch[1].toLowerCase();
            updates.base.current_state.mental = energyMatch[3].toLowerCase();
            updates.base.current_state.social = energyMatch[5].toLowerCase();

            // Update energy trends
            if (!updates.base.current_state.energy_trends) {
                updates.base.current_state.energy_trends = {};
            }
            updates.base.current_state.energy_trends.physical = this.parseTrendSymbol(energyMatch[2]);
            updates.base.current_state.energy_trends.mental = this.parseTrendSymbol(energyMatch[4]);
            updates.base.current_state.energy_trends.social = this.parseTrendSymbol(energyMatch[6]);

            // Track energy history after parsing
            if (window.ProtocolMemoryApp) {
                window.ProtocolMemoryApp.trackEnergyHistory();
            }
        }

        // Parse COMMANDS_USED - track which thinking mode commands were applied
        const commandsMatch = content.match(/COMMANDS_USED:\s*(.+?)(?=\n[A-Z_]+:|$)/s);
        if (commandsMatch && commandsMatch[1].trim() && commandsMatch[1].trim().toLowerCase() !== 'none') {
            const commandsText = commandsMatch[1].trim();
            if (!updates.base.workspace) updates.base.workspace = {};

            // Store in workspace as last_commands_used for reference
            const timestamp = new Date().toISOString().split('T')[0];
            updates.base.workspace.last_commands_used = timestamp + ': ' + commandsText;

            // Also create a reflection seed to track this in conversation history
            if (!updates.base.workspace.conversation_seeds) {
                updates.base.workspace.conversation_seeds = this.getExistingSeeds();
            }
            updates.base.workspace.conversation_seeds.push({
                id: `seed_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                text: `Commands used: ${commandsText}`,
                type: 'reflection',
                status: 'active',
                priority: 'normal',
                energy: null,
                created_at: new Date().toISOString(),
                completed_at: null,
                tags: ['wrap-commands']
            });
        }

        // Parse NEXT_ACTIONS - creates action seeds
        const nextMatch = content.match(/NEXT_ACTIONS:\s*([\s\S]+?)(?=\n[A-Z_]+:|$)/s);
        if (nextMatch && nextMatch[1].trim() && nextMatch[1].trim().toLowerCase() !== 'none') {
            const actions = nextMatch[1].split('\n')
                .map(line => line.trim())
                .filter(line => line && (line.startsWith('-') || line.startsWith('•') || line.match(/^\d+\./)));

            if (!updates.base.workspace) updates.base.workspace = {};
            if (!updates.base.workspace.conversation_seeds) {
                updates.base.workspace.conversation_seeds = this.getExistingSeeds();
            }

            actions.forEach(action => {
                const cleanAction = action.replace(/^[-•]\s*/, '').replace(/^\d+\.\s*/, '');
                updates.base.workspace.conversation_seeds.push({
                    id: `seed_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                    text: cleanAction,
                    type: 'action',
                    status: 'active',
                    priority: 'high',
                    energy: null,
                    created_at: new Date().toISOString(),
                    completed_at: null,
                    tags: ['wrap-action']
                });
            });
        }

        // Parse BLOCKERS - creates blocked seeds
        const blockersMatch = content.match(/BLOCKERS:\s*(.+?)(?=\n[A-Z_]+:|$)/s);
        if (blockersMatch && blockersMatch[1].trim() && blockersMatch[1].trim().toLowerCase() !== 'none') {
            const blockersText = blockersMatch[1].trim();
            if (!updates.base.workspace) updates.base.workspace = {};
            if (!updates.base.workspace.conversation_seeds) {
                updates.base.workspace.conversation_seeds = this.getExistingSeeds();
            }

            updates.base.workspace.conversation_seeds.push({
                id: `seed_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                text: '[blocked] ' + blockersText,
                type: 'action',
                status: 'active',
                priority: 'blocked',
                energy: null,
                created_at: new Date().toISOString(),
                completed_at: null,
                tags: ['wrap-blocker']
            });
        }

        // Parse OBSERVATIONS - append to AI's Perspective
        const observationsMatch = content.match(/OBSERVATIONS:\s*(.+?)(?=\n[A-Z_]+:|$)/s);
        if (observationsMatch && observationsMatch[1].trim() && observationsMatch[1].trim().toLowerCase() !== 'none') {
            const observationText = observationsMatch[1].trim();
            if (!updates.base.relationship) updates.base.relationship = {};
            const currentPerspective = window.ProtocolMemoryApp?.storage?.data?.base?.relationship?.ai_perspective || '';
            const timestamp = new Date().toISOString().split('T')[0];
            updates.base.relationship.ai_perspective = currentPerspective ?
                currentPerspective + '\n\n' + timestamp + ': ' + observationText :
                timestamp + ': ' + observationText;
        }

        return updates;
    }

    // Parse [!observation] blocks
    parseObservation(content) {
        const updates = {
            base: {
                relationship: {}
            }
        };

        const observationText = content.trim();
        if (observationText) {
            const currentPerspective = window.ProtocolMemoryApp?.storage?.data?.base?.relationship?.ai_perspective || '';
            const timestamp = new Date().toISOString().split('T')[0];
            updates.base.relationship.ai_perspective = currentPerspective ?
                currentPerspective + '\n\n' + timestamp + ': ' + observationText :
                timestamp + ': ' + observationText;
        }

        return updates;
    }

    // Fuzzy parser for unstructured responses
    parseFuzzy(response) {
        const updates = {
            base: {}
        };

        // Energy patterns - super flexible
        // Should catch: "p:l↓", "physical: low falling", "P=L⬇", etc
        const energyPatterns = [
            /p(?:hysical)?[:\s=]+([lmh]|low|medium|high)[\s]*([\↑→↓⬆⬇➡]|rising|falling|stable)?/gi,
            /m(?:ental)?[:\s=]+([lmh]|low|medium|high)[\s]*([\↑→↓⬆⬇➡]|rising|falling|stable)?/gi,
            /s(?:ocial)?[:\s=]+([lmh]|low|medium|high)[\s]*([\↑→↓⬆⬇➡]|rising|falling|stable)?/gi
        ];

        let foundEnergy = false;
        energyPatterns.forEach((pattern, index) => {
            const dimension = ['physical', 'mental', 'social'][index];
            const matches = response.matchAll(pattern);
            for (const match of matches) {
                if (!updates.base.current_state) updates.base.current_state = {};

                // Parse level
                const levelText = match[1].toLowerCase();
                const level = levelText.length === 1 ? levelText : levelText[0];
                updates.base.current_state[dimension] = level;

                // Parse trend if present
                if (match[2]) {
                    if (!updates.base.current_state.energy_trends) {
                        updates.base.current_state.energy_trends = {};
                    }
                    updates.base.current_state.energy_trends[dimension] = this.parseTrendText(match[2]);
                }
                foundEnergy = true;
                break; // Take first match for each dimension
            }
        });

        // Task/action patterns
        const actionPatterns = [
            /(?:next|action|todo|task)s?:?\s*[-•]\s*(.+)/gi,
            /\[ \]\s+(.+)/g,  // Markdown checkboxes
            /^\s*[-•]\s*(.+)/gm  // Bullet points at start of line
        ];

        const foundActions = [];
        actionPatterns.forEach(pattern => {
            const matches = response.matchAll(pattern);
            for (const match of matches) {
                const action = match[1].trim();
                if (action && !foundActions.includes(action)) {
                    foundActions.push(action);
                }
            }
        });

        if (foundActions.length > 0) {
            if (!updates.base.workspace) updates.base.workspace = {};
            if (!updates.base.workspace.conversation_seeds) {
                updates.base.workspace.conversation_seeds = this.getExistingSeeds();
            }

            foundActions.forEach(action => {
                updates.base.workspace.conversation_seeds.push({
                    id: `seed_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                    text: action,
                    type: 'action',
                    status: 'active',
                    priority: 'normal',
                    energy: null,
                    created_at: new Date().toISOString(),
                    completed_at: null,
                    tags: ['fuzzy-parse']
                });
            });
        }

        // Decision patterns
        const decisionPatterns = [
            /(?:decided?|decision)s?:?\s*(.+)/gi,
            /(?:will|going to|should)\s+(.+)/gi
        ];

        const foundDecisions = [];
        decisionPatterns.forEach(pattern => {
            const matches = response.matchAll(pattern);
            for (const match of matches) {
                const decision = match[1].trim();
                if (decision && decision.length > 10 && !foundDecisions.includes(decision)) {
                    foundDecisions.push(decision);
                }
            }
        });

        if (foundDecisions.length > 0) {
            if (!updates.base.workspace) updates.base.workspace = {};
            const currentDecisions = window.ProtocolMemoryApp?.storage?.data?.base?.workspace?.decisions || '';
            const timestamp = new Date().toISOString().split('T')[0];
            const newDecisions = foundDecisions.join('\n- ');
            updates.base.workspace.decisions = currentDecisions ?
                currentDecisions + '\n\n' + timestamp + ' (auto-parsed):\n- ' + newDecisions :
                timestamp + ' (auto-parsed):\n- ' + newDecisions;
        }

        // Only return updates if we found something
        if (foundEnergy || foundActions.length > 0 || foundDecisions.length > 0) {
            console.log('🎲 Fuzzy parser found:', {
                energy: foundEnergy,
                actions: foundActions.length,
                decisions: foundDecisions.length
            });
            return updates;
        }

        return {};
    }

    // Helper: Parse trend symbols to standard format
    parseTrendSymbol(symbol) {
        if (!symbol) return 'stable';

        const upSymbols = ['↑', '⬆', '⬈', '⬊'];
        const downSymbols = ['↓', '⬇', '⬊', '⬋'];
        const stableSymbols = ['→', '➡', '⮕', '▶'];

        if (upSymbols.includes(symbol)) return 'up';
        if (downSymbols.includes(symbol)) return 'down';
        if (stableSymbols.includes(symbol)) return 'stable';

        return 'stable';
    }

    // Helper: Parse trend text to standard format
    parseTrendText(text) {
        if (!text) return 'stable';

        const normalized = text.toLowerCase();
        if (normalized.includes('ris') || normalized.includes('up')) return 'up';
        if (normalized.includes('fall') || normalized.includes('down')) return 'down';
        if (normalized.includes('stable') || normalized.includes('same')) return 'stable';

        return this.parseTrendSymbol(text);
    }

    // Helper: Get existing seeds to append to
    getExistingSeeds() {
        try {
            const currentSeeds = window.ProtocolMemoryApp?.storage?.data?.base?.workspace?.conversation_seeds;
            return Array.isArray(currentSeeds) ? [...currentSeeds] : [];
        } catch (e) {
            return [];
        }
    }
    
    // Apply updates to Protocol Memory data
    applyUpdates(updates, storage) {
        try {
            // Use the storage's deep merge method
            const mergedData = storage.deepMerge(storage.data, updates);
            storage.data = mergedData;
            
            // Update forms with new data
            storage.populateForms();
            
            // Save to localStorage
            storage.save();
            
            return true;
        } catch (e) {
            console.error('🎭 Update spell misfired:', e);
            throw new Error('Failed to apply updates: ' + e.message);
        }
    }
    
    // Parse and apply in one step
    parseAndApply(response, storage) {
        const updates = this.parse(response);
        this.applyUpdates(updates, storage);
        return updates;
    }
    
    // Validate that the parsed JSON has expected structure
    validateUpdates(updates) {
        if (!updates || typeof updates !== 'object') {
            throw new Error('Updates must be a valid object');
        }
        
        // Check if it looks like a Protocol Memory update
        const validTopLevelKeys = ['base', 'metadata'];
        const hasValidKeys = Object.keys(updates).some(key => validTopLevelKeys.includes(key));
        
        if (!hasValidKeys) {
            console.warn('🎭 This doesn\'t look like Protocol Memory format...');
        }
        
        return true;
    }
    
    // Extract specific sections from updates
    extractSection(updates, sectionPath) {
        const parts = sectionPath.split('.');
        let current = updates;
        
        for (const part of parts) {
            if (current && typeof current === 'object' && part in current) {
                current = current[part];
            } else {
                return null;
            }
        }
        
        return current;
    }
    
    // Preview what would change without applying
    previewChanges(response, storage) {
        try {
            const updates = this.parse(response);
            this.validateUpdates(updates);
            
            const preview = [];
            
            if (updates.base) {
                Object.keys(updates.base).forEach(section => {
                    if (storage.data.base[section]) {
                        const changes = this.compareSection(storage.data.base[section], updates.base[section]);
                        if (changes.length > 0) {
                            preview.push({
                                section,
                                changes
                            });
                        }
                    }
                });
            }
            
            if (updates.metadata) {
                const metaChanges = this.compareSection(storage.data.metadata, updates.metadata);
                if (metaChanges.length > 0) {
                    preview.push({
                        section: 'metadata',
                        changes: metaChanges
                    });
                }
            }
            
            return preview;
        } catch (e) {
            throw new Error('Failed to preview changes: ' + e.message);
        }
    }
    
    // Compare two sections and return list of changes
    compareSection(current, updated) {
        const changes = [];
        
        Object.keys(updated).forEach(key => {
            if (JSON.stringify(current[key]) !== JSON.stringify(updated[key])) {
                changes.push({
                    field: key,
                    from: current[key],
                    to: updated[key]
                });
            }
        });
        
        return changes;
    }
}

// Make it available globally for now
window.ResponseParser = ResponseParser;