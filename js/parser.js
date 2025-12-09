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
            console.log('🎯 Parser Tier 1: [!wrap] block detected');
            const result = this.parseWrapBlock(wrapMatch[1]);
            console.log('📊 Extracted:', {
                relationship_fields: Object.keys(result.relationship || {}).length,
                base_fields: Object.keys(result.base || {}).length
            });
            return result;
        }

        // Tier 2: Try fuzzy parsing for any response
        const fuzzyResult = this.parseFuzzy(response);
        if (fuzzyResult && Object.keys(fuzzyResult).length > 0) {
            console.log('🎲 Parser Tier 2: Fuzzy extraction');
            console.log('📊 Extracted:', {
                relationship_fields: Object.keys(fuzzyResult.relationship || {}).length,
                base_fields: Object.keys(fuzzyResult.base || {}).length
            });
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
            base: {},
            relationship: {}
        };

        // Session 26g Phase B: Track stats for accurate toast messages
        const stats = {
            seedsCreated: 0,
            seedsEdited: 0,
            currentStateFields: []
        };

        // Parse ENERGY_STATE - NEW format: ENERGY_STATE: m (single dimension: l/m/h)
        const energyMatch = content.match(/ENERGY_STATE:\s*([lmh])/i);
        if (energyMatch) {
            if (!updates.base.current_state) updates.base.current_state = {};

            // Update energy level (single dimension)
            updates.base.current_state.energy = energyMatch[1].toLowerCase();

            // Set timestamp for energy update
            updates.base.current_state.energy_updated_at = new Date().toISOString();
        }

        // Parse CURRENT_STATE - update location/availability/focus (Session 26g)
        const currentStateMatch = this.extractMultilineField(content, 'CURRENT_STATE');
        if (currentStateMatch && currentStateMatch.trim() && currentStateMatch.trim().toLowerCase() !== 'none') {
            if (!updates.base.current_state) updates.base.current_state = {};

            // Strip leading whitespace from each line (handles indented [!wrap] blocks)
            const normalizedState = this.stripAllLeadingWhitespace(currentStateMatch);
            const stateLines = normalizedState.split('\n');
            stateLines.forEach(line => {
                const locationMatch = line.match(/^Location:\s*(.+)/i);
                if (locationMatch) {
                    updates.base.current_state.location = locationMatch[1].trim();
                    stats.currentStateFields.push('location');
                    console.log(`✅ CURRENT_STATE: Location → "${locationMatch[1].trim()}"`);
                }

                const availMatch = line.match(/^Availability:\s*(.+)/i);
                if (availMatch) {
                    updates.base.current_state.availability = availMatch[1].trim();
                    stats.currentStateFields.push('availability');
                    console.log(`✅ CURRENT_STATE: Availability → "${availMatch[1].trim()}"`);
                }

                const focusMatch = line.match(/^Focus:\s*(.+)/i);
                if (focusMatch) {
                    updates.base.current_state.focus = focusMatch[1].trim();
                    stats.currentStateFields.push('focus');
                    console.log(`✅ CURRENT_STATE: Focus → "${focusMatch[1].trim()}"`);
                }
            });
        }

        // Parse COMMANDS_USED - track which thinking mode commands were applied
        const commandsMatch = content.match(/COMMANDS_USED:\s*(.+?)(?=\n[A-Z_]+:|$)/s);
        if (commandsMatch && commandsMatch[1].trim() && commandsMatch[1].trim().toLowerCase() !== 'none') {
            const commandsText = commandsMatch[1].trim();
            if (!updates.base.workspace) updates.base.workspace = {};

            // Store in workspace as last_commands_used for reference
            const timestamp = new Date().toISOString().split('T')[0];
            updates.base.workspace.last_commands_used = timestamp + ': ' + commandsText;
        }

        // Parse SEEDS_CREATE - creates individual seeds with metadata (Session 22K.2 Phase 4B.3b)
        const seedsMatch = this.extractMultilineField(content, 'SEEDS_CREATE');
        if (seedsMatch && seedsMatch.trim() && seedsMatch.trim().toLowerCase() !== 'none') {
            const rawLines = seedsMatch.split('\n');
            // FIX (Session 22K.2 Phase 4B.3f): Accept ANY non-empty line as a seed
            // Claude often outputs seeds without bullets - be maximally lenient
            // Remove bullet prefixes if present, but don't require them
            const lines = rawLines
                .map(line => line.trim())
                .filter(line => line.length > 0);  // Any non-empty line

            if (lines.length > 0) {
                if (!updates.base.workspace) updates.base.workspace = {};
                if (!updates.base.workspace.conversation_seeds) {
                    updates.base.workspace.conversation_seeds = this.getExistingSeeds();
                }

                // DEDUPLICATION (Session 22K.2 Phase 4B.3f): Check against ACTIVE seeds only
                // Allows users to "revive" completed seeds without deleting old ones
                const activeSeeds = updates.base.workspace.conversation_seeds
                    .filter(s => s.status === 'active' || s.status === 'blocked');
                const existingTexts = new Set(
                    activeSeeds.map(s => s.text.toLowerCase().trim())
                );

                let createdCount = 0;
                let skippedCount = 0;

                lines.forEach(line => {
                    // Remove bullet prefix
                    const cleanLine = line.replace(/^[-•]\s*/, '').replace(/^\d+\.\s*/, '');

                    // Parse text + metadata (handles variations like "task (priority: high, type: action)")
                    const { text, metadata } = this.parseMetadata(cleanLine);

                    // Skip empty seeds
                    if (!text) return;

                    // Skip duplicates (exact match, case-insensitive)
                    const normalizedText = text.toLowerCase().trim();
                    if (existingTexts.has(normalizedText)) {
                        console.log(`⏭️ Skipping duplicate seed: "${text.substring(0, 50)}..."`);
                        skippedCount++;
                        return;
                    }

                    // Add to existing texts set to catch duplicates within same SEEDS_CREATE block
                    existingTexts.add(normalizedText);

                    // Create seed with normalized metadata
                    updates.base.workspace.conversation_seeds.push({
                        id: `seed_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                        text: text,
                        type: metadata.type,
                        status: metadata.status,  // Can be 'active' or 'blocked'
                        priority: metadata.priority,
                        energy: metadata.energy,
                        created_at: new Date().toISOString(),
                        completed_at: null,
                        tags: ['wrap-seeds']
                    });
                    createdCount++;
                });

                console.log(`✅ SEEDS_CREATE: ${createdCount} created, ${skippedCount} duplicates skipped`);
                stats.seedsCreated = createdCount;
            }
        }

        // Parse SEEDS_EDIT - modify existing seeds (Session 26g)
        const seedsEditMatch = this.extractMultilineField(content, 'SEEDS_EDIT');
        if (seedsEditMatch && seedsEditMatch.trim() && seedsEditMatch.trim().toLowerCase() !== 'none') {
            // Strip leading whitespace from each line (handles indented [!wrap] blocks)
            const normalizedEdit = this.stripAllLeadingWhitespace(seedsEditMatch);
            const editLines = normalizedEdit.split('\n')
                .map(line => line.trim())
                .filter(line => line.length > 0);

            if (editLines.length > 0) {
                // Get existing seeds to modify
                if (!updates.base.workspace) updates.base.workspace = {};
                if (!updates.base.workspace.conversation_seeds) {
                    updates.base.workspace.conversation_seeds = this.getExistingSeeds();
                }

                let editedCount = 0;
                let notFoundCount = 0;

                editLines.forEach(line => {
                    // Remove bullet prefix
                    const cleanLine = line.replace(/^[-•]\s*/, '').replace(/^\d+\.\s*/, '');

                    // Parse: "seed text": status_or_metadata
                    const match = cleanLine.match(/^"([^"]+)":\s*(.+)$/);
                    if (!match) {
                        console.warn(`⚠️ SEEDS_EDIT: Invalid format (expected "seed text": changes): ${cleanLine}`);
                        return;
                    }

                    const seedText = match[1];
                    const changesStr = match[2].trim();

                    // Find matching seed
                    const existingSeed = this.findSeedByText(seedText, updates.base.workspace.conversation_seeds);
                    if (!existingSeed) {
                        console.warn(`⚠️ SEEDS_EDIT: No seed found matching: "${seedText}"`);
                        notFoundCount++;
                        return;
                    }

                    // Parse changes - could be bare status or (metadata)
                    if (/^(active|completed|blocked)$/i.test(changesStr)) {
                        // Simple status change
                        existingSeed.status = changesStr.toLowerCase();
                        if (changesStr.toLowerCase() === 'completed' && !existingSeed.completed_at) {
                            existingSeed.completed_at = new Date().toISOString();
                        }
                    } else if (changesStr.startsWith('(')) {
                        // Metadata tuple - reuse parseMetadata
                        const { metadata } = this.parseMetadata('dummy ' + changesStr);
                        if (metadata.status && metadata.status !== 'active') {
                            existingSeed.status = metadata.status;
                        }
                        if (metadata.priority) existingSeed.priority = metadata.priority;
                        if (metadata.energy !== undefined) existingSeed.energy = metadata.energy;
                        if (existingSeed.status === 'completed' && !existingSeed.completed_at) {
                            existingSeed.completed_at = new Date().toISOString();
                        }
                    }

                    console.log(`✅ SEEDS_EDIT: Updated "${seedText.substring(0, 40)}..." → ${changesStr}`);
                    editedCount++;
                });

                console.log(`✅ SEEDS_EDIT: ${editedCount} edited, ${notFoundCount} not found`);
                stats.seedsEdited = editedCount;
            }
        }

        // Parse CONTEXT_CREATE - create context upon explicit user request (Session 26h Phase B.5)
        // Parser extracts data; app.js handles async creation and profile linking
        const contextCreateContent = this.extractMultilineField(content, 'CONTEXT_CREATE');
        if (contextCreateContent && contextCreateContent.trim()) {
            const contextData = this.parseContextCreate(contextCreateContent);
            if (contextData) {
                // Store in updates for app.js to handle (async Supabase call)
                updates.contextToCreate = contextData;
                console.log('📋 CONTEXT_CREATE detected:', contextData.name);
            }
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

        // ============================================================================
        // NEW (Session 22J.1): Parse relationship fields for continuity system
        // ============================================================================

        // Extract recent_work_compressed (REPLACES relationship.recent_work)
        const recentWorkMatch = this.extractMultilineField(content, 'recent_work_compressed');
        if (recentWorkMatch !== null) {  // Check !== null (not truthy) to handle empty strings
            // Aggressive whitespace strip - structure comes from paragraph breaks, not indent
            // (extractMultilineField's .trim() strips first line's indent, breaking Level 1)
            updates.relationship.recent_work = this.stripAllLeadingWhitespace(recentWorkMatch);
        }

        // Extract ai_observations_updated (REPLACES relationship.ai_observations)
        const aiObsMatch = this.extractMultilineField(content, 'ai_observations_updated');
        if (aiObsMatch !== null) {  // Check !== null to handle empty strings
            // Aggressive whitespace strip (prose content, structure from ## headers)
            // Then restore markdown if text-selection copy degraded it
            updates.relationship.ai_observations = this.normalizeObservations(this.stripAllLeadingWhitespace(aiObsMatch));
        }

        // Extract PRINCIPLES (REPLACES relationship.learned_principles)
        // Architecture: REPLACE - AI outputs complete compressed shape
        // - Consistent with ai_observations_updated and recent_work_compressed
        // - AI sees existing principles in context, integrates and compresses
        // - Shape over transcript, compression over accumulation
        // - "The pattern of patterns, not a list of facts"
        const principlesMatch = this.extractField(content, 'PRINCIPLES');
        if (principlesMatch !== null && principlesMatch.trim()) {
            // Level 2 normalization: strip indent + collapse line wraps to single paragraph
            // Preserves paragraph breaks (double newlines) if AI uses them
            updates.relationship.learned_principles = this.normalizePrinciples(principlesMatch);
            console.log('✅ Principles updated (compressed shape)');
        }

        // Extract CONTEXT_STATUS (store as JSON metadata)
        const contextMatch = content.match(/CONTEXT_STATUS:\s*(\d+)%\s*used,\s*~?(\d+)\s*tokens?\s*remaining/i);
        if (contextMatch) {
            updates.relationship.last_context_usage = JSON.stringify({
                percentage: parseInt(contextMatch[1]),
                tokens_remaining: parseInt(contextMatch[2]),
                timestamp: new Date().toISOString()
            });
        }

        // Update last session timestamp (Session 22K.2 Phase 4B.3)
        // Auto-updates on every [!wrap] parse - zero AI cognitive overhead
        // Displayed as: "2 hours ago (Nov 12, 2025 at 3:45 PM)"
        updates.relationship.last_session_timestamp = new Date().toISOString();

        // Session 26g Phase B: Return stats alongside updates for accurate toast messages
        return { ...updates, stats };
    }

    // Normalize ai_observations formatting that may be degraded by copy/paste
    // Restores ## headers and bullet points if stripped during text selection copy
    normalizeObservations(text) {
        if (!text) return text;

        // Restore ## headers (line must be ONLY the header text)
        text = text.replace(/^Understanding\s*$/gm, '## Understanding');
        text = text.replace(/^Recent\s*\(pending integration\)\s*$/gim, '## Recent (pending integration)');

        // Restore bullets on date-stamped lines (Month Day: pattern at line start)
        // Matches lines starting with month abbreviation + day + colon, without existing bullet
        text = text.replace(
            /^(?!-\s*)(\s*)((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}:)/gim,
            '$1- $2'
        );

        return text;
    }

    // ============================================================================
    // Whitespace Normalization (Special Session Part 2 - Dec 2, 2025)
    // Purpose: Strip YAML artifacts while preserving semantic structure
    // ============================================================================

    // Level 1 (Conservative): Strip consistent leading indentation
    // Use for: recent_work_compressed (may have intentional paragraph structure)
    // Finds minimum indent across all non-empty lines, strips that from each line
    stripLeadingIndent(text) {
        if (!text) return text;
        const lines = text.split('\n');
        const nonEmpty = lines.filter(l => l.trim());
        if (nonEmpty.length === 0) return text;

        // Find minimum indentation (spaces only, not tabs)
        const minIndent = Math.min(...nonEmpty.map(l => {
            const match = l.match(/^(\s*)/);
            return match ? match[1].length : 0;
        }));

        if (minIndent > 0) {
            return lines.map(l => l.slice(minIndent)).join('\n').trim();
        }
        return text.trim();
    }

    // Aggressive: Strip ALL leading whitespace from each line
    // Use for: ai_observations_updated (prose content, structure from ## headers not indent)
    // Ensures everything is flush left for clean display
    stripAllLeadingWhitespace(text) {
        if (!text) return text;
        return text.split('\n').map(l => l.trimStart()).join('\n').trim();
    }

    // Level 2: Strip indent + collapse single line breaks
    // Use for: PRINCIPLES/learned_principles (prose that got line-wrapped by AI)
    // Preserves paragraph breaks (double newlines) while removing artificial wrapping
    normalizePrinciples(text) {
        if (!text) return text;

        // First strip consistent leading indent
        text = this.stripLeadingIndent(text);

        // Collapse single newlines to spaces (preserve \n\n paragraph breaks)
        // Regex: match \n that is NOT preceded by \n AND NOT followed by \n
        text = text.replace(/(?<!\n)\n(?!\n)/g, ' ');

        // Collapse multiple spaces to single space
        text = text.replace(/  +/g, ' ');

        return text.trim();
    }

    // Helper: Extract multiline field (for recent_work_compressed, ai_observations_updated)
    extractMultilineField(content, fieldName) {
        // Known field names that should terminate extraction
        const knownFields = [
            'SESSION_SUMMARY', 'ENERGY_STATE', 'COMMANDS_USED', 'OBSERVATIONS',
            'recent_work_compressed', 'ai_observations_updated', 'PRINCIPLES',
            'CONTEXT_STATUS', 'SEEDS_CREATE', 'SEEDS_EDIT', 'CURRENT_STATE',
            'CONTEXT_CREATE'
        ].join('|');

        // Allow whitespace after newline (handles indented field names)
        // Stop at known field names or [/wrap] or end of string
        const regex = new RegExp(
            `${fieldName}:\\s*\\|?[ \\t]*([\\s\\S]*?)(?=\\n[ \\t]*(?:${knownFields}):|\\[/wrap\\]|$)`,
            'i'
        );
        const match = content.match(regex);

        if (!match) return null;

        let extracted = match[1].trim();

        // Safety net: Check if extracted content contains other field names
        const fieldNamePattern = new RegExp(`\\b(?:${knownFields}):\\s*`, 'i');
        if (fieldNamePattern.test(extracted)) {
            console.warn(`⚠️ Field "${fieldName}" contains nested field names - auto-truncating`);
            // Truncate at first nested field
            const truncateMatch = extracted.match(new RegExp(`([\\s\\S]*?)\\n[ \\t]*(?:${knownFields}):`, 'i'));
            if (truncateMatch) {
                extracted = truncateMatch[1].trim();
                console.log(`🔧 Truncated "${fieldName}" at nested field, kept ${extracted.length} chars`);
            }
        }

        return extracted;
    }

    // Helper: Extract single-line field (for PRINCIPLES, etc.)
    // Architecture: Uses same robust extraction as multiline fields
    // The only difference is YAML pipe syntax, which extractMultilineField handles via optional \\|?
    extractField(content, fieldName) {
        // Single-line and multiline extraction have identical requirements:
        // - Handle indented field names
        // - Stop at known field boundaries
        // - Validate no nesting
        // - Truncate if needed
        // Therefore: one method, not two
        return this.extractMultilineField(content, fieldName);
    }

    // ============================================================================
    // Metadata Normalization Helpers (Session 22K.2 Phase 4B.3b)
    // Purpose: Handle messy AI outputs with maximum leniency
    // ============================================================================

    // Normalize priority value to standard low/medium/high
    normalizePriority(value) {
        if (!value) return 'medium';  // Default

        const normalized = value.toString().toLowerCase().trim();

        // Direct matches
        if (['low', 'medium', 'high'].includes(normalized)) {
            return normalized;
        }

        // Legacy mappings
        if (normalized === 'urgent') return 'high';
        if (normalized === 'normal') return 'medium';

        // Fuzzy matches (first letter)
        if (/^l/i.test(normalized)) return 'low';      // "low", "l", "L"
        if (/^m/i.test(normalized)) return 'medium';   // "medium", "med", "m"
        if (/^h/i.test(normalized)) return 'high';     // "high", "hi", "h"

        // Default fallback with warning
        console.warn(`⚠️ Unknown priority "${value}", defaulting to medium`);
        return 'medium';
    }

    // Normalize type value to standard action/question/thought
    normalizeType(value) {
        if (!value) return 'action';  // Default

        const normalized = value.toString().toLowerCase().trim();

        // Direct matches
        if (['action', 'question', 'thought'].includes(normalized)) {
            return normalized;
        }

        // Intelligent mapping - action synonyms
        if (/^(task|todo|action|fix|bug|improve|implement|build|create|update|validate|test|verify|check)/.test(normalized)) {
            return 'action';
        }

        // Intelligent mapping - question synonyms
        if (/^(question|research|investigate|explore|learn|study|understand|analyze)/.test(normalized)) {
            return 'question';
        }

        // Intelligent mapping - thought synonyms
        if (/^(thought|reflection|note|observation|consider|idea|insight)/.test(normalized)) {
            return 'thought';
        }

        // Legacy mapping
        if (normalized === 'reflection') return 'thought';

        // Default fallback with warning
        console.warn(`⚠️ Unknown type "${value}", defaulting to action`);
        return 'action';
    }

    // Normalize energy value to standard l/m/h
    normalizeEnergy(value) {
        if (!value) return null;  // Optional field

        const normalized = value.toString().toLowerCase().trim();

        // Direct matches
        if (['l', 'm', 'h'].includes(normalized)) {
            return normalized;
        }

        // Long form mappings
        if (/^l|low/.test(normalized)) return 'l';
        if (/^m|med/.test(normalized)) return 'm';
        if (/^h|high/.test(normalized)) return 'h';

        // Invalid value
        console.warn(`⚠️ Unknown energy "${value}", setting to null`);
        return null;
    }

    // Parse metadata from parentheses: (status: blocked, priority: high, type: action, energy: m)
    // Handles maximum format variations for AI output leniency
    parseMetadata(text) {
        const metadata = {
            status: 'active',    // Defaults
            priority: 'medium',
            type: 'action',
            energy: null
        };

        // Extract content from parentheses at end of line
        const parenMatch = text.match(/\(([^)]+)\)$/);
        if (!parenMatch) return { text: text.trim(), metadata };

        // Remove parentheses from text
        const cleanText = text.replace(/\s*\([^)]+\)$/, '').trim();
        const metaString = parenMatch[1];

        // Parse key:value pairs - ROBUST regex handles spacing variations
        // Matches: "priority: high", "priority:high", "priority :high", "priority : high"
        const kvRegex = /(\w+)\s*:\s*([^,]+)/g;
        let match;
        const parsed = {};

        while ((match = kvRegex.exec(metaString)) !== null) {
            const key = match[1].toLowerCase().trim();
            const value = match[2].trim();
            parsed[key] = value;
        }

        // If no key:value pairs found, try to infer from bare values
        // Example: "(blocked, high, action, m)" → infer status=blocked, priority=high, type=action, energy=m
        if (Object.keys(parsed).length === 0) {
            const values = metaString.split(',').map(v => v.trim());

            values.forEach(value => {
                // Try to infer what this value represents
                if (/^(active|blocked|waiting|pending|stuck|paused)$/i.test(value)) {
                    parsed.status = value;
                } else if (/^(low|medium|high|urgent|normal)$/i.test(value)) {
                    parsed.priority = value;
                } else if (/^(action|question|thought|task|research|reflection)$/i.test(value)) {
                    parsed.type = value;
                } else if (/^(l|m|h)$/i.test(value)) {
                    // Single letter could be energy
                    if (!parsed.energy) {
                        parsed.energy = value;
                    }
                }
            });
        }

        // Apply normalizations
        if (parsed.status) metadata.status = this.normalizeStatus(parsed.status);
        if (parsed.priority) metadata.priority = this.normalizePriority(parsed.priority);
        if (parsed.type) metadata.type = this.normalizeType(parsed.type);
        if (parsed.energy) metadata.energy = this.normalizeEnergy(parsed.energy);

        return { text: cleanText, metadata };
    }

    // Normalize status value to standard active/blocked
    normalizeStatus(value) {
        if (!value) return 'active';  // Default

        const normalized = value.toString().toLowerCase().trim();

        // Direct matches
        if (['active', 'blocked'].includes(normalized)) {
            return normalized;
        }

        // Synonyms for blocked
        if (/^(blocked|waiting|pending|stuck|paused)/.test(normalized)) {
            return 'blocked';
        }

        // Default to active
        return 'active';
    }

    // Find seed by exact or fuzzy text match (Session 26g)
    // Used by SEEDS_EDIT to locate seeds to modify
    findSeedByText(searchText, seeds) {
        if (!searchText || !seeds || seeds.length === 0) return null;

        const normalizedSearch = searchText.toLowerCase().trim();

        // 1. Try exact match first (case-insensitive)
        const exactMatch = seeds.find(s =>
            s.text && s.text.toLowerCase().trim() === normalizedSearch
        );
        if (exactMatch) return exactMatch;

        // 2. Try fuzzy match (contains or 90%+ word overlap)
        const fuzzyMatch = seeds.find(s => {
            if (!s.text) return false;
            const seedText = s.text.toLowerCase().trim();

            // Contains check (bidirectional) - handles partial matches
            if (seedText.includes(normalizedSearch) || normalizedSearch.includes(seedText)) {
                return true;
            }

            // Word overlap check (90%+ words match)
            const searchWords = new Set(normalizedSearch.split(/\s+/).filter(w => w.length > 2));
            const seedWords = new Set(seedText.split(/\s+/).filter(w => w.length > 2));

            if (searchWords.size === 0 || seedWords.size === 0) return false;

            const overlap = [...searchWords].filter(w => seedWords.has(w)).length;
            const maxSize = Math.max(searchWords.size, seedWords.size);
            return overlap / maxSize >= 0.9;
        });

        return fuzzyMatch || null;
    }

    // Parse CONTEXT_CREATE YAML-like format (Session 26h Phase B.5)
    // Format:
    //   name: Context Name
    //   command: command-syntax (optional)
    //   content: |
    //     Multi-line content...
    parseContextCreate(rawContent) {
        if (!rawContent || !rawContent.trim()) return null;

        const lines = rawContent.split('\n');

        let name = null;
        let command = null;
        let content = null;
        let contentStartIndex = -1;

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();

            if (line.toLowerCase().startsWith('name:')) {
                name = line.substring(5).trim();
            } else if (line.toLowerCase().startsWith('command:')) {
                command = line.substring(8).trim();
            } else if (line.toLowerCase().startsWith('content:')) {
                // Content might be inline or multiline with |
                const inlineContent = line.substring(8).trim();
                if (inlineContent && inlineContent !== '|') {
                    // Single-line inline content
                    content = inlineContent;
                } else {
                    // Multiline content starts on next line
                    contentStartIndex = i + 1;
                }
            }
        }

        // If multiline content, collect remaining lines
        if (contentStartIndex > 0 && contentStartIndex < lines.length) {
            const contentLines = lines.slice(contentStartIndex);
            content = this.stripAllLeadingWhitespace(contentLines.join('\n'));
        }

        // Validation
        if (!name) {
            console.warn('⚠️ CONTEXT_CREATE missing required name field');
            return null;
        }

        if (!content) {
            console.warn('⚠️ CONTEXT_CREATE missing required content field');
            return null;
        }

        return { name, command, content };
    }

    // Fuzzy parser for unstructured responses
    parseFuzzy(response) {
        const updates = {
            base: {}
        };

        // Energy patterns - super flexible
        // Should catch: "p:l↓", "physical: low falling", "P=L⬇", etc
        // NEW: Single-dimension energy format (l/m/h)
        const energyPattern = /energy[:\s=]+([lmh]|low|medium|high)/i;
        const energyMatch = response.match(energyPattern);
        let foundEnergy = false;

        if (energyMatch) {
            if (!updates.base.current_state) updates.base.current_state = {};

            // Parse level (handle both single letter and full word)
            const levelText = energyMatch[1].toLowerCase();
            const level = levelText.length === 1 ? levelText : levelText[0];
            updates.base.current_state.energy = level;

            // Set timestamp for energy update
            updates.base.current_state.energy_updated_at = new Date().toISOString();
            foundEnergy = true;
        }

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
                    priority: 'medium',
                    energy: null,
                    created_at: new Date().toISOString(),
                    completed_at: null,
                    tags: ['fuzzy-parse']
                });
            });
        }

        // Fuzzy relationship field extraction (for when [!wrap] not used)

        // Pattern 1: AI Observations (informal)
        const obsPatterns = [
            /I (?:noticed|observed|see|note) (?:that )?you\s+(.{20,200})/gi,
            /(?:observation|pattern|tendency):\s*(.{20,200})/gi,
            /you (?:prefer|tend to|typically|usually|seem to|appear to)\s+(.{20,200})/gi,
        ];

        const observations = [];
        for (const pattern of obsPatterns) {
            const matches = [...response.matchAll(pattern)];
            for (const match of matches) {
                const obs = match[1].trim();
                // Clean up: stop at sentence boundaries, filter noise
                const cleanObs = obs.split(/[.!?]\s/)[0];
                if (cleanObs.length > 20 && !observations.includes(cleanObs)) {
                    observations.push(cleanObs);
                }
            }
        }

        if (observations.length > 0) {
            const timestamp = new Date().toISOString().split('T')[0];
            const existing = window.ProtocolMemoryApp?.storage?.data?.relationship?.ai_observations || '';
            if (!updates.relationship) updates.relationship = {};
            updates.relationship.ai_observations = existing
                ? existing + '\n\n' + timestamp + ' (fuzzy):\n' + observations.join('\n')
                : timestamp + ' (fuzzy):\n' + observations.join('\n');
        }

        // Pattern 2: Recent Work (session summaries)
        const workPatterns = [
            /(?:session|today|this conversation|we worked on)\s+(.{30,300})/gi,
            /(?:recent work|what we did):\s*(.{30,300})/gi,
            /(?:completed|finished|worked on|built|fixed|implemented)\s+(.{30,300})/gi,
        ];

        const workItems = [];
        for (const pattern of workPatterns) {
            const matches = [...response.matchAll(pattern)];
            for (const match of matches) {
                const work = match[1].trim();
                const cleanWork = work.split(/[.!?]\s/)[0];
                if (cleanWork.length > 30 && !workItems.includes(cleanWork)) {
                    workItems.push(cleanWork);
                }
            }
        }

        if (workItems.length > 0) {
            const timestamp = new Date().toISOString().split('T')[0];
            if (!updates.relationship) updates.relationship = {};
            updates.relationship.recent_work = timestamp + ' (fuzzy):\n' + workItems.join('\n');
        }

        // Pattern 3: Learned Principles (insights)
        const principlePatterns = [
            /(?:learned|key insight|takeaway|principle):\s*(.{20,200})/gi,
            /(?:important|critical|worth noting|remember):\s*(.{20,200})/gi,
        ];

        const principles = [];
        for (const pattern of principlePatterns) {
            const matches = [...response.matchAll(pattern)];
            for (const match of matches) {
                const principle = match[1].trim();
                const cleanPrinciple = principle.split(/[.!?]\s/)[0];
                if (cleanPrinciple.length > 20 && !principles.includes(cleanPrinciple)) {
                    principles.push(cleanPrinciple);
                }
            }
        }

        if (principles.length > 0) {
            const timestamp = new Date().toISOString().split('T')[0];
            const existing = window.ProtocolMemoryApp?.storage?.data?.relationship?.learned_principles || '';
            if (!updates.relationship) updates.relationship = {};
            updates.relationship.learned_principles = existing
                ? existing + '\n\n' + timestamp + ' (fuzzy):\n' + principles.join('\n')
                : timestamp + ' (fuzzy):\n' + principles.join('\n');
        }

        // Only return updates if we found something
        const hasRelationship = observations.length > 0 || workItems.length > 0 || principles.length > 0;
        if (foundEnergy || foundActions.length > 0 || hasRelationship) {
            console.log('🎲 Fuzzy parser found:', {
                energy: foundEnergy,
                actions: foundActions.length,
                observations: observations.length,
                work: workItems.length,
                principles: principles.length
            });
            return updates;
        }

        return {};
    }

    // NOTE: parseTrendSymbol() and parseTrendText() removed
    // Energy trends removed in Session 22D.10 - replaced with timestamp tracking
    // Parser now uses single-dimension energy (L/M/H) with energy_updated_at timestamp

    // Helper: Get existing seeds to append to
    getExistingSeeds() {
        try {
            const currentSeeds = window.ProtocolMemoryApp?.storage?.data?.base?.workspace?.conversation_seeds;
            return Array.isArray(currentSeeds) ? [...currentSeeds] : [];
        } catch (e) {
            return [];
        }
    }
    
    // Apply updates to Protocol Memory data (Session 26g: Now async with conflict handling)
    async applyUpdates(updates, storage) {
        try {
            // Use the storage's deep merge method
            const mergedData = storage.deepMerge(storage.data, updates);
            storage.data = mergedData;

            // CRITICAL: Keep legacyStorage.data in sync (Bug #3 fix - Nov 7, 2025)
            // Parser creates new object via deepMerge. If we don't update legacyStorage.data,
            // then save() will overwrite this.data with stale legacyStorage.data and lose all updates!
            storage.legacyStorage.data = mergedData;

            // Update forms with new data
            storage.populateForms();

            // Save to cloud/localStorage and AWAIT the result (Session 26g fix)
            const saveResult = await storage.save();

            if (!saveResult) {
                // Conflict detected - save() already reloaded cloud data into storage.data
                // We need to refresh the UI to show the actual (cloud) state
                console.warn('⚠️ Parser: Sync conflict detected, refreshing UI with cloud data');
                storage.populateForms();
                return { success: false, conflict: true };
            }

            return { success: true, conflict: false };
        } catch (e) {
            console.error('🎭 Update spell misfired:', e);
            throw new Error('Failed to apply updates: ' + e.message);
        }
    }
    
    // Parse and apply in one step (Session 26g: Now async with conflict handling)
    async parseAndApply(response, storage) {
        const updates = this.parse(response);
        const result = await this.applyUpdates(updates, storage);
        return { updates, ...result };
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