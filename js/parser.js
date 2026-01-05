// Protocol Memory - Response Parser Module

class ResponseParser {
    constructor() {
        // No initialization needed
    }

    // Parse AI response - structured [!wrap] blocks only
    // Session 26h Phase B.6: Removed fuzzy parser and JSON fallback
    // [!wrap] is the explicit contract for continuity updates
    // Parser Hardening (Dec 15, 2025): Accept currentData for regression detection
    parse(response, currentData = null) {
        if (!response || !response.trim()) {
            throw new Error('No response to parse');
        }

        // Check for structured [!wrap] block
        const wrapMatch = response.match(/\[!wrap\]([\s\S]*?)\[\/wrap\]/i);
        if (wrapMatch) {
            console.log('🎯 Parser: [!wrap] block detected');
            return this.parseWrapBlock(wrapMatch[1], currentData);
        }

        // No [!wrap] block found - return explicit empty result
        // Caller (app.js parseResponse) handles this with informative toast
        return {
            empty: true,
            reason: 'no_wrap_block'
        };
    }

    // Parse structured [!wrap] blocks
    // Parser Hardening (Dec 15, 2025): Accept currentData for regression detection
    parseWrapBlock(content, currentData = null) {
        // Parser Hardening (Dec 15, 2025): Normalize before extraction
        // Step 0: Convert tabs to spaces (YAML footgun prevention)
        // Step 1: Canonicalize field names (SESSION SUMMARY → SESSION_SUMMARY)
        // Step 2: Re-root indented fields (  PRINCIPLES: → PRINCIPLES:)
        content = content.replace(/\t/g, '  ');
        content = this.normalizeFieldHeaders(content);
        content = this.rerootIndentedFields(content);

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

        // Parse ENERGY_STATE - accepts both single letter (l/m/h) and full words (low/medium/high)
        // Session 26h Phase B.6: Hardened to accept AI variations
        const energyMatch = content.match(/ENERGY_STATE:\s*([lmh]|low|med(?:ium)?|high)/i);
        if (energyMatch) {
            if (!updates.base.current_state) updates.base.current_state = {};

            // Normalize to single letter (l/m/h)
            const rawEnergy = energyMatch[1].toLowerCase();
            let normalizedEnergy;
            if (rawEnergy === 'l' || rawEnergy === 'low') {
                normalizedEnergy = 'l';
            } else if (rawEnergy === 'm' || rawEnergy === 'med' || rawEnergy === 'medium') {
                normalizedEnergy = 'm';
            } else if (rawEnergy === 'h' || rawEnergy === 'high') {
                normalizedEnergy = 'h';
            } else {
                normalizedEnergy = rawEnergy; // Fallback (shouldn't happen given regex)
            }
            updates.base.current_state.energy = normalizedEnergy;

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
        // Emergency Fix (Dec 10, 2025): Use bullet-aware line joining to handle terminal-wrapped text
        const seedsMatch = this.extractMultilineField(content, 'SEEDS_CREATE');
        if (seedsMatch && seedsMatch.trim() && seedsMatch.trim().toLowerCase() !== 'none') {
            // NEW: Use bullet-aware joining to handle terminal line wrapping
            // - Lines starting with bullet (- • 1.) are new seeds
            // - Lines without bullet are continuations of previous seed
            // - If no bullets at all, fall back to line-per-seed (backwards compatible)
            const lines = this.joinBulletedLines(seedsMatch);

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
                    // Remove bullet prefix (supports -, •, and * bullets)
                    const cleanLine = line.replace(/^[-•*]\s*/, '').replace(/^\d+\.\s*/, '');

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

                    // Create seed with normalized metadata (Phase 6B D-Wrap-2: Added notes)
                    // D-Wrap-2 Fix: Mark as new for preview delta display
                    updates.base.workspace.conversation_seeds.push({
                        id: `seed_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                        text: text,
                        type: metadata.type,
                        status: metadata.status,  // Can be 'active' or 'blocked'
                        priority: metadata.priority,
                        energy: metadata.energy,
                        notes: metadata.notes || null,  // Phase 6B D-Wrap-2
                        created_at: new Date().toISOString(),
                        completed_at: null,
                        tags: ['wrap-seeds'],
                        _isNew: true  // D-Wrap-2: Flag for preview delta display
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
                    // Remove bullet prefix (supports -, •, and * bullets)
                    const cleanLine = line.replace(/^[-•*]\s*/, '').replace(/^\d+\.\s*/, '');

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
                        // Metadata tuple - reuse parseMetadata (Phase 6B D-Wrap-2: Added notes support)
                        const { metadata } = this.parseMetadata('dummy ' + changesStr);
                        if (metadata.status && metadata.status !== 'active') {
                            existingSeed.status = metadata.status;
                        }
                        if (metadata.priority) existingSeed.priority = metadata.priority;
                        if (metadata.energy !== undefined) existingSeed.energy = metadata.energy;
                        if (metadata.notes !== null) existingSeed.notes = metadata.notes;  // Phase 6B D-Wrap-2
                        if (existingSeed.status === 'completed' && !existingSeed.completed_at) {
                            existingSeed.completed_at = new Date().toISOString();
                        }
                    }

                    // D-Wrap-2 Fix: Mark as edited for preview delta display
                    existingSeed._isEdited = true;

                    console.log(`✅ SEEDS_EDIT: Updated "${seedText.substring(0, 40)}..." → ${changesStr}`);
                    editedCount++;
                });

                console.log(`✅ SEEDS_EDIT: ${editedCount} edited, ${notFoundCount} not found`);
                stats.seedsEdited = editedCount;
            }
        }

        // Parse CONTEXT_CREATE - create contexts upon explicit user request (Session 26h Phase B.5)
        // Emergency Fix (Dec 10, 2025): Support MULTIPLE CONTEXT_CREATE blocks in one [!wrap]
        // Parser extracts data; app.js handles async creation and profile linking
        const contextCreateContents = this.extractAllContextCreates(content);
        if (contextCreateContents.length > 0) {
            updates.contextsToCreate = [];
            for (const contextContent of contextCreateContents) {
                const contextData = this.parseContextCreate(contextContent);
                if (contextData) {
                    updates.contextsToCreate.push(contextData);
                    console.log('📋 CONTEXT_CREATE detected:', contextData.name);
                }
            }
            console.log(`📋 Total CONTEXT_CREATE blocks found: ${updates.contextsToCreate.length}`);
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
        // Parser Hardening (Dec 15, 2025): Add semantic linting with regression detection
        // BUG FIX (Dec 25, 2025): Pass raw content to distinguish omitted vs empty fields
        const { issues, warnings } = this.lintWrapBlock(updates, currentData, content);
        const lint = {
            valid: issues.length === 0,
            issues,
            warnings
        };

        return { ...updates, stats, lint };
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
    // Field Header Normalization (Parser Hardening - Dec 15, 2025)
    // Purpose: Canonicalize field names that LLMs output with variations
    // ChatGPT insight: "You cannot rely on the AI to 'intuit' correct behavior"
    // ============================================================================

    // Normalize field header variations to canonical forms
    // Handles: SESSION SUMMARY → SESSION_SUMMARY, session-summary → SESSION_SUMMARY, etc.
    // Preserves leading whitespace (re-rooting handles that separately)
    normalizeFieldHeaders(content) {
        // Map of patterns → canonical field names
        // Each pattern handles: spaces, hyphens, underscores, case variations
        const normalizations = [
            // Uppercase canonical forms
            [/^(\s*)session[_\s-]?summary\s*:/gim, '$1SESSION_SUMMARY:'],
            [/^(\s*)energy[_\s-]?state\s*:/gim, '$1ENERGY_STATE:'],
            [/^(\s*)seeds[_\s-]?create\s*:/gim, '$1SEEDS_CREATE:'],
            [/^(\s*)seeds[_\s-]?edit\s*:/gim, '$1SEEDS_EDIT:'],
            [/^(\s*)current[_\s-]?state\s*:/gim, '$1CURRENT_STATE:'],
            [/^(\s*)context[_\s-]?create\s*:/gim, '$1CONTEXT_CREATE:'],
            [/^(\s*)context[_\s-]?status\s*:/gim, '$1CONTEXT_STATUS:'],
            [/^(\s*)commands[_\s-]?used\s*:/gim, '$1COMMANDS_USED:'],
            [/^(\s*)observations\s*:/gim, '$1OBSERVATIONS:'],
            [/^(\s*)principles\s*:/gim, '$1PRINCIPLES:'],
            // Lowercase canonical forms (these specific fields use lowercase)
            [/^(\s*)recent[_\s-]?work[_\s-]?compressed\s*:/gim, '$1recent_work_compressed:'],
            [/^(\s*)ai[_\s-]?observations[_\s-]?updated\s*:/gim, '$1ai_observations_updated:'],
        ];

        let normalized = content;
        for (const [pattern, replacement] of normalizations) {
            normalized = normalized.replace(pattern, replacement);
        }
        return normalized;
    }

    // Re-root indented field headers to top level (column 0)
    // Handles: "  PRINCIPLES:" → "PRINCIPLES:" (strips leading whitespace)
    // Use case: LLM accidentally indents a field inside a | block
    rerootIndentedFields(content) {
        const knownFields = [
            'SESSION_SUMMARY', 'ENERGY_STATE', 'SEEDS_CREATE', 'SEEDS_EDIT',
            'CURRENT_STATE', 'CONTEXT_CREATE', 'CONTEXT_STATUS', 'COMMANDS_USED',
            'OBSERVATIONS', 'PRINCIPLES', 'recent_work_compressed', 'ai_observations_updated'
        ];

        const fieldPattern = knownFields.join('|');
        // Strip leading whitespace from recognized field headers
        return content.replace(
            new RegExp(`^[ \\t]+(${fieldPattern}):`, 'gim'),
            '$1:'
        );
    }

    // ============================================================================
    // Semantic Linting (Parser Hardening - Dec 15, 2025)
    // Purpose: Validate parsed output and provide actionable feedback
    // Philosophy: "Graceful tolerance, not stricter rejection" (ChatGPT)
    // ============================================================================

    // Lint the parsed updates object for semantic completeness
    // Returns { issues: [], warnings: [] }
    // - issues: blocking problems (user should fix before continuing)
    // - warnings: non-blocking suggestions (shown in toast)
    // Parser Hardening (Dec 15, 2025): Accept currentData for regression detection
    // BUG FIX (Dec 25, 2025): Accept rawContent to distinguish omitted vs empty fields
    // - Omitted fields (not in wrap) = intentional preservation, no warning
    // - Empty fields (in wrap but no content) = potential data loss, should warn
    lintWrapBlock(updates, currentData = null, rawContent = '') {
        const issues = [];
        const warnings = [];

        // === STRUCTURAL CHECKS (always apply) ===

        // Check ai_observations_updated structure (two-section format)
        const obs = updates.relationship?.ai_observations;
        if (obs) {
            // Check for ## Understanding section (handles both "## Understanding" and "Understanding")
            if (!/(?:##\s*)?Understanding/i.test(obs)) {
                issues.push('Missing "## Understanding" section in ai_observations_updated — AI needs integrated narrative of who you are');
            }
            // Check for ## Recent section
            if (!/(?:##\s*)?Recent/i.test(obs)) {
                issues.push('Missing "## Recent" section in ai_observations_updated — AI should track pending observations with dates');
            }
        }

        // Check recent_work_compressed structure
        const recentWork = updates.relationship?.recent_work;
        if (recentWork && !/This Session:/i.test(recentWork)) {
            warnings.push('recent_work_compressed should contain "This Session:" section');
        }

        // Check PRINCIPLES - only issue if field was PRESENT in wrap but empty
        // BUG FIX (Dec 25, 2025): Distinguish omitted (intentional) vs empty (destructive)
        // Omitted fields preserve existing data - that's the safe/intended behavior for minimal wraps
        const principles = updates.relationship?.learned_principles;
        const principlesWasInWrap = /PRINCIPLES:/i.test(rawContent);
        if (principlesWasInWrap && (!principles || principles.trim().length === 0)) {
            issues.push('PRINCIPLES is empty — should contain earned wisdom from past sessions');
        }

        // Check ENERGY_STATE - informational only (delta wraps may intentionally omit)
        if (!updates.base?.current_state?.energy) {
            console.log('ℹ️ ENERGY_STATE not in wrap — existing energy level preserved');
        }

        // === REGRESSION DETECTION (only if we have current data to compare) ===
        // Protects established users from AI truncating their accumulated content
        // New users (no existing data) won't see these warnings - their profiles are growing

        if (currentData) {
            const currentRel = currentData.relationship || {};
            const SHRINK_THRESHOLD = 0.5;  // Warn if new content is <50% of existing

            // PRINCIPLES regression check
            const existingPrinciples = currentRel.learned_principles;
            if (existingPrinciples && principles) {
                const existingLen = existingPrinciples.trim().length;
                const incomingLen = principles.trim().length;
                // Only warn if existing is substantial (>50 chars) and incoming is <50%
                if (existingLen > 50 && incomingLen < existingLen * SHRINK_THRESHOLD) {
                    warnings.push(`PRINCIPLES shrank significantly (${existingLen} → ${incomingLen} chars) — possible data loss`);
                }
            }

            // ai_observations regression check
            const existingObs = currentRel.ai_observations;
            if (existingObs && obs) {
                const existingLen = existingObs.trim().length;
                const incomingLen = obs.trim().length;
                // Only warn if existing is substantial (>100 chars) and incoming is <50%
                if (existingLen > 100 && incomingLen < existingLen * SHRINK_THRESHOLD) {
                    warnings.push(`Observations shrank significantly (${existingLen} → ${incomingLen} chars) — possible data loss`);
                }
            }

            // recent_work regression check
            const existingWork = currentRel.recent_work;
            if (existingWork && recentWork) {
                const existingLen = existingWork.trim().length;
                const incomingLen = recentWork.trim().length;
                // Only warn if existing is substantial (>100 chars) and incoming is <50%
                if (existingLen > 100 && incomingLen < existingLen * SHRINK_THRESHOLD) {
                    warnings.push(`Recent work shrank significantly (${existingLen} → ${incomingLen} chars) — possible data loss`);
                }
            }
        }

        return { issues, warnings };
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

    // Level 2: Strip ALL leading whitespace + collapse single line breaks
    // Use for: PRINCIPLES/learned_principles (prose that got line-wrapped by AI)
    // Preserves paragraph breaks (double newlines) while removing artificial wrapping
    // Emergency Bugfix (Dec 11, 2025): Changed from stripLeadingIndent to stripAllLeadingWhitespace
    // Root cause: extractMultilineField().trim() removes first line's leading space, but paragraphs
    // after \n\n keep their YAML indent. stripLeadingIndent calculates minIndent=0 (from trimmed
    // first line), so nothing gets stripped. Result: second+ paragraphs have leading space.
    // Fix: Strip ALL leading whitespace from EACH line, then collapse single newlines.
    normalizePrinciples(text) {
        if (!text) return text;

        // Strip leading whitespace from EACH line (not just consistent indent)
        // This handles the case where first line was trimmed but subsequent paragraphs weren't
        text = this.stripAllLeadingWhitespace(text);

        // Collapse single newlines to spaces (preserve \n\n paragraph breaks)
        // Regex: match \n that is NOT preceded by \n AND NOT followed by \n
        text = text.replace(/(?<!\n)\n(?!\n)/g, ' ');

        // Collapse multiple spaces to single space
        text = text.replace(/  +/g, ' ');

        return text.trim();
    }

    // ============================================================================
    // Bullet-Aware Line Joining (Emergency Bug Fix - Dec 10, 2025)
    // Purpose: Handle terminal-wrapped lines that break mid-sentence
    // ============================================================================

    // Join lines that appear to be continuations of bulleted items
    // - Lines starting with bullet (- or • or 1.) start new items
    // - Lines without bullet are continuations of previous item
    // - If no bullets at all, fall back to line-per-item (backwards compatible)
    joinBulletedLines(text) {
        if (!text) return [];

        const rawLines = text.split('\n');
        const lines = rawLines.map(line => line.trim()).filter(line => line.length > 0);

        if (lines.length === 0) return [];

        // Check if ANY line starts with a bullet (supports -, •, and * bullets)
        const bulletPattern = /^[-•*]\s|^\d+\.\s/;
        const hasBullets = lines.some(line => bulletPattern.test(line));

        if (!hasBullets) {
            // No bullets: each line is a separate item (backwards compatible)
            return lines;
        }

        // Bullet mode: join non-bulleted lines to previous bullet
        const results = [];
        let currentItem = null;

        for (const line of lines) {
            if (bulletPattern.test(line)) {
                // New bulleted item - finalize previous if exists
                if (currentItem !== null) {
                    results.push(currentItem);
                }
                // Start new item (keep the bullet, will be stripped later)
                currentItem = line;
            } else if (currentItem !== null) {
                // Continuation of current item - join with space
                currentItem += ' ' + line;
            } else {
                // Line before any bullet - treat as own item
                results.push(line);
            }
        }

        // Don't forget the last item
        if (currentItem !== null) {
            results.push(currentItem);
        }

        return results;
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
        // CRITICAL: Use [ \\t]* (horizontal whitespace only), NOT \s* which eats newlines
        // Bug fixed Dec 15: \s* consumed newlines needed for lookahead, causing
        // empty SEEDS_CREATE to capture SEEDS_EDIT: as content
        const regex = new RegExp(
            `${fieldName}:[ \\t]*\\|?[ \\t]*([\\s\\S]*?)(?=\\n[ \\t]*(?:${knownFields}):|\\[/wrap\\]|$)`,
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

    // Extract ALL occurrences of CONTEXT_CREATE (Emergency Bug Fix - Dec 10, 2025)
    // Original bug: Only first CONTEXT_CREATE was parsed when multiple exist in one [!wrap]
    // Solution: Use global regex to find ALL CONTEXT_CREATE blocks
    extractAllContextCreates(content) {
        const results = [];

        // Known field names that terminate a CONTEXT_CREATE block
        const knownFields = [
            'SESSION_SUMMARY', 'ENERGY_STATE', 'COMMANDS_USED', 'OBSERVATIONS',
            'recent_work_compressed', 'ai_observations_updated', 'PRINCIPLES',
            'CONTEXT_STATUS', 'SEEDS_CREATE', 'SEEDS_EDIT', 'CURRENT_STATE',
            'CONTEXT_CREATE'
        ].join('|');

        // Global regex to find ALL CONTEXT_CREATE blocks
        // Each block ends at next known field, [/wrap], or end of string
        const regex = new RegExp(
            `CONTEXT_CREATE:\\s*\\|?[ \\t]*([\\s\\S]*?)(?=\\n[ \\t]*(?:${knownFields}):|\\[\\/wrap\\]|$)`,
            'gi'
        );

        let match;
        while ((match = regex.exec(content)) !== null) {
            const extracted = match[1].trim();
            if (extracted) {
                results.push(extracted);
            }
        }

        return results;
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

    // Phase C: Find balanced parentheses at end of string
    // Walks backwards to handle nested parens in notes like (1), (2), etc.
    // Returns { content, startIndex } or null if not found
    findBalancedParentheses(text) {
        const trimmed = text.trim();
        if (!trimmed.endsWith(')')) return null;

        let depth = 0;

        // Walk backwards from end
        for (let i = trimmed.length - 1; i >= 0; i--) {
            const char = trimmed[i];
            if (char === ')') {
                depth++;
            } else if (char === '(') {
                depth--;
                if (depth === 0) {
                    // Found the matching open paren
                    return {
                        content: trimmed.substring(i + 1, trimmed.length - 1),
                        startIndex: i
                    };
                }
            }
        }

        return null; // Unbalanced parentheses
    }

    // Parse metadata from parentheses: (status: blocked, priority: high, type: action, energy: m, notes: "reason")
    // Handles maximum format variations for AI output leniency
    // Phase 6B D-Wrap-2: Added notes support
    // Phase C: Fixed to handle nested parentheses in notes (e.g., "(1)", "(2)")
    parseMetadata(text) {
        const metadata = {
            status: 'active',    // Defaults
            priority: 'medium',
            type: 'action',
            energy: null,
            notes: null          // Phase 6B D-Wrap-2
        };

        // Phase C: Use balanced parenthesis matching instead of simple regex
        // This handles notes containing nested parens like (1), (2), etc.
        const parenResult = this.findBalancedParentheses(text.trim());
        if (!parenResult) return { text: text.trim(), metadata };

        // Remove parentheses from text
        const cleanText = text.substring(0, parenResult.startIndex).trim();
        const metaString = parenResult.content;

        // Phase 6B D-Wrap-2: Extract notes first (can contain commas, so special handling)
        // Supports: notes: "quoted text", notes: 'single quoted', notes: unquoted
        const notesMatch = metaString.match(/notes\s*:\s*["']([^"']+)["']|notes\s*:\s*([^,)]+)/i);
        if (notesMatch) {
            metadata.notes = (notesMatch[1] || notesMatch[2] || '').trim();
            // Remove notes from metaString for further parsing
            const cleanedMetaString = metaString.replace(/,?\s*notes\s*:\s*["'][^"']+["']|,?\s*notes\s*:\s*[^,)]+/i, '');

            // Parse remaining key:value pairs
            const kvRegex = /(\w+)\s*:\s*([^,]+)/g;
            let match;
            const parsed = {};

            while ((match = kvRegex.exec(cleanedMetaString)) !== null) {
                const key = match[1].toLowerCase().trim();
                const value = match[2].trim();
                parsed[key] = value;
            }

            // Apply normalizations for non-notes fields
            if (parsed.status) metadata.status = this.normalizeStatus(parsed.status);
            if (parsed.priority) metadata.priority = this.normalizePriority(parsed.priority);
            if (parsed.type) metadata.type = this.normalizeType(parsed.type);
            if (parsed.energy) metadata.energy = this.normalizeEnergy(parsed.energy);

            return { text: cleanText, metadata };
        }

        // Standard parsing without notes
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

    // Normalize status value to standard active/blocked/completed
    // BUG FIX (Dec 28, 2025): Added "completed" to valid statuses
    // Root cause: When AI used metadata tuple like (status: completed, notes: "..."),
    // normalizeStatus() returned "active" because "completed" wasn't in the list.
    // This broke SEEDS_EDIT completion when notes were also being added.
    normalizeStatus(value) {
        if (!value) return 'active';  // Default

        const normalized = value.toString().toLowerCase().trim();

        // Direct matches - includes completed for SEEDS_EDIT status changes
        if (['active', 'blocked', 'completed'].includes(normalized)) {
            return normalized;
        }

        // Synonyms for blocked
        if (/^(blocked|waiting|pending|stuck|paused)/.test(normalized)) {
            return 'blocked';
        }

        // Synonyms for completed
        if (/^(completed|done|finished|resolved)/.test(normalized)) {
            return 'completed';
        }

        // Default to active
        return 'active';
    }

    // Find seed by exact or fuzzy text match (Session 26g)
    // Used by SEEDS_EDIT to locate seeds to modify
    // Dec 15, 2025: Added quote normalization to handle AI quote style variations
    findSeedByText(searchText, seeds) {
        if (!searchText || !seeds || seeds.length === 0) return null;

        // Normalize ALL quote styles to single canonical form for matching
        // Fixes: Gemini outputs 'word' but seed has "word" - should match
        // Single quotes, double quotes, curly quotes, backticks → all become "
        const normalizeQuotes = str => str.replace(/[''`""'"]/g, '"');

        const normalizedSearch = normalizeQuotes(searchText.toLowerCase().trim());

        // 1. Try exact match first (case-insensitive, quote-normalized)
        const exactMatch = seeds.find(s =>
            s.text && normalizeQuotes(s.text.toLowerCase().trim()) === normalizedSearch
        );
        if (exactMatch) return exactMatch;

        // 2. Try fuzzy match (contains or 90%+ word overlap)
        const fuzzyMatch = seeds.find(s => {
            if (!s.text) return false;
            const seedText = normalizeQuotes(s.text.toLowerCase().trim());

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
    // Parser Hardening (Dec 15, 2025): Pass current data for regression detection
    async parseAndApply(response, storage) {
        const updates = this.parse(response, storage.data);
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