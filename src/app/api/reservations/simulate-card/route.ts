import { NextResponse } from "next/server";
import { z } from "zod";
import { isStripeConfigured } from "@/lib/payments/stripe";
import { markCardSaved } from "@/lib/reservations";

const simulateSchema = z.object({
  reservationId: z.string().uuid(),
  brand: z.enum(["visa", "mastercard", "amex"]).default("visa"),
  last4: z.string().regex(/^\d{4}$/).default("4242"),
});

/**
 * Local/preview simulator used ONLY when STRIPE_SECRET_KEY is not configured.
 * Allows end-to-end testing of the save-card -> admin confirm-shipment flow.
 */
export async function POST(request: Request) {
  if (isStripeConfigured()) {
    return NextResponse.json(
      { error: "Simulator is disabled when Stripe is configured." },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const parsed = simulateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid reservation ID." }, { status: 400 });
  }

  const saved = await markCardSaved(parsed.data.reservationId, {
    customerId: `cus_demo_${parsed.data.reservationId.slice(0, 8)}`,
    setupIntentId: `seti_demo_${parsed.data.reservationId.slice(0, 8)}`,
    paymentMethodId: `pm_demo_${parsed.data.reservationId.slice(0, 8)}`,
    brand: parsed.data.brand,
    last4: parsed.data.last4,
    expMonth: 12,
    expYear: 2029,
  });

  if (!saved) {
    return NextResponse.json(
      { error: "Reservation not found." },
      { status: 404 },
    );
  }

  return NextResponse.json({
    ok: true,
    redirectUrl: `/reserve/success?id=${encodeURIComponent(saved.id)}`,
  });
}
