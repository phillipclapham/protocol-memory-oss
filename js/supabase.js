import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://urfuxifxphtqsrkuoifn.supabase.co'
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVyZnV4aWZ4cGh0cXNya3VvaWZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTgwNTY5NzUsImV4cCI6MjA3MzYzMjk3NX0.i_OioOUbgn6BN-38-ps26siSY4_iRH6Ac3boAHywPng'

const supabase = createClient(supabaseUrl, supabaseAnonKey)

// Make available globally for compatibility with existing code
window.supabase = supabase

export { supabase }