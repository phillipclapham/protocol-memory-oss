import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://urfuxifxphtqsrkuoifn.supabase.co'
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVyZnV4aWZ4cGh0cXNya3VvaWZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTgwNTY5NzUsImV4cCI6MjA3MzYzMjk3NX0.i_OioOUbgn6BN-38-ps26siSY4_iRH6Ac3boAHywPng'

const supabase = createClient(supabaseUrl, supabaseAnonKey)

// Make available globally for compatibility with existing code
window.supabase = supabase

export { supabase }

export class SupabaseProtocolMemory {
  constructor() {
    this.tableName = 'protocol_memory'
  }

  async testConnection() {
    try {
      const { data, error } = await supabase.from(this.tableName).select('count(*)', { count: 'exact', head: true })
      if (error) throw error
      return { success: true, message: 'Connection successful' }
    } catch (error) {
      return { success: false, message: error.message }
    }
  }

  async saveProtocolMemory(userId, memoryData) {
    try {
      const payload = {
        user_id: userId,
        base_data: memoryData.baseData || {},
        custom_contexts: memoryData.customContexts || [],
        metadata: memoryData.metadata || {},
        profile_type: memoryData.profileType || 'default',
        updated_at: new Date().toISOString()
      }

      const { data, error } = await supabase
        .from(this.tableName)
        .upsert(payload)
        .select()

      if (error) throw error
      return { success: true, data }
    } catch (error) {
      return { success: false, error: error.message }
    }
  }

  async loadProtocolMemory(userId) {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .select('*')
        .eq('user_id', userId)
        .single()

      if (error && error.code !== 'PGRST116') throw error
      return { success: true, data }
    } catch (error) {
      return { success: false, error: error.message }
    }
  }

  async deleteProtocolMemory(userId) {
    try {
      const { error } = await supabase
        .from(this.tableName)
        .delete()
        .eq('user_id', userId)

      if (error) throw error
      return { success: true }
    } catch (error) {
      return { success: false, error: error.message }
    }
  }
}

// Export to global scope for script compatibility
window.supabase = supabase;
window.SupabaseProtocolMemory = SupabaseProtocolMemory;