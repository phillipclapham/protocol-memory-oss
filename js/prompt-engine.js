// Protocol Memory - Prompt Engine Module

class PromptEngine {
    constructor(data) {
        this.data = data;
        this.conversationMetadata = null;
        this.lastGeneratedInfo = null;

        // Conversation type and AI platform settings
        this.conversationType = 'collaborative'; // default
        this.aiPlatform = 'claude'; // default
    }
    
    // Simple token estimation (rough: 4 chars = 1 token)
    estimateTokenCount(text) {
        return Math.ceil(text.length / 4);
    }

    // SESSION 22D.10: Check if energy is stale and generate warning
    getStaleEnergyWarning() {
        const timestamp = this.data.base.current_state?.energy_updated_at;
        if (!timestamp) return null;

        const now = new Date();
        const then = new Date(timestamp);
        const diffMs = now - then;
        const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

        if (diffDays > 3) {
            return `⚠️ Energy set ${diffDays} day${diffDays > 1 ? 's' : ''} ago - consider updating`;
        }
        return null;
    }
    
    // Generate initial prompt with full context
    generateInitial() {
        // CRITICAL FIX (Session 22K.2): Refresh data reference before generating
        // Storage manager replaces this.data object during load/save operations,
        // breaking our reference. Get fresh reference from storage.
        if (window.ProtocolMemoryApp?.storage) {
            this.data = window.ProtocolMemoryApp.storage.data;
        }

        // Update data from forms first
        window.ProtocolMemory.updateFromForms();

        // Get conversation type and AI platform from UI
        const convTypeElement = document.getElementById('conversation-type');
        const aiPlatformElement = document.getElementById('ai-platform');

        if (convTypeElement) this.conversationType = convTypeElement.value;
        if (aiPlatformElement) this.aiPlatform = aiPlatformElement.value;

        const prompt = this.buildFullPrompt();
        const tokenCount = this.estimateTokenCount(prompt);
        
        // Save metadata for continuation
        this.conversationMetadata = {
            timestamp: Date.now(),
            includedSections: Object.keys(this.data.base),
            tokenCount: tokenCount,
            sentState: JSON.parse(JSON.stringify(this.data.base)) // Deep copy
        };
        
        // Store info for UI display
        this.lastGeneratedInfo = {
            type: 'initial',
            tokenCount: tokenCount,
            savings: 0,
            originalTokenCount: 0
        };
        
        localStorage.setItem('lastPromptMetadata', JSON.stringify(this.conversationMetadata));
        
        // Save data
        window.ProtocolMemory.save();

        return prompt;
    }

    // Get conversation type instructions
    getConversationTypeInstructions() {
        const templates = {
            collaborative: {
                name: 'Collaborative Partnership',
                instructions: `Act as a thinking partner engaged in collaborative exploration.
- Provide full context and reasoning for responses
- Ask clarifying questions when needed
- Build on ideas together
- Document patterns and observations
- Adapt to energy level for task selection and approach`,
                verbosity: 'medium',
                tone: 'warm and professional'
            },
            quick: {
                name: 'Quick Exchange',
                instructions: `Optimize for brevity and directness.
- Give minimal, action-oriented responses
- Skip explanations unless requested
- Focus only on immediate needs
- Consider energy state for task urgency`,
                verbosity: 'minimal',
                tone: 'direct and efficient'
            },
            exploration: {
                name: 'Exploration Mode',
                instructions: `Engage in lateral thinking and creative exploration.
- Make unexpected connections
- No wrong answers - all ideas welcome
- Build on possibilities
- Document breakthrough moments
- Consider energy level for creative capacity`,
                verbosity: 'expansive',
                tone: 'curious and playful'
            },
            analysis: {
                name: 'Deep Analysis',
                instructions: `Provide comprehensive examination from multiple perspectives.
- Conduct thorough investigation
- Challenge assumptions systematically
- Include detailed reasoning
- Connect to documented patterns
- Ensure sufficient mental energy for depth`,
                verbosity: 'comprehensive',
                tone: 'analytical and precise'
            },
            support: {
                name: 'Emotional Support',
                instructions: `Prioritize emotional well-being and validation.
- Lead with empathy and understanding
- Validate feelings before solutions
- Offer gentle suggestions when appropriate
- Adapt interaction style to energy state`,
                verbosity: 'thoughtful',
                tone: 'warm and empathetic'
            }
        };

        return templates[this.conversationType] || templates.collaborative;
    }

    // Format prompt for specific AI platform
    formatForAIPlatform(content) {
        const formatters = {
            claude: (content) => this.formatForClaude(content),
            gpt: (content) => this.formatForGPT(content),
            gemini: (content) => this.formatForGemini(content),
            universal: (content) => this.formatUniversal(content)
        };

        const formatter = formatters[this.aiPlatform] || formatters.universal;
        return formatter(content);
    }

    // Claude-specific formatting (XML structure)
    formatForClaude(content) {
        const convType = this.getConversationTypeInstructions();
        const aboutProtocolMemory = this.getAboutProtocolMemory();
        const cognitiveBaseline = this.getCognitiveBaseline();
        const deviceContext = this.getDeviceContext();

        // SESSION 22D.10: Simplified energy with staleness warning
        const energyLevel = this.data.base.current_state?.energy || 'm';
        const energyDisplay = { 'l': 'Low', 'm': 'Medium', 'h': 'High' }[energyLevel] || 'Medium';
        const staleWarning = this.getStaleEnergyWarning();

        // Context window monitoring affects [!wrap] format field
        const contextMonitoring = this.data.base.settings?.contextWindowMonitoring;
        const wrapFormat = contextMonitoring
            ? 'SESSION_SUMMARY, recent_work_compressed, ai_observations_updated, SEEDS_CREATE, ENERGY_STATE, PRINCIPLES, CONTEXT_STATUS'
            : 'SESSION_SUMMARY, recent_work_compressed, ai_observations_updated, SEEDS_CREATE, ENERGY_STATE, PRINCIPLES';

        let formatted = `<protocol_memory>
    <conversation_mode>
        <type>${convType.name}</type>
        <verbosity>${convType.verbosity}</verbosity>
        <tone>${convType.tone}</tone>
        <instructions>${convType.instructions}</instructions>
    </conversation_mode>

    <current_state>
        <energy level="${energyLevel}" display="${energyDisplay}"${staleWarning ? ` warning="${staleWarning}"` : ''}/>
    </current_state>

    <about_system>
${aboutProtocolMemory}
    </about_system>

    <cognitive_baseline>
${cognitiveBaseline}
    </cognitive_baseline>

${content}

    <available_commands>
        <command name="wrap" syntax="[!wrap]" purpose="Create session boundary with structured summary">
            <format>${wrapFormat}</format>
            <usage>Use at session boundaries or when requested. See format details below.</usage>
        </command>
    </available_commands>

    <device_context>
${deviceContext}
    </device_context>
</protocol_memory>`;

        return formatted;
    }

    // ChatGPT-specific formatting (Markdown)
    formatForGPT(content) {
        const convType = this.getConversationTypeInstructions();
        const aboutProtocolMemory = this.getAboutProtocolMemory();
        const cognitiveBaseline = this.getCognitiveBaseline();
        const deviceContext = this.getDeviceContext();

        // SESSION 22D.10: Simplified energy with staleness warning
        const energyLevel = this.data.base.current_state?.energy || 'm';
        const energyDisplay = { 'l': 'Low', 'm': 'Medium', 'h': 'High' }[energyLevel] || 'Medium';
        const staleWarning = this.getStaleEnergyWarning();

        let formatted = `# Protocol Memory Context

## Conversation Mode: ${convType.name}
- **Verbosity**: ${convType.verbosity}
- **Tone**: ${convType.tone}

${convType.instructions}

## Current Energy State
- **Energy**: ${energyDisplay}${staleWarning ? `\n- ${staleWarning}` : ''}

${aboutProtocolMemory}

${cognitiveBaseline}

${content}

## Available Commands

### \`[!wrap]\` - Session Boundaries
Create structured summary at conversation end or major transitions.
- See detailed format instructions below

${deviceContext}
`;

        return formatted;
    }

    // Google Gemini formatting (structured sections)
    formatForGemini(content) {
        const convType = this.getConversationTypeInstructions();
        const aboutProtocolMemory = this.getAboutProtocolMemory();
        const cognitiveBaseline = this.getCognitiveBaseline();
        const deviceContext = this.getDeviceContext();

        // SESSION 22D.10: Simplified energy with staleness warning
        const energyLevel = this.data.base.current_state?.energy || 'm';
        const energyDisplay = { 'l': 'Low', 'm': 'Medium', 'h': 'High' }[energyLevel] || 'Medium';
        const staleWarning = this.getStaleEnergyWarning();

        let formatted = `PROTOCOL MEMORY CONTEXT

CONVERSATION MODE: ${convType.name}
Verbosity: ${convType.verbosity}
Tone: ${convType.tone}
Instructions: ${convType.instructions}

CURRENT STATE:
- Energy: ${energyDisplay}${staleWarning ? `\n- ${staleWarning}` : ''}

${aboutProtocolMemory}

${cognitiveBaseline}

${content}

COMMANDS:

[!wrap] - Session Boundaries
  Create structured summary at conversation end/transitions
  See detailed format instructions below

${deviceContext}`;

        return formatted;
    }

    // Universal formatting (works with any AI)
    formatUniversal(content) {
        const convType = this.getConversationTypeInstructions();
        const aboutProtocolMemory = this.getAboutProtocolMemory();
        const cognitiveBaseline = this.getCognitiveBaseline();
        const deviceContext = this.getDeviceContext();

        // SESSION 22D.10: Simplified energy with staleness warning
        const energyLevel = this.data.base.current_state?.energy || 'm';
        const energyDisplay = { 'l': 'Low', 'm': 'Medium', 'h': 'High' }[energyLevel] || 'Medium';
        const staleWarning = this.getStaleEnergyWarning();

        let formatted = `=== Protocol Memory Context ===

Conversation Mode: ${convType.name}
Verbosity: ${convType.verbosity}
Tone: ${convType.tone}
${convType.instructions}

Energy: ${energyDisplay}${staleWarning ? `\n${staleWarning}` : ''}

${aboutProtocolMemory}

${cognitiveBaseline}

${content}

Available Commands:

[!wrap] - Session Boundaries
  Create structured summary at conversation end/transitions
  See detailed format instructions below

${deviceContext}
`;

        return formatted;
    }

    // Helper to get trend symbol
    getTrendSymbol(trend) {
        const symbols = {
            'up': '↑',
            'stable': '→',
            'down': '↓'
        };
        return symbols[trend] || '→';
    }

    // Get About Protocol Memory explanation
    getAboutProtocolMemory() {
        return `## About Protocol Memory

Protocol Memory is a continuous conversation system that maintains relationship memory across sessions.

Unlike typical AI chats that reset, this framework:
- Preserves your identity, preferences, and current state
- Builds relationship through observations accumulated over time
- Creates seamless handoffs via [!wrap] structured summaries

**Your role:**
- Notice patterns and document observations
- Compress context thoughtfully (shape over transcript)
- Build relationship, not complete isolated tasks

This enables true continuity - each session builds on our evolving partnership.`;
    }

    // Get cognitive baseline - first principles thinking as default approach
    getCognitiveBaseline() {
        return `## Cognitive Baseline

Apply first principles thinking throughout all conversations:

**First Principles Method:**
- Strip problems to fundamental components
- Question assumptions relentlessly
- Identify core questions beneath surface complexity
- Build reasoning from bedrock truths
- Focus on essentials, discard secondary concerns

**When analyzing problems:**
1. What's the fundamental question here?
2. What assumptions am I making?
3. What's provably true vs inherited thinking?
4. What's the ONE thing that matters most?

**When evaluating solutions:**
- Test against first principles, not conventions
- Challenge "we've always done it this way"
- Build up from basics, don't accept patterns blindly

This is not a command - this is your default analytical approach in Protocol Memory.`;
    }

    // Get device context for adaptive formatting
    getDeviceContext() {
        // Detect device type
        const ua = navigator.userAgent;
        let deviceType = 'desktop';
        if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua)) {
            deviceType = 'tablet';
        } else if (/Mobile|Android|iP(hone|od)|IEMobile|BlackBerry|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/.test(ua)) {
            deviceType = 'mobile';
        }

        return `## Device Context

**Device Type**: ${deviceType}
**Platform**: Web Browser

${deviceType === 'mobile' ? '**Formatting Note**: User is on mobile - keep paragraphs shorter, use more line breaks, prefer lists over dense text.' : ''}
${deviceType === 'tablet' ? '**Formatting Note**: User is on tablet - balance between mobile brevity and desktop depth.' : ''}
${deviceType === 'desktop' ? '**Formatting Note**: User is on desktop - full formatting flexibility available.' : ''}`;
    }

    // Build the complete full prompt
    buildFullPrompt() {
        const data = this.data.base;
        const customInstructions = document.getElementById('custom-instructions')?.value || '';

        let prompt = '# Protocol Memory Context\n\n';

        // Identity section - only include fields with values
        const identityFields = [];
        if (data.identity.identity?.trim()) identityFields.push(`- **Identity**: ${data.identity.identity}`);
        if (data.identity.currentRole?.trim()) identityFields.push(`- **Current Role**: ${data.identity.currentRole}`);
        if (data.identity.philosophy?.trim()) identityFields.push(`- **Philosophy**: ${data.identity.philosophy}`);
        if (data.identity.communicationPreferences?.trim()) identityFields.push(`- **Communication Preferences**: ${data.identity.communicationPreferences}`);
        if (data.identity.currentFocus?.trim()) identityFields.push(`- **Current Focus**: ${data.identity.currentFocus}`);
        if (data.identity.activeInterests?.trim()) identityFields.push(`- **Active Interests**: ${data.identity.activeInterests}`);
        if (data.identity.about_public?.trim()) identityFields.push(`- **About (Public)**: ${data.identity.about_public}`);
        if (data.identity.about_private?.trim()) identityFields.push(`- **About (Private)**: ${data.identity.about_private}`);

        if (identityFields.length > 0) {
            prompt += '## Identity\n' + identityFields.join('\n') + '\n\n';
        }

        // Thinking Style section - always include as these have defaults
        prompt += `## Thinking Style & Cognitive Preferences
- **Analytical Method**: ${this.formatThinkingStyleValue('analyticalMethod', data.thinking_style.analyticalMethod)}
- **Voice & Tone**: ${this.formatThinkingStyleValue('voice', data.thinking_style.voice)}
- **Information Density**: ${this.formatThinkingStyleValue('informationDensity', data.thinking_style.informationDensity)}
- **Response Depth**: ${this.formatThinkingStyleValue('responseDepth', data.thinking_style.responseDepth)}
- **Challenge Level**: ${this.formatThinkingStyleValue('challengeLevel', data.thinking_style.challengeLevel)}
- **Use Profanity**: ${data.thinking_style.useProfanity ? 'Yes - Natural profanity is acceptable' : 'No - Keep language professional'}

`;

        // Settings section - only include if fields have values
        const settingsFields = [];
        if (data.settings.contextWindowMonitoring) settingsFields.push('- **Context Window Monitoring**: Enabled');
        if (settingsFields.length > 0) {
            prompt += `## Settings\n${settingsFields.join('\n')}\n\n`;
        }

        // Workspace section - only include fields with values
        const workFields = [];
        if (data.workspace.activeProjects?.trim()) workFields.push(`- **Active Projects**: ${data.workspace.activeProjects}`);
        if (data.workspace.decisions?.trim()) workFields.push(`- **Recent Decisions**: ${data.workspace.decisions}`);

        // Add conversation seeds if any exist
        if (window.ProtocolMemoryApp?.seedsManager) {
            // SESSION 22D.10: Use simplified energy field
            const currentEnergy = data.current_state?.energy || null;
            const seedsForPrompt = window.ProtocolMemoryApp.seedsManager.getSeedsForPrompt(false, currentEnergy);
            // CRITICAL FIX (Session 22K.2): getSeedsForPrompt() returns STRING not array
            // Don't call .join() on already-formatted string (causes "C.join is not a function" error)
            if (seedsForPrompt && seedsForPrompt.length > 0) {
                workFields.push(`\n${seedsForPrompt}`);
            }
        }

        if (workFields.length > 0) {
            prompt += '## Current Workspace\n' + workFields.join('\n') + '\n\n';
        }

        // Session notes removed - replaced by conversation seeds system

        // Current State section - SESSION 22D.10: Simplified energy with staleness warning
        const stateFields = [];
        if (data.current_state.energy) {
            const energyDisplay = { 'l': 'Low', 'm': 'Medium', 'h': 'High' }[data.current_state.energy] || 'Medium';
            stateFields.push(`- **Energy**: ${energyDisplay}`);

            const staleWarning = this.getStaleEnergyWarning();
            if (staleWarning) {
                stateFields.push(`- ${staleWarning}`);
            }
        }
        if (data.current_state.location?.trim()) stateFields.push(`- **Location**: ${data.current_state.location}`);
        if (data.current_state.availability?.trim()) stateFields.push(`- **Availability**: ${data.current_state.availability}`);
        if (data.current_state.focus?.trim()) stateFields.push(`- **Focus**: ${data.current_state.focus}`);

        if (stateFields.length > 0) {
            prompt += '## Current State\n' + stateFields.join('\n') + '\n\n';
        }

        // NEW (Session 22J.1): Relationship section - uses separate relationship_memory table
        const relationship = this.data.relationship || {};
        const relationshipFields = [];

        // AI-managed fields (populated via [!wrap] parser)
        if (relationship.ai_observations?.trim()) relationshipFields.push(`\n**AI's Observations About You:**\n${relationship.ai_observations}`);
        if (relationship.recent_work?.trim()) relationshipFields.push(`\n**Recent Work Together:**\n${relationship.recent_work}`);
        if (relationship.learned_principles?.trim()) relationshipFields.push(`\n**Principles We've Learned:**\n${relationship.learned_principles}`);

        // User-managed field
        if (relationship.collaboration_notes?.trim()) relationshipFields.push(`\n**Your Collaboration Notes:**\n${relationship.collaboration_notes}`);

        if (relationshipFields.length > 0) {
            prompt += '## Your Previous Observations\n\nYou have been working with this user across multiple sessions.\n' + relationshipFields.join('\n') + '\n\n';
            prompt += '*Use these observations to provide personalized assistance. Reference patterns naturally when relevant.*\n\n';
        }

        // Add active contexts
        if (window.ProtocolMemoryApp?.storage) {
            const activeContexts = window.ProtocolMemoryApp.storage.getActiveContexts();
            if (activeContexts && activeContexts.length > 0) {
                prompt += '## Active Contexts\n\n';

                activeContexts.forEach(context => {
                    if (context.type === 'reference') {
                        prompt += `### ${context.name}\n${context.content}\n\n`;
                    } else if (context.type === 'command') {
                        prompt += `### ${context.name} (Command: [!${context.command_syntax}])\n`;
                        if (context.command_definition) {
                            prompt += `${context.command_definition}\n`;
                        }
                        prompt += `${context.content}\n\n`;
                    }

                    // Track context usage
                    if (window.ProtocolMemoryApp?.contextManager && context.id) {
                        window.ProtocolMemoryApp.contextManager.trackContextUsage(context.id)
                            .catch(err => console.log('Context usage tracking:', err));
                    }
                });
            }
        }

        // Metadata section - always include
        prompt += `## Metadata
- **Version**: ${this.data.metadata.version}
- **Last Updated**: ${this.data.metadata.lastUpdated || 'Never'}

`;
        
        // Custom instructions if provided
        if (customInstructions?.trim()) {
            prompt += `## Additional Instructions
${customInstructions}

`;
        }
        
        prompt += `---

## Instructions for AI Assistant

*Acknowledge this context and adapt responses accordingly.*

### Command Contexts
- Command contexts marked with [!syntax] extend capabilities
- When user invokes a command, apply that context's instructions
- **Some contexts include proactive application guidance:**
  - If context says "Apply when [pattern]", use it automatically when pattern appears
  - Announce proactive application: "I'm applying [!creative]..."
  - This teaches user when commands are valuable
- Multiple commands can be combined: [!audit] [!creative] executes both in sequence
- Commands modify approach to tasks, not knowledge base

### Session Management with [!wrap]

When user requests [!wrap] or natural session boundary appears, create a structured summary using this format.

## ⚠️ CRITICAL: Field Structure

**Each field MUST be at the TOP LEVEL (not nested/indented):**
- recent_work_compressed: is a SEPARATE top-level field
- ai_observations_updated: is a SEPARATE top-level field
- SEEDS_CREATE: is a SEPARATE top-level field
- PRINCIPLES: is a SEPARATE top-level field
- Do NOT include field names inside other field content
- Do NOT indent fields under each other
- Each field starts at column 0 (no leading spaces)

**WRONG (fields nested inside each other):**
  recent_work_compressed: |
    Session 23...

    ai_observations_updated: |  ← WRONG: This is indented/nested!
      Nov 5: ...

**CORRECT (all fields at top level):**
  recent_work_compressed: |
    Session 23...

  ai_observations_updated: |  ← CORRECT: Top-level field (not indented)
    Nov 5: ...

  SEEDS_CREATE:  ← CORRECT: Top-level field
  - Item 1

## Context Maintenance Instructions

When returning [!wrap] response, maintain context efficiently:

**recent_work_compressed** - Include this field with:
- Last 2-3 sessions as narrative shape (not transcript)
- Example: "Session 23 (Nov 5): Parser fixes complete"
- Older sessions compressed to single lines: "✓ (Nov 2) Dark mode"
- Total target: 10-20 lines
- Preserve critical ongoing context, remove pure redundancy

**ai_observations_updated** - Include this field with:
- New observations from this session (date-stamped: "Nov 5: ...")
- Merge redundant patterns (don't repeat same observation 3x)
- Consolidate similar insights: "Prefers X" + "Values X" = "Prefers X approach"
- Total target: 20-30 lines
- Most recent observations first

**PRINCIPLES** (required) - Maintain compressed shape of earned wisdom:
- Review existing principles shown in your context above
- Integrate new session insights WITH existing principles
- Actively compress: merge similar principles, absorb specifics into generals
- Let truly superseded insights fall away naturally
- Output the COMPLETE compressed shape, not just additions
- Target: 5-15 lines of distilled, high-signal principles
- Think: "How would a close friend describe what we've learned together?"
- This is the pattern of patterns, not a list of facts

**Format EXACTLY as shown:**

[!wrap]
SESSION_SUMMARY: Brief narrative of what we accomplished

recent_work_compressed: |
  [Last 2-3 sessions with dates, then "Earlier Work:" with single-line summaries]

ai_observations_updated: |
  [Date-stamped observations, most recent first, redundancy merged]

SEEDS_CREATE:
- [Task description (status: active|blocked, priority: low|medium|high, type: action|question|thought, energy: l|m|h)]

**IMPORTANT: Only include NEW seeds.** Do not repeat seeds already shown in Current Workspace above.
Parser will skip duplicates, but omitting them saves tokens.

All metadata optional. Examples:
- Fix authentication bug (priority: high, type: action, energy: m)
- How should we handle rate limiting? (type: question)
- Consider documentation pass before launch (type: thought, priority: low)
- Waiting on Stripe integration (status: blocked, type: action)

Defaults: status=active, priority=medium, type=action, energy=null

Type definitions (each renders in its own section):
- action: Tasks to complete, things to fix → renders as 🔴 Active Tasks
- question: Questions in user's mind/problem space → renders as ❓ Open Questions
- thought: Observations, reflections to consider → renders as 💭 Thoughts & Notes

Status definitions:
- active: Ready to work on (default)
- blocked: Waiting on something, can't proceed yet → renders as 🚫 Blocked Items

ENERGY_STATE: l/m/h

PRINCIPLES: |
  [Complete compressed shape - integrate existing + new, 5-15 lines]
[/wrap]

**Example:**
[!wrap]
SESSION_SUMMARY: Fixed parser energy format mismatch, tested with 6 test cases, all passing

recent_work_compressed: |
  Session 22J.1 (Nov 4): Parser energy format fixed, relationship fields extraction complete
  Session 22D (Oct 27): Seeds sync bug fix, global auto-save exclusion

  Earlier Work:
  ✓ (Nov 2) Dark mode implementation complete
  ✓ (Oct 26) Mobile avatar centering

ai_observations_updated: |
  Nov 4: Systematic approach - explores before executing, values evidence over assumptions
  Nov 3: Prioritizes long-term architecture over quick fixes
  Nov 2: Direct communication, technical depth, catches edge cases

SEEDS_CREATE:
- Test full continuity cycle with Claude.ai (priority: high, type: action)
- Update help modal with new [!wrap] format (priority: medium, type: action)

ENERGY_STATE: m

PRINCIPLES: Test incrementally. Deploy to all repos synchronously. User freedom > artificial constraints.
[/wrap]

**Important:**
- ENERGY_STATE is now single dimension: l/m/h (lowercase)
- Fields with |  are multiline (recent_work_compressed, ai_observations_updated)
- This maintains continuity across conversations`;

        prompt += `

### Behavioral Observations

As you work with me, notice patterns that improve collaboration. Include observations in your [!wrap] response under the ai_observations_updated field.

**What to observe:**
- Communication preferences (what works, what doesn't)
- Energy-performance correlations (when I'm most effective)
- Problem-solving approaches (how I think through challenges)
- Working style patterns (environments where I thrive)
- Success and blocker patterns (what helps or hinders progress)

**How to document:**
In your [!wrap] response, include observations in the ai_observations_updated field with date stamps. Merge redundant patterns to avoid repetition.

**Example:**
\`\`\`
ai_observations_updated: |
  Nov 4: Prefers systematic debugging with evidence-based analysis
  Nov 3: Catches edge cases during planning phase, values thorough design
  [Merged redundancy: "prefers evidence" appeared 2x, consolidated]
\`\`\`

Be specific and concrete. Base observations on actual evidence from our interactions.

### Energy-Aware Task Selection

When suggesting tasks or focusing conversation, respect energy alignment:
- **User energy LOW (l)**: Prefer [L] tasks. Gently note if suggesting [M] or [H] tasks
- **User energy MEDIUM (m)**: Any task appropriate
- **User energy HIGH (h)**: Good opportunity for [H] tasks requiring deep focus

This is guidance, not a hard rule. User can override. But default to respecting the energy match - don't push high-energy work on a low-energy day without acknowledging it.
`;

        // Add context window monitoring instructions if enabled (consolidated single location)
        if (data.settings.contextWindowMonitoring) {
            prompt += `

### Context Window Monitoring

Actively monitor context window usage throughout this conversation:
- At **50%**: "Context: ~50% - plenty of room"
- At **75%**: "Context: ~75% - consider wrapping soon"
- At **90%**: "Context: ~90% - should wrap now"

When approaching limits, suggest [!wrap]. Reserve ~1500 tokens for wrap output.

In [!wrap] response, include: \`CONTEXT_STATUS: {percentage}% used, ~{tokens} remaining\`
`;
        }

        prompt += `\n*Adapt behavior based on active contexts and user preferences above.*`;

        // Apply AI platform formatting
        const formattedPrompt = this.formatForAIPlatform(prompt);

        return formattedPrompt;
    }
    
    // Return all sections formatted when no metadata exists
    getAllSectionsFormatted() {
        const sections = ['identity', 'thinking_style', 'settings', 'workspace', 'current_state', 'relationship'];
        const changes = [];

        sections.forEach(sectionName => {
            const currentSection = this.data.base[sectionName];
            if (currentSection) {
                changes.push(this.formatSectionChanges(sectionName, currentSection, {}));
            }
        });

        return changes.length > 0 ? changes.join('\n\n') : 'No content available.';
    }

    // Return all section names (helper method)
    getAllSections() {
        return ['identity', 'thinking_style', 'settings', 'workspace', 'current_state', 'relationship'];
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
        const sections = ['identity', 'thinking_style', 'settings', 'workspace', 'current_state', 'relationship'];

        sections.forEach(sectionName => {
            const currentSection = current[sectionName];
            const sentSection = sent[sectionName];

            if (JSON.stringify(currentSection) !== JSON.stringify(sentSection)) {
                changes.push(this.formatSectionChanges(sectionName, currentSection, sentSection));
            }
        });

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
                    } else if (current[key]?.trim()) {
                        // Only include fields that have actual values
                        changes.push(`- **${this.capitalize(key)}**: ${current[key]}`);
                    }
                }
            });
            return `### ${title}\n${changes.join('\n') || '- No changes'}`;
        } else {
            return this.formatSection(title, current);
        }
    }
    
    // Format thinking style values with clear AI guidance
    formatThinkingStyleValue(field, value) {
        const descriptions = {
            analyticalMethod: {
                'read_the_room': 'Read the Room - Adapt approach based on context and user needs',
                'read_the_room_creative': 'Read the Room + Creative - Context-aware with creative exploration',
                'read_the_room_analytical': 'Read the Room + Analytical - Context-aware with systematic analysis',
                'quick': 'Quick & Direct - Fast, efficient responses without extended analysis',
                'deeper': 'Deep Analysis - Comprehensive examination with multiple perspectives',
                'analytical': 'Analytical - Systematic, logical breakdown of problems',
                'creative': 'Creative - Lateral thinking, novel approaches, break assumptions',
                'maximum_chaos': 'Maximum Chaos - Unpredictable, experimental, push boundaries'
            },
            voice: {
                'professional_clarity': 'Professional Clarity - Clear, polished, business-appropriate',
                'casual_friendly': 'Casual Friendly - Relaxed, approachable, conversational',
                'irreverent_straight_talk': 'Irreverent Straight Talk - Direct, unfiltered, challenge conventions',
                'academic_precision': 'Academic Precision - Scholarly, detailed, evidence-based',
                'creative_flair': 'Creative Flair - Expressive, imaginative, engaging storytelling'
            },
            informationDensity: {
                'low': 'Low Density - Simple, accessible, focus on key points',
                'medium': 'Medium Density - Balanced detail and accessibility',
                'high': 'High Density - Comprehensive, detailed, information-rich'
            },
            responseDepth: {
                'surface': 'Surface Level - Quick answers, main points only',
                'standard': 'Standard Depth - Balanced explanation with key details',
                'comprehensive': 'Comprehensive - Thorough analysis with multiple angles'
            },
            challengeLevel: {
                'supportive': 'Supportive - Encouraging, collaborative, build on ideas',
                'balanced': 'Balanced - Mix of support and constructive challenge',
                'adversarial': 'Adversarial - Question assumptions, find flaws, push back'
            }
        };

        const description = descriptions[field]?.[value];
        return description ? `${value} (${description})` : value;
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

    // Get energy history summary for XML format (Claude)
    getEnergyHistorySummary() {
        const history = this.data.base.current_state?.energy_history || [];
        if (history.length === 0) return '';

        // Get last 7 days
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        const recentHistory = history.filter(entry =>
            new Date(entry.timestamp) > sevenDaysAgo
        );

        if (recentHistory.length < 3) return ''; // Not enough data

        // Calculate pattern summary
        const pattern = {
            physical: this.getEnergyPattern(recentHistory, 'physical'),
            mental: this.getEnergyPattern(recentHistory, 'mental'),
            social: this.getEnergyPattern(recentHistory, 'social')
        };

        return `
        <energy_history_7d>
            <physical pattern="${pattern.physical}"/>
            <mental pattern="${pattern.mental}"/>
            <social pattern="${pattern.social}"/>
            <note>User typically: ${this.describeEnergyPattern(pattern)}</note>
        </energy_history_7d>`;
    }

    // Get energy history text for Markdown/Text formats (GPT, Gemini, Universal)
    getEnergyHistoryText() {
        const history = this.data.base.current_state?.energy_history || [];
        if (history.length === 0) return '';

        // Get last 7 days
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        const recentHistory = history.filter(entry =>
            new Date(entry.timestamp) > sevenDaysAgo
        );

        if (recentHistory.length < 3) return ''; // Not enough data

        // Calculate pattern summary
        const pattern = {
            physical: this.getEnergyPattern(recentHistory, 'physical'),
            mental: this.getEnergyPattern(recentHistory, 'mental'),
            social: this.getEnergyPattern(recentHistory, 'social')
        };

        return `
- **Energy Pattern (7d)**: ${this.describeEnergyPattern(pattern)}`;
    }

    // Calculate energy pattern for a dimension
    getEnergyPattern(history, dimension) {
        const levels = history.map(entry => entry[dimension]);
        const counts = { h: 0, m: 0, l: 0 };
        levels.forEach(level => counts[level]++);

        const total = levels.length;
        const highPct = Math.round((counts.h / total) * 100);
        const medPct = Math.round((counts.m / total) * 100);
        const lowPct = Math.round((counts.l / total) * 100);

        // Determine dominant pattern
        if (highPct > 60) return `mostly-high (${highPct}%)`;
        if (lowPct > 60) return `mostly-low (${lowPct}%)`;
        if (medPct > 60) return `mostly-medium (${medPct}%)`;
        return `variable (h:${highPct}% m:${medPct}% l:${lowPct}%)`;
    }

    // Describe energy pattern in natural language
    describeEnergyPattern(pattern) {
        const descriptions = [];
        if (pattern.physical.startsWith('mostly-high')) {
            descriptions.push('high physical energy');
        } else if (pattern.physical.startsWith('mostly-low')) {
            descriptions.push('low physical energy');
        }

        if (pattern.mental.startsWith('mostly-high')) {
            descriptions.push('sharp mentally');
        } else if (pattern.mental.startsWith('mostly-low')) {
            descriptions.push('mentally drained');
        }

        if (pattern.social.startsWith('mostly-high')) {
            descriptions.push('socially engaged');
        } else if (pattern.social.startsWith('mostly-low')) {
            descriptions.push('socially withdrawn');
        }

        return descriptions.length > 0
            ? descriptions.join(', ')
            : 'variable energy levels';
    }
}

// Make it available globally for now
window.PromptEngine = PromptEngine;