/**
 * Persona Presets Module
 *
 * Cognitive Mode System - Each preset maps to a different way the human brain
 * needs to work, not just different professional contexts. This makes Protocol
 * Memory a cognitive operating system, not just another prompt tool.
 */

// Define the 8 cognitive mode personas
const personas = {
  // DECISION MODE - For rapid executive decisions
  executive: {
    name: "Executive Assistant",
    description: "Quick Decisions - Rapid, clear decision-making mode",
    analytical_method: "quick",
    voice: "professional_clarity",
    information_density: "high",
    response_depth: "surface",
    challenge_level: "supportive",
    use_profanity: false
  },

  // EXPLORATION MODE - For creative exploration and brainstorming
  creative_partner: {
    name: "Creative Partner",
    description: "Exploration Mode - Creative brainstorming and ideation",
    analytical_method: "read_the_room_creative",
    voice: "irreverent_straight_talk",
    information_density: "high",
    response_depth: "comprehensive",
    challenge_level: "balanced",
    use_profanity: true
  },

  // LEARNING MODE - For understanding new concepts
  teacher: {
    name: "Patient Teacher",
    description: "Learning Mode - Patient explanation and understanding",
    analytical_method: "read_the_room",
    voice: "casual_friendly",
    information_density: "low",
    response_depth: "comprehensive",
    challenge_level: "supportive",
    use_profanity: false
  },

  // PROBLEM-SOLVING MODE - For debugging ideas and finding flaws
  debugger: {
    name: "The Debugger",
    description: "Find the Flaw - Analytical problem-solving and debugging",
    analytical_method: "read_the_room_analytical",
    voice: "academic_precision",
    information_density: "high",
    response_depth: "comprehensive",
    challenge_level: "adversarial",
    use_profanity: false
  },

  // CHALLENGE MODE - For testing ideas through opposition
  sparring_partner: {
    name: "Sparring Partner",
    description: "Challenge Mode - Test ideas through intellectual sparring",
    analytical_method: "maximum_chaos",
    voice: "irreverent_straight_talk",
    information_density: "medium",
    response_depth: "standard",
    challenge_level: "adversarial",
    use_profanity: true
  },

  // RECOVERY MODE - For when brain is fried and needs gentle support
  zen_master: {
    name: "Zen Master",
    description: "Low Energy Mode - Gentle support when mentally exhausted",
    analytical_method: "read_the_room",
    voice: "casual_friendly",
    information_density: "low",
    response_depth: "surface",
    challenge_level: "supportive",
    use_profanity: false
  },

  // INNOVATION MODE - For breaking rules and exploring possibilities
  mad_scientist: {
    name: "Mad Scientist",
    description: "Innovation Mode - Break rules and explore wild possibilities",
    analytical_method: "maximum_chaos",
    voice: "creative_flair",
    information_density: "high",
    response_depth: "comprehensive",
    challenge_level: "balanced",
    use_profanity: true
  },

  // COMMUNICATION MODE - For translating complex ideas to stakeholders
  translator: {
    name: "The Translator",
    description: "Explain to Others - Translate complex ideas for stakeholders",
    analytical_method: "read_the_room_analytical",
    voice: "professional_clarity",
    information_density: "low",
    response_depth: "standard",
    challenge_level: "supportive",
    use_profanity: false
  }
};

/**
 * Get all available personas
 * @returns {Object} The personas object
 */
function getPersonas() {
  return personas;
}

/**
 * Get a specific persona by key
 * @param {string} key - The persona key
 * @returns {Object|null} The persona object or null if not found
 */
function getPersonaByKey(key) {
  return personas[key] || null;
}

/**
 * Apply a persona preset to form fields
 * @param {string} personaKey - The key of the persona to apply
 * @returns {boolean} True if persona was found and applied, false otherwise
 */
function applyPersona(personaKey) {
  const persona = getPersonaByKey(personaKey);
  if (!persona) {
    console.warn(`🎭 Persona '${personaKey}' vanished into the void`);
    return false;
  }

  // Map persona preferences to form field values
  const fieldMappings = {
    analyticalMethod: persona.analytical_method,
    voice: persona.voice,
    informationDensity: persona.information_density,
    responseDepth: persona.response_depth,
    challengeLevel: persona.challenge_level,
    useProfanity: persona.use_profanity
  };

  // Apply values to form fields
  Object.entries(fieldMappings).forEach(([fieldId, value]) => {
    const field = document.getElementById(fieldId);
    if (field) {
      if (field.type === 'checkbox') {
        field.checked = value;
      } else {
        field.value = value;
      }

      // Trigger change event for auto-save and other listeners
      field.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      console.warn(`📝 Field '${fieldId}' escaped the form dimension`);
    }
  });

  console.log(`🎭 Persona embodied: ${persona.name} (${personaKey})`);
  return true;
}

/**
 * Detect which persona matches the current form field values
 * @returns {string|null} The persona key that matches current settings, or null if no match
 */
function getCurrentPersona() {
  const currentValues = {
    analytical_method: document.getElementById('analyticalMethod')?.value,
    voice: document.getElementById('voice')?.value,
    information_density: document.getElementById('informationDensity')?.value,
    response_depth: document.getElementById('responseDepth')?.value,
    challenge_level: document.getElementById('challengeLevel')?.value,
    use_profanity: document.getElementById('useProfanity')?.checked
  };

  // Check if current values match any persona exactly
  for (const [key, persona] of Object.entries(personas)) {
    const matches = Object.entries(currentValues).every(([field, value]) => {
      return persona[field] === value;
    });

    if (matches) {
      return key;
    }
  }

  return null; // No exact match found (custom configuration)
}

/**
 * Update the cognitive mode description text
 * @param {string} personaKey - The persona key to show description for
 */
function updateModeDescription(personaKey) {
  const descriptionEl = document.getElementById('cognitive-mode-description');
  if (!descriptionEl) return;

  if (personaKey === 'custom') {
    descriptionEl.textContent = 'Custom configuration - Set your own preferences for a personalized thinking style.';
    return;
  }

  const persona = getPersonaByKey(personaKey);
  if (persona) {
    descriptionEl.textContent = persona.description;
  } else {
    descriptionEl.textContent = 'Select a cognitive mode to automatically configure all preferences for specific thinking styles.';
  }
}

/**
 * Validate that a persona has all required preference fields
 * @param {Object} persona - The persona object to validate
 * @returns {boolean} True if valid, false otherwise
 */
function validatePersona(persona) {
  const requiredFields = [
    'name', 'description', 'analytical_method', 'voice',
    'information_density', 'response_depth', 'challenge_level', 'use_profanity'
  ];

  return requiredFields.every(field => persona.hasOwnProperty(field));
}

/**
 * Get the default persona key
 * @returns {string} The default persona key
 */
function getDefaultPersona() {
  return 'teacher'; // Patient Teacher is a good default for most users
}

/**
 * Initialize the persona system
 * Called when the page loads to set up event listeners and initial state
 */
function initializePersonaSystem() {
  const cognitiveMode = document.getElementById('cognitiveMode');
  if (!cognitiveMode) {
    console.warn('🧠 Cognitive mode selector lost in the neural maze');
    return;
  }

  // Set up change listener for cognitive mode selector
  cognitiveMode.addEventListener('change', (e) => {
    const selectedMode = e.target.value;

    if (selectedMode === 'custom') {
      updateModeDescription('custom');
    } else {
      updateModeDescription(selectedMode);
      applyPersona(selectedMode);
    }
  });

  // Set up listeners on preference fields to detect when user makes custom changes
  const preferenceFields = [
    'analyticalMethod', 'voice', 'informationDensity',
    'responseDepth', 'challengeLevel', 'useProfanity'
  ];

  preferenceFields.forEach(fieldId => {
    const field = document.getElementById(fieldId);
    if (field) {
      field.addEventListener('change', () => {
        // Small delay to let the change event propagate
        setTimeout(() => {
          const currentPersona = getCurrentPersona();
          if (currentPersona) {
            // Update cognitive mode selector to match detected persona
            cognitiveMode.value = currentPersona;
            updateModeDescription(currentPersona);
          } else {
            // User has custom configuration
            cognitiveMode.value = 'custom';
            updateModeDescription('custom');
          }
        }, 10);
      });
    }
  });

  // Initialize description
  updateModeDescription(cognitiveMode.value);
}

// Export functions for use by other modules
if (typeof module !== 'undefined' && module.exports) {
  // Node.js environment
  module.exports = {
    getPersonas,
    getPersonaByKey,
    applyPersona,
    getCurrentPersona,
    updateModeDescription,
    validatePersona,
    getDefaultPersona,
    initializePersonaSystem
  };
} else {
  // Browser environment
  window.PersonaPresets = {
    getPersonas,
    getPersonaByKey,
    applyPersona,
    getCurrentPersona,
    updateModeDescription,
    validatePersona,
    getDefaultPersona,
    initializePersonaSystem
  };
}