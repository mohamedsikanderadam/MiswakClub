import { NextResponse } from "next/server";
import {
  createSetupCheckoutSession,
  isStripeConfigured,
} from "@/lib/payments/stripe";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import {
  attachCheckoutSession,
  createReservation,
  reservationSchema,
} from "@/lib/reservations";
import { fieldErrors } from "@/lib/validation";

export type CreateReservationResponse = {
  status:
    | "checkout_ready"
    | "invalid"
    | "rate_limited"
    | "unavailable"
    | "error";
  checkoutUrl?: string;
  reservationId?: string;
  mode?: "stripe" | "demo";
  message?: string;
  errors?: Record<string, string>;
};

export async function POST(request: Request) {
  const limit = rateLimit(`reserve:${clientIp(request.headers)}`, 8, 60_000);
  if (!limit.allowed) {
    return NextResponse.json<CreateReservationResponse>(
      {
        status: "rate_limited",
        message: "Too many attempts. Please try again in a moment.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json<CreateReservationResponse>(
      { status: "invalid", errors: { form: "Please check your details." } },
      { status: 400 },
    );
  }

  const parsed = reservationSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json<CreateReservationResponse>(
      { status: "invalid", errors: fieldErrors(parsed.error) },
      { status: 400 },
    );
  }

  // Honeypot guard.
  if (parsed.data.company) {
    return NextResponse.json<CreateReservationResponse>({
      status: "checkout_ready",
      checkoutUrl: "/reserve/success",
    });
  }

  const created = await createReservation(parsed.data);
  if (created.outcome === "unavailable") {
    return NextResponse.json<CreateReservationResponse>(
      {
        status: "unavailable",
        message:
          "Reservations are temporarily unavailable. Please try again shortly.",
      },
      { status: 503 },
    );
  }

  if (created.outcome === "error") {
    return NextResponse.json<CreateReservationResponse>(
      { status: "error", message: "Could not save your reservation." },
      { status: 500 },
    );
  }

  const { reservation } = created;
  const origin =
    request.headers.get("origin") ??
    new URL(request.url).origin;

  if (isStripeConfigured()) {
    try {
      const session = await createSetupCheckoutSession({
        reservationId: reservation.id,
        email: reservation.email,
        name: `${reservation.first_name} ${reservation.last_name}`.trim(),
        phone: reservation.phone,
        planSlug: reservation.plan_slug,
        deliveryFrequency: reservation.delivery_frequency,
        shipping: {
          line1: reservation.shipping_address_line1,
          line2:
            [reservation.shipping_area, reservation.shipping_address_line2]
              .filter(Boolean)
              .join(", ") || null,
          city: reservation.shipping_city,
          country: reservation.shipping_country,
          postalCode: reservation.shipping_postal_code,
        },
        origin,
      });

      await attachCheckoutSession(
        reservation.id,
        session.sessionId,
        session.customerId,
      );

      return NextResponse.json<CreateReservationResponse>({
        status: "checkout_ready",
        checkoutUrl: session.url,
        reservationId: reservation.id,
        mode: "stripe",
      });
    } catch (err) {
      console.error("[reservations] Stripe Checkout creation failed", err);
      return NextResponse.json<CreateReservationResponse>(
        {
          status: "error",
          message: "Could not open secure card setup. Please try again.",
        },
        { status: 500 },
      );
    }
  }

  // Built-in test simulation when Stripe keys are not yet configured.
  return NextResponse.json<CreateReservationResponse>({
    status: "checkout_ready",
    checkoutUrl: `/reserve/test-card?id=${encodeURIComponent(reservation.id)}`,
    reservationId: reservation.id,
    mode: "demo",
  });
}
