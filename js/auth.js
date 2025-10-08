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
          emailRedirectTo: `${window.location.origin}/index.html`
        }
      });

      if (error) {
        console.error('🔮 Magic link spell misfired:', error);
        return { success: false, error: error.message };
      }

      return { success: true };
    } catch (error) {
      console.error('🔮 Magic portal collapsed:', error);
      return { success: false, error: error.message };
    }
  }

  async getSession() {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();

      if (error) {
        console.error('🕰️ Session oracle confused:', error);
        return null;
      }

      this.currentSession = session;
      return session;
    } catch (error) {
      console.error('🕰️ Session divination failed:', error);
      return null;
    }
  }

  async signOut() {
    try {
      const { error } = await supabase.auth.signOut();

      if (error) {
        console.error('👋 Farewell ritual interrupted:', error);
        return { success: false, error: error.message };
      }

      this.currentSession = null;

      // CRITICAL: Clear saved profile to prevent cross-user contamination
      localStorage.removeItem('protocol-memory-current-profile');

      return { success: true };
    } catch (error) {
      console.error('👋 Departure ceremony failed:', error);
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

  async updateEmail(newEmail) {
    try {
      const { data, error } = await supabase.auth.updateUser({
        email: newEmail
      });

      if (error) {
        console.error('📧 Email update spell failed:', error);
        return { success: false, error: error.message };
      }

      return {
        success: true,
        message: 'Verification email sent. Please check your inbox to confirm the change.'
      };
    } catch (error) {
      console.error('📧 Email transformation failed:', error);
      return { success: false, error: error.message };
    }
  }

  async deleteAccount() {
    try {
      const user = this.getCurrentUser();
      if (!user) {
        return { success: false, error: 'No user logged in' };
      }

      // Note: Supabase doesn't provide client-side deleteUser()
      // This must be done via admin API or custom Edge Function
      // For now, we'll sign out and inform user to contact support

      // Sign out first
      await this.signOut();

      return {
        success: true,
        message: 'Account deletion initiated. Please contact support to complete the process.',
        requiresSupport: true
      };
    } catch (error) {
      console.error('🗑️ Account deletion failed:', error);
      return { success: false, error: error.message };
    }
  }
}

// Global access for compatibility
window.AuthManager = AuthManager;