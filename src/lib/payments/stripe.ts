import "server-only";
import Stripe from "stripe";
import { siteConfig } from "@/config/site";
import type { DeliveryFrequency, PlanSlug } from "@/config/subscriptions";

let cachedStripe: Stripe | null = null;

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export function getStripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  if (!cachedStripe) {
    cachedStripe = new Stripe(key);
  }
  return cachedStripe;
}

export type SetupSessionResult = {
  sessionId: string;
  customerId: string;
  url: string;
};

export async function createSetupCheckoutSession(params: {
  reservationId: string;
  email: string;
  name: string;
  phone: string;
  planSlug: PlanSlug;
  deliveryFrequency: DeliveryFrequency;
  shipping: {
    line1: string;
    line2?: string | null;
    city: string;
    country: string;
    postalCode?: string | null;
  };
  origin?: string;
}): Promise<SetupSessionResult> {
  const stripe = getStripeClient();
  if (!stripe) {
    throw new Error("Stripe is not configured.");
  }

  const baseUrl = (params.origin || siteConfig.url).replace(/\/$/, "");

  // Reuse existing Stripe customer for this email if one exists.
  const existing = await stripe.customers.list({
    email: params.email,
    limit: 1,
  });

  const customer =
    existing.data[0] ??
    (await stripe.customers.create({
      email: params.email,
      name: params.name,
      phone: params.phone,
      shipping: {
        name: params.name,
        phone: params.phone,
        address: {
          line1: params.shipping.line1,
          line2: params.shipping.line2 ?? undefined,
          city: params.shipping.city,
          country: params.shipping.country,
          postal_code: params.shipping.postalCode ?? undefined,
        },
      },
      metadata: {
        reservation_id: params.reservationId,
        plan_slug: params.planSlug,
        delivery_frequency: params.deliveryFrequency,
      },
    }));

  const session = await stripe.checkout.sessions.create({
    mode: "setup",
    customer: customer.id,
    currency: (process.env.STRIPE_DEFAULT_CURRENCY || "aed").toLowerCase(),
    metadata: {
      reservation_id: params.reservationId,
      plan_slug: params.planSlug,
      delivery_frequency: params.deliveryFrequency,
    },
    setup_intent_data: {
      metadata: {
        reservation_id: params.reservationId,
        plan_slug: params.planSlug,
        delivery_frequency: params.deliveryFrequency,
      },
    },
    success_url: `${baseUrl}/reserve/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/reserve?plan=${params.planSlug}&frequency=${params.deliveryFrequency}&cancelled=1`,
  });

  if (!session.url) {
    throw new Error("Stripe Checkout session did not return a URL.");
  }

  return {
    sessionId: session.id,
    customerId: customer.id,
    url: session.url,
  };
}

export type SyncedCardDetails = {
  reservationId: string | null;
  customerId: string | null;
  setupIntentId: string | null;
  paymentMethodId: string | null;
  brand: string | null;
  last4: string | null;
  expMonth: number | null;
  expYear: number | null;
};

export async function syncSetupCheckoutSession(
  sessionId: string,
): Promise<SyncedCardDetails | null> {
  const stripe = getStripeClient();
  if (!stripe) return null;

  const session = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ["setup_intent.payment_method"],
  });

  if (session.status !== "complete") return null;

  const setupIntent =
    typeof session.setup_intent === "object" && session.setup_intent
      ? session.setup_intent
      : null;

  const paymentMethod =
    setupIntent &&
    typeof setupIntent.payment_method === "object" &&
    setupIntent.payment_method
      ? setupIntent.payment_method
      : null;

  const card = paymentMethod?.card ?? null;

  return {
    reservationId: session.metadata?.reservation_id ?? null,
    customerId:
      typeof session.customer === "string"
        ? session.customer
        : (session.customer?.id ?? null),
    setupIntentId: setupIntent?.id ?? null,
    paymentMethodId: paymentMethod?.id ?? null,
    brand: card?.brand ?? null,
    last4: card?.last4 ?? null,
    expMonth: card?.exp_month ?? null,
    expYear: card?.exp_year ?? null,
  };
}

export type ChargeOutcome =
  | {
      outcome: "paid";
      subscriptionId: string;
      invoiceId: string | null;
    }
  | {
      outcome: "action_required";
      subscriptionId: string;
      invoiceId: string | null;
      hostedInvoiceUrl: string | null;
    }
  | {
      outcome: "failed";
      errorMessage: string;
    };

/**
 * Starts the recurring Stripe Subscription and charges the saved card
 * off-session when the admin confirms shipment for a reservation.
 */
export async function chargeSavedCardAndStartSubscription(params: {
  reservationId: string;
  customerId: string;
  paymentMethodId: string;
  priceId: string;
  shipmentBatch?: string;
}): Promise<ChargeOutcome> {
  const stripe = getStripeClient();
  if (!stripe) {
    return { outcome: "failed", errorMessage: "Stripe is not configured." };
  }

  try {
    await stripe.customers.update(params.customerId, {
      invoice_settings: {
        default_payment_method: params.paymentMethodId,
      },
    });

    const subscription = await stripe.subscriptions.create(
      {
        customer: params.customerId,
        items: [{ price: params.priceId }],
        default_payment_method: params.paymentMethodId,
        payment_behavior: "allow_incomplete",
        payment_settings: {
          save_default_payment_method: "on_subscription",
        },
        off_session: true,
        metadata: {
          reservation_id: params.reservationId,
          shipment_batch: params.shipmentBatch ?? "",
        },
        expand: ["latest_invoice"],
      },
      {
        idempotencyKey: `mc-ship-${params.reservationId}`,
      },
    );

    const invoice =
      typeof subscription.latest_invoice === "object" &&
      subscription.latest_invoice
        ? subscription.latest_invoice
        : null;

    if (subscription.status === "active" || invoice?.status === "paid") {
      return {
        outcome: "paid",
        subscriptionId: subscription.id,
        invoiceId: invoice?.id ?? null,
      };
    }

    if (subscription.status === "incomplete" && invoice?.hosted_invoice_url) {
      return {
        outcome: "action_required",
        subscriptionId: subscription.id,
        invoiceId: invoice.id,
        hostedInvoiceUrl: invoice.hosted_invoice_url,
      };
    }

    return {
      outcome: "failed",
      errorMessage: `Subscription status is "${subscription.status}".`,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unable to charge saved card.";
    return { outcome: "failed", errorMessage: message };
  }
}

/**
 * Cancels an incomplete Stripe subscription (and voids its open hosted invoice)
 * before marking a reservation cancelled in Supabase. Refuses to cancel if the
 * subscription is already active (paid).
 */
export async function cancelIncompleteSubscription(
  subscriptionId: string,
): Promise<boolean> {
  const stripe = getStripeClient();
  if (!stripe) return false;
  try {
    const existing = await stripe.subscriptions.retrieve(subscriptionId);
    if (existing.status === "active" || existing.status === "trialing") {
      return false;
    }
    if (
      existing.status === "canceled" ||
      existing.status === "incomplete_expired"
    ) {
      return true;
    }
    await stripe.subscriptions.cancel(subscriptionId);
    return true;
  } catch (err) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: string }).code === "resource_missing"
    ) {
      return true;
    }
    console.error("[stripe] cancelIncompleteSubscription failed", err);
    return false;
  }
}
