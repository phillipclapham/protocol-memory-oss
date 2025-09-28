// Protocol Memory - Context Templates Library
// Session 17b: Template definitions with categories
// This file contains all starter templates organized by category

const contextTemplates = {
  // PROFESSIONAL CATEGORY (6 templates)
  'meeting-notes': {
    name: 'Meeting Notes Template',
    type: 'reference',
    category: 'professional',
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
    category: 'professional',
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
    category: 'professional',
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
    category: 'professional',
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

  'executive-summary': {
    name: 'Executive Summary',
    type: 'reference',
    category: 'professional',
    categoryId: null,
    icon: '📊',
    content: `EXECUTIVE SUMMARY

SITUATION:
[Current state and context]

KEY FINDINGS:
1.
2.
3.

RECOMMENDATIONS:
1.
2.
3.

IMPACT:
- Financial:
- Operational:
- Strategic:

NEXT STEPS:
1.
2.

DECISION REQUIRED:
[Yes/No] - [Specific decision needed]

Prepared by: [NAME]
Date: [DATE]`,
    tags: ['executive', 'summary', 'leadership', 'decision'],
    description: 'Concise format for executive-level communication'
  },

  'stakeholder-update': {
    name: 'Stakeholder Update',
    type: 'command',
    category: 'professional',
    categoryId: null,
    icon: '📢',
    command_syntax: 'stakeholder-update',
    command_definition: 'Generate clear, action-oriented stakeholder communications',
    content: `Create stakeholder update following this structure:

HEADLINE: One sentence summary of status

PROGRESS:
- What was completed since last update
- Key metrics or milestones achieved
- Percentage complete or on-track indicator

BLOCKERS/RISKS:
- Current impediments (if any)
- Potential risks emerging
- Support needed from stakeholders

NEXT PERIOD:
- Top 3 priorities
- Expected outcomes
- Key decisions needed

Keep language clear, avoid jargon, focus on what stakeholders care about.
Include specific dates and numbers where relevant.`,
    tags: ['stakeholder', 'update', 'communication', 'status'],
    description: 'Template for regular stakeholder communications'
  }

  // Additional categories will be added in Session 17c:
  // - Creative (3 templates)
  // - Technical (3 templates)
  // - Personal (3 templates)
  // - Cognitive (3 templates)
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

    console.log('✅ Template category IDs populated:',
      Object.keys(categoryMap).join(', '));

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

// Helper function to get all categories with template counts
function getTemplateCategoryCounts() {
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
  setTimeout(populateCategoryIds, 1000);
});

console.log('📚 Context Templates Library loaded with',
  Object.keys(contextTemplates).length, 'templates');