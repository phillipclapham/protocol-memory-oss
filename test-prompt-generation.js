#!/usr/bin/env node

/**
 * Test script for Session 22K.2 Phase 4A - Prompt Generation Testing
 *
 * Tests 3 scenarios:
 * 1. No contexts loaded (baseline, target ~2210 tokens)
 * 2. All cognitive tools loaded (creative, deeper, breakthrough, target ~3060)
 * 3. Mixed contexts (audit, brainstorm, creative, target ~2760)
 */

// Mock browser globals
global.window = {
  ProtocolMemory: {
    updateFromForms: () => {},
    save: () => {}
  },
  ProtocolMemoryApp: null
};

global.document = {
  getElementById: (id) => {
    const mocks = {
      'conversation-type': { value: 'collaborative' },
      'ai-platform': { value: 'claude' },
      'custom-instructions': { value: '' }
    };
    return mocks[id] || { value: '' };
  }
};

global.localStorage = {
  setItem: () => {},
  getItem: () => null
};

global.navigator = {
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
  clipboard: {
    writeText: async () => {}
  }
};

// Load PromptEngine
const fs = require('fs');
const promptEngineCode = fs.readFileSync('./js/prompt-engine.js', 'utf8');

// Create a function wrapper that returns the PromptEngine class
const PromptEngine = (function() {
  eval(promptEngineCode);
  return window.PromptEngine;
})();

// Create test data for each scenario
function createTestData(scenario) {
  const baseData = {
    base: {
      identity: {
        identity: 'Product designer and creative technologist',
        currentRole: 'Building Protocol Memory',
        philosophy: 'First principles thinking, emergent complexity',
        communicationPreferences: 'Direct, technical, profanity welcome',
        currentFocus: 'Testing prompt optimization',
        activeInterests: 'AI cognition, language design',
        about_public: 'Building tools for human-AI collaboration',
        about_private: 'MCAS patient racing against time'
      },
      thinking_style: {
        analyticalMethod: 'read_the_room_analytical',
        voice: 'irreverent_straight_talk',
        informationDensity: 'high',
        responseDepth: 'comprehensive',
        challengeLevel: 'adversarial',
        useProfanity: true
      },
      settings: {
        contextWindowMonitoring: false
      },
      workspace: {
        activeProjects: 'Protocol Memory - Session 22K.2 prompt optimization',
        decisions: 'Context templates in library only (zero preload, 31% token reduction)'
      },
      current_state: {
        energy: 'm',
        energy_updated_at: new Date().toISOString(),
        location: 'Home office',
        availability: 'Focused work session',
        focus: 'Testing'
      }
    },
    relationship: {
      ai_observations: 'Nov 6: Systematic tester, values evidence over assumptions. Catches design inconsistencies immediately.',
      recent_work: 'Session 22K.1 (Nov 5): Relationship tab UI complete\nSession 22K.2R (Nov 5): Commands tab simplified, templates curated',
      learned_principles: 'Design consistency requires matching existing patterns. Test incrementally. User freedom > artificial constraints.',
      collaboration_notes: 'Working on prompt optimization. Need to verify token counts and behavioral testing.'
    },
    metadata: {
      version: '2.0.0',
      lastUpdated: new Date().toISOString()
    }
  };

  return {
    base: baseData.base,
    relationship: baseData.relationship,
    metadata: baseData.metadata
  };
}

// Mock contexts for each scenario
function mockContexts(scenario) {
  const contextLibrary = {
    creative: {
      id: 'ctx-creative',
      name: 'Creative Thinking',
      type: 'command',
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

## How to Apply

1. **Permission to be wrong** - Speculation encouraged
2. **Unexpected connections** - Link disparate concepts
3. **Lateral thinking** - Metaphor, analogy, sideways approaches

## Proactive Application

When applying proactively, announce it:
"I'm applying [!creative] to explore unconventional approaches..."

This teaches user when creative thinking is valuable.`
    },
    deeper: {
      id: 'ctx-deeper',
      name: 'Deep Analysis',
      type: 'command',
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

## How to Apply

**Step 1: Multi-Pass Examination**
1. First pass - Initial thoughts
2. Second pass - Cross-reference insights
3. Third pass - Identify patterns

## Proactive Application

When applying proactively, announce it:
"I'm applying [!deeper] for comprehensive analysis..."`
    },
    breakthrough: {
      id: 'ctx-breakthrough',
      name: 'Breakthrough Innovation',
      type: 'command',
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

## How to Apply

1. **Generate conventional baseline**
2. **Apply creative protocol**
3. **Apply deep analysis**
4. **Synthesize**`
    },
    audit: {
      id: 'ctx-audit',
      name: 'Audit Framework',
      type: 'command',
      command_syntax: 'audit',
      command_definition: 'Systematic audit approach',
      content: `# Audit Framework

Apply systematic audit methodology with 6 phases.

**Phase 1:** Scope definition
**Phase 2:** Evidence collection
**Phase 3:** Gap analysis
**Phase 4:** Risk assessment
**Phase 5:** Recommendations
**Phase 6:** Action plan`
    },
    brainstorm: {
      id: 'ctx-brainstorm',
      name: 'Brainstorming',
      type: 'command',
      command_syntax: 'brainstorm',
      command_definition: 'Structured ideation',
      content: `# Brainstorming

Generate ideas using 7 ideation techniques:
1. Free association
2. SCAMPER method
3. Random connections
4. Reverse thinking
5. Analogies
6. Constraint removal
7. Combination synthesis`
    }
  };

  const scenarios = {
    'no-contexts': [],
    'all-cognitive': ['creative', 'deeper', 'breakthrough'],
    'mixed': ['audit', 'brainstorm', 'creative']
  };

  return (scenarios[scenario] || []).map(key => contextLibrary[key]);
}

// Test each scenario
function testScenario(scenarioName, scenarioKey) {
  console.log(`\n${'='.repeat(80)}`);
  console.log(`SCENARIO: ${scenarioName}`);
  console.log('='.repeat(80));

  const data = createTestData(scenarioKey);
  const contexts = mockContexts(scenarioKey);

  // Mock ProtocolMemoryApp with contexts
  global.window.ProtocolMemoryApp = {
    storage: {
      getActiveContexts: () => contexts
    },
    seedsManager: null,
    contextManager: null
  };

  // Create PromptEngine instance
  const engine = new PromptEngine(data);

  // Generate prompt (buildFullPrompt already calls formatForAIPlatform internally)
  const formattedPrompt = engine.buildFullPrompt();

  // Analyze structure
  const hasBaseline = formattedPrompt.includes('<cognitive_baseline>') || formattedPrompt.includes('## Cognitive Baseline');
  const hasThinkingModes = formattedPrompt.includes('<thinking_modes>') || formattedPrompt.includes('Thinking Modes');
  const hasAboutPM = formattedPrompt.includes('About Protocol Memory');
  const hasCommandContextsInfo = formattedPrompt.includes('Some contexts include proactive application');
  const hasIdentity = formattedPrompt.includes('Product designer');
  const hasRelationship = formattedPrompt.includes('AI\'s Observations About You') || formattedPrompt.includes('Your Previous Observations');

  // Count tokens
  const tokenCount = engine.estimateTokenCount(formattedPrompt);

  // Count contexts in prompt
  let contextCount = 0;
  contexts.forEach(ctx => {
    if (formattedPrompt.includes(ctx.name) || formattedPrompt.includes(ctx.command_syntax)) {
      contextCount++;
    }
  });

  console.log('\n📊 STRUCTURE VERIFICATION:');
  console.log(`   ✓ Has Cognitive Baseline: ${hasBaseline ? '✅' : '❌'}`);
  console.log(`   ✓ NO Thinking Modes: ${!hasThinkingModes ? '✅' : '❌ FAIL'}`);
  console.log(`   ✓ Has About PM: ${hasAboutPM ? '✅' : '❌'}`);
  console.log(`   ✓ Has Command Contexts Info: ${hasCommandContextsInfo ? '✅' : '❌'}`);
  console.log(`   ✓ Has Identity: ${hasIdentity ? '✅' : '❌'}`);
  console.log(`   ✓ Has Relationship: ${hasRelationship ? '✅' : '❌'}`);
  console.log(`   ✓ Contexts in prompt: ${contextCount}/${contexts.length} ${contextCount === contexts.length ? '✅' : '❌'}`);

  console.log('\n📏 TOKEN COUNT:');
  console.log(`   Characters: ${formattedPrompt.length.toLocaleString()}`);
  console.log(`   Estimated tokens: ${tokenCount.toLocaleString()}`);

  // Determine target and tolerance
  const targets = {
    'no-contexts': 2210,
    'all-cognitive': 3060,
    'mixed': 2760
  };
  const target = targets[scenarioKey];
  const tolerance = Math.round(target * 0.10); // ±10%
  const minAcceptable = target - tolerance;
  const maxAcceptable = target + tolerance;
  const withinTolerance = tokenCount >= minAcceptable && tokenCount <= maxAcceptable;
  const delta = tokenCount - target;
  const deltaPercent = ((delta / target) * 100).toFixed(1);

  console.log(`   Target: ${target} tokens (±10% = ${minAcceptable}-${maxAcceptable})`);
  console.log(`   Delta: ${delta > 0 ? '+' : ''}${delta} (${deltaPercent > 0 ? '+' : ''}${deltaPercent}%)`);
  console.log(`   Status: ${withinTolerance ? '✅ PASS' : '❌ FAIL'}`);

  // Show first 500 chars of prompt for inspection
  console.log('\n📄 PROMPT PREVIEW (first 500 chars):');
  console.log('─'.repeat(80));
  console.log(formattedPrompt.substring(0, 500) + '...');
  console.log('─'.repeat(80));

  return {
    scenario: scenarioName,
    tokenCount,
    target,
    delta,
    deltaPercent,
    withinTolerance,
    structureChecks: {
      hasBaseline,
      hasThinkingModes,
      hasAboutPM,
      hasCommandContextsInfo,
      hasIdentity,
      hasRelationship,
      contextCount
    },
    prompt: formattedPrompt
  };
}

// Run all tests
console.log('\n🧪 SESSION 22K.2 PHASE 4A - PROGRAMMATIC PROMPT GENERATION TEST');
console.log('Testing 3 scenarios with structure verification and token counting');

const results = [
  testScenario('Scenario 1: No Contexts (Baseline)', 'no-contexts'),
  testScenario('Scenario 2: All Cognitive Tools', 'all-cognitive'),
  testScenario('Scenario 3: Mixed Contexts', 'mixed')
];

// Summary
console.log('\n' + '='.repeat(80));
console.log('📋 TEST SUMMARY');
console.log('='.repeat(80));

console.log('\nToken Count Results:');
console.log('Scenario                          | Actual  | Target  | Delta    | Status');
console.log('----------------------------------|---------|---------|----------|--------');
results.forEach(r => {
  const deltaStr = `${r.delta > 0 ? '+' : ''}${r.delta} (${r.deltaPercent > 0 ? '+' : ''}${r.deltaPercent}%)`;
  const statusStr = r.withinTolerance ? '✅ PASS' : '❌ FAIL';
  console.log(`${r.scenario.padEnd(34)}| ${String(r.tokenCount).padStart(7)} | ${String(r.target).padStart(7)} | ${deltaStr.padStart(8)} | ${statusStr}`);
});

const allPass = results.every(r => r.withinTolerance);
const allStructurePass = results.every(r =>
  r.structureChecks.hasBaseline &&
  !r.structureChecks.hasThinkingModes &&
  r.structureChecks.hasAboutPM &&
  r.structureChecks.hasCommandContextsInfo
);

console.log('\nStructure Verification:');
console.log(`  All have Cognitive Baseline: ${results.every(r => r.structureChecks.hasBaseline) ? '✅' : '❌'}`);
console.log(`  None have Thinking Modes: ${results.every(r => !r.structureChecks.hasThinkingModes) ? '✅' : '❌'}`);
console.log(`  All have About PM: ${results.every(r => r.structureChecks.hasAboutPM) ? '✅' : '❌'}`);
console.log(`  All have Command Contexts Info: ${results.every(r => r.structureChecks.hasCommandContextsInfo) ? '✅' : '❌'}`);

console.log(`\n${'='.repeat(80)}`);
console.log(`OVERALL RESULT: ${allPass && allStructurePass ? '✅ ALL TESTS PASSED' : '❌ SOME TESTS FAILED'}`);
console.log('='.repeat(80));

// Save prompts to files for inspection
const outputDir = './test-output';
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir);
}

results.forEach((r, i) => {
  const filename = `${outputDir}/prompt-scenario-${i + 1}.txt`;
  fs.writeFileSync(filename, r.prompt);
  console.log(`\n📝 Saved prompt to: ${filename}`);
});

console.log('\n✅ Test complete. Check test-output/ directory for full prompts.\n');
