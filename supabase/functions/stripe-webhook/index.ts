// Protocol Memory - Stripe Webhook Handler
// Session 23: Stripe Integration
// Handles subscription lifecycle events from Stripe
//
// Events handled:
//   - checkout.session.completed → Create subscription record
//   - customer.subscription.updated → Update status/period
//   - customer.subscription.deleted → Mark as canceled

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import Stripe from 'https://esm.sh/stripe@14.10.0?target=deno'

serve(async (req: Request) => {
  console.log('🔔 Stripe webhook received');

  // CORS headers (webhooks don't need CORS, but include for consistency)
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, stripe-signature',
  };

  // Handle CORS preflight (shouldn't happen for webhooks, but safe)
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const stripeSecretKey = Deno.env.get('STRIPE_SECRET_KEY');
    const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceKey = Deno.env.get('SERVICE_ROLE_KEY');

    // DIAGNOSTIC: Log what env vars we have
    console.log('🔍 DIAGNOSTIC - Environment check:', {
      hasStripeKey: !!stripeSecretKey,
      stripeKeyPrefix: stripeSecretKey?.substring(0, 10),
      hasWebhookSecret: !!webhookSecret,
      webhookSecretPrefix: webhookSecret?.substring(0, 10),
      hasSupabaseUrl: !!supabaseUrl,
      hasServiceKey: !!supabaseServiceKey,
    });

    if (!webhookSecret) {
      console.error('❌ STRIPE_WEBHOOK_SECRET is not set!');
      return new Response(
        JSON.stringify({ error: 'Webhook secret not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Initialize Stripe
    const stripe = new Stripe(stripeSecretKey!, {
      apiVersion: '2023-10-16',
      httpClient: Stripe.createFetchHttpClient(),
    });

    // Get signature and raw body for verification
    const signature = req.headers.get('stripe-signature');

    // DIAGNOSTIC: Log signature info
    console.log('🔍 DIAGNOSTIC - Signature header:', {
      hasSignature: !!signature,
      signatureLength: signature?.length,
      signaturePrefix: signature?.substring(0, 50),
    });

    if (!signature) {
      console.error('❌ Missing stripe-signature header');
      return new Response(
        JSON.stringify({ error: 'Missing signature' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // CRITICAL: Get raw body before parsing for signature verification
    const body = await req.text();

    // DIAGNOSTIC: Log body info
    console.log('🔍 DIAGNOSTIC - Body info:', {
      bodyLength: body.length,
      bodyStart: body.substring(0, 100),
    });

    // Verify webhook signature (MUST use async version in Deno/Edge Functions)
    let event: Stripe.Event;
    try {
      event = await stripe.webhooks.constructEventAsync(body, signature, webhookSecret);
    } catch (err) {
      // DIAGNOSTIC: Log full error details
      console.error('❌ Webhook signature verification failed:', {
        errorMessage: err instanceof Error ? err.message : String(err),
        errorType: err instanceof Error ? err.constructor.name : typeof err,
        webhookSecretLength: webhookSecret.length,
      });
      return new Response(
        JSON.stringify({
          error: 'Invalid signature',
          debug: err instanceof Error ? err.message : 'Unknown error'
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('✅ Webhook verified:', event.type, event.id);

    // Initialize Supabase with service role (bypasses RLS)
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Handle different event types
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        console.log('💳 Checkout completed:', session.id);

        const userId = session.metadata?.user_id;
        const customerId = session.customer as string;
        const subscriptionId = session.subscription as string;

        if (!userId) {
          console.error('❌ No user_id in session metadata');
          // Return 200 to acknowledge receipt (don't retry)
          return new Response(
            JSON.stringify({ received: true, warning: 'No user_id in metadata' }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        // Get full subscription details from Stripe
        const subscription = await stripe.subscriptions.retrieve(subscriptionId);

        // Upsert subscription record (idempotent - safe for webhook retries)
        const { error } = await supabase
          .from('subscriptions')
          .upsert({
            user_id: userId,
            stripe_customer_id: customerId,
            stripe_subscription_id: subscriptionId,
            stripe_price_id: subscription.items.data[0]?.price.id,
            status: subscription.status,
            current_period_start: new Date(subscription.current_period_start * 1000).toISOString(),
            current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
            cancel_at_period_end: subscription.cancel_at_period_end,
          }, { onConflict: 'user_id' });

        if (error) {
          console.error('❌ Failed to upsert subscription:', error);
          // Return 500 to trigger Stripe retry
          return new Response(
            JSON.stringify({ error: 'Database error', details: error.message }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        console.log('✅ Subscription activated for user:', userId);
        break;
      }

      case 'customer.subscription.updated': {
        const subscription = event.data.object as Stripe.Subscription;
        console.log('🔄 Subscription updated:', subscription.id);

        // Try to find user by subscription ID first
        const { data: existingSub } = await supabase
          .from('subscriptions')
          .select('user_id')
          .eq('stripe_subscription_id', subscription.id)
          .single();

        // Fall back to metadata if not found
        const userId = existingSub?.user_id || subscription.metadata?.user_id;

        if (!userId) {
          console.error('❌ Could not find user for subscription:', subscription.id);
          return new Response(
            JSON.stringify({ received: true, warning: 'User not found' }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        // Update subscription record
        const { error } = await supabase
          .from('subscriptions')
          .update({
            status: subscription.status,
            stripe_price_id: subscription.items.data[0]?.price.id,
            current_period_start: new Date(subscription.current_period_start * 1000).toISOString(),
            current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
            cancel_at_period_end: subscription.cancel_at_period_end,
          })
          .eq('user_id', userId);

        if (error) {
          console.error('❌ Failed to update subscription:', error);
          return new Response(
            JSON.stringify({ error: 'Database error', details: error.message }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        console.log('✅ Subscription updated for user:', userId, '→', subscription.status);
        break;
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        console.log('🗑️ Subscription deleted:', subscription.id);

        // Update status to canceled (keep record for history)
        const { error } = await supabase
          .from('subscriptions')
          .update({
            status: 'canceled',
            cancel_at_period_end: false, // Already canceled
          })
          .eq('stripe_subscription_id', subscription.id);

        if (error) {
          console.error('❌ Failed to cancel subscription:', error);
          return new Response(
            JSON.stringify({ error: 'Database error', details: error.message }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        console.log('✅ Subscription marked as canceled');
        break;
      }

      default:
        console.log(`⏭️ Unhandled event type: ${event.type}`);
    }

    // Always acknowledge receipt
    return new Response(
      JSON.stringify({ received: true }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('💥 Webhook error:', error);
    return new Response(
      JSON.stringify({
        error: 'Webhook processing failed',
        details: error instanceof Error ? error.message : 'Unknown error'
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
