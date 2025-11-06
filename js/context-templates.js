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
    name: 'Audit Checklist',
    type: 'command',
    category: 'work-projects',
    categoryId: null,
    icon: '✅',
    command_syntax: 'audit',
    command_definition: 'Systematic review checklist for any evaluation',
    content: `Perform systematic audit using this framework:

1. SCOPE: Define what's being audited
2. CRITERIA: Establish evaluation standards
3. EVIDENCE: Gather objective data
4. GAPS: Identify discrepancies from standards
5. RISKS: Assess potential issues and impacts
6. RECOMMENDATIONS: Provide actionable fixes
7. PRIORITY: Rank findings by impact and urgency

Format findings as:
- Finding → Impact → Recommendation → Priority

Focus on actionable insights over observations.`,
    tags: ['audit', 'review', 'checklist', 'evaluation'],
    description: 'Systematic approach for audits and evaluations'
  },

  'review': {
    name: 'Code/Document Review',
    type: 'command',
    category: 'work-projects',
    categoryId: null,
    icon: '🔍',
    command_syntax: 'review',
    command_definition: 'Comprehensive review protocol for any work product',
    content: `Execute review protocol:

CLARITY: Is the intent clear and unambiguous?
COMPLETENESS: Are all requirements addressed?
CORRECTNESS: Is the logic/information accurate?
CONSISTENCY: Does it align with existing standards?
EFFICIENCY: Can it be simplified or optimized?
MAINTAINABILITY: Will others understand it easily?

For each issue found:
- Describe the issue
- Explain the impact
- Suggest specific improvement
- Mark severity (Critical/Major/Minor)

End with summary of strengths and top 3 improvements.`,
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
    content: `Enter brainstorm mode:

DIVERGENT PHASE:
- Generate 10+ diverse ideas minimum
- No criticism during ideation
- Build on wild possibilities
- Combine unrelated concepts
- Question all assumptions
- Quantity over quality initially
- Use "Yes, and..." thinking

CONVERGENT PHASE:
- Group similar ideas
- Identify promising directions
- Combine complementary concepts
- Extract core insights

End with synthesis of top 3-5 ideas with brief next steps for each.
Push beyond obvious solutions into unexpected territory.`,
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
    content: `Execute debug protocol:

1. REPRODUCE: Confirm the issue consistently
   - Exact steps to trigger
   - Environment details
   - Error messages verbatim

2. ISOLATE: Narrow down the cause
   - Remove variables one by one
   - Binary search the problem space
   - Find minimal reproduction

3. HYPOTHESIZE: Form specific theories
   - What changed recently?
   - What assumptions might be wrong?
   - What edge cases exist?

4. TEST: Verify each hypothesis
   - One change at a time
   - Document what you try
   - Compare working vs broken states

5. FIX: Implement minimal solution
   - Solve root cause, not symptoms
   - Verify fix doesn't break other things
   - Add tests to prevent regression

Document findings for future reference.`,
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
    content: `Execute rapid learning protocol:

DECONSTRUCT THE SKILL:
- What are the component sub-skills?
- Which 20% gives 80% of results?
- What's the minimum viable competence?

LEARN ENOUGH TO SELF-CORRECT:
- Get 3-5 quality resources
- Learn just enough theory to practice
- Focus on recognizing mistakes

REMOVE PRACTICE BARRIERS:
- Eliminate friction to starting
- Set up environment in advance
- Schedule specific practice time

PRACTICE DELIBERATELY:
- Focus on weak points
- Get immediate feedback
- Push slightly beyond comfort
- Quality over quantity

TRACK PROGRESS:
- Define measurable milestones
- Record practice sessions
- Note breakthrough moments
- Identify recurring mistakes

TEACH TO SOLIDIFY:
- Explain to someone else
- Write summary notes
- Create your own examples
- Find real applications

Target: Basic proficiency in 20 hours of deliberate practice.`,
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

**Step 2: Layered Thinking**
1. First principles breakdown
2. Devil's advocate - Challenge every assumption
3. Systems thinking - Analyze interconnections and feedback loops
4. Ordered effects - First/second/third order consequences
5. Practical synthesis - Unified actionable answer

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