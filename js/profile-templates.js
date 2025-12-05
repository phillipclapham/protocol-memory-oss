/**
 * Profile Purposes Module
 *
 * Provides purpose categories for creating new profiles.
 * Purposes define the TYPE and visual identity of a profile, NOT the content.
 * Content must come from the user to be meaningful to the AI.
 */

/**
 * Profile Purpose Definitions
 *
 * Purposes provide categorization and visual identity for profiles.
 * They do NOT pre-fill content - that must come from the user to be meaningful.
 *
 * Each purpose includes:
 * - Basic profile metadata (name, type, colors, icon)
 * - Use case description for UI
 * - Guidance hints for contextual placeholder text
 */
const profileTemplates = {
    personal: {
        name: "Personal",
        type: "personal",
        description: "For personal conversations, learning, and everyday AI assistance",
        icon: "home",
        avatarColor: "#10b981", // Emerald green
        useCase: "Perfect for everyday questions, learning new topics, and personal growth",
        // Guidance for placeholder text - NOT pre-filled content
        guidance: {
            identity: "Who are you outside of work? Your values, interests, how you think and learn...",
            identityExample: "Example: Lifelong learner, curious about science and philosophy, prefer thorough explanations with examples"
        }
    },

    work: {
        name: "Work",
        type: "work",
        description: "For professional tasks, decisions, and business communications",
        icon: "briefcase",
        avatarColor: "#3b82f6", // Blue
        useCase: "Ideal for business strategy, professional communications, and workplace productivity",
        guidance: {
            identity: "Your professional role, expertise, and how you prefer to communicate at work...",
            identityExample: "Example: Senior product manager, 8 years in SaaS, prefer concise decision-focused communication"
        }
    },

    creative: {
        name: "Creative",
        type: "creative",
        description: "For brainstorming, artistic projects, and innovative thinking",
        icon: "palette",
        avatarColor: "#8b5cf6", // Purple
        useCase: "Best for creative projects, artistic work, and breaking conventional thinking",
        guidance: {
            identity: "Your creative pursuits and artistic values. How you like to brainstorm and create...",
            identityExample: "Example: Fiction writer working on a fantasy novel, care about prose quality and world-consistency"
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
        guidance: template.guidance // Return guidance for contextual placeholders (no pre-filled content)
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
 * Validate purpose data structure
 * @param {Object} template - Purpose object to validate
 * @returns {boolean} True if valid purpose
 */
function validateTemplate(template) {
    const requiredFields = [
        'name', 'type', 'description', 'icon', 'avatarColor', 'useCase'
    ];

    const hasRequiredFields = requiredFields.every(field =>
        template.hasOwnProperty(field) && template[field]
    );

    return hasRequiredFields;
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
 * Initialize purpose system when page loads
 */
function initializeTemplateSystem() {
    // Validate all purposes
    let validPurposes = 0;
    Object.entries(profileTemplates).forEach(([key, template]) => {
        if (validateTemplate(template)) {
            validPurposes++;
        } else {
            console.warn(`🎯 Invalid purpose detected: ${key}`);
        }
    });

    console.log(`🎯 Profile Purpose System initialized: ${validPurposes} valid purposes`);
    console.log('🎯 Available purposes:', Object.keys(profileTemplates));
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