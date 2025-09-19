/**
 * Profile Templates Module
 *
 * Provides starter templates for creating new profiles with sensible defaults
 * for different use cases. Templates include default identity and thinking style data.
 */

/**
 * Profile Template Definitions
 * Each template includes:
 * - Basic profile metadata (name, type, colors, icon)
 * - Default data for identity and thinking_style sections
 * - Use case description for UI
 */
const profileTemplates = {
    personal: {
        name: "Personal",
        type: "personal",
        description: "For personal conversations, learning, and casual AI assistance",
        icon: "home",
        avatarColor: "#10b981", // Emerald green
        useCase: "Perfect for everyday questions, learning new topics, and personal productivity",
        defaultData: {
            identity: {
                role: "Individual",
                style: "Casual, personal",
                background: "Personal life, hobbies, learning",
                goals: "Understanding, growth, personal development"
            },
            thinking_style: {
                approach: "Exploratory",
                depth: "Balanced",
                style: "Conversational and supportive"
            }
        }
    },

    work: {
        name: "Work",
        type: "work",
        description: "For professional tasks, decision-making, and business communications",
        icon: "briefcase",
        avatarColor: "#3b82f6", // Blue
        useCase: "Ideal for business strategy, professional communications, and workplace productivity",
        defaultData: {
            identity: {
                role: "Professional",
                style: "Direct, focused",
                background: "Business environment, professional responsibilities",
                goals: "Efficiency, results, professional growth"
            },
            thinking_style: {
                approach: "Analytical",
                depth: "Thorough",
                style: "Professional and results-oriented"
            }
        }
    },

    creative: {
        name: "Creative",
        type: "creative",
        description: "For brainstorming, artistic projects, and innovative thinking",
        icon: "palette",
        avatarColor: "#8b5cf6", // Purple
        useCase: "Best for brainstorming, artistic projects, and breaking conventional thinking",
        defaultData: {
            identity: {
                role: "Creator",
                style: "Open, experimental",
                background: "Creative projects, artistic endeavors, innovation",
                goals: "Innovation, artistic expression, creative breakthroughs"
            },
            thinking_style: {
                approach: "Divergent",
                depth: "Expansive",
                style: "Creative and exploratory"
            }
        }
    }
};

/**
 * Get all available profile templates
 * @returns {Object} Object containing all profile templates
 */
function getProfileTemplates() {
    return profileTemplates;
}

/**
 * Get a specific profile template by key
 * @param {string} templateKey - The template key
 * @returns {Object|null} The template object or null if not found
 */
function getProfileTemplate(templateKey) {
    return profileTemplates[templateKey] || null;
}

/**
 * Get array of template keys for UI display
 * @returns {Array} Array of template keys
 */
function getTemplateKeys() {
    return Object.keys(profileTemplates);
}

/**
 * Create profile options from a template
 * @param {string} templateKey - The template key
 * @param {string} customName - Optional custom name override
 * @returns {Object|null} Profile creation options or null if template not found
 */
function createProfileFromTemplate(templateKey, customName = null) {
    const template = getProfileTemplate(templateKey);
    if (!template) {
        console.warn(`📚 Template '${templateKey}' not found in library`);
        return null;
    }

    // Create profile options with template defaults
    const profileOptions = {
        name: customName || template.name,
        type: template.type,
        avatarColor: template.avatarColor,
        avatarIcon: template.icon,
        isDefault: false // Never make template profiles default automatically
    };

    return {
        profileOptions,
        template,
        defaultData: template.defaultData // Return default data for populating forms
    };
}

/**
 * Generate profile name suggestions based on template and existing profiles
 * @param {string} templateKey - The template key
 * @param {Array} existingProfiles - Array of existing profile objects
 * @returns {Array} Array of suggested names
 */
function generateNameSuggestions(templateKey, existingProfiles = []) {
    const template = getProfileTemplate(templateKey);
    if (!template) return [];

    const existingNames = existingProfiles.map(p => p.name.toLowerCase());
    const baseName = template.name;

    const suggestions = [baseName];

    // Generate numbered variations if base name exists
    if (existingNames.includes(baseName.toLowerCase())) {
        for (let i = 2; i <= 5; i++) {
            const numberedName = `${baseName} ${i}`;
            if (!existingNames.includes(numberedName.toLowerCase())) {
                suggestions.push(numberedName);
            }
        }
    }

    // Add contextual suggestions based on template type
    const contextualNames = {
        work: ['Office', 'Business', 'Professional', 'Corporate'],
        personal: ['Home', 'Life', 'Daily', 'General'],
        creative: ['Art', 'Ideas', 'Innovation', 'Studio']
    };

    if (contextualNames[templateKey]) {
        contextualNames[templateKey].forEach(name => {
            if (!existingNames.includes(name.toLowerCase())) {
                suggestions.push(name);
            }
        });
    }

    return suggestions.slice(0, 4); // Return up to 4 suggestions
}

/**
 * Validate template data structure
 * @param {Object} template - Template object to validate
 * @returns {boolean} True if valid template
 */
function validateTemplate(template) {
    const requiredFields = [
        'name', 'type', 'description', 'icon', 'avatarColor',
        'useCase', 'defaultData'
    ];

    const hasRequiredFields = requiredFields.every(field =>
        template.hasOwnProperty(field) && template[field]
    );

    if (!hasRequiredFields) {
        return false;
    }

    // Validate defaultData structure
    const defaultData = template.defaultData;
    if (!defaultData.identity || !defaultData.thinking_style) {
        return false;
    }

    return true;
}

/**
 * Get template statistics for analytics
 * @returns {Object} Template usage statistics
 */
function getTemplateStats() {
    const templates = Object.keys(profileTemplates);
    return {
        totalTemplates: templates.length,
        availableTypes: templates
    };
}

/**
 * Initialize template system when page loads
 */
function initializeTemplateSystem() {
    // Validate all templates
    let validTemplates = 0;
    Object.entries(profileTemplates).forEach(([key, template]) => {
        if (validateTemplate(template)) {
            validTemplates++;
        } else {
            console.warn(`📚 Invalid template detected: ${key}`);
        }
    });

    console.log(`📚 Profile Template System initialized: ${validTemplates} valid templates`);
    console.log('📚 Available templates:', Object.keys(profileTemplates));
}

// Export functions for use by other modules
if (typeof module !== 'undefined' && module.exports) {
    // Node.js environment
    module.exports = {
        getProfileTemplates,
        getProfileTemplate,
        getTemplateKeys,
        createProfileFromTemplate,
        generateNameSuggestions,
        validateTemplate,
        getTemplateStats,
        initializeTemplateSystem
    };
} else {
    // Browser environment
    window.ProfileTemplates = {
        getProfileTemplates,
        getProfileTemplate,
        getTemplateKeys,
        createProfileFromTemplate,
        generateNameSuggestions,
        validateTemplate,
        getTemplateStats,
        initializeTemplateSystem
    };
}