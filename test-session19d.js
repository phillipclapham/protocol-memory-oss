// Test Session 19d Implementation
// Tests: About Protocol Memory, Thinking Mode Protocols, Device Context in all formatters

console.log('🧪 Testing Session 19d Implementation\n');

// Mock data structure
const mockData = {
    base: {
        identity: {
            identity: 'Test User',
            currentRole: 'Developer',
            philosophy: '',
            communicationPreferences: '',
            currentFocus: '',
            activeInterests: ''
        },
        thinking_style: {
            analyticalMethod: 'read_the_room',
            voice: 'casual_friendly',
            informationDensity: 'medium',
            responseDepth: 'standard',
            challengeLevel: 'balanced',
            useProfanity: false
        },
        settings: {
            conversationType: 'collaborative',
            aiPlatform: 'claude',
            contextWindowMonitoring: false
        },
        workspace: {
            activeProjects: '',
            decisions: '',
            conversation_seeds: []
        },
        current_state: {
            physical: 'm',
            mental: 'h',
            social: 'm',
            location: '',
            availability: '',
            focus: '',
            energy_trends: {
                physical: 'stable',
                mental: 'up',
                social: 'stable'
            }
        },
        relationship: {
            ai_perspective: '',
            collaboration_notes: ''
        }
    },
    metadata: {
        version: '2.0',
        lastUpdated: '2025-09-29'
    }
};

// Load the PromptEngine class
const fs = require('fs');
const vm = require('vm');

const promptEngineCode = fs.readFileSync('./js/prompt-engine.js', 'utf8');

// Create a sandbox environment
const sandbox = {
    window: {},
    document: {
        getElementById: () => null
    },
    localStorage: {
        setItem: () => {},
        getItem: () => null
    },
    navigator: {
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'
    },
    console: console
};

// Execute the code in the sandbox
vm.createContext(sandbox);
vm.runInContext(promptEngineCode, sandbox);

// Get the PromptEngine class
const PromptEngine = sandbox.window.PromptEngine;

// Create engine instance
const engine = new PromptEngine(mockData);

console.log('✅ PromptEngine loaded successfully\n');

// Test 1: Check new methods exist
console.log('Test 1: Checking new methods exist...');
const methods = [
    'getAboutProtocolMemory',
    'getThinkingModeProtocols',
    'getDeviceContext'
];

methods.forEach(method => {
    if (typeof engine[method] === 'function') {
        console.log(`  ✓ ${method}() exists`);
    } else {
        console.log(`  ✗ ${method}() MISSING`);
    }
});
console.log('');

// Test 2: Test About Protocol Memory content
console.log('Test 2: Testing getAboutProtocolMemory()...');
const aboutContent = engine.getAboutProtocolMemory();
const aboutChecks = [
    'cognitive operating system',
    'continuous conversation',
    'The Conversation Loop',
    'not a prompt generator'
];
aboutChecks.forEach(phrase => {
    if (aboutContent.includes(phrase)) {
        console.log(`  ✓ Contains: "${phrase}"`);
    } else {
        console.log(`  ✗ Missing: "${phrase}"`);
    }
});
console.log('');

// Test 3: Test Thinking Mode Protocols
console.log('Test 3: Testing getThinkingModeProtocols()...');
const thinkingModes = engine.getThinkingModeProtocols();
const commands = ['[!quick]', '[!first]', '[!creative]', '[!deeper]', '[!breakthrough]', '[!multi-pass]', '[!layered]'];
commands.forEach(cmd => {
    if (thinkingModes.includes(cmd)) {
        console.log(`  ✓ Contains command: ${cmd}`);
    } else {
        console.log(`  ✗ Missing command: ${cmd}`);
    }
});
console.log('');

// Test 4: Test all formatters include new sections
console.log('Test 4: Testing all formatters include new sections...');
const platforms = ['claude', 'gpt', 'gemini', 'universal'];

platforms.forEach(platform => {
    engine.aiPlatform = platform;
    const formatted = engine.formatForAIPlatform('Test content');

    console.log(`\n  Platform: ${platform.toUpperCase()}`);

    // Check for About Protocol Memory
    if (formatted.includes('Protocol Memory') && formatted.includes('cognitive operating system')) {
        console.log('    ✓ About Protocol Memory section present');
    } else {
        console.log('    ✗ About Protocol Memory section MISSING');
    }

    // Check for Thinking Mode Commands
    if (formatted.includes('[!quick]') && formatted.includes('[!deeper]') && formatted.includes('[!breakthrough]')) {
        console.log('    ✓ Thinking Mode Commands present');
    } else {
        console.log('    ✗ Thinking Mode Commands MISSING');
    }

    // Check for Device Context
    if (formatted.includes('Device Context') || formatted.includes('Device Type')) {
        console.log('    ✓ Device Context present');
    } else {
        console.log('    ✗ Device Context MISSING');
    }

    // Check for COMMANDS_USED in wrap format
    if (formatted.includes('COMMANDS_USED')) {
        console.log('    ✓ COMMANDS_USED field documented');
    } else {
        console.log('    ✗ COMMANDS_USED field MISSING');
    }
});

console.log('\n✅ All tests complete!\n');