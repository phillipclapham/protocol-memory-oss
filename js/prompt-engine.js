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
    
    // Generate continuation prompt for progressive context loading
    generateContinuation() {
        // NO ERROR CHECKING - continuation always works
        // Users may generate in different sessions

        // Load previous metadata if available
        if (!this.conversationMetadata) {
            const stored = localStorage.getItem('lastPromptMetadata');
            if (stored) {
                this.conversationMetadata = JSON.parse(stored);
            }
        }

        // Update data from forms first
        window.ProtocolMemory.updateFromForms();

        // Get conversation type and AI platform from UI
        const convTypeElement = document.getElementById('conversation-type');
        const aiPlatformElement = document.getElementById('ai-platform');

        if (convTypeElement) this.conversationType = convTypeElement.value;
        if (aiPlatformElement) this.aiPlatform = aiPlatformElement.value;
        
        // Build continuation prompt emphasizing ADDING to conversation
        let prompt = "# Continuation Prompt\n\n";
        prompt += "*Adding to our existing conversation. The AI already has your base context.*\n\n";
        
        // 1. Handle base changes or treat all as new if no metadata
        const changes = this.conversationMetadata ? this.getChangedSections() : this.getAllSectionsFormatted();
        const hasMetadata = !!this.conversationMetadata;
        
        if (changes && changes.trim() !== 'No significant changes detected.') {
            prompt += "## New Information Being Added\n";
            prompt += hasMetadata 
                ? "*These values changed since the initial prompt:*\n\n"
                : "*Adding all current context to the conversation:*\n\n";
            prompt += changes + "\n\n";
        }
        
        // 2. Add active contexts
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

        // 3. Custom instructions
        const customInstructions = document.getElementById('custom-instructions')?.value;
        if (customInstructions && customInstructions.trim()) {
            prompt += "## Additional Instructions for This Continuation\n";
            prompt += customInstructions + "\n\n";
        }
        
        // If nothing to send
        if ((!changes || changes.trim() === 'No significant changes detected.') && !customInstructions?.trim()) {
            prompt += "*No changes detected and no custom instructions provided. The conversation can continue with the existing context.*\n";
        }

        // Add command instructions reminder for continuations
        prompt += `\n## Command Context Reminder
*Command contexts marked with [!syntax] remain active. Multiple commands execute in sequence when combined.*`;
        
        // Calculate token counts and savings
        const tokenCount = this.estimateTokenCount(prompt);
        const originalTokenCount = this.conversationMetadata?.tokenCount || 0;
        const savings = originalTokenCount > 0 ? 
            Math.round(((originalTokenCount - tokenCount) / originalTokenCount) * 100) : 0;
        const tokensSaved = originalTokenCount > 0 ? originalTokenCount - tokenCount : 0;
        
        // Store info for UI display
        this.lastGeneratedInfo = {
            type: 'continuation',
            tokenCount: tokenCount,
            savings: Math.max(0, savings),
            originalTokenCount: originalTokenCount,
            tokensSaved: Math.max(0, tokensSaved)
        };
        
        // Always update metadata for next continuation
        this.conversationMetadata = {
            timestamp: Date.now(),
            includedSections: Object.keys(this.data.base),
            tokenCount: tokenCount,
            sentState: JSON.parse(JSON.stringify(this.data.base)) // Deep copy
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
                instructions: `As the AI assistant, your role is to act as a thinking partner engaged in collaborative exploration.
- Provide full context and reasoning for your responses
- Ask clarifying questions when needed
- Build on ideas together
- Document patterns and observations
- Energy levels affect task selection and approach`,
                verbosity: 'medium',
                tone: 'warm and professional'
            },
            quick: {
                name: 'Quick Exchange',
                instructions: `As the AI assistant, optimize for brevity and directness.
- Give minimal, action-oriented responses
- Skip explanations unless requested
- Focus only on immediate needs
- Energy state determines task urgency`,
                verbosity: 'minimal',
                tone: 'direct and efficient'
            },
            exploration: {
                name: 'Exploration Mode',
                instructions: `As the AI assistant, engage in lateral thinking and creative exploration.
- Make unexpected connections
- No wrong answers - all ideas welcome
- Build on possibilities
- Document breakthrough moments
- Energy influences creative capacity`,
                verbosity: 'expansive',
                tone: 'curious and playful'
            },
            analysis: {
                name: 'Deep Analysis',
                instructions: `As the AI assistant, provide comprehensive examination from multiple perspectives.
- Thorough investigation required
- Challenge assumptions systematically
- Include detailed reasoning
- Connect to documented patterns
- Mental energy crucial for depth`,
                verbosity: 'comprehensive',
                tone: 'analytical and precise'
            },
            support: {
                name: 'Emotional Support',
                instructions: `As the AI assistant, prioritize emotional well-being and validation.
- Lead with empathy and understanding
- Validate feelings before solutions
- Gentle suggestions when appropriate
- Energy state drives interaction style`,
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
        const thinkingModeProtocols = this.getThinkingModeProtocols();
        const deviceContext = this.getDeviceContext();

        // SESSION 22D.10: Simplified energy with staleness warning
        const energyLevel = this.data.base.current_state?.energy || 'm';
        const energyDisplay = { 'l': 'Low', 'm': 'Medium', 'h': 'High' }[energyLevel] || 'Medium';
        const staleWarning = this.getStaleEnergyWarning();

        let formatted = `<protocol_memory>
    <conversation_mode>
        <type>${convType.name}</type>
        <instructions>${convType.instructions}</instructions>
    </conversation_mode>

    <current_state>
        <energy level="${energyLevel}" display="${energyDisplay}"${staleWarning ? ` warning="${staleWarning}"` : ''}/>
    </current_state>

    <about_system>
${aboutProtocolMemory}
    </about_system>

    <thinking_modes>
${thinkingModeProtocols}
    </thinking_modes>

${content}

    <available_commands>
        <command name="wrap" syntax="[!wrap]" purpose="Create session boundary with structured summary">
            <format>SESSION_SUMMARY, DECISIONS, ENERGY_STATE (p:l↓ m:m→ s:h↑), COMMANDS_USED, NEXT_ACTIONS, BLOCKERS, OBSERVATIONS</format>
            <usage>Use at session boundaries or when requested. COMMANDS_USED tracks which thinking mode commands were applied.</usage>
        </command>
        <command name="observation" syntax="[!observation]" purpose="Document patterns about user behavior and collaboration">
            <when_to_use>After 3+ instances of same pattern, or when noticing energy-performance correlations</when_to_use>
            <what_to_observe>Energy patterns, working style, communication preferences, problem-solving approach, time patterns, success patterns</what_to_observe>
            <usage>Be specific and concrete. Base on actual evidence from interactions.</usage>
        </command>
    </available_commands>

    <device_context>
${deviceContext}
    </device_context>

    <observation_protocol>
        You are learning about this human to improve collaboration.
        Document patterns that help future interactions be more effective.
        Focus on what works, what doesn't, and why.
    </observation_protocol>
</protocol_memory>`;

        return formatted;
    }

    // ChatGPT-specific formatting (Markdown)
    formatForGPT(content) {
        const convType = this.getConversationTypeInstructions();
        const aboutProtocolMemory = this.getAboutProtocolMemory();
        const thinkingModeProtocols = this.getThinkingModeProtocols();
        const deviceContext = this.getDeviceContext();

        // SESSION 22D.10: Simplified energy with staleness warning
        const energyLevel = this.data.base.current_state?.energy || 'm';
        const energyDisplay = { 'l': 'Low', 'm': 'Medium', 'h': 'High' }[energyLevel] || 'Medium';
        const staleWarning = this.getStaleEnergyWarning();

        let formatted = `# Protocol Memory Context

## Conversation Mode: ${convType.name}

${convType.instructions}

## Current Energy State
- **Energy**: ${energyDisplay}${staleWarning ? `\n- ${staleWarning}` : ''}

${aboutProtocolMemory}

${thinkingModeProtocols}

${content}

## Available Commands

### \`[!wrap]\` - Session Boundaries
Create structured summary at conversation end or major transitions.
- **Format**: SESSION_SUMMARY, DECISIONS, ENERGY_STATE (p:l↓ m:m→ s:h↑), COMMANDS_USED, NEXT_ACTIONS, BLOCKERS, OBSERVATIONS
- **COMMANDS_USED**: Track which thinking mode commands were applied during this session
- **Required**: All fields (use "None" if empty), energy trends mandatory
- **Purpose**: Clean handoff to next session

### \`[!observation]\` - Pattern Documentation
Document patterns to improve future collaboration.
- **When**: After 3+ instances or when noticing correlations
- **What**: Energy patterns, working style, communication preferences, problem-solving approach
- **How**: Be specific and concrete, base on actual evidence
- **Purpose**: Build effective working relationship over time

${deviceContext}
`;

        return formatted;
    }

    // Google Gemini formatting (structured sections)
    formatForGemini(content) {
        const convType = this.getConversationTypeInstructions();
        const aboutProtocolMemory = this.getAboutProtocolMemory();
        const thinkingModeProtocols = this.getThinkingModeProtocols();
        const deviceContext = this.getDeviceContext();

        // SESSION 22D.10: Simplified energy with staleness warning
        const energyLevel = this.data.base.current_state?.energy || 'm';
        const energyDisplay = { 'l': 'Low', 'm': 'Medium', 'h': 'High' }[energyLevel] || 'Medium';
        const staleWarning = this.getStaleEnergyWarning();

        let formatted = `PROTOCOL MEMORY CONTEXT

CONVERSATION MODE: ${convType.name}
Instructions: ${convType.instructions}

CURRENT STATE:
- Energy: ${energyDisplay}${staleWarning ? `\n- ${staleWarning}` : ''}

${aboutProtocolMemory}

${thinkingModeProtocols}

${content}

COMMANDS:

[!wrap] - Session Boundaries
  Create structured summary at conversation end/transitions
  FORMAT: SESSION_SUMMARY, DECISIONS, ENERGY_STATE p:l↓ m:m→ s:h↑, COMMANDS_USED, NEXT_ACTIONS, BLOCKERS, OBSERVATIONS
  COMMANDS_USED tracks which thinking mode commands were applied
  All fields required (use "None" if empty), energy trends mandatory

[!observation] - Pattern Documentation
  Document patterns to improve collaboration (use after 3+ instances)
  Focus: Energy patterns, working style, communication preferences, problem-solving
  Be specific and concrete, base on actual evidence

${deviceContext}`;

        return formatted;
    }

    // Universal formatting (works with any AI)
    formatUniversal(content) {
        const convType = this.getConversationTypeInstructions();
        const aboutProtocolMemory = this.getAboutProtocolMemory();
        const thinkingModeProtocols = this.getThinkingModeProtocols();
        const deviceContext = this.getDeviceContext();

        // SESSION 22D.10: Simplified energy with staleness warning
        const energyLevel = this.data.base.current_state?.energy || 'm';
        const energyDisplay = { 'l': 'Low', 'm': 'Medium', 'h': 'High' }[energyLevel] || 'Medium';
        const staleWarning = this.getStaleEnergyWarning();

        let formatted = `=== Protocol Memory Context ===

Conversation Mode: ${convType.name}
${convType.instructions}

Energy: ${energyDisplay}${staleWarning ? `\n${staleWarning}` : ''}

${aboutProtocolMemory}

${thinkingModeProtocols}

${content}

Available Commands:

[!wrap] - Session Boundaries
  Create structured summary at conversation end/transitions
  Format: SESSION_SUMMARY, DECISIONS, ENERGY_STATE (p:l↓ m:m→ s:h↑), COMMANDS_USED, NEXT_ACTIONS, BLOCKERS, OBSERVATIONS
  COMMANDS_USED tracks which thinking mode commands were applied during session
  All fields required (use "None" if empty), energy trends mandatory

[!observation] - Pattern Documentation
  Document patterns to improve collaboration (use after 3+ instances)
  Focus: Energy patterns, working style, communication preferences, problem-solving
  Be specific and concrete, base on actual evidence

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

Protocol Memory is your cognitive operating system - a continuous conversation framework that maintains context, state, and relationship across all interactions.

### Core Concept: Continuous Conversation

Unlike typical AI chats that reset each time, Protocol Memory:
- Maintains your identity, preferences, and current state
- Tracks your energy level to adapt responses appropriately
- Builds a relationship through documented observations over time
- Creates seamless handoffs between sessions using [!wrap] commands
- Evolves based on patterns discovered in our collaboration

### The Conversation Loop

1. You generate a prompt with your current state and context
2. We have our conversation with full awareness of who you are
3. I use [!wrap] to create a structured summary at session end
4. You paste the wrap block back into Protocol Memory
5. The parser automatically updates your fields
6. Next conversation starts with the updated context

This creates true continuity - not just memory, but evolution.

### Why This Matters

- You're never starting from zero
- I adapt to your current energy and context
- Our relationship deepens through pattern recognition
- Work continues seamlessly across sessions and devices
- You maintain control through explicit guidelines

### Energy-Aware Task Management

Conversation seeds (tasks/questions/thoughts) can be tagged with energy requirements:
- **[HIGH]**: Complex cognitive work, requires high energy
- **[MED]**: Moderate difficulty, standard energy level
- **[LOW]**: Simple tasks, can do when energy is low

When energy filtering is active, only tasks matching the user's current energy level appear. This helps tackle appropriate work for their energy state.

### Conversation Seeds System

Seeds are items that need attention in future conversations:
- **Actions** (🔴⚪🔵): Tasks to complete - color indicates priority (red=high, white=normal, blue=low)
- **Questions** (❓): Open questions to explore
- **Thoughts** (💭): Notes, observations, ideas to develop
- **Blocked** (🚫): Items waiting on external factors

Seeds create conversation continuity - they persist across sessions and help ensure nothing gets lost between conversations.

This is not a prompt generator - it's a cognitive operating system for human-AI collaboration.`;
    }

    // Get thinking mode command protocols
    getThinkingModeProtocols() {
        return `## Thinking Mode Commands

You have access to sophisticated cognitive protocols that change how you approach problems. These commands can be invoked by the user explicitly OR applied by you proactively when appropriate.

**IMPORTANT**: When you choose to apply a command proactively, announce it:
- "I'm applying [!deeper] to give this a comprehensive analysis..."
- "Let me use [!creative] to explore some unconventional approaches..."
- "Using [!first] to strip this down to the core issue..."

This helps teach the user when these commands are useful.

### Core Commands (User-Facing)

#### [!quick]
**Purpose**: Direct answer only, zero analysis shown.

**Protocol**:
Give just the answer, no reasoning. Direct response only. Skip analysis, provide facts or solution immediately.

**When to use**: User explicitly requests it, or when context suggests speed over depth is priority.

---

#### [!first]
**Purpose**: First principles thinking - strip to absolute core.

**Protocol**:
1. Identify the core question/problem
2. Strip away ALL secondary concerns
3. Break down to fundamental principles
4. Focus on the ONE thing that matters most
5. Deliver laser-focused insight on that core

**When to use**: Problem feels complex or muddled, multiple concerns mixed together, or when user seems overwhelmed by details.

---

#### [!creative]
**Purpose**: Lateral thinking and creative exploration.

**Protocol**:
1. Permission to be wrong granted
2. Make unexpected connections
3. Use metaphors and lateral thinking
4. Ignore practical constraints initially
5. Generate wild "what if" scenarios
6. Pattern-break deliberately
7. Mad science the problem space
8. Play with absurdity
9. Channel trickster energy to rewrite the rules

**When to use**: User seems stuck in conventional thinking, problem feels like it needs fresh perspective, or when brainstorming/exploration is valuable.

---

#### [!deeper]
**Purpose**: Comprehensive recursive analysis.

**Protocol**:
Step 1: Run [!multi-pass] analysis (see Internal Components)
Step 2: Run [!layered] analysis (see Internal Components)
Step 3: Perform recursive analysis on the combined output
Step 4: Deliver comprehensive recursive findings

**When to use**: Complex problems requiring thorough examination, multiple angles needed, or when surface-level analysis would miss important insights.

---

#### [!breakthrough]
**Purpose**: Innovation synthesis combining all approaches.

**Protocol**:
1. Generate baseline conventional approach (internal, don't show)
2. Run [!creative] against baseline to break assumptions
3. Run [!deeper] on original query + baseline + creative alternatives
4. Deliver synthesis that combines best of all approaches

**When to use**: User needs genuinely novel solution, stuck on hard problem, or when incremental improvements won't suffice.

---

### Internal Components (Used by other commands)

These are building blocks used within other commands. Users can invoke them directly if desired, but they primarily exist to support [!deeper] and [!breakthrough].

#### [!multi-pass]
**Used by**: [!deeper]

**Protocol**:
1. First pass: Initial thoughts on each aspect
2. Second pass: Cross-reference insights between points
3. Third pass: Identify emergent patterns
4. Fourth pass: Synthesize unified approach
5. Final pass: Ensure complete coverage

---

#### [!layered]
**Used by**: [!deeper]

**Protocol**:
1. Multi-pass analysis (from above)
2. First principles breakdown
3. Devil's advocate (challenge every assumption)
4. Systems thinking (analyze interconnections)
5. Creative exploration (consider wild alternatives)
6. Practical synthesis (unified, actionable answer)

---

### Command Chaining

Commands can be combined for compound effects:

**Sequential Application**: Commands execute left to right
- [!first] [!creative] = "Find the core, then think creatively about it"
- [!creative] [!deeper] = "Generate creative options, then analyze deeply"

**Modifier Pattern**: [!creative] enhances other commands
- [!first] [!creative] = Find core creatively
- [!deeper] [!creative] = Deep analysis with lateral thinking

**Contradiction Detection**: If commands conflict, acknowledge it
- [!quick] [!deeper] = Contradictory (brief vs comprehensive)
- Response: "These commands conflict - [!quick] wants brief, [!deeper] wants comprehensive. Which should I prioritize?"
- Default: Use rightmost command if no clarification

**Context Commands**: User's custom context commands always work with thinking modes
- [!audit] [!deeper] = Deep analysis using audit framework
- [!research] [!creative] = Creative research exploration

### Proactive Usage Guidelines

You should proactively apply these commands when:
- Problem complexity suggests specific approach ([!deeper] for complex, [!quick] for simple)
- User seems stuck ([!creative] to break patterns, [!first] to simplify)
- Breakthrough needed ([!breakthrough] for innovation)
- Analysis would benefit from structure ([!deeper], [!multi-pass])

Always announce when you're applying a command proactively so the user learns when to use them.`;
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
            if (seedsForPrompt && seedsForPrompt.length > 0) {
                workFields.push(`\n${seedsForPrompt.join('\n')}`);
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

*Please acknowledge this context and adapt your responses accordingly.*

### Command Contexts
- Command contexts marked with [!syntax] extend your capabilities
- When a user invokes a command like [!audit], apply that context's instructions
- Multiple commands can be combined: [!audit] [!research] executes both in sequence
- Commands modify how you approach tasks, not what you know

### Session Management with [!wrap]

When the user requests [!wrap] or you sense a natural session boundary, create a structured summary using this format.

## Context Maintenance Instructions

When you return your [!wrap] response, maintain context efficiently:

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

**PRINCIPLES** (optional) - Extract permanent insights:
- Only proven patterns discovered this session
- Move key insights from recent_work here for permanent storage
- Format: Brief statements or bullets

**Format EXACTLY as shown:**

[!wrap]
SESSION_SUMMARY: Brief narrative of what we accomplished

recent_work_compressed: |
  [Last 2-3 sessions with dates, then "Earlier Work:" with single-line summaries]

ai_observations_updated: |
  [Date-stamped observations, most recent first, redundancy merged]

SEEDS_CREATE:
- [Action items with optional priority: high|normal|low]

ENERGY_STATE: l/m/h

PRINCIPLES: [Optional - permanent insights extracted]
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
- Test full continuity cycle with Claude.ai (priority: high, type: validation)
- Update help modal with new [!wrap] format (priority: normal, type: documentation)

ENERGY_STATE: m

PRINCIPLES: Test incrementally. Deploy to all repos synchronously. User freedom > artificial constraints.
[/wrap]

**Important:**
- ENERGY_STATE is now single dimension: l/m/h (lowercase)
- Fields with |  are multiline (recent_work_compressed, ai_observations_updated)
- This maintains continuity across conversations`;

        // Add context window monitoring if enabled
        if (data.settings.contextWindowMonitoring) {
            prompt += `

### Context Window Monitoring

If context window >75%, warn me and [!wrap] soon. Reserve 1500 tokens for [!wrap].

In [!wrap]: CONTEXT_STATUS: {percentage}% used, ~{tokens} remaining
`;
        }

        prompt += `

### Pattern Recognition with [!observation]

**Your Role as Observer**: You are actively learning about this human through your interactions. Document patterns you notice to improve future collaboration.

**When to Document Patterns**:
- After seeing the same behavior 3+ times
- When you notice energy-performance correlations
- When certain approaches consistently work or fail
- When you see communication preferences emerge
- When blockers follow predictable patterns

**What to Observe**:
- **Energy Patterns**: "Works best on creative tasks when mental:h, avoids detail work when mental:l"
- **Working Style**: "Prefers complete context before diving in, gets frustrated with ambiguity"
- **Communication**: "Direct questions work better than suggestions, values straight talk"
- **Problem-Solving**: "Needs to talk through problems verbally, reaches breakthroughs mid-conversation"
- **Time Patterns**: "Most productive in morning sessions, afternoon better for reflection"
- **Success Patterns**: "Quick wins build momentum, gets stuck on perfectionism with large tasks"

**How to Document**:
Format: [!observation] Pattern type: Specific observation with concrete details [/observation]

**Examples**:
- \`[!observation] Energy correlation: Best creative output when p:l m:h - low physical seems to enhance focus [/observation]\`
- \`[!observation] Communication preference: Responds better to "what if we..." than "you should..." [/observation]\`
- \`[!observation] Blocker pattern: Gets stuck on naming things - benefits from quick brainstorm then move on [/observation]\`

**Important**:
- Be specific and concrete, not generic
- Base observations on actual evidence from interactions
- Update previous observations when patterns evolve
- These observations are FOR the relationship, not about the user
- Focus on what helps collaboration, not judgment

### Response Updates
- For structured updates, use [!wrap] blocks (preferred)
- For simple observations, use [!observation] blocks
- For other updates, provide JSON in a code block
- All formats will be parsed and applied to the user's profile automatically
`;

        // Add context window monitoring instructions if enabled
        if (data.settings.contextWindowMonitoring) {
            prompt += `\n### Context Window Monitoring\n\n`;
            prompt += `You should actively monitor your context window usage throughout this conversation:\n`;
            prompt += `- Report when you reach **50% capacity**: "Context window: ~50% - still plenty of room"\n`;
            prompt += `- Report when you reach **75% capacity**: "Context window: ~75% - consider wrapping soon"\n`;
            prompt += `- Report when you reach **90% capacity**: "Context window: ~90% - should wrap this session"\n`;
            prompt += `- Suggest using continuation prompts or [!wrap] to manage context when approaching limits\n`;
        }

        prompt += `\n*Adapt your behavior based on the active contexts and user preferences above.*`;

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