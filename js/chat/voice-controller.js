/**
 * VoiceController - Manages Speech-to-Text and Text-to-Speech
 *
 * Voice I/O A: Free tier using browser-native APIs
 * - STT: Web Speech API (webkitSpeechRecognition)
 * - TTS: SpeechSynthesis API
 *
 * Voice I/O B: Pro tier using OpenAI APIs
 * - STT: Whisper API (better accuracy)
 * - TTS: OpenAI TTS (premium voices)
 *
 * Architecture:
 * - Reads settings from modelSettings.getVoiceSettings()
 * - Listens for 'voice-settings-changed' events
 * - Emits events for chat-ui.js to handle
 * - Pro tier: isPro() + hasOpenAIKey() → use OpenAI APIs
 * - Free tier: Web Speech API fallback
 */

// Constants
// Session 13c: OpenAI key now handled by ApiKeyManager for user-scoped storage
const SUPABASE_URL = 'https://urfuxifxphtqsrkuoifn.supabase.co';

// OpenAI TTS voices
export const OPENAI_VOICES = [
  { id: 'alloy', name: 'Alloy (Neutral)' },
  { id: 'echo', name: 'Echo (Male)' },
  { id: 'fable', name: 'Fable (British)' },
  { id: 'onyx', name: 'Onyx (Deep Male)' },
  { id: 'nova', name: 'Nova (Female)' },
  { id: 'shimmer', name: 'Shimmer (Soft Female)' }
];

export class VoiceController {
  constructor() {
    // STT state (Web Speech)
    this.recognition = null;
    this.isRecording = false;
    this.interimTranscript = '';

    // STT state (Whisper/MediaRecorder)
    this.mediaRecorder = null;
    this.audioChunks = [];
    this.isTranscribing = false;

    // TTS state
    this.synth = window.speechSynthesis;
    this.currentUtterance = null;
    this.isSpeaking = false;
    this.currentAudio = null; // For OpenAI TTS audio element

    // DOM references (set by init)
    this.micButton = null;
    this.chatInput = null;

    // Settings (loaded from modelSettings)
    this.settings = {
      enabled: false,
      autoPlay: false,
      voiceURI: null,
      speed: 1.0,
      sttQuality: 'premium',  // 'premium' (Whisper) or 'standard' (Web Speech)
      ttsQuality: 'premium'   // 'premium' (OpenAI TTS) or 'standard' (SpeechSynthesis)
    };

    // Browser support flags
    this.sttSupported = 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window;
    this.ttsSupported = 'speechSynthesis' in window;
    this.mediaRecorderSupported = 'MediaRecorder' in window;

    // Pro tier cache (refreshed on init and profile change)
    this._isPro = false;
    this._proChecked = false;

    console.log(`🎤 VoiceController: STT=${this.sttSupported}, TTS=${this.ttsSupported}, MediaRecorder=${this.mediaRecorderSupported}`);
  }

  // ===========================================================================
  // INITIALIZATION
  // ===========================================================================

  /**
   * Initialize the voice controller
   * Called after DOM is ready
   */
  async init() {
    // Get DOM references
    this.micButton = document.getElementById('chat-mic-btn');
    this.chatInput = document.getElementById('chat-input');

    // Load initial settings
    if (window.modelSettings) {
      this.settings = window.modelSettings.getVoiceSettings();
    }

    // Check Pro status
    await this.refreshProStatus();

    // Listen for settings changes (from user interaction)
    window.addEventListener('voice-settings-changed', (e) => {
      this.settings = { ...this.settings, ...e.detail };
      this.updateVisibility();
    });

    // Listen for profile changes (settings may load from cloud after init)
    window.addEventListener('profile-changed', async () => {
      // Re-fetch settings and Pro status after profile change
      setTimeout(async () => {
        if (window.modelSettings) {
          this.settings = window.modelSettings.getVoiceSettings();
          this.updateVisibility();
        }
        await this.refreshProStatus();
      }, 100); // Small delay to ensure modelSettings has loaded
    });

    // Initialize Web Speech STT if supported (always available as fallback)
    if (this.sttSupported) {
      this.initWebSpeechSTT();
    }

    // Bind mic button click
    if (this.micButton) {
      this.micButton.addEventListener('click', () => this.toggleRecording());
    }

    // Update visibility based on initial settings
    this.updateVisibility();

    console.log('🎤 VoiceController initialized', {
      isPro: this._isPro,
      hasOpenAIKey: this.hasOpenAIKey(),
      sttQuality: this.settings.sttQuality,
      ttsQuality: this.settings.ttsQuality,
      useProSTT: this.useProSTT(),
      useProTTS: this.useProTTS()
    });
  }

  // ===========================================================================
  // PRO TIER DETECTION
  // ===========================================================================

  /**
   * Refresh Pro subscription status
   */
  async refreshProStatus() {
    try {
      if (window.stripeManager) {
        this._isPro = await window.stripeManager.isPro();
      } else {
        this._isPro = false;
      }
      this._proChecked = true;
    } catch (e) {
      console.warn('🎤 Failed to check Pro status:', e);
      this._isPro = false;
    }
  }

  /**
   * Check if user has Pro subscription
   * @returns {boolean}
   */
  isPro() {
    return this._isPro;
  }

  /**
   * Get OpenAI API key from user-scoped storage (Session 13c)
   * @returns {string|null}
   */
  getOpenAIKey() {
    return window.ApiKeyManager?.getKey('openai') || null;
  }

  /**
   * Check if OpenAI key is configured
   * @returns {boolean}
   */
  hasOpenAIKey() {
    return !!this.getOpenAIKey();
  }

  /**
   * Check if Pro voice features should be used (legacy - checks both STT and TTS)
   * Requires: Pro subscription + OpenAI key configured
   * @returns {boolean}
   * @deprecated Use useProSTT() or useProTTS() for specific checks
   */
  useProVoice() {
    return this.isPro() && this.hasOpenAIKey();
  }

  /**
   * Check if Pro STT (Whisper) should be used
   * Requires: Pro subscription + OpenAI key + sttQuality set to 'premium'
   * @returns {boolean}
   */
  useProSTT() {
    return this.isPro() && this.hasOpenAIKey() && this.settings.sttQuality === 'premium';
  }

  /**
   * Check if Pro TTS (OpenAI) should be used
   * Requires: Pro subscription + OpenAI key + ttsQuality set to 'premium'
   * @returns {boolean}
   */
  useProTTS() {
    return this.isPro() && this.hasOpenAIKey() && this.settings.ttsQuality === 'premium';
  }

  // ===========================================================================
  // SPEECH-TO-TEXT (STT)
  // ===========================================================================

  /**
   * Initialize Web Speech API STT (free tier / fallback)
   */
  initWebSpeechSTT() {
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
      console.log('🎤 Web Speech recording started');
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
        }
      }
    };

    this.recognition.onend = () => {
      this.isRecording = false;
      this.interimTranscript = '';
      this.updateMicButtonState();
      console.log('🎤 Web Speech recording ended');
    };

    this.recognition.onerror = (event) => {
      console.error('🎤 Web Speech error:', event.error);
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

      window.dispatchEvent(new CustomEvent('voice-error', { detail: { message } }));
    };
  }

  /**
   * Toggle recording state
   */
  toggleRecording() {
    if (this.isRecording) {
      this.stopRecording();
    } else {
      this.startRecording();
    }
  }

  /**
   * Start recording - routes to Whisper or Web Speech based on sttQuality setting
   */
  async startRecording() {
    if (this.isRecording) return;

    // Stop TTS if playing (user wants to speak)
    if (this.isSpeaking) {
      this.stopSpeaking();
    }

    // Route to appropriate STT method based on quality setting
    if (this.useProSTT() && this.mediaRecorderSupported) {
      await this.startWhisperRecording();
    } else if (this.sttSupported) {
      this.startWebSpeechRecording();
    } else {
      window.dispatchEvent(new CustomEvent('voice-error', {
        detail: { message: 'Voice input is not supported in this browser. Try Chrome or Safari.' }
      }));
    }
  }

  /**
   * Stop recording
   */
  stopRecording() {
    if (!this.isRecording) return;

    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      // Whisper recording - stop will trigger ondataavailable and onstop
      this.mediaRecorder.stop();
    } else if (this.recognition) {
      // Web Speech recording
      this.recognition.stop();
    }
  }

  /**
   * Start Web Speech API recording (free tier)
   */
  startWebSpeechRecording() {
    if (!this.recognition) return;

    try {
      this.recognition.start();
    } catch (e) {
      console.error('🎤 Failed to start Web Speech:', e);
      // May already be running - try to abort and restart
      this.recognition.abort();
      setTimeout(() => {
        try {
          this.recognition.start();
        } catch (e2) {
          console.error('🎤 Failed to restart Web Speech:', e2);
        }
      }, 100);
    }
  }

  /**
   * Start Whisper recording (Pro tier)
   * Uses MediaRecorder to capture audio, then sends to Whisper API
   */
  async startWhisperRecording() {
    try {
      // Request microphone access
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      // Create MediaRecorder
      this.mediaRecorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4'
      });
      this.audioChunks = [];

      // Collect audio data
      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.audioChunks.push(event.data);
        }
      };

      // Handle recording stop
      this.mediaRecorder.onstop = async () => {
        // Stop all tracks to release microphone
        stream.getTracks().forEach(track => track.stop());

        // Update state
        this.isRecording = false;
        this.isTranscribing = true;
        this.updateMicButtonState();

        // Transcribe with Whisper
        await this.transcribeWithWhisper();
      };

      // Start recording
      this.mediaRecorder.start();
      this.isRecording = true;
      this.updateMicButtonState();
      console.log('🎤 Whisper recording started');

    } catch (e) {
      console.error('🎤 Failed to start Whisper recording:', e);

      if (e.name === 'NotAllowedError') {
        window.dispatchEvent(new CustomEvent('voice-error', {
          detail: { message: 'Microphone access denied. Please allow microphone access.' }
        }));
      } else {
        // Fallback to Web Speech
        console.log('🎤 Falling back to Web Speech');
        this.startWebSpeechRecording();
      }
    }
  }

  /**
   * Transcribe audio with Whisper API
   */
  async transcribeWithWhisper() {
    if (this.audioChunks.length === 0) {
      this.isTranscribing = false;
      this.updateMicButtonState();
      return;
    }

    try {
      // Create audio blob
      const audioBlob = new Blob(this.audioChunks, {
        type: this.mediaRecorder?.mimeType || 'audio/webm'
      });

      // Create form data
      const formData = new FormData();
      formData.append('file', audioBlob, 'recording.webm');
      formData.append('apiKey', this.getOpenAIKey());

      console.log('🎤 Sending to Whisper...', { size: audioBlob.size });

      // Call Whisper edge function
      const response = await fetch(`${SUPABASE_URL}/functions/v1/voice-stt`, {
        method: 'POST',
        body: formData
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Transcription failed');
      }

      // Insert transcription into textarea
      if (this.chatInput && data.text) {
        const existing = this.chatInput.value.trim();
        this.chatInput.value = existing
          ? existing + ' ' + data.text
          : data.text;

        // Trigger input event for auto-resize
        this.chatInput.dispatchEvent(new Event('input', { bubbles: true }));
      }

      console.log('🎤 Whisper transcription complete:', data.text?.substring(0, 50) + '...');

    } catch (e) {
      console.error('🎤 Whisper transcription error:', e);
      window.dispatchEvent(new CustomEvent('voice-error', {
        detail: { message: e.message || 'Transcription failed. Please try again.' }
      }));
    } finally {
      this.isTranscribing = false;
      this.audioChunks = [];
      this.updateMicButtonState();
    }
  }

  /**
   * Update mic button visual state
   */
  updateMicButtonState() {
    if (!this.micButton) return;

    if (this.isRecording) {
      this.micButton.classList.add('recording');
      this.micButton.classList.remove('transcribing');
      this.micButton.title = 'Stop recording';
    } else if (this.isTranscribing) {
      this.micButton.classList.remove('recording');
      this.micButton.classList.add('transcribing');
      this.micButton.title = 'Transcribing...';
    } else {
      this.micButton.classList.remove('recording');
      this.micButton.classList.remove('transcribing');
      this.micButton.title = this.useProSTT() ? 'Voice input (Whisper)' : 'Voice input';
    }
  }

  /**
   * Update button visibility based on settings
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

  // ===========================================================================
  // TEXT-TO-SPEECH (TTS)
  // ===========================================================================

  /**
   * Speak text - routes to OpenAI TTS or SpeechSynthesis based on ttsQuality setting
   * @param {string} text - Text to speak
   * @param {HTMLElement} [button] - Optional button to update state
   */
  async speak(text, button = null) {
    if (!text) return;

    // Filter out [!wrap] blocks - don't read aloud
    const cleanText = this.filterWrapBlocks(text);
    if (!cleanText.trim()) return;

    // Stop any current speech
    this.stopSpeaking();

    // Route to appropriate TTS method based on quality setting
    if (this.useProTTS()) {
      await this.speakWithOpenAI(cleanText, button);
    } else if (this.ttsSupported) {
      this.speakWithSpeechSynthesis(cleanText, button);
    }
  }

  /**
   * Speak using SpeechSynthesis API (free tier)
   */
  speakWithSpeechSynthesis(text, button = null) {
    // Create utterance
    const utterance = new SpeechSynthesisUtterance(text);

    // Apply settings
    utterance.rate = this.settings.speed || 1.0;

    // Set voice if specified (and it's a system voice, not OpenAI)
    if (this.settings.voiceURI && !this.isOpenAIVoice(this.settings.voiceURI)) {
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
      console.error('🔊 SpeechSynthesis error:', event.error);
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
   * Speak using OpenAI TTS API (Pro tier)
   */
  async speakWithOpenAI(text, button = null) {
    try {
      // Determine voice (use setting if it's an OpenAI voice, otherwise default)
      const voice = this.isOpenAIVoice(this.settings.voiceURI)
        ? this.settings.voiceURI
        : 'alloy';

      // Update button state
      if (button) {
        button.classList.add('playing');
        button.innerHTML = '⏸';
        button.title = 'Loading...';
      }
      this.isSpeaking = true;

      console.log('🔊 Calling OpenAI TTS...', { textLength: text.length, voice });

      // Call TTS edge function
      const response = await fetch(`${SUPABASE_URL}/functions/v1/voice-tts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          apiKey: this.getOpenAIKey(),
          text: text.substring(0, 4096), // OpenAI limit
          voice,
          model: 'tts-1',
          speed: this.settings.speed || 1.0
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'TTS failed');
      }

      // Get audio blob
      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);

      // Create and play audio
      this.currentAudio = new Audio(audioUrl);

      this.currentAudio.onended = () => {
        this.isSpeaking = false;
        this.currentAudio = null;
        URL.revokeObjectURL(audioUrl);
        if (button) {
          button.classList.remove('playing');
          button.innerHTML = '▶';
          button.title = 'Play';
        }
      };

      this.currentAudio.onerror = (e) => {
        console.error('🔊 Audio playback error:', e);
        this.isSpeaking = false;
        this.currentAudio = null;
        URL.revokeObjectURL(audioUrl);
        if (button) {
          button.classList.remove('playing');
          button.innerHTML = '▶';
        }
      };

      if (button) {
        button.title = 'Pause';
      }

      await this.currentAudio.play();
      console.log('🔊 OpenAI TTS playing');

    } catch (e) {
      console.error('🔊 OpenAI TTS error:', e);
      this.isSpeaking = false;
      this.currentAudio = null;

      if (button) {
        button.classList.remove('playing');
        button.innerHTML = '▶';
      }

      // Fallback to SpeechSynthesis on error
      console.log('🔊 Falling back to SpeechSynthesis');
      this.speakWithSpeechSynthesis(text, button);
    }
  }

  /**
   * Check if a voiceURI is an OpenAI voice
   * @param {string} voiceURI
   * @returns {boolean}
   */
  isOpenAIVoice(voiceURI) {
    return OPENAI_VOICES.some(v => v.id === voiceURI);
  }

  /**
   * Stop current speech
   */
  stopSpeaking() {
    // Stop SpeechSynthesis
    if (this.synth) {
      this.synth.cancel();
    }

    // Stop OpenAI TTS audio
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio = null;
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

  /**
   * Get available voices for the current TTS quality setting
   * Premium: OpenAI voices, Standard: System voices
   * @returns {Array} Array of voice options
   */
  getAvailableVoices() {
    if (this.useProTTS()) {
      return OPENAI_VOICES;
    } else {
      // Return system voices
      const voices = this.synth?.getVoices() || [];
      return voices.map(v => ({
        id: v.voiceURI,
        name: `${v.name} (${v.lang})`
      }));
    }
  }
}

// Export singleton instance
export const voiceController = new VoiceController();

// Also expose on window for debugging
if (typeof window !== 'undefined') {
  window.voiceController = voiceController;
}
