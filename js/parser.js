// Protocol Memory - Response Parser Module

class ResponseParser {
    constructor() {
        // No initialization needed
    }
    
    // Parse AI response and extract JSON
    parse(response) {
        if (!response || !response.trim()) {
            throw new Error('No response to parse');
        }
        
        // Try to find JSON in the response using multiple patterns
        const jsonMatch = response.match(/```json\s*([\s\S]*?)```/) || 
                          response.match(/```\s*([\s\S]*?)```/) ||
                          response.match(/(\{[\s\S]*\})/);
        
        if (!jsonMatch) {
            throw new Error('No JSON found in response');
        }
        
        const jsonStr = jsonMatch[1] || jsonMatch[0];
        
        try {
            const updates = JSON.parse(jsonStr);
            return updates;
        } catch (e) {
            console.error('🤔 AI response speaks in tongues:', e);
            throw new Error('Could not parse AI response as JSON: ' + e.message);
        }
    }
    
    // Apply updates to Protocol Memory data
    applyUpdates(updates, storage) {
        try {
            // Use the storage's deep merge method
            const mergedData = storage.deepMerge(storage.data, updates);
            storage.data = mergedData;
            
            // Update forms with new data
            storage.populateForms();
            
            // Save to localStorage
            storage.save();
            
            return true;
        } catch (e) {
            console.error('🎭 Update spell misfired:', e);
            throw new Error('Failed to apply updates: ' + e.message);
        }
    }
    
    // Parse and apply in one step
    parseAndApply(response, storage) {
        const updates = this.parse(response);
        this.applyUpdates(updates, storage);
        return updates;
    }
    
    // Validate that the parsed JSON has expected structure
    validateUpdates(updates) {
        if (!updates || typeof updates !== 'object') {
            throw new Error('Updates must be a valid object');
        }
        
        // Check if it looks like a Protocol Memory update
        const validTopLevelKeys = ['base', 'metadata'];
        const hasValidKeys = Object.keys(updates).some(key => validTopLevelKeys.includes(key));
        
        if (!hasValidKeys) {
            console.warn('🎭 This doesn\'t look like Protocol Memory format...');
        }
        
        return true;
    }
    
    // Extract specific sections from updates
    extractSection(updates, sectionPath) {
        const parts = sectionPath.split('.');
        let current = updates;
        
        for (const part of parts) {
            if (current && typeof current === 'object' && part in current) {
                current = current[part];
            } else {
                return null;
            }
        }
        
        return current;
    }
    
    // Preview what would change without applying
    previewChanges(response, storage) {
        try {
            const updates = this.parse(response);
            this.validateUpdates(updates);
            
            const preview = [];
            
            if (updates.base) {
                Object.keys(updates.base).forEach(section => {
                    if (storage.data.base[section]) {
                        const changes = this.compareSection(storage.data.base[section], updates.base[section]);
                        if (changes.length > 0) {
                            preview.push({
                                section,
                                changes
                            });
                        }
                    }
                });
            }
            
            if (updates.metadata) {
                const metaChanges = this.compareSection(storage.data.metadata, updates.metadata);
                if (metaChanges.length > 0) {
                    preview.push({
                        section: 'metadata',
                        changes: metaChanges
                    });
                }
            }
            
            return preview;
        } catch (e) {
            throw new Error('Failed to preview changes: ' + e.message);
        }
    }
    
    // Compare two sections and return list of changes
    compareSection(current, updated) {
        const changes = [];
        
        Object.keys(updated).forEach(key => {
            if (JSON.stringify(current[key]) !== JSON.stringify(updated[key])) {
                changes.push({
                    field: key,
                    from: current[key],
                    to: updated[key]
                });
            }
        });
        
        return changes;
    }
}

// Make it available globally for now
window.ResponseParser = ResponseParser;