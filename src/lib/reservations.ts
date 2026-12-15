import "server-only";
import { z } from "zod";
import {
  deliveryFrequencies,
  getFrequency,
  getPlan,
  resolveStripePriceId,
  subscriptionPlans,
  type DeliveryFrequency,
  type PlanSlug,
} from "@/config/subscriptions";
import { isValidUaeCity, UAE_COUNTRY_CODE } from "@/config/uae-locations";
import { sendEmail } from "@/lib/email";
import {
  cardSavedEmail,
  paymentActionRequiredEmail,
  shipmentConfirmedEmail,
} from "@/lib/email/templates/reservation";
import {
  cancelIncompleteSubscription,
  chargeSavedCardAndStartSubscription,
  isStripeConfigured,
} from "@/lib/payments/stripe";
import { getSupabaseAdmin } from "@/lib/supabase";
import { normalizeEmail } from "@/lib/validation";
import { findByEmail } from "@/lib/waitlist";

export type ReservationStatus =
  | "pending_card"
  | "card_saved"
  | "charging"
  | "shipment_confirmed"
  | "action_required"
  | "charge_failed"
  | "cancelled";

export type Reservation = {
  id: string;
  waitlist_user_id: string | null;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  plan_slug: PlanSlug;
  delivery_frequency: DeliveryFrequency;
  shipping_address_line1: string;
  shipping_address_line2: string | null;
  shipping_city: string;
  shipping_area: string | null;
  shipping_country: string;
  shipping_postal_code: string | null;
  shipping_location_url: string | null;
  shipping_latitude: number | null;
  shipping_longitude: number | null;
  delivery_notes: string | null;
  payment_provider: "stripe" | "demo";
  stripe_customer_id: string | null;
  stripe_setup_checkout_session_id: string | null;
  stripe_setup_intent_id: string | null;
  stripe_payment_method_id: string | null;
  card_brand: string | null;
  card_last4: string | null;
  card_exp_month: number | null;
  card_exp_year: number | null;
  stripe_subscription_id: string | null;
  stripe_invoice_id: string | null;
  stripe_hosted_invoice_url: string | null;
  status: ReservationStatus;
  consent_accepted_at: string;
  shipment_batch: string | null;
  confirmed_at: string | null;
  last_error: string | null;
  referral_code: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
  landing_page: string | null;
  created_at: string;
  updated_at: string;
};

const planSlugs = subscriptionPlans.map((p) => p.slug);
const frequencyValues = deliveryFrequencies.map((f) => f.value);

const optionalString = (schema: z.ZodType<string>) =>
  z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    schema.optional(),
  );

const optionalCoordinate = (min: number, max: number) =>
  z.preprocess(
    (value) => {
      if (value === "" || value === null || value === undefined) return undefined;
      const num = typeof value === "number" ? value : Number(value);
      return Number.isFinite(num) ? num : value;
    },
    z.number().min(min).max(max).optional(),
  );

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export const reservationSchema = z.object({
  planSlug: z.enum(planSlugs as [PlanSlug, ...PlanSlug[]]),
  deliveryFrequency: z.enum(
    frequencyValues as [DeliveryFrequency, ...DeliveryFrequency[]],
  ),
  firstName: z
    .string()
    .trim()
    .min(2, "Please enter your first name.")
    .max(60, "That name is a little too long."),
  lastName: z
    .string()
    .trim()
    .min(1, "Please enter your last name.")
    .max(60, "That name is a little too long."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address.")
    .max(254),
  phone: z
    .string()
    .trim()
    .min(6, "Please enter a mobile number for delivery updates.")
    .max(24, "Please enter a valid mobile number.")
    .regex(/^\+?[\d\s()-]+$/, "Please enter a valid mobile number."),
  shippingAddressLine1: z
    .string()
    .trim()
    .min(3, "Please enter your building, villa, or street.")
    .max(200),
  shippingAddressLine2: optionalString(z.string().trim().max(200)),
  shippingCity: z
    .string()
    .trim()
    .refine((value) => isValidUaeCity(value), {
      message: "Please choose a UAE city / emirate.",
    }),
  shippingArea: z
    .string()
    .trim()
    .min(2, "Please choose or enter your delivery area.")
    .max(120),
  shippingCountry: z
    .literal(UAE_COUNTRY_CODE, {
      message: "Delivery is currently available within the UAE only.",
    })
    .default(UAE_COUNTRY_CODE),
  shippingPostalCode: optionalString(z.string().trim().max(24)),
  shippingLocationUrl: optionalString(
    z
      .string()
      .trim()
      .max(500)
      .refine((value) => isSafeHttpUrl(value), {
        message: "Please enter a valid Google Maps or location link (https://…).",
      }),
  ),
  shippingLatitude: optionalCoordinate(-90, 90),
  shippingLongitude: optionalCoordinate(-180, 180),
  deliveryNotes: optionalString(z.string().trim().max(500)),
  consentAccepted: z.literal(true, {
    message:
      "Please confirm you agree to save your card for payment upon shipment.",
  }),
  referralCode: optionalString(z.string().trim().max(64)),
  utmSource: optionalString(z.string().trim().max(200)),
  utmMedium: optionalString(z.string().trim().max(200)),
  utmCampaign: optionalString(z.string().trim().max(200)),
  utmContent: optionalString(z.string().trim().max(200)),
  utmTerm: optionalString(z.string().trim().max(200)),
  landingPage: optionalString(z.string().trim().max(300)),
  company: optionalString(z.string().max(200)),
});

export type ReservationInput = z.infer<typeof reservationSchema>;

export async function createReservation(
  input: ReservationInput,
): Promise<
  | { outcome: "created"; reservation: Reservation }
  | { outcome: "unavailable" }
  | { outcome: "error"; message: string }
> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { outcome: "unavailable" };

  const email = normalizeEmail(input.email);
  const existingWaitlist = await findByEmail(email);

  const hasCoords =
    typeof input.shippingLatitude === "number" &&
    typeof input.shippingLongitude === "number";
  const resolvedLocationUrl =
    input.shippingLocationUrl ??
    (hasCoords
      ? `https://www.google.com/maps?q=${input.shippingLatitude},${input.shippingLongitude}`
      : null);

  const { data, error } = await supabase
    .from("subscription_reservations")
    .insert({
      waitlist_user_id: existingWaitlist?.id ?? null,
      first_name: input.firstName.trim(),
      last_name: input.lastName.trim(),
      email,
      phone: input.phone.trim(),
      plan_slug: input.planSlug,
      delivery_frequency: input.deliveryFrequency,
      shipping_address_line1: input.shippingAddressLine1.trim(),
      shipping_address_line2: input.shippingAddressLine2 ?? null,
      shipping_city: input.shippingCity.trim(),
      shipping_area: input.shippingArea.trim(),
      shipping_country: UAE_COUNTRY_CODE,
      shipping_postal_code: input.shippingPostalCode ?? null,
      shipping_location_url: resolvedLocationUrl,
      shipping_latitude: hasCoords ? input.shippingLatitude! : null,
      shipping_longitude: hasCoords ? input.shippingLongitude! : null,
      delivery_notes: input.deliveryNotes ?? null,
      payment_provider: isStripeConfigured() ? "stripe" : "demo",
      status: "pending_card",
      referral_code: input.referralCode ?? null,
      utm_source: input.utmSource ?? null,
      utm_medium: input.utmMedium ?? null,
      utm_campaign: input.utmCampaign ?? null,
      utm_content: input.utmContent ?? null,
      utm_term: input.utmTerm ?? null,
      landing_page: input.landingPage ?? null,
    })
    .select("*")
    .single<Reservation>();

  if (error || !data) {
    console.error("[reservations] insert failed", error?.message);
    return {
      outcome: "error",
      message: error?.message ?? "Could not create reservation.",
    };
  }

  return { outcome: "created", reservation: data };
}

export async function attachCheckoutSession(
  reservationId: string,
  sessionId: string,
  customerId: string,
): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  await supabase
    .from("subscription_reservations")
    .update({
      stripe_setup_checkout_session_id: sessionId,
      stripe_customer_id: customerId,
    })
    .eq("id", reservationId);
}

export async function markCardSaved(
  reservationId: string,
  card: {
    customerId?: string | null;
    setupIntentId?: string | null;
    paymentMethodId?: string | null;
    brand: string | null;
    last4: string | null;
    expMonth: number | null;
    expYear: number | null;
  },
): Promise<Reservation | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const { data: existing } = await supabase
    .from("subscription_reservations")
    .select("*")
    .eq("id", reservationId)
    .maybeSingle<Reservation>();

  if (!existing) return null;
  if (existing.status !== "pending_card") {
    return existing;
  }

  const { data, error } = await supabase
    .from("subscription_reservations")
    .update({
      status: "card_saved",
      stripe_customer_id: card.customerId ?? existing.stripe_customer_id,
      stripe_setup_intent_id:
        card.setupIntentId ?? existing.stripe_setup_intent_id,
      stripe_payment_method_id:
        card.paymentMethodId ?? existing.stripe_payment_method_id,
      card_brand: card.brand,
      card_last4: card.last4,
      card_exp_month: card.expMonth,
      card_exp_year: card.expYear,
      last_error: null,
    })
    .eq("id", reservationId)
    .eq("status", "pending_card")
    .select("*")
    .maybeSingle<Reservation>();

  if (error) {
    console.error("[reservations] markCardSaved failed", error.message);
    return null;
  }
  if (!data) {
    // Lost a concurrent state transition; return the latest row without re-sending email.
    return getReservationById(reservationId);
  }

  const plan = getPlan(data.plan_slug);
  const freq = getFrequency(data.delivery_frequency);
  const cardSummary =
    data.card_brand && data.card_last4
      ? `${data.card_brand.toUpperCase()} •••• ${data.card_last4}`
      : "your saved card";

  await sendEmail(
    cardSavedEmail({
      to: data.email,
      firstName: data.first_name,
      planName: plan.name,
      frequencyLabel: freq.label,
      cardSummary,
    }),
  );

  return data;
}

export async function getReservationById(
  id: string,
): Promise<Reservation | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;
  const { data } = await supabase
    .from("subscription_reservations")
    .select("*")
    .eq("id", id)
    .maybeSingle<Reservation>();
  return data ?? null;
}

export async function getReservationByCheckoutSession(
  sessionId: string,
): Promise<Reservation | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;
  const { data } = await supabase
    .from("subscription_reservations")
    .select("*")
    .eq("stripe_setup_checkout_session_id", sessionId)
    .maybeSingle<Reservation>();
  return data ?? null;
}

export async function loadReservations(): Promise<{
  configured: boolean;
  tableReady: boolean;
  reservations: Reservation[];
}> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return { configured: false, tableReady: false, reservations: [] };
  }

  const { data, error } = await supabase
    .from("subscription_reservations")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(2000);

  if (error) {
    console.error("[admin] reservations query failed", error.message);
    return { configured: true, tableReady: false, reservations: [] };
  }

  return {
    configured: true,
    tableReady: true,
    reservations: (data ?? []) as Reservation[],
  };
}

export function buildReservationStats(reservations: Reservation[]) {
  return {
    total: reservations.length,
    cardSaved: reservations.filter((r) => r.status === "card_saved").length,
    confirmed: reservations.filter((r) => r.status === "shipment_confirmed")
      .length,
    actionRequired: reservations.filter((r) => r.status === "action_required")
      .length,
    failedOrPending: reservations.filter(
      (r) => r.status === "charge_failed" || r.status === "pending_card",
    ).length,
  };
}

export type ConfirmShipmentItemResult = {
  id: string;
  email: string;
  outcome: "confirmed" | "action_required" | "failed" | "skipped";
  message: string;
  hostedInvoiceUrl?: string | null;
};

/**
 * Admin-triggered batch action: charges saved cards and starts recurring
 * subscriptions ONLY for the selected reservations.
 */
export async function confirmShipments(
  reservationIds: string[],
  shipmentBatch?: string,
): Promise<ConfirmShipmentItemResult[]> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  const batch = shipmentBatch?.trim() || null;
  const results: ConfirmShipmentItemResult[] = [];

  for (const id of reservationIds) {
    // Atomically lock row from `card_saved` -> `charging` to prevent double-charges.
    const { data: locked, error: lockError } = await supabase
      .from("subscription_reservations")
      .update({ status: "charging", last_error: null })
      .eq("id", id)
      .eq("status", "card_saved")
      .select("*")
      .maybeSingle<Reservation>();

    if (lockError || !locked) {
      results.push({
        id,
        email: "",
        outcome: "skipped",
        message: "Reservation is not in card_saved state.",
      });
      continue;
    }

    const plan = getPlan(locked.plan_slug);
    const freq = getFrequency(locked.delivery_frequency);

    // Demo simulation path ONLY for demo reservations (never finalize real Stripe cards as simulations).
    if (locked.payment_provider === "demo") {
      const demoSubId = `sub_demo_${locked.id.slice(0, 8)}`;
      const { error: demoUpdateError } = await supabase
        .from("subscription_reservations")
        .update({
          status: "shipment_confirmed",
          stripe_subscription_id: demoSubId,
          shipment_batch: batch,
          confirmed_at: new Date().toISOString(),
          last_error: null,
        })
        .eq("id", locked.id);

      if (demoUpdateError) {
        console.error(
          "[reservations] demo confirm update failed",
          demoUpdateError.message,
        );
        results.push({
          id: locked.id,
          email: locked.email,
          outcome: "failed",
          message: "Failed to persist simulated shipment confirmation.",
        });
        continue;
      }

      if (locked.waitlist_user_id) {
        await supabase
          .from("waitlist_users")
          .update({ status: "converted" })
          .eq("id", locked.waitlist_user_id);
      }

      await sendEmail(
        shipmentConfirmedEmail({
          to: locked.email,
          firstName: locked.first_name,
          planName: plan.name,
          frequencyLabel: freq.label,
          shipmentBatch: batch,
        }),
      );

      results.push({
        id: locked.id,
        email: locked.email,
        outcome: "confirmed",
        message: `Confirmed in test simulation (${demoSubId}).`,
      });
      continue;
    }

    if (!isStripeConfigured()) {
      const reason =
        "STRIPE_SECRET_KEY is not configured; real Stripe reservation left uncharged.";
      await supabase
        .from("subscription_reservations")
        .update({ status: "card_saved", last_error: reason })
        .eq("id", locked.id);

      results.push({
        id: locked.id,
        email: locked.email,
        outcome: "failed",
        message: reason,
      });
      continue;
    }

    // Real Stripe path.
    const priceId = resolveStripePriceId(
      locked.plan_slug,
      locked.delivery_frequency,
    );
    if (
      !priceId ||
      !locked.stripe_customer_id ||
      !locked.stripe_payment_method_id
    ) {
      const reason = !priceId
        ? `Missing Stripe Price ID env var for ${locked.plan_slug}/${locked.delivery_frequency}.`
        : "Missing saved Stripe customer or payment method.";
      await supabase
        .from("subscription_reservations")
        .update({ status: "card_saved", last_error: reason })
        .eq("id", locked.id);

      results.push({
        id: locked.id,
        email: locked.email,
        outcome: "failed",
        message: reason,
      });
      continue;
    }

    const charge = await chargeSavedCardAndStartSubscription({
      reservationId: locked.id,
      customerId: locked.stripe_customer_id,
      paymentMethodId: locked.stripe_payment_method_id,
      priceId,
      shipmentBatch: batch ?? undefined,
    });

    if (charge.outcome === "paid") {
      const { error: paidUpdateError } = await supabase
        .from("subscription_reservations")
        .update({
          status: "shipment_confirmed",
          stripe_subscription_id: charge.subscriptionId,
          stripe_invoice_id: charge.invoiceId,
          shipment_batch: batch,
          confirmed_at: new Date().toISOString(),
          last_error: null,
        })
        .eq("id", locked.id);

      if (paidUpdateError) {
        console.error(
          "[reservations] post-charge DB write failed",
          locked.id,
          charge.subscriptionId,
          charge.invoiceId,
          paidUpdateError.message,
        );
        results.push({
          id: locked.id,
          email: locked.email,
          outcome: "failed",
          message: `Card charged in Stripe (sub ${charge.subscriptionId}), but database update failed. Reconcile or wait for invoice.paid webhook.`,
        });
        continue;
      }

      if (locked.waitlist_user_id) {
        await supabase
          .from("waitlist_users")
          .update({ status: "converted" })
          .eq("id", locked.waitlist_user_id);
      }

      await sendEmail(
        shipmentConfirmedEmail({
          to: locked.email,
          firstName: locked.first_name,
          planName: plan.name,
          frequencyLabel: freq.label,
          shipmentBatch: batch,
        }),
      );

      results.push({
        id: locked.id,
        email: locked.email,
        outcome: "confirmed",
        message: "Card charged & subscription started.",
      });
    } else if (charge.outcome === "action_required") {
      const { error: actionUpdateError } = await supabase
        .from("subscription_reservations")
        .update({
          status: "action_required",
          stripe_subscription_id: charge.subscriptionId,
          stripe_invoice_id: charge.invoiceId,
          stripe_hosted_invoice_url: charge.hostedInvoiceUrl,
          shipment_batch: batch,
          last_error: "Bank requires 3DS authentication.",
        })
        .eq("id", locked.id);

      if (charge.hostedInvoiceUrl) {
        await sendEmail(
          paymentActionRequiredEmail({
            to: locked.email,
            firstName: locked.first_name,
            planName: plan.name,
            hostedInvoiceUrl: charge.hostedInvoiceUrl,
          }),
        );
      }

      if (actionUpdateError) {
        console.error(
          "[reservations] action_required DB write failed",
          locked.id,
          charge.subscriptionId,
          actionUpdateError.message,
        );
        results.push({
          id: locked.id,
          email: locked.email,
          outcome: "failed",
          message: `3DS invoice created in Stripe (sub ${charge.subscriptionId}) and payment link emailed, but database update failed.`,
          hostedInvoiceUrl: charge.hostedInvoiceUrl,
        });
        continue;
      }

      results.push({
        id: locked.id,
        email: locked.email,
        outcome: "action_required",
        message: "3DS verification required — payment link emailed.",
        hostedInvoiceUrl: charge.hostedInvoiceUrl,
      });
    } else {
      const { error: failUpdateError } = await supabase
        .from("subscription_reservations")
        .update({
          status: "charge_failed",
          last_error: charge.errorMessage,
        })
        .eq("id", locked.id)
        .eq("status", "charging");

      if (failUpdateError) {
        console.error(
          "[reservations] charge_failed DB write failed",
          locked.id,
          failUpdateError.message,
        );
      }

      results.push({
        id: locked.id,
        email: locked.email,
        outcome: "failed",
        message: charge.errorMessage,
      });
    }
  }

  return results;
}

export async function cancelReservation(id: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  const existing = await getReservationById(id);
  if (!existing || existing.status === "shipment_confirmed") return false;
  if (existing.status === "cancelled") return true;

  if (
    existing.payment_provider === "stripe" &&
    existing.stripe_subscription_id
  ) {
    const cancelledInStripe = await cancelIncompleteSubscription(
      existing.stripe_subscription_id,
    );
    if (!cancelledInStripe) {
      return false;
    }
  }

  const { error } = await supabase
    .from("subscription_reservations")
    .update({ status: "cancelled", stripe_hosted_invoice_url: null })
    .eq("id", id)
    .neq("status", "shipment_confirmed");
  return !error;
}

const RESERVATION_CSV_COLUMNS = [
  "created_at",
  "status",
  "first_name",
  "last_name",
  "email",
  "phone",
  "plan_slug",
  "delivery_frequency",
  "shipping_city",
  "shipping_area",
  "shipping_address_line1",
  "shipping_address_line2",
  "delivery_notes",
  "shipping_location_url",
  "shipping_latitude",
  "shipping_longitude",
  "shipping_country",
  "card_brand",
  "card_last4",
  "shipment_batch",
  "confirmed_at",
  "stripe_subscription_id",
  "utm_source",
] as const;

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function reservationsToCsv(rows: Reservation[]): string {
  const lines = rows.map((row) =>
    RESERVATION_CSV_COLUMNS.map((col) => csvCell(row[col])).join(","),
  );
  return [RESERVATION_CSV_COLUMNS.join(","), ...lines].join("\r\n");
}
