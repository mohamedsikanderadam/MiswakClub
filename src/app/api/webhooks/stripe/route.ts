import { NextResponse } from "next/server";
import type Stripe from "stripe";
import {
  getStripeClient,
  syncSetupCheckoutSession,
} from "@/lib/payments/stripe";
import { markCardSaved } from "@/lib/reservations";
import { getSupabaseAdmin } from "@/lib/supabase";

/**
 * Stripe webhook endpoint — single source of truth for saved-card setup and
 * asynchronous 3DS invoice completion.
 */
export async function POST(request: Request) {
  const stripe = getStripeClient();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!stripe || !webhookSecret) {
    return NextResponse.json(
      { error: "Stripe webhook is not configured." },
      { status: 503 },
    );
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json(
      { error: "Missing stripe-signature header." },
      { status: 400 },
    );
  }

  const rawBody = await request.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    console.error("[stripe webhook] signature verification failed", err);
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.mode === "setup") {
        const synced = await syncSetupCheckoutSession(session.id);
        if (synced?.reservationId) {
          await markCardSaved(synced.reservationId, {
            customerId: synced.customerId,
            setupIntentId: synced.setupIntentId,
            paymentMethodId: synced.paymentMethodId,
            brand: synced.brand,
            last4: synced.last4,
            expMonth: synced.expMonth,
            expYear: synced.expYear,
          });
        }
      }
      break;
    }

    case "invoice.paid": {
      if (!supabase) break;
      const invoice = event.data.object as Stripe.Invoice;
      if (invoice.id) {
        await supabase
          .from("subscription_reservations")
          .update({
            status: "shipment_confirmed",
            confirmed_at: new Date().toISOString(),
            last_error: null,
          })
          .eq("stripe_invoice_id", invoice.id)
          .in("status", ["action_required", "charging"]);
      }
      break;
    }

    case "invoice.payment_failed": {
      if (!supabase) break;
      const invoice = event.data.object as Stripe.Invoice;
      if (invoice.id) {
        await supabase
          .from("subscription_reservations")
          .update({
            status: "charge_failed",
            last_error: "Invoice payment failed.",
          })
          .eq("stripe_invoice_id", invoice.id);
      }
      break;
    }

    default:
      break;
  }

  return NextResponse.json({ received: true });
}
