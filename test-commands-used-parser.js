// Test COMMANDS_USED field parsing in parser.js

console.log('🧪 Testing COMMANDS_USED Parser Implementation\n');

const fs = require('fs');
const vm = require('vm');

// Load parser code
const parserCode = fs.readFileSync('./js/parser.js', 'utf8');

// Create sandbox
const sandbox = {
    window: {
        ProtocolMemoryApp: {
            storage: {
                data: {
                    base: {
                        workspace: {
                            conversation_seeds: [],
                            decisions: ''
                        },
                        relationship: {
                            ai_perspective: ''
                        }
                    }
                }
            }
        }
    },
    console: console
};

vm.createContext(sandbox);
vm.runInContext(parserCode, sandbox);

const ResponseParser = sandbox.window.ResponseParser;
const parser = new ResponseParser();

console.log('✅ ResponseParser loaded\n');

// Test Case 1: Wrap block with COMMANDS_USED field
console.log('Test Case 1: Wrap block with COMMANDS_USED...');
const wrapWithCommands = `
[!wrap]
SESSION_SUMMARY: Explored creative solutions for the authentication flow using lateral thinking
DECISIONS: Implement magic link auth with SMS fallback
ENERGY_STATE: p:m→ m:h↑ s:m→
COMMANDS_USED: [!creative], [!deeper]
NEXT_ACTIONS:
- Implement magic link endpoint
- Add SMS provider integration
- Test flow end-to-end
BLOCKERS: None
OBSERVATIONS: User highly engaged with creative approaches, generated multiple breakthrough ideas
[/wrap]
`;

const result1 = parser.parse(wrapWithCommands);

// Check if workspace.last_commands_used exists
if (result1.base?.workspace?.last_commands_used) {
    console.log('  ✓ last_commands_used field created');
    console.log(`    Value: ${result1.base.workspace.last_commands_used}`);
} else {
    console.log('  ✗ last_commands_used field MISSING');
}

// Check if conversation seed was created
const commandSeed = result1.base?.workspace?.conversation_seeds?.find(
    seed => seed.tags?.includes('wrap-commands')
);

if (commandSeed) {
    console.log('  ✓ Commands tracking seed created');
    console.log(`    Text: ${commandSeed.text}`);
} else {
    console.log('  ✗ Commands tracking seed MISSING');
}

console.log('');

// Test Case 2: Wrap block with COMMANDS_USED = None
console.log('Test Case 2: Wrap block with COMMANDS_USED = None...');
const wrapWithNoCommands = `
[!wrap]
SESSION_SUMMARY: Quick bug fix in authentication module
DECISIONS: None
ENERGY_STATE: p:m→ m:m→ s:m→
COMMANDS_USED: None
NEXT_ACTIONS:
- Deploy fix to staging
BLOCKERS: None
OBSERVATIONS: None
[/wrap]
`;

const result2 = parser.parse(wrapWithNoCommands);

// Should NOT create last_commands_used if value is "None"
if (result2.base?.workspace?.last_commands_used) {
    console.log('  ✗ last_commands_used created when it should be skipped (value was "None")');
} else {
    console.log('  ✓ Correctly skipped last_commands_used (value was "None")');
}

console.log('');

// Test Case 3: Wrap block without COMMANDS_USED field (backward compatibility)
console.log('Test Case 3: Wrap block without COMMANDS_USED (backward compat)...');
const wrapWithoutCommands = `
[!wrap]
SESSION_SUMMARY: Updated documentation
DECISIONS: None
ENERGY_STATE: p:m→ m:m→ s:m→
NEXT_ACTIONS:
- Review docs
BLOCKERS: None
OBSERVATIONS: None
[/wrap]
`;

const result3 = parser.parse(wrapWithoutCommands);

// Should parse successfully even without COMMANDS_USED field
if (result3.base?.workspace?.conversation_seeds) {
    console.log('  ✓ Backward compatible - parses without COMMANDS_USED field');
} else {
    console.log('  ✗ Failed to parse wrap block without COMMANDS_USED');
}

console.log('');

// Test Case 4: Single command
console.log('Test Case 4: Single command in COMMANDS_USED...');
const wrapSingleCommand = `
[!wrap]
SESSION_SUMMARY: Quick analysis of performance metrics
DECISIONS: None
ENERGY_STATE: p:m→ m:m→ s:m→
COMMANDS_USED: [!quick]
NEXT_ACTIONS: None
BLOCKERS: None
OBSERVATIONS: None
[/wrap]
`;

const result4 = parser.parse(wrapSingleCommand);

if (result4.base?.workspace?.last_commands_used?.includes('[!quick]')) {
    console.log('  ✓ Single command parsed correctly');
    console.log(`    Value: ${result4.base.workspace.last_commands_used}`);
} else {
    console.log('  ✗ Single command NOT parsed correctly');
}

console.log('\n✅ All COMMANDS_USED parser tests complete!\n');