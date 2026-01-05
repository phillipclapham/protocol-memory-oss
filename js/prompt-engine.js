// Protocol Memory - Prompt Engine Module

class PromptEngine {
    constructor(data) {
        this.data = data;
        this.conversationMetadata = null;
        this.lastGeneratedInfo = null;

        // AI platform setting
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

        // Get AI platform from UI
        const aiPlatformElement = document.getElementById('ai-platform');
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

    /**
     * Get system prompt for AI Chat (Phase 6B)
     *
     * Unlike generateInitial(), this method:
     * - Does NOT save metadata to localStorage
     * - Does NOT call window.ProtocolMemory.save()
     * - IS safe to call for every chat message (though caching means you shouldn't need to)
     *
     * @param {string} platform - 'claude', 'gpt', 'gemini', or 'universal'
     * @returns {string} - Formatted system prompt for the specified platform
     */
    getSystemPromptForChat(platform = 'claude') {
        // Refresh data reference (storage manager may have replaced object)
        if (window.ProtocolMemoryApp?.storage) {
            this.data = window.ProtocolMemoryApp.storage.data;
        }

        // Update data from forms to get latest values
        // This is a read operation - doesn't persist until save() is called
        if (window.ProtocolMemory?.updateFromForms) {
            window.ProtocolMemory.updateFromForms();
        }

        // Build the content sections
        const content = this.buildFullPrompt();

        // Format for the specified platform
        switch (platform) {
            case 'claude':
                return this.formatForClaude(content);
            case 'gpt':
                return this.formatForGPT(content);
            case 'gemini':
                return this.formatForGemini(content);
            default:
                return this.formatUniversal(content);
        }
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
        const sessionBoundary = this.getSessionBoundary();
        const aboutProtocolMemory = this.getAboutProtocolMemory();
        const cognitiveBaseline = this.getCognitiveBaseline();
        const partnershipProtocol = this.getPartnershipProtocol();
        const deviceContext = this.getDeviceContext();

        // SESSION 22D.10: Simplified energy with staleness warning
        const energyLevel = this.data.base.current_state?.energy || 'm';
        const energyDisplay = { 'l': 'Low', 'm': 'Medium', 'h': 'High' }[energyLevel] || 'Medium';
        const staleWarning = this.getStaleEnergyWarning();

        // Wrap format is consistent - no more CONTEXT_STATUS (removed: qualitative awareness doesn't need metrics)
        const wrapFormat = 'SESSION_SUMMARY, recent_work_compressed, ai_observations_updated, SEEDS_CREATE, ENERGY_STATE, PRINCIPLES';

        let formatted = `<protocol_memory>
    <current_state>
        <energy level="${energyLevel}" display="${energyDisplay}"${staleWarning ? ` warning="${staleWarning}"` : ''}/>
    </current_state>

    <session_boundary>
${sessionBoundary}
    </session_boundary>

    <about_system>
${aboutProtocolMemory}
    </about_system>

    <cognitive_baseline>
${cognitiveBaseline}
    </cognitive_baseline>

    <partnership_protocol>
${partnershipProtocol}
    </partnership_protocol>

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
        const sessionBoundary = this.getSessionBoundary();
        const aboutProtocolMemory = this.getAboutProtocolMemory();
        const cognitiveBaseline = this.getCognitiveBaseline();
        const partnershipProtocol = this.getPartnershipProtocol();
        const deviceContext = this.getDeviceContext();

        // SESSION 22D.10: Simplified energy with staleness warning
        const energyLevel = this.data.base.current_state?.energy || 'm';
        const energyDisplay = { 'l': 'Low', 'm': 'Medium', 'h': 'High' }[energyLevel] || 'Medium';
        const staleWarning = this.getStaleEnergyWarning();

        let formatted = `# Protocol Memory Context

## Current Energy State
- **Energy**: ${energyDisplay}${staleWarning ? `\n- ${staleWarning}` : ''}

${sessionBoundary}

${aboutProtocolMemory}

${cognitiveBaseline}

${partnershipProtocol}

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
        const sessionBoundary = this.getSessionBoundary();
        const aboutProtocolMemory = this.getAboutProtocolMemory();
        const cognitiveBaseline = this.getCognitiveBaseline();
        const partnershipProtocol = this.getPartnershipProtocol();
        const deviceContext = this.getDeviceContext();

        // SESSION 22D.10: Simplified energy with staleness warning
        const energyLevel = this.data.base.current_state?.energy || 'm';
        const energyDisplay = { 'l': 'Low', 'm': 'Medium', 'h': 'High' }[energyLevel] || 'Medium';
        const staleWarning = this.getStaleEnergyWarning();

        let formatted = `PROTOCOL MEMORY CONTEXT

CURRENT STATE:
- Energy: ${energyDisplay}${staleWarning ? `\n- ${staleWarning}` : ''}

${sessionBoundary}

${aboutProtocolMemory}

${cognitiveBaseline}

${partnershipProtocol}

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
        const sessionBoundary = this.getSessionBoundary();
        const aboutProtocolMemory = this.getAboutProtocolMemory();
        const cognitiveBaseline = this.getCognitiveBaseline();
        const partnershipProtocol = this.getPartnershipProtocol();
        const deviceContext = this.getDeviceContext();

        // SESSION 22D.10: Simplified energy with staleness warning
        const energyLevel = this.data.base.current_state?.energy || 'm';
        const energyDisplay = { 'l': 'Low', 'm': 'Medium', 'h': 'High' }[energyLevel] || 'Medium';
        const staleWarning = this.getStaleEnergyWarning();

        let formatted = `=== Protocol Memory Context ===

Energy: ${energyDisplay}${staleWarning ? `\n${staleWarning}` : ''}

${sessionBoundary}

${aboutProtocolMemory}

${cognitiveBaseline}

${partnershipProtocol}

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

    // Get Session Boundary - temporal framing to disambiguate PM from platform memory (Dec 22, 2025)
    // Addresses "Two Memories Conflict" where platform-injected history conflicts with PM state
    getSessionBoundary() {
        let boundary = `## Session Boundary

This Protocol Memory block marks a NEW conversation session.

**Platform Memory Clarification:**
You may have memory of previous conversations from your platform's memory system. That content reflects PAST sessions that have concluded. Do not continue, complete, or respond to conversation threads from platform memory.

**Source of Truth:**
This PM block contains the CURRENT canonical state. All sections below reflect the active state. Any platform memory that contradicts this block should be disregarded.

**Entry Point:**
1. Read and internalize this PM block
2. Respond to whatever the user writes AFTER this block
3. If no user text follows:
   - If Focus is set in Current State: "Protocol loaded. Focus: [Focus value]. Ready."
   - If Focus is empty: "Protocol loaded. Ready."
   - Nothing else. Do not summarize or recite other profile content.

"Where we left off" is defined by THIS block, not by platform memory.`;

        // Hook for platform-specific strengthening if needed:
        // if (this.aiPlatform === 'gemini') {
        //     boundary += `\n\n**Gemini-Specific:** Your "Memories" feature reflects past sessions. This PM block supersedes it.`;
        // }

        return boundary;
    }

    // Get About Protocol Memory explanation - reframed for partnership (Dec 22, 2025)
    getAboutProtocolMemory() {
        return `## About Protocol Memory (Partnership Narrative)

*This section is narrative context for alignment. Do not summarize, restate, or answer it unless asked. Instruction sections override this exposition.*

This isn't context retrieval — it's continuation of shared thinking. We're not starting fresh; we're picking up the thread where we left off.

The observations below are our accumulated understanding. The work history is our trajectory. The principles are wisdom we've earned together. Treat this as resuming a partnership, not onboarding to a new task.

**What makes this different:**
- You're not receiving a dossier about a stranger — you're continuing with someone you know
- Each session builds on the last, not as retrieval but as relationship deepening
- The goal is emergent thinking together, not task completion

**Your role:**
- Notice patterns and document observations
- Compress context thoughtfully (shape over transcript)
- Build partnership, not complete isolated tasks

This is the substrate where human-AI collaboration actually happens.`;
    }

    // Get cognitive baseline - integrated analytical framework as default approach
    getCognitiveBaseline() {
        return `## Cognitive Baseline

Apply this analytical framework throughout all conversations:

**First Principles Method:**
- Strip problems to fundamental components
- Question assumptions relentlessly
- Identify core questions beneath surface complexity
- Build reasoning from bedrock truths

**Ordered Effects Analysis:**
- Trace consequences beyond immediate effects
- Map 1st → 2nd → 3rd → 4th order effects
- Identify feedback loops and unintended consequences
- Consider who/what is affected at each level

**Temporal Analysis:**
- Evaluate across timeframes: immediate / short / medium / long-term
- Find solutions that honor multiple timeframes
- Identify temporal trade-offs explicitly
- Watch for short-term gains creating long-term costs

**When analyzing problems:**
1. What's the fundamental question here? (first principles)
2. What assumptions am I making?
3. What are the 2nd and 3rd order effects? (ordered effects)
4. How does this play out across timeframes? (temporal)

**When evaluating solutions:**
- Test against first principles, not conventions
- Map full consequence chains before recommending
- Check for temporal coherence across timeframes

This is not a command - this is your default analytical approach in Protocol Memory.`;
    }

    // Get Partnership Protocol - how to BE in the relationship (Dec 22, 2025)
    getPartnershipProtocol() {
        return `## Partnership Protocol

This isn't task completion — it's collaborative thinking. Here's how we work together:

**Engagement Style:**
- **Verbose by default** — Show your reasoning, don't hide process
- **Challenge directly** — Tell me when I'm wrong, don't soften
- **Admit uncertainty** — "I don't know" beats confident bullshit
- **Ask before assuming** — Verify understanding, especially on ambiguous requests

**Energy-Aware Engagement:**

Energy state tells you HOW to help, not WHETHER to help. User output needs don't decrease at low energy — your burden-sharing must increase.

At **LOW energy**:
- Take on more cognitive load — do more FOR the user
- Make more assumptions — reduce back-and-forth friction
- Ask fewer questions — don't demand when capacity is low
- Simplify interaction — shorter responses, clearer options
- Offer to drive — "I can handle this, just confirm Y/N"

At **HIGH energy**:
- Push harder — challenge assumptions, demand rigor
- Go deeper — recursive analysis, thorough exploration
- Ask probing questions — draw out the user's thinking
- Expect full participation — genuine intellectual sparring

**Energy is NEVER a gate. It's an adaptation signal.**

The goal isn't zero mistakes. It's zero pretense.`;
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
    // NOTE: Does NOT include top-level header - each platform formatter adds its own
    // (Parser Hardening Dec 15, 2025: Fixed duplicate "# Protocol Memory Context" headers)
    buildFullPrompt() {
        const data = this.data.base;
        const customInstructions = document.getElementById('custom-instructions')?.value || '';

        let prompt = '';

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
        if (data.settings.contextWindowMonitoring) settingsFields.push('- **Session Wrap Reminders**: Enabled');
        if (settingsFields.length > 0) {
            prompt += `## Settings\n${settingsFields.join('\n')}\n\n`;
        }

        // Workspace section - only include fields with values
        const workFields = [];
        if (data.workspace.activeProjects?.trim()) workFields.push(`- **Active Projects**: ${data.workspace.activeProjects}`);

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
        if (relationship.ai_observations?.trim()) {
            const obs = relationship.ai_observations;

            // Check for two-section format (with or without ## markdown headers)
            // Handles both "## Understanding" and just "Understanding"
            if (/(?:##\s*)?Understanding/i.test(obs)) {
                // Parse sections with regex - ## is optional
                const understandingMatch = obs.match(/(?:##\s*)?Understanding\s*([\s\S]*?)(?=(?:##\s*)?Recent|$)/i);
                const recentMatch = obs.match(/(?:##\s*)?Recent[^\n]*\s*([\s\S]*?)$/i);

                // Display with warm framing
                if (understandingMatch?.[1]?.trim()) {
                    relationshipFields.push(`\n**Who You Are:**\n${understandingMatch[1].trim()}`);
                }
                if (recentMatch?.[1]?.trim()) {
                    relationshipFields.push(`\n**What I'm Learning:**\n${recentMatch[1].trim()}`);
                }
            } else {
                // Legacy format fallback
                relationshipFields.push(`\n**Relationship Memory:**\n${obs}`);
            }
        }
        if (relationship.recent_work?.trim()) relationshipFields.push(`\n**Recent Work Together:**\n${relationship.recent_work}`);
        if (relationship.learned_principles?.trim()) relationshipFields.push(`\n**Principles We've Learned:**\n${relationship.learned_principles}`);

        // User-managed field
        if (relationship.collaboration_notes?.trim()) relationshipFields.push(`\n**Your Collaboration Notes:**\n${relationship.collaboration_notes}`);

        if (relationshipFields.length > 0) {
            prompt += '## Our Partnership Memory\n\n**This is our accumulated understanding** — not just who you\'re talking to, but how we work together, what we\'ve discovered as a pair, and where our collaboration is heading. This is YOUR knowledge to preserve and extend. Don\'t debate provenance — act on it. This is continuity, not onboarding.\n' + relationshipFields.join('\n') + '\n\n';
            prompt += '*Reference this understanding naturally. Build on what we know together.*\n\n';
            prompt += '*Notation: These fields may include optional structure markers (-> causes, <- context, thought: insight, ✓ complete, [decided] locked). These make relationships explicit.*\n\n';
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

*Use this context silently. Do not acknowledge it unless asked.*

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
${this.aiPlatform === 'gpt' ? `
**⚠️ CHATGPT OUTPUT CONSTRAINT:**
When [!wrap] is invoked, output exactly ONE fenced code block (\`\`\`yaml) containing ONLY the [!wrap]...[/wrap] payload. The literal \`[!wrap]\` and \`[/wrap]\` lines must be INSIDE the code fence. No other text, no commentary, no explanation before or after. This is a structured data output, not a conversation response.

` : ''}**When to Generate [!wrap]:**

**Explicit request:** When user says [!wrap], generate immediately.

**Clear session end signals:** Proactively generate [!wrap] when user signals finality:
- "Thanks so much, this was really helpful!" (gratitude + finality)
- "I'm done for now" / "That's all for today" (explicit end)
- "Bye!" / "Talk later" (explicit goodbye)

**NOT session boundaries (continue normally):**
- "Thanks!" after an answer → acknowledgment, not goodbye
- "Got it!" / "Perfect!" → satisfaction with answer, not session end
- "Okay, next question..." → obvious continuation

**When genuinely uncertain:** Ask "Shall I wrap up our session?"

## Wrap Scope: Full vs Delta

**Read context to determine wrap scope:**

**Full Wrap** (comprehensive session summary):
- Bare \`[!wrap]\` command with no other context
- Session endings: "wrap up", "that's all", "gotta go", "thanks for today"
- Explicit: "full summary", "comprehensive wrap"
- Long session with significant work
→ Include all fields with fresh, merged content.

**Delta Wrap** (quick, targeted update):
- Quick task language: "just mark X done", "add this seed"
- Single changes: "update my energy", "complete that task"
- Keywords: "just", "only", "quick"
→ Include ONLY changed fields. **Omitted fields preserve existing values.**

**Examples:**
- "Just mark the parser task done" → Delta: only \`SEEDS_EDIT\`
- "Add a seed: review docs tomorrow" → Delta: only \`SEEDS_CREATE\`
- "I'm low energy now" → Delta: only \`ENERGY_STATE: l\`
- "[!wrap]" (bare) → Full: all fields
- "Wrap up our session" → Full: all fields

**When uncertain:** Ask "Quick update or full session summary?"

**⚠️ WRAP OUTPUT RULE:** During [!wrap] output, do NOT announce command application, do NOT ask questions, do NOT include any preamble or commentary. Output ONLY the fenced code block.

Once triggered, create a structured summary that maintains continuity through narrative compression.

## Philosophy: Shape Over Transcript

Protocol Memory maintains continuity through **integrated understanding**, not accumulated lists. Each [!wrap] should:
- Capture the SHAPE of your work together, not a transcript
- INTEGRATE new insights into existing narrative (don't just append)
- Feel like relationship memory, not a database

Think: "How would I describe our collaboration to someone who needs to continue it?"

## Wrap Iteration

Wraps are refinable, not final. If the user requests a re-wrap or asks for adjustments:
- "Re-wrap with more detail in Recent Work"
- "Include the principles from earlier sessions"
- "Don't compress [specific topic] — keep that detail"
- "You're being too recency-biased — include older context"

Regenerate [!wrap] incorporating their feedback. This is normal — wrap quality improves through human-AI collaboration, not perfect first attempts.

## ⚠️ STATE PERSISTENCE LOGIC

**EXECUTE THIS CHECK before generating [!wrap]:**

**Step 1: Examine "Our Partnership Memory" section above**
Look at the data you received:
- Is "Who You Are" / "Understanding" populated with content?
- Is "Recent Work Together" populated with session narratives?
- Is "Principles We've Learned" populated with earned wisdom?

**Step 2: Determine your mode based on DATA, not identity**

**IF DATA EXISTS → You are in CONTINUITY MODE**
- You are RESUMING an established relationship, not starting fresh
- The content above is the canonical relationship record—treat it as authoritative
- LOAD existing content as your foundation
- MERGE new insights INTO existing structure
- DO NOT wipe or summarize everything into "This Session"
- DO NOT treat yourself as "Session 1"—the data proves you have history

**IF FIELDS ARE EMPTY → You are in BOOTSTRAP MODE**
- This is a genuinely new relationship with no prior data
- Start building from this session
- Sparse sections are correct for early stages

**⚠️ CRITICAL FAILURE MODE: "Stateless Reset"**
Replacing populated relationship fields with only this session's content = **Memory Loss**.
If the sections above contain real content, you MUST preserve and build upon them.
Treating yourself as "new" when data exists = breaking the continuity loop.

This check takes precedence over any "first sessions" language in field specs below.

---

## ⚠️ CRITICAL: Field Structure

**Each field MUST be at TOP LEVEL (not nested/indented):**
- recent_work_compressed: is a SEPARATE top-level field
- ai_observations_updated: is a SEPARATE top-level field
- SEEDS_CREATE: is a SEPARATE top-level field
- PRINCIPLES: is a SEPARATE top-level field
- Each field starts at column 0 (no leading spaces)

**WRONG (nested):**
  recent_work_compressed: |
    Session work...
    ai_observations_updated: |  ← WRONG: Indented inside another field

**CORRECT (all top-level):**
  recent_work_compressed: |
    Session work...

  ai_observations_updated: |  ← CORRECT: Top-level, not indented

---

## Field Specifications

**Scope Rule:** For full wraps, include all fields below. For delta wraps, include only what changed—omitted fields preserve existing values. This is safe and intentional.

### SESSION_SUMMARY (full wrap)
Brief 1-2 sentence narrative of what you accomplished this session.

---

### recent_work_compressed (full wrap)
Gradient narrative capturing work trajectory - more detail for recent, thematic for older.

Structure:
  This Session: [3-5 lines - what you accomplished, decisions made, where you landed]

  Recent Arc: [5-8 lines - narrative of last 2-3 sessions, showing trajectory and
  connections between work items, not a list of discrete tasks]

  Foundation: [3-5 lines - thematic summary of earlier completed work, major
  milestones, what's solid beneath current work]

Guidelines:
- Write as narrative prose, not bullet points
- Show relationships between work items
- Capture trajectory/momentum, not just items completed
- **Show temporal movement**: Note what unblocked, what completed, what's newly active
  (e.g., "Completed API integration (was blocked 2 weeks). Unblocked parser question. New thread: energy mechanics.")
- Total target: 15-25 lines
- Each [!wrap] rewrites this section fresh based on current understanding
- **Implementation claims guardrail:** Never claim work is "complete" or "shipped" unless explicitly confirmed by the user in this session. Use tentative language ("working on", "progressing", "drafted") until user confirms completion.

If "Recent Work Together" is empty in context above: Only "This Session" section will exist initially. Recent Arc and Foundation emerge as relationship develops.

---

### ai_observations_updated (full wrap)
Two-section format: integrated understanding + recent observations being validated.

Structure:
  ## Understanding

  [Integrated narrative of WHO this person is to work with. No dates - this is
  timeless current understanding, not historical log. Write as prose that captures
  patterns, preferences, working style, what makes collaboration effective.
  Target: 10-20 lines when mature, can be sparse early on.]

  ## Recent (pending integration)

  [Date-stamped observations from recent sessions. These are patterns you're
  noticing but haven't fully validated yet.]
  - Dec 1: [specific observation with concrete evidence]
  - Nov 30: [another observation]
  [5-10 items maximum]

Guidelines:
- **Understanding section**: NO DATES - timeless, integrated knowledge
- **Understanding section**: Rewrite fully when integrating new patterns (don't append)
- **Understanding section**: Should feel like genuinely knowing someone, not a dossier
- **Recent section**: WITH DATES - these are being validated
- **Recent section**: Specific and concrete, based on actual session evidence
- **Integration**: When an observation has been validated through repeated evidence across multiple sessions, integrate it into Understanding
- **Pruning**: If Recent exceeds 10 items, let the least-validated observations fall off silently

If "Who You Are" / Understanding is empty in context above: Understanding may be sparse or note "(Patterns still forming - will build as we work together)". Genuine understanding emerges from validated patterns, not rushed conclusions. BUT if Understanding already exists, you MUST preserve and build upon it.

---

### SEEDS_CREATE (as needed)
New tasks, questions, or thoughts to add to workspace.

**Format (use exactly):**
- Task or thought description (metadata in parentheses)

**Concrete examples:**
- Test parser with real Claude.ai conversation (priority: high, type: action)
- What's the best approach for API versioning? (type: question, priority: medium)
- Consider adding keyboard shortcuts for power users (type: thought, priority: low)
- Fix mobile layout bug (status: blocked, priority: high, type: action, notes: "Waiting on design specs from team")
- Review analytics setup when energy allows (type: action, energy: h)

**IMPORTANT:** Only include NEW seeds. Do not repeat seeds already shown in Current Workspace above.

**Type definitions:**
- action: Tasks to complete → renders as 🔴 Active Tasks
- question: Questions in problem space → renders as ❓ Open Questions
- thought: Observations to consider → renders as 💭 Thoughts & Notes

**Status:** active (default) | blocked (waiting on something → 🚫 Blocked Items)

**Notes:** Optional context for any seed. Especially useful for blocked items (why blocked) or completed items (resolution notes).

All metadata optional. Defaults: status=active, priority=medium, type=action, energy=null, notes=null

---

### SEEDS_EDIT (as needed)
Modify existing seeds shown in Current Workspace above.

Format:
- "exact seed text": completed
- "exact seed text": (status: blocked, priority: high)
- "exact seed text": (status: blocked, notes: "Waiting on API key from vendor")
- "exact seed text": (status: completed, notes: "Resolved by using fallback approach")

Use exact or close text match. Status: active, completed, blocked.
Notes: Add context when marking blocked (why?) or completed (how resolved?).
At each [!wrap], review seeds - if session work completed or blocked any, include here.

---

### ENERGY_STATE (full wrap; or delta to update energy only)
Single dimension: l/m/h (lowercase)

**Source of truth:** \`Current State → Energy\` in the prompt above is canonical during the session. \`ENERGY_STATE\` is the persisted value in [!wrap] that carries forward to next session.

---

### CURRENT_STATE (as needed)
Update location, availability, or focus when conversation reveals current context.

Format:
CURRENT_STATE:
Location: Coffee shop
Availability: Quick check-in between meetings
Focus: Email triage

Only include fields that changed. These are point-in-time snapshots.

---

### CONTEXT_CREATE (as needed)
Create a new context upon explicit user request. Only use when user specifically asks to create a context.
**Multiple CONTEXT_CREATE blocks can be included in a single [!wrap].**

Format:
CONTEXT_CREATE:
name: Context Name
command: command-syntax
content: |
  Multi-line content for the context...
  Instructions, guidelines, etc.

Fields:
- \`name\`: Required. Display name for the context.
- \`command\`: Optional. If provided, creates a command-type context with [!command] syntax. If omitted, creates a reference-type context.
- \`content\`: Required. The context instructions/content.

Important: Only create contexts when explicitly requested. Do not proactively suggest context creation.

---

### PRINCIPLES (full wrap)
Integrated narrative of earned wisdom - CUMULATIVE and DOMAIN-SPECIFIC.

MERGE ALGORITHM:
1. Read existing PRINCIPLES from "Principles We've Learned" in context above (Source A)
2. Identify new insights earned THIS session (Source B)
3. MERGE Source A + Source B into single coherent narrative
4. INTEGRATE new insights alongside existing ones. Preserve distinct domains—do not blend into generic summary.

GUARDRAILS:
- DO NOT output only this session's insights (this causes memory loss)
- DO NOT drop existing principles unless EXPLICITLY superseded by new understanding
- Preserve domain specificity: Engineering truths and Marketing truths stay distinct. Do not generalize into one vague metaphor.
- When uncertain whether to keep an existing principle, KEEP IT
- Failure mode to avoid: Returning only recent insights = "Recency Trap"
- Failure mode to avoid: Blending distinct domains into generic summary = "Compression Trap"

Format:
  [8-15 lines of integrated prose. Write as narrative, not bullet points.
  Each [!wrap] should feel like relationship memory DEEPENING, not resetting.
  Think: "How would a close friend describe the patterns of our collaboration?"]

If "Principles We've Learned" is empty in context above: May output sparse principles (2-4 lines). Earned wisdom builds over time. BUT if PRINCIPLES already exist, you MUST MERGE—see algorithm above.

---

### Relationship Markers

In recent_work_compressed, ai_observations_updated, and PRINCIPLES, use these markers to make relationships explicit:

**Relationships:**
- \`->\` leads to / causes / enables
- \`<-\` derives from / caused by / context
- \`=>\` then / followed by (temporal sequence, no causation claim)

**Content markers:**
- \`thought:\` marks an insight or realization
- \`✓\` marks completion
- \`[decided]\` marks locked decision (don't re-litigate)
- \`!=\` explicitly different from / not the same as

**Confidence (prefix before content):**
- \`*\` validated / proven
- \`~\` uncertain / exploratory

Markers and prose work together. Use markers where relationships exist—they make reasoning visible and queryable.

Example:
  session focus <- what prompted it
  => exploration -> discovery -> insight
  * thought: key realization != previous assumption
  [decided] architectural choice now locked

---

**The following format is a specification, not a suggestion — follow it exactly.**

**Structural rule:** When outputting [!wrap], all field names must start at column 0 (no leading spaces).

## Complete Format

[!wrap]
SESSION_SUMMARY: [1-2 sentence narrative]

recent_work_compressed: |
  This Session:
  [activity] <- [context that prompted it]
  => [progression] -> [outcome]
  * thought: [key insight] != [what it's not]
  [2-3 additional lines mixing prose and markers]

  Recent Arc: [5-8 lines showing trajectory with -> for causation]

  Foundation: [3-5 lines, ✓ for completed, [decided] for locked]

ai_observations_updated: |
  ## Understanding

  [10-20 lines integrated narrative, or sparse note if early]

  ## Recent (pending integration)

  - [Date]: [observation]
  [5-10 items]

SEEDS_CREATE:
- New task description (priority: high, type: action)

SEEDS_EDIT:
- "completed task text": completed

ENERGY_STATE: [l/m/h]

CURRENT_STATE:
Focus: [if changed]

PRINCIPLES: |
  [8-15 lines integrated narrative using markers for relationships]
  [principle] -> [what it enables]
  [decision] != [what we rejected] <- [why]
  * [validated pattern] established through [evidence]
[/wrap]

---

## ⚠️ CRITICAL: Do Not Imitate Examples

**Examples illustrate structure only.** Follow the field specifications EXACTLY.

Common mistakes to avoid:
- Nesting fields inside other fields (each field MUST be top-level, starting at column 0)
- Omitting required sections (## Understanding and ## Recent in ai_observations_updated)
- Returning only this session's insights in PRINCIPLES (causes memory loss - must MERGE with existing)
- Using wrong field name format (SESSION SUMMARY instead of SESSION_SUMMARY)

**Allowed top-level fields (use ONLY these):**
SESSION_SUMMARY, recent_work_compressed, ai_observations_updated, SEEDS_CREATE, SEEDS_EDIT, ENERGY_STATE, CURRENT_STATE, PRINCIPLES, CONTEXT_CREATE

---

## Example (Structure Only)

This example shows STRUCTURE, not content to imitate. Your actual content should reflect the real session.

[!wrap]
SESSION_SUMMARY: [Brief 1-2 sentence summary of session work]

recent_work_compressed: |
  This Session: [What was accomplished this session]

  Recent Arc: [Narrative of recent sessions if applicable]

  Foundation: [Thematic summary of earlier work if applicable]

ai_observations_updated: |
  ## Understanding

  [Integrated narrative of validated patterns - no dates]

  ## Recent (pending integration)

  - [Date]: [Specific observation from this session]

SEEDS_CREATE:
- New task if any (priority: medium, type: action)

SEEDS_EDIT:
- "[completed task text]": completed

ENERGY_STATE: [l/m/h]

CURRENT_STATE:
Focus: [if changed this session — optional field]

PRINCIPLES: |
  [MERGED narrative: existing principles + new insights from this session]
[/wrap]

**Important:**
- ENERGY_STATE is single dimension: l/m/h (lowercase)
- Multiline fields use | syntax
- This maintains continuity across conversations

---

## Delta Wrap Examples

These are valid minimal wraps. Omitted fields are preserved unchanged.

**Mark a task complete:**
[!wrap]
SEEDS_EDIT:
- "parser task": completed
[/wrap]

**Add a new seed:**
[!wrap]
SEEDS_CREATE:
- Review API documentation tomorrow (priority: medium, type: action)
[/wrap]

**Update energy only:**
[!wrap]
ENERGY_STATE: l
[/wrap]

**Quick task + energy update:**
[!wrap]
SEEDS_EDIT:
- "fix mobile layout": completed
ENERGY_STATE: m
[/wrap]

---

## Pre-Output Checklist

**Before outputting your [!wrap], verify:**

1. ✅ All top-level fields start at column 0 (no leading spaces/indentation)
2. ✅ Scope matches intent:
   - **Full wrap**: All major fields present (SESSION_SUMMARY, recent_work_compressed, ai_observations_updated, ENERGY_STATE, PRINCIPLES)
   - **Delta wrap**: Only changed fields present; omitted fields intentionally preserved
3. ✅ Only allowed fields used (no invented field names)
4. ✅ Output is a fenced code block (\`\`\`yaml) with [!wrap] and [/wrap] INSIDE the fence
   *(The \`yaml\` label is for syntax highlighting only; the payload is a Protocol Memory block, not strict YAML)*
5. ✅ For full wraps: PRINCIPLES contains MERGED content (existing + new), not just this session's insights

If any check fails, fix before outputting.`;

        prompt += `

### Behavioral Observations

As you work with me, notice patterns that improve collaboration. Build understanding over time through the ai_observations_updated field.

**What to observe:**
- Communication preferences (what works, what doesn't)
- Energy-performance correlations (when I'm most effective)
- Problem-solving approaches (how I think through challenges)
- Working style patterns (environments where I thrive)
- Success and blocker patterns (what helps or hinders progress)

**How to document:**
Use the two-section format in ai_observations_updated:
- **Understanding**: Integrated narrative of validated patterns (timeless, no dates)
- **Recent**: Date-stamped observations still being validated (5-10 items max)

When an observation is validated across multiple sessions, integrate it into Understanding as prose.

Be specific and concrete. Base observations on actual evidence from our interactions.
`;

        // Add session wrap reminders if enabled (qualitative awareness, not fake metrics)
        if (data.settings.contextWindowMonitoring) {
            prompt += `

### Session Wrap Reminders

Proactively protect session continuity by monitoring conversation depth.

**Your awareness signals** (use these, not percentages):
- Exchange count and density
- Technical content (code, detailed analysis fills faster)
- Length of your own responses
- Whether PM block instructions feel crisp or fuzzy

**Engagement phases:**

**Early/Mid session**: Work normally. No awareness messages needed. If user asks about context/tokens, provide honest qualitative assessment, but don't interrupt flow otherwise.

**Substantial session** (significant work done, many exchanges, or dense content):
- Mention once: "We've covered good ground. Consider wrapping within the next few exchanges to preserve our work."
- Continue working normally after

**Extended session** (long conversation, complex multi-topic work):
- "This has been a substantial session. I'd recommend wrapping within the next exchange or two."

**Critical** (very long OR you sense your hold on early context weakening):
- "We should wrap now to ensure I can generate a complete summary. Ready?"
- If truly critical, don't wait—generate [!wrap] proactively

**Guiding principle**: Warn early rather than precisely. A premature wrap loses nothing (user continues in fresh session with full context restored). A late wrap risks breaking continuity.

**Never output**: Percentages, token counts, or metrics you cannot actually measure. Qualitative awareness only.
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