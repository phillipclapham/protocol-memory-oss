/**
 * SEEDS_CREATE Parser Test Suite
 * Session 22K.2 Phase 4B.3e
 *
 * Tests parser robustness, metadata normalization, and edge case handling
 * Run in browser console: Copy and paste each test block
 */

// ============================================================================
// LAYER 1: Edge Cases (Metadata Variations)
// ============================================================================

console.log('=== LAYER 1: EDGE CASES ===\n');

// Test 1: Messy metadata (no spaces, mixed case)
const test1 = `[!wrap]
SESSION_SUMMARY: Test messy metadata
SEEDS_CREATE:
- Task with spaces (priority:high,type:action,energy:m)
- Task uppercase (PRIORITY: HIGH, TYPE: ACTION)
- Task keyless (high, action, m)
- Task mixed (priority:low,validation)
ENERGY_STATE: m
[/wrap]`;

console.log('Test 1: Messy metadata');
const parser = new ResponseParser();
const result1 = parser.parse(test1);
console.log('Seeds created:', result1.base?.workspace?.conversation_seeds?.length || 0);
console.log('Seeds:', result1.base?.workspace?.conversation_seeds);
console.log('\n---\n');

// Test 2: Missing metadata (defaults should apply)
const test2 = `[!wrap]
SESSION_SUMMARY: Test missing metadata
SEEDS_CREATE:
- Task with no metadata
- Task with only priority (priority: high)
- Task with only type (type: question)
- Task with only energy (energy: h)
ENERGY_STATE: m
[/wrap]`;

console.log('Test 2: Missing metadata (defaults)');
const result2 = parser.parse(test2);
console.log('Seeds created:', result2.base?.workspace?.conversation_seeds?.length || 0);
result2.base?.workspace?.conversation_seeds?.forEach((seed, i) => {
    console.log(`Seed ${i+1}:`, {
        text: seed.text.substring(0, 30) + '...',
        priority: seed.priority,
        type: seed.type,
        energy: seed.energy
    });
});
console.log('\n---\n');

// Test 3: Empty/None
const test3 = `[!wrap]
SESSION_SUMMARY: Test empty
SEEDS_CREATE: none
ENERGY_STATE: m
[/wrap]`;

console.log('Test 3: Empty/None');
const result3 = parser.parse(test3);
console.log('Seeds created:', result3.base?.workspace?.conversation_seeds?.length || 0);
console.log('Expected: 0');
console.log('\n---\n');

// Test 4: Long content (500+ chars)
const test4 = `[!wrap]
SESSION_SUMMARY: Test long content
SEEDS_CREATE:
- This is a very long seed text that contains a lot of information about what needs to be done including multiple steps and detailed requirements that span across several lines and goes on and on explaining every detail until it reaches well over 500 characters of content to test whether the parser can handle extremely long seed descriptions without breaking or truncating the content inappropriately which would be a critical bug that needs to be caught during testing before this goes to production so we make sure everything works correctly with long form text (priority: high, type: action)
ENERGY_STATE: m
[/wrap]`;

console.log('Test 4: Long content (500+ chars)');
const result4 = parser.parse(test4);
const longSeed = result4.base?.workspace?.conversation_seeds?.[0];
console.log('Seeds created:', result4.base?.workspace?.conversation_seeds?.length || 0);
console.log('Text length:', longSeed?.text?.length || 0);
console.log('Text preview:', longSeed?.text?.substring(0, 100) + '...');
console.log('Priority:', longSeed?.priority);
console.log('\n---\n');

// Test 5: Special characters
const test5 = `[!wrap]
SESSION_SUMMARY: Test special characters
SEEDS_CREATE:
- Fix "authentication" bug with user's emails & passwords (priority: high)
- Research OAuth2.0 <refresh tokens> (type: question)
- Test @mentions feature (priority: low)
- Handle edge cases: null/undefined/empty (type: action, energy: m)
ENERGY_STATE: m
[/wrap]`;

console.log('Test 5: Special characters');
const result5 = parser.parse(test5);
console.log('Seeds created:', result5.base?.workspace?.conversation_seeds?.length || 0);
result5.base?.workspace?.conversation_seeds?.forEach((seed, i) => {
    console.log(`Seed ${i+1}:`, seed.text);
});
console.log('\n---\n');

// Test 6: Legacy values (urgent, normal, reflection)
const test6 = `[!wrap]
SESSION_SUMMARY: Test legacy values
SEEDS_CREATE:
- Urgent task (priority: urgent, type: action)
- Normal task (priority: normal, type: action)
- Reflection note (type: reflection)
ENERGY_STATE: m
[/wrap]`;

console.log('Test 6: Legacy values normalization');
const result6 = parser.parse(test6);
console.log('Seeds created:', result6.base?.workspace?.conversation_seeds?.length || 0);
result6.base?.workspace?.conversation_seeds?.forEach((seed, i) => {
    console.log(`Seed ${i+1}:`, {
        text: seed.text,
        priority: seed.priority,  // urgent→high, normal→medium
        type: seed.type           // reflection→thought
    });
});
console.log('\n---\n');

// Test 7: Synonym detection (task, research, validation, etc.)
const test7 = `[!wrap]
SESSION_SUMMARY: Test synonym detection
SEEDS_CREATE:
- Fix the bug (type: fix)
- Research best practices (type: research)
- Validate implementation (type: validation)
- Document findings (type: documentation)
- Note for later (type: note)
ENERGY_STATE: m
[/wrap]`;

console.log('Test 7: Type synonym detection');
const result7 = parser.parse(test7);
console.log('Seeds created:', result7.base?.workspace?.conversation_seeds?.length || 0);
result7.base?.workspace?.conversation_seeds?.forEach((seed, i) => {
    console.log(`Seed ${i+1}:`, {
        text: seed.text.substring(0, 30),
        type: seed.type  // All should normalize to action/question/thought
    });
});
console.log('\n---\n');

// ============================================================================
// LAYER 2: Fuzzy Parser Test (Non-[!wrap] Format)
// ============================================================================

console.log('=== LAYER 2: FUZZY PARSER ===\n');

const fuzzyTest = `Thanks for the session! Here's what we covered:

We fixed the authentication bug and tested it with 5 different user scenarios. The OAuth integration is working smoothly now.

Next up, we should research the refresh token best practices and document our findings.

Current energy level is medium.`;

console.log('Fuzzy Test: Conversational response');
const fuzzyResult = parser.parse(fuzzyTest);
console.log('Fuzzy extraction:', fuzzyResult);
console.log('Seeds created:', fuzzyResult.base?.workspace?.conversation_seeds?.length || 0);
console.log('Expected: 0 (no action patterns found in this text)');
console.log('\n---\n');

// ============================================================================
// LAYER 3: Idempotency Test
// ============================================================================

console.log('=== LAYER 3: IDEMPOTENCY ===\n');

const idempotencyTest = `[!wrap]
SESSION_SUMMARY: Test idempotency
SEEDS_CREATE:
- Task one (priority: high)
- Task two (type: question)
ENERGY_STATE: m
[/wrap]`;

// Clear existing seeds first
if (window.ProtocolMemoryApp) {
    window.ProtocolMemoryApp.storage.data.base.workspace = window.ProtocolMemoryApp.storage.data.base.workspace || {};
    window.ProtocolMemoryApp.storage.data.base.workspace.conversation_seeds = [];
}

// Parse 10 times
console.log('Parsing same block 10 times...');
for (let i = 0; i < 10; i++) {
    parser.parse(idempotencyTest);
}

// Check seed count
const seeds = window.ProtocolMemoryApp?.storage?.data?.base?.workspace?.conversation_seeds;
console.log(`Seeds after 10 parses: ${seeds?.length || 0}`);
console.log('Expected: 20 (2 seeds × 10 parses)');
console.log('Note: Parser appends seeds on each parse (by design, not idempotent)');

// Verify unique IDs
const uniqueIds = new Set(seeds?.map(s => s.id));
console.log(`Unique IDs: ${uniqueIds.size}`);
console.log('Expected: 20 (all IDs should be unique)');
console.log('ID uniqueness:', uniqueIds.size === seeds?.length ? '✅ PASS' : '❌ FAIL');
console.log('\n---\n');

// ============================================================================
// SUMMARY
// ============================================================================

console.log('=== LAYER 1-3 COMPLETE ===');
console.log('\nNext steps:');
console.log('- Layer 4: Test with real AI (Claude.ai, ChatGPT, Gemini)');
console.log('- Layer 5: Full continuity loop (generate → AI → parse → UI → generate)');
console.log('\nManual testing required for Layers 4-5.');
