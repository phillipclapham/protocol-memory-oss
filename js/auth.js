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

      // Get auth token for Edge Function
      const session = await supabase.auth.getSession();
      if (!session.data.session) {
        return { success: false, error: 'Not authenticated' };
      }

      const token = session.data.session.access_token;

      // Call Edge Function to delete account
      // Edge Function uses service_role key to properly delete user and data
      const supabaseUrl = supabase.supabaseUrl;
      const response = await fetch(`${supabaseUrl}/functions/v1/delete-account`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ user_id: user.id })
      });

      const result = await response.json();

      if (!response.ok) {
        console.error('🗑️ Account deletion failed:', result);
        return {
          success: false,
          error: result.error || 'Failed to delete account'
        };
      }

      // Sign out after successful deletion
      await this.signOut();

      return {
        success: true,
        message: 'Account deleted successfully'
      };
    } catch (error) {
      console.error('🗑️ Account deletion failed:', error);
      return { success: false, error: error.message };
    }
  }
}

// Global access for compatibility
window.AuthManager = AuthManager;