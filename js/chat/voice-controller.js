/**
 * VoiceController - Manages Speech-to-Text and Text-to-Speech
 *
 * Voice I/O A Session: Free tier using browser-native APIs
 * - STT: Web Speech API (webkitSpeechRecognition)
 * - TTS: SpeechSynthesis API
 *
 * Architecture:
 * - Reads settings from modelSettings.getVoiceSettings()
 * - Listens for 'voice-settings-changed' events
 * - Emits events for chat-ui.js to handle
 */

export class VoiceController {
  constructor() {
    // STT state
    this.recognition = null;
    this.isRecording = false;
    this.interimTranscript = '';

    // TTS state
    this.synth = window.speechSynthesis;
    this.currentUtterance = null;
    this.isSpeaking = false;

    // DOM references (set by init)
    this.micButton = null;
    this.chatInput = null;

    // Settings (loaded from modelSettings)
    this.settings = {
      enabled: false,
      autoPlay: false,
      voiceURI: null,
      speed: 1.0
    };

    // Browser support flags
    this.sttSupported = 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window;
    this.ttsSupported = 'speechSynthesis' in window;

    console.log(`🎤 VoiceController: STT=${this.sttSupported}, TTS=${this.ttsSupported}`);
  }

  /**
   * Initialize the voice controller
   * Called after DOM is ready
   */
  init() {
    // Get DOM references
    this.micButton = document.getElementById('chat-mic-btn');
    this.chatInput = document.getElementById('chat-input');

    // Load initial settings
    if (window.modelSettings) {
      this.settings = window.modelSettings.getVoiceSettings();
    }

    // Listen for settings changes (from user interaction)
    window.addEventListener('voice-settings-changed', (e) => {
      this.settings = { ...this.settings, ...e.detail };
      this.updateVisibility();
    });

    // Listen for profile changes (settings may load from cloud after init)
    window.addEventListener('profile-changed', () => {
      // Re-fetch settings after profile change (includes cloud sync)
      setTimeout(() => {
        if (window.modelSettings) {
          this.settings = window.modelSettings.getVoiceSettings();
          this.updateVisibility();
        }
      }, 100); // Small delay to ensure modelSettings has loaded
    });

    // Initialize STT if supported
    if (this.sttSupported) {
      this.initSTT();
    }

    // Bind mic button click
    if (this.micButton) {
      this.micButton.addEventListener('click', () => this.toggleRecording());
    }

    // Update visibility based on initial settings
    this.updateVisibility();

    console.log('🎤 VoiceController initialized');
  }

  /**
   * Initialize Speech-to-Text (Web Speech API)
   */
  initSTT() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.recognition = new SpeechRecognition();

    // Configuration
    this.recognition.continuous = false;      // Stop after pause
    this.recognition.interimResults = true;   // Show results as user speaks
    this.recognition.lang = 'en-US';          // Default language

    // Event handlers
    this.recognition.onstart = () => {
      this.isRecording = true;
      this.updateMicButtonState();
      console.log('🎤 Recording started');
    };

    this.recognition.onresult = (event) => {
      let interimTranscript = '';
      let finalTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += transcript;
        } else {
          interimTranscript += transcript;
        }
      }

      // Show interim results in the textarea
      if (this.chatInput) {
        if (finalTranscript) {
          // Append final transcript to existing content
          const existing = this.chatInput.value.trim();
          this.chatInput.value = existing
            ? existing + ' ' + finalTranscript
            : finalTranscript;
          this.interimTranscript = '';

          // Trigger input event for auto-resize
          this.chatInput.dispatchEvent(new Event('input', { bubbles: true }));
        } else if (interimTranscript) {
          // Show interim (will be replaced)
          this.interimTranscript = interimTranscript;
          // Update placeholder or show interim indicator
        }
      }
    };

    this.recognition.onend = () => {
      this.isRecording = false;
      this.interimTranscript = '';
      this.updateMicButtonState();
      console.log('🎤 Recording ended');
    };

    this.recognition.onerror = (event) => {
      console.error('🎤 Speech recognition error:', event.error);
      this.isRecording = false;
      this.updateMicButtonState();

      // User-friendly error handling
      let message = 'Voice input error';
      switch (event.error) {
        case 'not-allowed':
          message = 'Microphone access denied. Please allow microphone access in your browser settings.';
          break;
        case 'no-speech':
          message = 'No speech detected. Please try again.';
          break;
        case 'network':
          message = 'Network error. Please check your connection.';
          break;
        case 'aborted':
          // User cancelled - no error message needed
          return;
      }

      // Show error to user (emit event for UI to handle)
      window.dispatchEvent(new CustomEvent('voice-error', { detail: { message } }));
    };
  }

  /**
   * Toggle recording state
   */
  toggleRecording() {
    if (!this.sttSupported) {
      window.dispatchEvent(new CustomEvent('voice-error', {
        detail: { message: 'Voice input is not supported in this browser. Try Chrome or Safari.' }
      }));
      return;
    }

    if (this.isRecording) {
      this.stopRecording();
    } else {
      this.startRecording();
    }
  }

  /**
   * Start recording
   */
  startRecording() {
    if (!this.recognition || this.isRecording) return;

    // Stop TTS if playing (user wants to speak)
    if (this.isSpeaking) {
      this.stopSpeaking();
    }

    try {
      this.recognition.start();
    } catch (e) {
      console.error('🎤 Failed to start recording:', e);
      // May already be running - try to abort and restart
      this.recognition.abort();
      setTimeout(() => {
        try {
          this.recognition.start();
        } catch (e2) {
          console.error('🎤 Failed to restart recording:', e2);
        }
      }, 100);
    }
  }

  /**
   * Stop recording
   */
  stopRecording() {
    if (!this.recognition || !this.isRecording) return;
    this.recognition.stop();
  }

  /**
   * Update mic button visual state
   */
  updateMicButtonState() {
    if (!this.micButton) return;

    if (this.isRecording) {
      this.micButton.classList.add('recording');
      this.micButton.title = 'Stop recording';
    } else {
      this.micButton.classList.remove('recording');
      this.micButton.title = 'Voice input';
    }
  }

  /**
   * Update button visibility based on settings
   * Claude iOS pattern: All buttons always visible (mic when voice enabled, send always)
   * CSS Grid handles stacked layout on mobile for maximum textarea width
   */
  updateVisibility() {
    // Mic: visible when voice enabled
    if (this.micButton) {
      this.micButton.style.display = this.settings.enabled ? 'flex' : 'none';
    }

    // Also update play buttons on existing messages
    document.querySelectorAll('.chat-message__play').forEach(btn => {
      btn.style.display = this.settings.enabled ? 'inline-flex' : 'none';
    });
  }

  // =========================================================================
  // TEXT-TO-SPEECH (TTS)
  // =========================================================================

  /**
   * Speak text using SpeechSynthesis
   * @param {string} text - Text to speak
   * @param {HTMLElement} [button] - Optional button to update state
   */
  speak(text, button = null) {
    if (!this.ttsSupported || !text) return;

    // Filter out [!wrap] blocks - don't read aloud
    const cleanText = this.filterWrapBlocks(text);
    if (!cleanText.trim()) return;

    // Stop any current speech
    this.stopSpeaking();

    // Create utterance
    const utterance = new SpeechSynthesisUtterance(cleanText);

    // Apply settings
    utterance.rate = this.settings.speed || 1.0;

    // Set voice if specified
    if (this.settings.voiceURI) {
      const voices = this.synth.getVoices();
      const voice = voices.find(v => v.voiceURI === this.settings.voiceURI);
      if (voice) {
        utterance.voice = voice;
      }
    }

    // Event handlers
    utterance.onstart = () => {
      this.isSpeaking = true;
      this.currentUtterance = utterance;
      if (button) {
        button.classList.add('playing');
        button.innerHTML = '⏸';
        button.title = 'Pause';
      }
    };

    utterance.onend = () => {
      this.isSpeaking = false;
      this.currentUtterance = null;
      if (button) {
        button.classList.remove('playing');
        button.innerHTML = '▶';
        button.title = 'Play';
      }
    };

    utterance.onerror = (event) => {
      console.error('🔊 TTS error:', event.error);
      this.isSpeaking = false;
      this.currentUtterance = null;
      if (button) {
        button.classList.remove('playing');
        button.innerHTML = '▶';
      }
    };

    // Speak
    this.synth.speak(utterance);
  }

  /**
   * Stop current speech
   */
  stopSpeaking() {
    if (this.synth) {
      this.synth.cancel();
    }
    this.isSpeaking = false;
    this.currentUtterance = null;

    // Reset all play buttons
    document.querySelectorAll('.chat-message__play.playing').forEach(btn => {
      btn.classList.remove('playing');
      btn.innerHTML = '▶';
      btn.title = 'Play';
    });
  }

  /**
   * Toggle play/pause for a specific message
   * @param {string} text - Text to speak
   * @param {HTMLElement} button - Play button element
   */
  togglePlay(text, button) {
    if (this.isSpeaking && button.classList.contains('playing')) {
      // Pause/stop current
      this.stopSpeaking();
    } else {
      // Start speaking
      this.speak(text, button);
    }
  }

  /**
   * Filter out [!wrap] blocks from text before TTS
   * @param {string} text - Raw text that may contain wrap blocks
   * @returns {string} Text with wrap blocks removed
   */
  filterWrapBlocks(text) {
    if (!text) return '';
    // Remove [!wrap]...[/wrap] blocks
    return text.replace(/\[!wrap\][\s\S]*?\[\/wrap\]/gi, '').trim();
  }

  /**
   * Auto-play AI response if enabled
   * Called by chat-ui.js when AI response is complete
   * @param {string} text - AI response text
   */
  autoPlayIfEnabled(text) {
    if (this.settings.enabled && this.settings.autoPlay && text) {
      // Small delay to let UI settle
      setTimeout(() => {
        this.speak(text);
      }, 100);
    }
  }

  /**
   * Create a play button for a message
   * @returns {HTMLButtonElement} Play button element
   */
  createPlayButton() {
    const btn = document.createElement('button');
    btn.className = 'chat-message__play';
    btn.innerHTML = '▶';
    btn.title = 'Play';
    btn.style.display = this.settings.enabled ? 'inline-flex' : 'none';
    return btn;
  }
}

// Export singleton instance
export const voiceController = new VoiceController();

// Also expose on window for debugging
if (typeof window !== 'undefined') {
  window.voiceController = voiceController;
}
