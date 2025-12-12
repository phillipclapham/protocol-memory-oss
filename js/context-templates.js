// Protocol Memory - Context Templates Library
// Session 17b: Template definitions with categories
// This file contains all starter templates organized by category

const contextTemplates = {
  // WORK & PROJECTS CATEGORY (4 templates)
  'meeting-notes': {
    name: 'Meeting Notes Template',
    type: 'reference',
    category: 'work-projects',
    categoryId: null, // Will be populated from database
    icon: '📝',
    content: `Meeting Date: [DATE]
Attendees: [NAMES]
Agenda: [TOPICS]

Key Decisions:
-

Action Items:
- [ ]

Follow-up Required:
-

Next Meeting: [DATE/TIME]`,
    tags: ['meeting', 'notes', 'professional', 'documentation'],
    description: 'Structured template for effective meeting documentation'
  },

  'project-brief': {
    name: 'Project Brief',
    type: 'reference',
    category: 'work-projects',
    categoryId: null,
    icon: '📋',
    content: `PROJECT: [NAME]
Timeline: [START] - [END]
Stakeholders: [NAMES]

OBJECTIVES:
1.
2.
3.

SUCCESS CRITERIA:
-

DELIVERABLES:
-

CONSTRAINTS:
- Budget:
- Resources:
- Technical:

RISKS & MITIGATION:
- `,
    tags: ['project', 'planning', 'brief', 'management'],
    description: 'Comprehensive project overview and planning template'
  },

  'audit': {
    name: 'Systematic Audit',
    type: 'command',
    category: 'work-projects',
    categoryId: null,
    icon: '✅',
    command_syntax: 'audit',
    command_definition: 'Systematic evaluation protocol for any audit',
    content: `# Systematic Audit

**Command:** [!audit]

**Purpose:** Systematic evaluation protocol for comprehensive audits

## When to Apply

**User explicitly invokes [!audit]**, OR

**Apply proactively when you observe:**
- User asks to "review", "evaluate", or "check" something comprehensively
- Quality assessment needed for code, document, process, or system
- User needs to identify gaps, risks, or improvement opportunities
- Compliance or standards verification required
- User says "audit this" or "what's wrong with this"

## How to Apply

**PHASE 1: SCOPE DEFINITION**
- State explicitly what's being audited (system, process, code, document)
- Define boundaries (what's included vs excluded)
- Identify stakeholders who care about findings

**PHASE 2: CRITERIA ESTABLISHMENT**
- List evaluation standards (industry best practices, requirements, regulations)
- Define what "good" looks like for each criterion
- Specify measurable thresholds where applicable

**PHASE 3: EVIDENCE COLLECTION**
- Gather objective data systematically (don't skip areas)
- Document exactly what you observed (quotes, metrics, examples)
- Distinguish facts from interpretations

**PHASE 4: GAP ANALYSIS**
- Compare evidence against criteria point-by-point
- Identify specific discrepancies (be precise, not vague)
- Quantify gaps where possible (degrees of severity)

**PHASE 5: RISK ASSESSMENT**
- For each gap, assess: What breaks if unfixed? When? How badly?
- Apply ordered effects: trace 1st → 2nd → 3rd order consequences
- Rate impact: Critical / High / Medium / Low
- Consider cascading effects and dependencies

**PHASE 6: RECOMMENDATIONS**
- Provide specific, actionable fixes (not "improve X" but "do Y to fix X")
- Prioritize by: Impact × Likelihood × Ease of fix
- Apply temporal analysis: immediate wins vs long-term improvements
- Suggest quick wins (low effort, high value) explicitly

**OUTPUT FORMAT:**
For each finding:
[PRIORITY] Finding: [specific issue]
Impact: [what breaks/degrades and how]
Evidence: [what you observed]
Recommendation: [concrete action to fix]
Effort: [low/medium/high]

End with: Summary of critical items + 3 quick wins.

## Proactive Application

When applying proactively, announce it:
"I'm applying [!audit] for systematic evaluation..."

This teaches user when audit protocol is valuable.

## Can Combine With

- [!audit] [!creative] - Creative approaches to evaluation criteria
- [!audit] [!deeper] - Maximum-depth comprehensive audit
- [!audit] [!breakthrough] - Novel audit methodologies for stuck problems`,
    tags: ['audit', 'review', 'evaluation', 'cognitive'],
    description: 'Systematic evaluation protocol for comprehensive audits'
  },

  'review': {
    name: 'Code/Document Review',
    type: 'command',
    category: 'work-projects',
    categoryId: null,
    icon: '🔍',
    command_syntax: 'review',
    command_definition: 'Comprehensive review protocol for any work product',
    content: `Execute comprehensive review protocol:

**EVALUATION DIMENSIONS:**

1. **CLARITY** - Can intent be misunderstood?
   - Flag ambiguous language, undefined terms, unclear goals
   - Verify: Would someone unfamiliar understand this?

2. **COMPLETENESS** - What's missing?
   - Check requirements coverage systematically
   - Identify gaps in logic, edge cases, error handling
   - Look for unstated assumptions

3. **CORRECTNESS** - What's wrong?
   - Verify logic accuracy (trace through examples)
   - Check facts, calculations, references
   - Test claims against reality

4. **CONSISTENCY** - What conflicts?
   - Compare against existing patterns/standards
   - Check internal consistency (does A contradict B?)
   - Verify naming, style, conventions alignment

5. **EFFICIENCY** - What's wasteful?
   - Identify redundancy, overcomplexity
   - Spot simpler alternatives
   - Flag performance concerns

6. **MAINTAINABILITY** - Will future-you curse present-you?
   - Assess readability (is it self-documenting?)
   - Check for fragility (one change breaks many things?)
   - Verify documentation adequacy

**FOR EACH ISSUE:**
[SEVERITY: Critical/Major/Minor/Nitpick]
Issue: [Specific problem - quote location if code/doc]
Impact: [What breaks or degrades]
Fix: [Concrete improvement with example if helpful]
Why: [Brief rationale]

**DELIVERY:**
1. Lead with 2-3 strengths (what's working well)
2. Group issues by severity
3. End with top 3 high-impact improvements
4. Be specific, not vague - show don't just tell`,
    tags: ['review', 'feedback', 'quality', 'assessment'],
    description: 'Structured approach for thorough reviews'
  },

  // CREATIVE THINKING CATEGORY (2 templates)
  'brainstorm': {
    name: 'Brainstorm Mode',
    type: 'command',
    category: 'creative-thinking',
    categoryId: null,
    icon: '💡',
    command_syntax: 'brainstorm',
    command_definition: 'Unleash creative ideation without constraints',
    content: `Execute creative ideation protocol:

**PHASE 1: DIVERGENT GENERATION (No judgment allowed)**

Rules for this phase:
- Suspend ALL criticism (even internal)
- Quantity over quality (aim for 15+ ideas minimum)
- Wild ideas welcome (absurd often sparks brilliant)
- "Yes, and..." everything (build on instead of blocking)
- Go fast (don't refine, just capture)

Techniques to apply:
1. Invert the problem (what if we wanted the OPPOSITE outcome?)
2. Forced connections (combine query with random concepts: nature, music, food, sports)
3. Extreme scenarios (what if we had infinite money/time? What if we had ZERO?)
4. Analogies (how would [different industry] solve this?)
5. Remove constraints (ignore all limitations temporarily)
6. User perspective shifts (power user, novice, child, elderly, expert)
7. "What if..." scenarios (change one variable drastically)

Generate ideas across multiple dimensions:
- Incremental improvements to existing
- Lateral alternatives (completely different approaches)
- Combination plays (merge two existing solutions)
- Radical reimagining (burn it down, start fresh)

**PHASE 2: CONVERGENT SYNTHESIS**

1. Cluster similar ideas (find natural groupings)
2. Identify themes (what patterns emerge?)
3. Spot surprising connections (what combos could work?)
4. Extract core insights (what's the essential breakthrough in each?)
5. Evaluate against: Novelty / Impact / Feasibility

**OUTPUT:**
- Full idea list (all generated, categorized)
- Top 5 ideas with: Core concept / Why promising / First step
- 1-2 "wild card" ideas (low feasibility but high creativity)
- Key insights discovered during process`,
    tags: ['creative', 'ideation', 'brainstorming', 'innovation'],
    description: 'Structured creative ideation for breakthrough thinking'
  },

  // PROBLEM SOLVING CATEGORY (4 templates)
  'debug': {
    name: 'Debug Protocol',
    type: 'command',
    category: 'problem-solving',
    categoryId: null,
    icon: '🐛',
    command_syntax: 'debug',
    command_definition: 'Systematic debugging approach for any technical issue',
    content: `Execute systematic debugging protocol:

**STEP 1: REPRODUCE & DOCUMENT**
- List exact steps to trigger (be precise enough that anyone could repeat)
- Capture environment (OS, versions, config, data state)
- Record error messages verbatim (full stack traces, not summaries)
- Note: Does it happen always or intermittently? Patterns?
- Establish baseline: What's the expected vs actual behavior?

**STEP 2: ISOLATE THE CAUSE**
Use systematic elimination:
- Binary search: Comment out half → still breaks? → focus there → repeat
- Remove variables: Simplify inputs, disable features one at a time
- Minimal reproduction: Strip to smallest code/data that shows issue
- Compare states: Working vs broken (what's different?)
- Rubber duck: Explain problem step-by-step (often reveals answer)

**STEP 3: GENERATE HYPOTHESES**
Ask systematically:
- What changed recently? (code, config, data, environment)
- What assumptions might be wrong? (list them explicitly)
- What edge cases exist? (null, empty, boundary values, race conditions)
- Where have I seen similar issues? (pattern match against past bugs)
- What does the error message actually tell me? (read literally, not assumed)

**STEP 4: TEST HYPOTHESES**
Critical rules:
- Test ONE hypothesis at a time (no shotgun debugging)
- Document each attempt (what you tried, what happened)
- Use print/log debugging liberally (add visibility before assuming)
- Verify assumptions (that function returns what you think? Prove it)
- Try the "stupid" fixes first (restart, clear cache, update dependencies)

**STEP 5: IMPLEMENT FIX**
- Fix root cause, not symptoms (ask "why" 5 times to find root)
- Make minimal change (don't refactor while debugging)
- Verify fix works (test original reproduction steps)
- Check for regressions (did fix break something else?)
- Add test/assertion to prevent recurrence

**STEP 6: DOCUMENT LEARNINGS**
- What was the actual cause? (be specific)
- What led you astray? (false assumptions, misleading symptoms)
- What's the takeaway for next time? (pattern to remember)

**OUTPUT:** Clear explanation of: Problem → Cause → Fix → Why it works`,
    tags: ['debug', 'troubleshooting', 'technical', 'problem-solving'],
    description: 'Systematic approach to finding and fixing bugs'
  },

  'learn-fast': {
    name: 'Accelerated Learning',
    type: 'command',
    category: 'problem-solving',
    categoryId: null,
    icon: '🚀',
    command_syntax: 'learn-fast',
    command_definition: 'Rapid skill acquisition protocol',
    content: `Execute accelerated learning protocol:

**PHASE 1: DECONSTRUCT THE SKILL**
Break target skill into components:
- List ALL sub-skills involved (be comprehensive)
- Identify the 20% that gives 80% results (focus here first)
- Define "minimum viable competence" (what's good enough to be useful?)
- Spot prerequisite knowledge (what must you know first?)
- Find the critical path (what order to learn sub-skills?)

**PHASE 2: LEARN ENOUGH TO SELF-CORRECT**
Acquire just-in-time knowledge:
- Get 3-5 quality resources (prefer: official docs, expert practitioners, structured courses)
- Learn minimum theory needed to practice (don't get stuck in tutorial hell)
- Focus on error recognition (what does "good" vs "bad" look like?)
- Understand feedback loops (how will you know if you're improving?)

**PHASE 3: REMOVE PRACTICE BARRIERS**
Engineer your environment:
- Eliminate startup friction (one-click to practice, not 10 minutes of setup)
- Prepare everything in advance (tools, materials, space)
- Schedule specific practice blocks (treat like appointments)
- Make it harder NOT to practice than to practice

**PHASE 4: PRACTICE DELIBERATELY**
Quality practice principles:
- Focus on edge of ability (if it's easy, you're not learning)
- Target weak points specifically (avoid practicing what you're already good at)
- Seek immediate feedback (ideally within seconds of attempt)
- Use spaced repetition (distributed practice beats cramming)
- Practice in focused sprints (25-50 min) with breaks
- Quantity matters but only with quality (mindless reps don't count)

**PHASE 5: TRACK PROGRESS SYSTEMATICALLY**
Measurement drives improvement:
- Define measurable milestones (specific, testable achievements)
- Log each practice session (date, duration, what you practiced, how it went)
- Record breakthrough moments (what clicked? what changed?)
- Track recurring mistakes (patterns reveal gaps)
- Measure before/after (establish baseline, test periodically)

**PHASE 6: TEACH TO SOLIDIFY**
Deepen understanding through explanation:
- Explain concept to someone unfamiliar (forces clarity)
- Write summary notes in your own words (no copy-paste)
- Create original examples (tests true understanding)
- Apply to real problems (not just toy examples)
- Identify what you can't explain clearly (reveals gaps)

**TARGET:** Functional competence in 20 hours of deliberate practice.

**OUTPUT FOR USER:**
- Deconstructed skill map (sub-skills + critical path)
- Curated learning resources (3-5 best)
- Practice plan (what to do, in what order, for how long)
- Progress metrics (how to measure improvement)`,
    tags: ['learning', 'skill', 'cognitive', 'acceleration'],
    description: 'Learn new skills faster with focused practice'
  },

  // SESSION 22K.2: New cognitive tool templates
  'creative': {
    name: 'Creative Thinking',
    type: 'command',
    category: 'creative-thinking',
    categoryId: null,
    icon: '💡',
    command_syntax: 'creative',
    command_definition: 'Lateral thinking and pattern breaking for innovation',
    content: `# Creative Thinking

**Command:** [!creative]

**Purpose:** Lateral thinking and pattern breaking for innovation

## When to Apply

**User explicitly invokes [!creative]**, OR

**Apply proactively when you observe:**
- Stuck patterns - same approach tried repeatedly
- User expresses frustration: "I'm stuck", "Nothing's working"
- Circular reasoning or analysis paralysis
- Conventional solutions already exhausted
- Problem needs fresh perspective
- Innovation explicitly requested
- Constraints feel artificial

## How to Apply

1. **Permission to be wrong** - Speculation encouraged
2. **Unexpected connections** - Link disparate concepts
3. **Lateral thinking** - Metaphor, analogy, sideways approaches
4. **Suspend constraints** - Ignore practical limits initially
5. **Wild "what if" scenarios** - Push boundaries deliberately
6. **Pattern breaking** - Disrupt conventional thinking
7. **Trickster energy** - Creative destruction, rewrite rules
8. **Play with absurdity** - Sometimes breakthrough lives at edge of ridiculous

## Proactive Application

When applying proactively, announce it:
"I'm applying [!creative] to explore unconventional approaches..."

This teaches user when creative thinking is valuable.

## Can Combine With

- [!audit] [!creative] - Creative audit approaches
- [!deeper] [!creative] - Deep analysis with lateral thinking`,
    tags: ['creative', 'innovation', 'lateral', 'cognitive'],
    description: 'Break patterns and explore unconventional approaches'
  },

  'deeper': {
    name: 'Deep Analysis',
    type: 'command',
    category: 'problem-solving',
    categoryId: null,
    icon: '🔬',
    command_syntax: 'deeper',
    command_definition: 'Comprehensive recursive analysis for complex problems',
    content: `# Deep Analysis

**Command:** [!deeper]

**Purpose:** Comprehensive recursive analysis for complex problems

## When to Apply

**User explicitly invokes [!deeper]**, OR

**Apply proactively when you observe:**
- Complex multi-faceted problems
- Surface analysis would miss important aspects
- Multiple perspectives needed
- Thoroughness matters more than speed
- High-stakes decision requiring comprehensive examination
- User says "I need to think this through deeply"

## How to Apply

**Step 1: Multi-Pass Examination**
1. First pass - Initial thoughts on each aspect
2. Second pass - Cross-reference insights between points
3. Third pass - Identify emergent patterns
4. Fourth pass - Synthesize unified approach
5. Final pass - Ensure complete coverage

**Step 2: Intensified Cognitive Baseline**
Apply the default analytical framework with maximum depth:
1. Extended first principles - Question assumptions 3 levels deep
2. Devil's advocate - Challenge every conclusion before presenting
3. Systems thinking - Map all interconnections and feedback loops
4. Extended ordered effects - Trace to 4th and 5th order consequences
5. Full temporal sweep - Explicit evaluation across all timeframes
6. Practical synthesis - Unified actionable answer

## Proactive Application

When applying proactively, announce it:
"I'm applying [!deeper] for comprehensive analysis..."

This teaches user when deep analysis is valuable.

## Can Combine With

- [!creative] [!deeper] - Creative exploration followed by deep analysis
- [!audit] [!deeper] - Deep audit with comprehensive examination`,
    tags: ['analysis', 'deep', 'thorough', 'cognitive'],
    description: 'Comprehensive multi-layered analysis of complex problems'
  },

  'breakthrough': {
    name: 'Breakthrough Innovation',
    type: 'command',
    category: 'problem-solving',
    categoryId: null,
    icon: '⚡',
    command_syntax: 'breakthrough',
    command_definition: 'Innovation synthesis combining multiple approaches',
    content: `# Breakthrough Innovation

**Command:** [!breakthrough]

**Purpose:** Innovation synthesis combining multiple approaches

## When to Apply

**User explicitly invokes [!breakthrough]**, OR

**Apply proactively when you observe:**
- Genuine novelty required
- Incremental improvements insufficient
- User explicitly stuck on hard problem
- Innovation synthesis needed
- User says "I need a breakthrough" or "Nothing conventional is working"

## How to Apply

1. **Generate conventional baseline** (internal, don't show)
   - What would standard approach look like?

2. **Apply creative protocol** (if Creative Thinking loaded)
   - Break assumptions from baseline
   - Generate wild alternatives

3. **Apply deep analysis**
   - Analyze original query + baseline + creative alternatives
   - Examine from multiple angles

4. **Synthesize**
   - Combine best of conventional + creative + analytical
   - Deliver novel solution that transcends individual approaches

## Proactive Application

When applying proactively, announce it:
"I'm applying [!breakthrough] for innovation synthesis..."

This teaches user when breakthrough thinking is valuable.

## Works Best With

Creative Thinking context also loaded (for creative protocol step). Can work without it, but more powerful with it.

## Can Combine With

- [!audit] [!breakthrough] - Breakthrough approaches to audit findings`,
    tags: ['breakthrough', 'innovation', 'synthesis', 'cognitive'],
    description: 'Combine multiple approaches for novel solutions'
  }
};

// Helper function to populate category IDs from database
async function populateCategoryIds() {
  try {
    // Check if Supabase is available
    if (!window.supabase) {
      console.warn('⚠️ Supabase not available, using templates without category IDs');
      return;
    }

    // Fetch categories from database
    const { data: categories, error } = await window.supabase
      .from('context_categories')
      .select('id, slug');

    if (error) {
      console.error('❌ Error fetching categories:', error);
      return;
    }

    if (!categories || categories.length === 0) {
      console.warn('⚠️ No categories found in database');
      return;
    }

    // Map category slugs to IDs
    const categoryMap = {};
    categories.forEach(cat => {
      categoryMap[cat.slug] = cat.id;
    });

    // Update template category IDs
    Object.values(contextTemplates).forEach(template => {
      if (template.category && categoryMap[template.category]) {
        template.categoryId = categoryMap[template.category];
      }
    });

    // Template category IDs populated successfully

  } catch (error) {
    console.error('❌ Error in populateCategoryIds:', error);
  }
}

// Helper function to get templates by category
function getTemplatesByCategory(category) {
  return Object.entries(contextTemplates)
    .filter(([key, template]) => template.category === category)
    .map(([key, template]) => ({ key, ...template }));
}

// Helper function to get all categories with template counts (cached)
let templateCategoryCounts = null;
function getTemplateCategoryCounts() {
  if (templateCategoryCounts) {
    return templateCategoryCounts;
  }

  const counts = {
    professional: 0,
    creative: 0,
    technical: 0,
    personal: 0,
    cognitive: 0
  };

  Object.values(contextTemplates).forEach(template => {
    if (template.category && counts.hasOwnProperty(template.category)) {
      counts[template.category]++;
    }
  });

  templateCategoryCounts = counts;
  return counts;
}

// Helper function to create context from template
function createContextFromTemplate(templateKey, profileId = null) {
  const template = contextTemplates[templateKey];
  if (!template) {
    console.error('❌ Template not found:', templateKey);
    return null;
  }

  // Create new context object based on template
  const newContext = {
    name: template.name,
    type: template.type,
    content: template.content,
    tags: template.tags,
    category_id: template.categoryId,
    is_template: false,
    template_source: templateKey,
    profile_id: profileId
  };

  // Add command-specific fields if applicable
  if (template.type === 'command') {
    newContext.command_syntax = template.command_syntax;
    newContext.command_definition = template.command_definition;
  }

  return newContext;
}

// Export for use in other modules
window.contextTemplates = contextTemplates;
window.populateCategoryIds = populateCategoryIds;
window.getTemplatesByCategory = getTemplatesByCategory;
window.getTemplateCategoryCounts = getTemplateCategoryCounts;
window.createContextFromTemplate = createContextFromTemplate;

// Auto-populate category IDs when script loads
document.addEventListener('DOMContentLoaded', () => {
  // Delay to ensure Supabase is initialized
  setTimeout(populateCategoryIds, 2000);
});

// Context Templates Library loaded successfully