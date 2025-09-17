// Protocol Memory - Main Application Controller

class App {
    constructor() {
        // Initialize modules
        this.storage = window.ProtocolMemory;
        this.promptEngine = new window.PromptEngine(this.storage.data);
        this.parser = new window.ResponseParser();
        
        // Mode management
        this.modes = {
            configure: {
                name: 'Configure',
                tabs: ['identity', 'thinking-style', 'settings'],
                defaultTab: 'identity'
            },
            operate: {
                name: 'Operate',
                tabs: ['workspace', 'commands', 'session-notes'],
                defaultTab: 'workspace'
            },
            relate: {
                name: 'Relate',
                tabs: ['current-state', 'relationship'],
                defaultTab: 'current-state'
            }
        };
        this.currentMode = 'configure';
        
        // Bind methods to preserve context
        this.generatePrompt = this.generatePrompt.bind(this);
        this.generateContinuation = this.generateContinuation.bind(this);
        this.copyPrompt = this.copyPrompt.bind(this);
        this.exportContext = this.exportContext.bind(this);
        this.importContext = this.importContext.bind(this);
        this.parseResponse = this.parseResponse.bind(this);
        this.switchMode = this.switchMode.bind(this);
        
        this.init();
    }
    
    // Initialize the application
    init() {
        // Load data first
        const loaded = this.storage.load();
        if (loaded) {
            this.updateStatus('Loaded from localStorage');
        }
        
        // Update prompt engine with current data
        this.promptEngine.data = this.storage.data;
        
        // Populate forms
        this.storage.populateForms();
        
        // Set up event listeners
        this.bindEvents();
        
        // Set up auto-save
        this.setupAutoSave();
        
        // Initialize mobile navigation active state
        this.initializeMobileNav();
        
        this.updateStatus('Ready');
    }
    
    // Bind all event listeners
    bindEvents() {
        // Button events
        const generateBtn = document.getElementById('generate-prompt');
        if (generateBtn) {
            generateBtn.addEventListener('click', this.generatePrompt);
        }
        
        // Add continuation button if it exists (for future implementation)
        const generateContinuationBtn = document.getElementById('generate-continuation');
        if (generateContinuationBtn) {
            generateContinuationBtn.addEventListener('click', this.generateContinuation);
        }
        
        const copyBtn = document.getElementById('copy-prompt');
        if (copyBtn) {
            copyBtn.addEventListener('click', this.copyPrompt);
        }
        
        const exportBtn = document.getElementById('export-context');
        if (exportBtn) {
            exportBtn.addEventListener('click', this.exportContext);
        }
        
        const importBtn = document.getElementById('import-context');
        if (importBtn) {
            importBtn.addEventListener('click', () => {
                const fileInput = document.getElementById('import-file');
                if (fileInput) {
                    fileInput.click();
                }
            });
        }
        
        const importFile = document.getElementById('import-file');
        if (importFile) {
            importFile.addEventListener('change', this.importContext);
        }
        
        const parseBtn = document.getElementById('parse-response');
        if (parseBtn) {
            parseBtn.addEventListener('click', this.parseResponse);
        }
        
        // Mode switching event listeners
        document.querySelectorAll('input[name="modes"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                if (e.target.checked) {
                    const mode = e.target.id.replace('mode-', '');
                    this.switchMode(mode);
                }
            });
        });

        // Tab switching event listeners
        document.querySelectorAll('input[name="tabs"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                if (e.target.checked) {
                    const tabId = e.target.id;
                    this.updateStatus(`Switched to ${tabId.replace('tab-', '').replace('-', ' ')} tab`);
                }
            });
        });
        
        // Mobile bottom navigation event listeners
        document.querySelectorAll('.nav-button').forEach(button => {
            button.addEventListener('click', (e) => {
                const mode = e.target.getAttribute('data-mode');
                if (mode) {
                    this.switchMode(mode);
                }
            });
        });
        
        // Dead-simple swipe gesture detection
        this.setupSwipeGestures();
    }
    
    // Set up auto-save functionality
    setupAutoSave() {
        // Handle regular inputs, textareas, and selects (including custom instructions)
        document.querySelectorAll('input, textarea, select').forEach(input => {
            // Immediate save on change (for checkboxes, selects, etc.)
            input.addEventListener('change', () => {
                this.storage.updateFromForms();
                const saved = this.storage.save();
                if (saved) {
                    this.updateStatus('Saved');
                }
            });

            // Debounced save on input for text fields
            if (input.type === 'text' || input.tagName === 'TEXTAREA') {
                let timeout;
                input.addEventListener('input', () => {
                    clearTimeout(timeout);
                    timeout = setTimeout(() => {
                        this.storage.updateFromForms();
                        const saved = this.storage.save();
                        if (saved) {
                            this.updateStatus('Saved');
                        }
                    }, 500);
                });
            }
        });

        // Handle energy buttons
        document.querySelectorAll('.energy-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                // Remove active class from siblings in same dimension
                const dim = btn.dataset.dim;
                document.querySelectorAll(`.energy-btn[data-dim="${dim}"]`).forEach(sibling => {
                    sibling.classList.remove('active');
                });

                // Add active class to clicked button
                btn.classList.add('active');

                // Save immediately
                this.storage.updateFromForms();
                const saved = this.storage.save();
                if (saved) {
                    this.updateStatus('Saved');
                }
            });
        });
    }
    
    // Initialize mobile navigation active state
    initializeMobileNav() {
        // Set the initial active state for mobile navigation
        const activeButton = document.querySelector(`.nav-button[data-mode="${this.currentMode}"]`);
        if (activeButton) {
            activeButton.classList.add('active');
        }
    }
    
    // Dead-simple swipe gesture detection
    setupSwipeGestures() {
        let touchStartX = null;
        let touchStartY = null;
        
        document.addEventListener('touchstart', (e) => {
            const touch = e.touches[0];
            touchStartX = touch.clientX;
            touchStartY = touch.clientY;
        }, { passive: true });
        
        document.addEventListener('touchend', (e) => {
            if (touchStartX === null || touchStartY === null) return;
            
            const touch = e.changedTouches[0];
            const touchEndX = touch.clientX;
            const touchEndY = touch.clientY;
            
            const deltaX = touchStartX - touchEndX;
            const deltaY = Math.abs(touchStartY - touchEndY);
            
            // Simple threshold: >50px horizontal, <30px vertical = swipe
            if (Math.abs(deltaX) > 50 && deltaY < 30) {
                const modes = ['configure', 'operate', 'relate'];
                const currentIndex = modes.indexOf(this.currentMode);
                
                if (deltaX > 0) {
                    // Left swipe: next mode
                    const nextIndex = (currentIndex + 1) % modes.length;
                    this.switchMode(modes[nextIndex]);
                } else {
                    // Right swipe: previous mode
                    const prevIndex = (currentIndex - 1 + modes.length) % modes.length;
                    this.switchMode(modes[prevIndex]);
                }
            }
            
            // Reset touch tracking
            touchStartX = null;
            touchStartY = null;
        }, { passive: true });
    }
    
    // Generate initial prompt
    generatePrompt() {
        try {
            const prompt = this.promptEngine.generateInitial();
            const textarea = document.getElementById('generated-prompt');
            const tokenInfo = document.getElementById('token-info');
            
            if (textarea) {
                textarea.value = prompt;
            }
            
            if (tokenInfo && this.promptEngine.lastGeneratedInfo) {
                const info = this.promptEngine.lastGeneratedInfo;
                tokenInfo.innerHTML = `<strong>Initial Prompt</strong> • ${info.tokenCount.toLocaleString()} tokens`;
                tokenInfo.className = 'token-info initial';
            }
            
            this.updateStatus('Prompt generated');
        } catch (error) {
            console.error('Generate prompt error:', error);
            this.updateStatus('Error generating prompt: ' + error.message);
        }
    }
    
    // Generate continuation prompt for progressive context loading
    generateContinuation() {
        try {
            const prompt = this.promptEngine.generateContinuation();
            const textarea = document.getElementById('generated-prompt');
            const tokenInfo = document.getElementById('token-info');
            
            if (textarea) {
                textarea.value = prompt;
            }
            
            if (tokenInfo && this.promptEngine.lastGeneratedInfo) {
                const info = this.promptEngine.lastGeneratedInfo;
                if (info.savings > 0) {
                    tokenInfo.innerHTML = `<strong>Continuation</strong> • ${info.tokenCount.toLocaleString()} tokens • <span class="savings">${info.savings}% savings (${info.tokensSaved.toLocaleString()} tokens not resent)</span>`;
                } else {
                    tokenInfo.innerHTML = `<strong>Continuation</strong> • ${info.tokenCount.toLocaleString()} tokens`;
                }
                tokenInfo.className = 'token-info continuation';
            }
            
            // Status emphasizes ADDING to conversation
            if (prompt.includes('No changes detected and no custom instructions')) {
                this.updateStatus('No new information to add - continue with existing context');
            } else {
                this.updateStatus('Continuation ready - adds new information to conversation');
            }
        } catch (error) {
            console.error('Generate continuation error:', error);
            this.updateStatus('Error generating continuation: ' + error.message);
        }
    }
    
    // Copy prompt to clipboard
    async copyPrompt() {
        try {
            const promptText = document.getElementById('generated-prompt')?.value;
            const message = await this.promptEngine.copyToClipboard(promptText);
            this.updateStatus(message);
        } catch (error) {
            console.error('Copy error:', error);
            this.updateStatus('Error: ' + error.message);
        }
    }
    
    // Export context
    exportContext() {
        try {
            const exportCount = this.storage.export();
            this.updateStatus(`Exported (count: ${exportCount})`);
        } catch (error) {
            console.error('Export error:', error);
            this.updateStatus('Export failed: ' + error.message);
        }
    }
    
    // Import context
    importContext(event) {
        const file = event.target.files[0];
        if (!file) return;
        
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const replace = confirm('Replace current data with imported data? (Cancel to merge)');
                const success = this.storage.import(e.target.result, replace);
                
                if (success) {
                    // Update prompt engine with new data
                    this.promptEngine.data = this.storage.data;
                    this.updateStatus('Import successful');
                } else {
                    this.updateStatus('Import failed');
                }
            } catch (err) {
                console.error('Import failed:', err);
                this.updateStatus('Import failed - invalid JSON');
            }
        };
        reader.readAsText(file);
        
        // Reset file input
        event.target.value = '';
    }
    
    // Parse AI response
    parseResponse() {
        try {
            const responseText = document.getElementById('ai-response')?.value;
            if (!responseText) {
                this.updateStatus('No response to parse');
                return;
            }
            
            const updates = this.parser.parseAndApply(responseText, this.storage);
            
            // Update prompt engine with new data
            this.promptEngine.data = this.storage.data;
            
            this.updateStatus('Response parsed and applied');
        } catch (error) {
            console.error('Parse response error:', error);
            this.updateStatus('Parse failed: ' + error.message);
        }
    }
    
    // Switch to a different mode and auto-select appropriate tab
    switchMode(mode) {
        this.currentMode = mode;
        const modeConfig = this.modes[mode];
        
        if (modeConfig) {
            // Check the mode radio button
            const modeRadio = document.getElementById(`mode-${mode}`);
            if (modeRadio) {
                modeRadio.checked = true;
            }
            
            // Update mobile navigation active states
            document.querySelectorAll('.nav-button').forEach(button => {
                button.classList.remove('active');
                if (button.getAttribute('data-mode') === mode) {
                    button.classList.add('active');
                }
            });
            
            // Auto-select first tab in the mode
            const firstTabRadio = document.getElementById(`tab-${modeConfig.defaultTab}`);
            if (firstTabRadio) {
                firstTabRadio.checked = true;
            }
            
            this.updateStatus(`Switched to ${modeConfig.name} mode`);
        }
    }
    
    // Update status message
    updateStatus(message) {
        const statusElement = document.getElementById('status');
        if (statusElement) {
            statusElement.textContent = `Status: ${message}`;
            
            // Clear status after 3 seconds for non-error messages
            if (!message.toLowerCase().includes('error') && !message.toLowerCase().includes('failed')) {
                setTimeout(() => {
                    statusElement.textContent = '';
                }, 3000);
            }
        }
    }
    
    // Get current application state (for debugging)
    getState() {
        return {
            data: this.storage.data,
            conversationMetadata: this.promptEngine.conversationMetadata,
            modules: {
                storage: !!this.storage,
                promptEngine: !!this.promptEngine,
                parser: !!this.parser
            }
        };
    }
}

// Start the app when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        window.ProtocolMemoryApp = new App();
    });
} else {
    window.ProtocolMemoryApp = new App();
}