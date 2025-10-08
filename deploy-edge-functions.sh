#!/bin/bash

# Protocol Memory - Deploy Supabase Edge Functions
# Session 21L: Critical Bug Fixes

set -e

echo "🚀 Deploying Supabase Edge Functions..."

# Check if Supabase CLI is installed
if ! command -v supabase &> /dev/null; then
    echo "❌ Supabase CLI not found. Install it:"
    echo "   brew install supabase/tap/supabase"
    exit 1
fi

# Check if linked to project
if [ ! -f ".git/config" ]; then
    echo "⚠️  Not in a git repository. Make sure you're in the project root."
    exit 1
fi

echo "📦 Deploying delete-account Edge Function..."
supabase functions deploy delete-account --project-ref urfuxifxphtqsrkuoifn

echo ""
echo "✅ Edge Functions deployed successfully!"
echo ""
echo "⚠️  IMPORTANT: Set the SERVICE_ROLE_KEY secret:"
echo "   supabase secrets set SERVICE_ROLE_KEY=your_service_role_key"
echo ""
echo "   Get your service_role key from:"
echo "   https://supabase.com/dashboard/project/urfuxifxphtqsrkuoifn/settings/api"
echo ""
