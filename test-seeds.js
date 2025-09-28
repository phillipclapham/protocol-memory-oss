// Test script for Conversation Seeds Manager
// Run this in the browser console after the app loads

console.log('🧪 Testing Conversation Seeds Manager...');

// Test 1: Create seeds with smart parsing
console.log('\n📝 Test 1: Smart parsing');
const testCases = [
    '!Important task to complete',
    '?How do we handle edge cases',
    'Regular task without markers',
    '[blocked] Waiting for API access',
    'High energy task #h',
    'thought: Remember to test thoroughly',
    'Task with #tag1 and #tag2'
];

testCases.forEach(text => {
    const parsed = window.ProtocolMemoryApp.seedsManager.parseSeedText(text);
    console.log(`Input: "${text}"`);
    console.log('Parsed:', parsed);
    console.log('---');
});

// Test 2: CRUD operations
console.log('\n🔧 Test 2: CRUD operations');

// Create some test seeds
const seed1 = window.ProtocolMemoryApp.seedsManager.createSeed('!Build the UI components');
console.log('Created high priority seed:', seed1);

const seed2 = window.ProtocolMemoryApp.seedsManager.createSeed('?What database should we use');
console.log('Created question seed:', seed2);

const seed3 = window.ProtocolMemoryApp.seedsManager.createSeed('thought: Consider using TypeScript');
console.log('Created thought seed:', seed3);

// Test 3: Retrieval
console.log('\n🔍 Test 3: Retrieval');
const allSeeds = window.ProtocolMemoryApp.seedsManager.getAllSeeds();
console.log('All seeds:', allSeeds);

const actionSeeds = window.ProtocolMemoryApp.seedsManager.getSeedsByType('action');
console.log('Action seeds:', actionSeeds);

const questionSeeds = window.ProtocolMemoryApp.seedsManager.getSeedsByType('question');
console.log('Question seeds:', questionSeeds);

// Test 4: Status management
console.log('\n✅ Test 4: Status management');
if (seed1 && seed1.id) {
    window.ProtocolMemoryApp.seedsManager.toggleSeedStatus(seed1.id);
    console.log('Toggled seed1 status');

    const updatedSeed1 = window.ProtocolMemoryApp.seedsManager.getAllSeeds()
        .find(s => s.id === seed1.id);
    console.log('Updated seed1:', updatedSeed1);
}

// Test 5: Prompt generation
console.log('\n📋 Test 5: Prompt generation');
const promptText = window.ProtocolMemoryApp.seedsManager.getSeedsForPrompt();
console.log('Seeds for prompt:\n', promptText);

// Test 6: Persistence
console.log('\n💾 Test 6: Persistence check');
console.log('Reload the page and run:');
console.log('window.ProtocolMemoryApp.seedsManager.getAllSeeds()');
console.log('to verify seeds persisted');

console.log('\n✅ Testing complete!');