// Quick test of [!observation] parsing
const fs = require('fs');
const path = require('path');

// Read the parser code
const parserCode = fs.readFileSync(path.join(__dirname, 'js/parser.js'), 'utf8');

// Mock window object
global.window = {
    ProtocolMemoryApp: {
        storage: {
            data: {
                base: {
                    relationship: {
                        ai_perspective: ''
                    }
                }
            }
        }
    }
};

// Execute parser code
eval(parserCode);

// Create parser instance
const parser = new ResponseParser();

console.log('Testing [!observation] Parser\n');
console.log('=' .repeat(60));

// Test 1: Simple observation
console.log('\nTest 1: Simple observation');
const test1 = "[!observation] User prefers direct communication [/observation]";
try {
    const result1 = parser.parse(test1);
    console.log('✅ Parsed successfully');
    console.log('Result:', JSON.stringify(result1, null, 2));
} catch (e) {
    console.log('❌ Failed:', e.message);
}

// Test 2: Observation with context
console.log('\nTest 2: Observation with surrounding text');
const test2 = `Great! Let's move forward with that approach.

[!observation] Energy correlation: User works best on creative tasks when mental:h but physical:l [/observation]

What would you like to work on next?`;
try {
    const result2 = parser.parse(test2);
    console.log('✅ Parsed successfully');
    console.log('Result:', JSON.stringify(result2, null, 2));
} catch (e) {
    console.log('❌ Failed:', e.message);
}

// Test 3: Appending to existing perspective
console.log('\nTest 3: Appending to existing perspective');
window.ProtocolMemoryApp.storage.data.base.relationship.ai_perspective =
    '2025-09-28: User prefers morning sessions for deep work';
const test3 = "[!observation] Gets stuck on naming decisions - benefits from quick brainstorm [/observation]";
try {
    const result3 = parser.parse(test3);
    console.log('✅ Parsed successfully');
    console.log('New perspective:', result3.base.relationship.ai_perspective);
} catch (e) {
    console.log('❌ Failed:', e.message);
}

// Test 4: Multiple observations
console.log('\nTest 4: Multiple observations (should catch first one)');
const test4 = `[!observation] Pattern 1 [/observation]
Some text here
[!observation] Pattern 2 [/observation]`;
try {
    const result4 = parser.parse(test4);
    console.log('✅ Parsed successfully');
    console.log('Result:', JSON.stringify(result4, null, 2));
    console.log('Note: Parser catches first observation only');
} catch (e) {
    console.log('❌ Failed:', e.message);
}

console.log('\n' + '='.repeat(60));
console.log('All tests complete!');