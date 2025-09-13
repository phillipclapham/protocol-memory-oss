// Protocol Memory - Data Storage Module

// Protocol Memory data structure
let protocolMemory = {
    base: {
        profile: {
            identity: "",
            currentRole: "",
            philosophy: "",
            communicationPreferences: "",
            currentFocus: ""
        },
        preferences: {
            analyticalMethod: "read_the_room_creative",
            voice: "irreverent straight talk",
            informationDensity: "high",
            useProfanity: true,
            beCritical: true,
            challengeIdeas: true
        },
        operations: {
            commands: ["[!quick]", "[!first]", "[!creative]", "[!deeper]", "[!breakthrough]"],
            contextWindowMonitoring: true,
            metaCommunication: true
        },
        active: {
            projects: "",
            recentHistory: ""
        },
        inbox: {
            today: "",
            thisWeek: "",
            backlog: ""
        },
        communicationBus: {
            entries: ""
        },
        networkStatus: {
            energy: "lml",
            energyTrend: "→→→",
            location: "",
            available: "",
            focus: ""
        }
    },
    metadata: {
        version: "0.1",
        lastUpdated: null,
        exportCount: 0
    }
};

// Storage Manager
const ProtocolMemory = {
    data: protocolMemory,
    
    // Load data from localStorage
    load() {
        try {
            const stored = localStorage.getItem('protocolMemory');
            if (stored) {
                const parsed = JSON.parse(stored);
                // Deep merge to preserve structure
                this.data = this.deepMerge(this.data, parsed);
                return true;
            }
            return false;
        } catch (e) {
            console.error('Failed to load from localStorage:', e);
            return false;
        }
    },
    
    // Save data to localStorage
    save() {
        try {
            this.data.metadata.lastUpdated = new Date().toISOString();
            localStorage.setItem('protocolMemory', JSON.stringify(this.data));
            return true;
        } catch (e) {
            console.error('Failed to save to localStorage:', e);
            return false;
        }
    },
    
    // Update data from form inputs
    updateFromForms() {
        // Text inputs and textareas
        document.querySelectorAll('input[type="text"], textarea').forEach(input => {
            const section = input.dataset.section;
            const field = input.dataset.field;
            if (section && field) {
                if (field === 'commands') {
                    // Special handling for commands array
                    this.data.base[section][field] = input.value
                        .split(',')
                        .map(cmd => cmd.trim())
                        .filter(cmd => cmd);
                } else {
                    this.data.base[section][field] = input.value;
                }
            }
        });
        
        // Checkboxes
        document.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
            const section = checkbox.dataset.section;
            const field = checkbox.dataset.field;
            if (section && field) {
                this.data.base[section][field] = checkbox.checked;
            }
        });
    },
    
    // Populate form fields from data
    populateForms() {
        // Text inputs and textareas
        document.querySelectorAll('input[type="text"], textarea').forEach(input => {
            const section = input.dataset.section;
            const field = input.dataset.field;
            if (section && field) {
                const value = this.data.base[section][field];
                if (Array.isArray(value)) {
                    input.value = value.join(', ');
                } else {
                    input.value = value || '';
                }
            }
        });
        
        // Checkboxes
        document.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
            const section = checkbox.dataset.section;
            const field = checkbox.dataset.field;
            if (section && field) {
                checkbox.checked = this.data.base[section][field] || false;
            }
        });
    },
    
    // Export context to JSON file
    export() {
        this.updateFromForms();
        this.data.metadata.exportCount++;
        this.save();
        
        const dataStr = JSON.stringify(this.data, null, 2);
        const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
        
        const exportFileDefaultName = `protocol-memory-${new Date().toISOString().split('T')[0]}.json`;
        
        const linkElement = document.createElement('a');
        linkElement.setAttribute('href', dataUri);
        linkElement.setAttribute('download', exportFileDefaultName);
        linkElement.click();
        
        return this.data.metadata.exportCount;
    },
    
    // Import context from JSON
    import(jsonData, replace = false) {
        try {
            const imported = typeof jsonData === 'string' ? JSON.parse(jsonData) : jsonData;
            
            if (replace) {
                this.data = imported;
            } else {
                this.data = this.deepMerge(this.data, imported);
            }
            
            this.populateForms();
            this.save();
            return true;
        } catch (err) {
            console.error('Import failed:', err);
            return false;
        }
    },
    
    // Deep merge helper
    deepMerge(target, source) {
        const output = Object.assign({}, target);
        if (this.isObject(target) && this.isObject(source)) {
            Object.keys(source).forEach(key => {
                if (this.isObject(source[key])) {
                    if (!(key in target))
                        Object.assign(output, { [key]: source[key] });
                    else
                        output[key] = this.deepMerge(target[key], source[key]);
                } else {
                    Object.assign(output, { [key]: source[key] });
                }
            });
        }
        return output;
    },
    
    // Helper to check if item is object
    isObject(item) {
        return item && typeof item === 'object' && !Array.isArray(item);
    }
};

// Make it available globally for now (will be managed by app.js later)
window.ProtocolMemory = ProtocolMemory;