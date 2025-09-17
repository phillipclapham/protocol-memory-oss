import { supabase } from './supabase.js';

export class AuthManager {
  constructor() {
    this.currentSession = null;
    this.callbacks = [];
  }

  async sendMagicLink(email) {
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email,
        options: {
          emailRedirectTo: `${window.location.origin}/test-auth.html`
        }
      });

      if (error) {
        console.error('Magic link error:', error);
        return { success: false, error: error.message };
      }

      return { success: true };
    } catch (error) {
      console.error('Magic link failed:', error);
      return { success: false, error: error.message };
    }
  }

  async getSession() {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();

      if (error) {
        console.error('Get session error:', error);
        return null;
      }

      this.currentSession = session;
      return session;
    } catch (error) {
      console.error('Get session failed:', error);
      return null;
    }
  }

  async signOut() {
    try {
      const { error } = await supabase.auth.signOut();

      if (error) {
        console.error('Sign out error:', error);
        return { success: false, error: error.message };
      }

      this.currentSession = null;
      return { success: true };
    } catch (error) {
      console.error('Sign out failed:', error);
      return { success: false, error: error.message };
    }
  }

  onAuthStateChange(callback) {
    this.callbacks.push(callback);
    return supabase.auth.onAuthStateChange((event, session) => {
      this.currentSession = session;
      callback(event, session);
    });
  }

  isAuthenticated() {
    return !!this.currentSession;
  }

  getCurrentUser() {
    return this.currentSession?.user || null;
  }
}

// Global access for compatibility
window.AuthManager = AuthManager;