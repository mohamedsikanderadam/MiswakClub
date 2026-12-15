import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getFrequency, getPlan } from "@/config/subscriptions";
import { sendEmail } from "@/lib/email";
import { shipmentConfirmedEmail } from "@/lib/email/templates/reservation";
import {
  getStripeClient,
  syncSetupCheckoutSession,
} from "@/lib/payments/stripe";
import { markCardSaved, type Reservation } from "@/lib/reservations";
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
  if (!supabase) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 500 },
    );
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.mode === "setup") {
        const synced = await syncSetupCheckoutSession(session.id);
        if (synced?.reservationId) {
          const saved = await markCardSaved(synced.reservationId, {
            customerId: synced.customerId,
            setupIntentId: synced.setupIntentId,
            paymentMethodId: synced.paymentMethodId,
            brand: synced.brand,
            last4: synced.last4,
            expMonth: synced.expMonth,
            expYear: synced.expYear,
          });
          if (!saved) {
            return NextResponse.json(
              { error: "Failed to persist saved card." },
              { status: 500 },
            );
          }
        }
      }
      break;
    }

    case "invoice.paid": {
      const invoice = event.data.object as Stripe.Invoice;
      if (invoice.id) {
        const subDetails = invoice.parent?.subscription_details;
        const reservationIdFromMeta = subDetails?.metadata?.reservation_id;
        const shipmentBatchFromMeta =
          subDetails?.metadata?.shipment_batch?.trim() || null;
        const subscriptionId =
          typeof subDetails?.subscription === "string"
            ? subDetails.subscription
            : subDetails?.subscription?.id;

        const updatePayload: Record<string, string | null> = {
          status: "shipment_confirmed",
          stripe_invoice_id: invoice.id,
          confirmed_at: new Date().toISOString(),
          last_error: null,
        };
        if (subscriptionId) {
          updatePayload.stripe_subscription_id = subscriptionId;
        }
        if (shipmentBatchFromMeta) {
          updatePayload.shipment_batch = shipmentBatchFromMeta;
        }

        const { data: updatedByInvoice, error: byInvoiceError } = await supabase
          .from("subscription_reservations")
          .update(updatePayload)
          .eq("stripe_invoice_id", invoice.id)
          .in("status", ["action_required", "charging", "charge_failed"])
          .select("*");

        if (byInvoiceError) {
          console.error("[stripe webhook] invoice.paid update failed", byInvoiceError.message);
          return NextResponse.json(
            { error: "Failed to record paid invoice." },
            { status: 500 },
          );
        }

        let confirmedRows = (updatedByInvoice ?? []) as Reservation[];

        // Fallback recovery if post-charge DB write failed before stripe_invoice_id was persisted.
        if (confirmedRows.length === 0 && reservationIdFromMeta) {
          const { data: updatedByMeta, error: byMetaError } = await supabase
            .from("subscription_reservations")
            .update(updatePayload)
            .eq("id", reservationIdFromMeta)
            .in("status", ["action_required", "charging", "charge_failed"])
            .select("*");

          if (byMetaError) {
            console.error("[stripe webhook] invoice.paid metadata fallback failed", byMetaError.message);
            return NextResponse.json(
              { error: "Failed to record paid invoice." },
              { status: 500 },
            );
          }
          confirmedRows = (updatedByMeta ?? []) as Reservation[];
        }

        for (const confirmed of confirmedRows) {
          if (confirmed.waitlist_user_id) {
            await supabase
              .from("waitlist_users")
              .update({ status: "converted" })
              .eq("id", confirmed.waitlist_user_id);
          }
          const plan = getPlan(confirmed.plan_slug);
          const freq = getFrequency(confirmed.delivery_frequency);
          await sendEmail(
            shipmentConfirmedEmail({
              to: confirmed.email,
              firstName: confirmed.first_name,
              planName: plan.name,
              frequencyLabel: freq.label,
              shipmentBatch: confirmed.shipment_batch,
            }),
          );
        }
      }
      break;
    }

    case "invoice.payment_failed": {
      const invoice = event.data.object as Stripe.Invoice;
      if (invoice.id) {
        const { error: failError } = await supabase
          .from("subscription_reservations")
          .update({
            status: "charge_failed",
            last_error: "Invoice payment failed.",
          })
          .eq("stripe_invoice_id", invoice.id)
          .in("status", ["action_required", "charging"]);

        if (failError) {
          console.error("[stripe webhook] invoice.payment_failed update failed", failError.message);
          return NextResponse.json(
            { error: "Failed to record payment failure." },
            { status: 500 },
          );
        }
      }
      break;
    }

    default:
      break;
  }

  return NextResponse.json({ received: true });
}
