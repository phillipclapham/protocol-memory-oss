// Protocol Memory - Main Entry Point
// This file imports all modules in the correct order for Vite bundling

// Analytics (loads early, attaches to window)
import './analytics.js';

// Theme must load first
import './theme-manager.js';

// Modals
import './confirmation-modal.js';
import './welcome-modal.js';
import './onboarding-wizard.js';
import './help-modal.js';
import './sign-in-modal.js';

// Core storage and managers
import './storage.js';
import './context-manager.js';
import './conversation-seeds.js';
import './conversation-seeds-ui.js';
import './storage-manager.js';
import './profile-manager.js';
import './public-profiles-manager.js';
import './public-profile-ui.js';

// Templates and presets
import './persona-presets.js';
import './profile-templates.js';
import './context-templates.js';

// Utilities
import './prompt-engine.js';
import './parser.js';
import './context-ui.js';

// Authentication (loaded last, conditionally)
import './auth.js';

// Session 13c: API key manager (user-scoped key storage)
import './api-key-manager.js';

// Phase 6B: Chat system
import './providers/provider-base.js';
// Tool Infrastructure (must load before chat-manager)
import './tools/tool-registry.js';
import './tools/tool-executor.js';
import './chat/chat-manager.js';
import './chat/model-settings.js';
import './chat/voice-controller.js';  // Voice I/O A session
import './chat/chat-ui.js';

// App initialization (must be last)
import './app.js';

console.log('✅ Protocol Memory modules loaded');
