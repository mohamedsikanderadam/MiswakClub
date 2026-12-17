import type { Metadata } from "next";
import Link from "next/link";
import { Container, Eyebrow, Heading } from "@/components/ui/Layout";
import { countries } from "@/config/site";
import { getFrequency, getPlan } from "@/config/subscriptions";
import { isAllowedMapUrl } from "@/config/uae-locations";
import { syncSetupCheckoutSession } from "@/lib/payments/stripe";
import {
  getReservationByCheckoutSession,
  getReservationById,
  markCardSaved,
  type Reservation,
} from "@/lib/reservations";

export const metadata: Metadata = {
  title: "Reservation confirmed",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ReserveSuccessPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const sessionId = first(params.session_id);
  const id = first(params.id);

  let reservation: Reservation | null = null;

  if (sessionId) {
    const synced = await syncSetupCheckoutSession(sessionId);
    if (synced?.reservationId) {
      reservation = await markCardSaved(synced.reservationId, {
        customerId: synced.customerId,
        setupIntentId: synced.setupIntentId,
        paymentMethodId: synced.paymentMethodId,
        brand: synced.brand,
        last4: synced.last4,
        expMonth: synced.expMonth,
        expYear: synced.expYear,
      });
    }
    if (!reservation) {
      reservation = await getReservationByCheckoutSession(sessionId);
    }
  } else if (id) {
    reservation = await getReservationById(id);
  }

  const plan = reservation ? getPlan(reservation.plan_slug) : null;
  const freq = reservation ? getFrequency(reservation.delivery_frequency) : null;
  const countryName = reservation
    ? (countries.find((c) => c.code === reservation.shipping_country)?.label ??
      reservation.shipping_country)
    : null;

  return (
    <section className="bg-cream py-16 sm:py-24">
      <Container width="narrow">
        <div className="rounded-lg border border-forest/12 bg-white p-8 shadow-soft sm:p-12">
          <span
            aria-hidden="true"
            className="flex size-12 items-center justify-center rounded-pill bg-forest text-cream"
          >
            <svg width="18" height="14" viewBox="0 0 18 14">
              <path
                d="M1.5 7.2l4.8 4.8L16.5 1.8"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              />
            </svg>
          </span>

          <Eyebrow className="mt-6 text-sand">Card saved · 0 charged</Eyebrow>
          <Heading level={1} size="lg" className="mt-3 text-forest">
            Your Miswak box is reserved.
          </Heading>
          <p className="mt-4 leading-relaxed text-charcoal/75">
            {reservation
              ? `Thank you, ${reservation.first_name}. Your payment method is safely on file and nothing has been charged today.`
              : "Your payment method is safely on file and nothing has been charged today."}
          </p>

          {reservation && plan && freq ? (
            <dl className="mt-8 grid gap-4 rounded-lg bg-cream p-5 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-charcoal/55 uppercase">Plan</dt>
                <dd className="mt-1 font-medium text-forest">
                  {plan.name} · {freq.label}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-charcoal/55 uppercase">
                  Saved card
                </dt>
                <dd className="mt-1 font-mono text-forest">
                  {reservation.card_brand && reservation.card_last4
                    ? `${reservation.card_brand.toUpperCase()} •••• ${reservation.card_last4}`
                    : "Card on file"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-charcoal/55 uppercase">
                  Shipping destination
                </dt>
                <dd className="mt-1 font-medium text-forest">
                  {[reservation.shipping_area, reservation.shipping_city, countryName]
                    .filter(Boolean)
                    .join(", ")}
                </dd>
                {isAllowedMapUrl(reservation.shipping_location_url) ? (
                  <a
                    href={reservation.shipping_location_url!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-block text-xs text-forest underline decoration-sand underline-offset-4"
                  >
                    View pinned location ↗
                  </a>
                ) : null}
              </div>
              <div>
                <dt className="text-xs text-charcoal/55 uppercase">
                  Charged today
                </dt>
                <dd className="mt-1 font-semibold text-forest">0</dd>
              </div>
            </dl>
          ) : null}

          <div className="mt-8 border-t border-forest/10 pt-7">
            <h2 className="font-serif text-xl text-forest">
              What happens next
            </h2>
            <ol className="mt-4 flex flex-col gap-3 text-sm text-charcoal/75">
              <li className="flex gap-3">
                <span className="font-mono text-xs font-semibold text-sand">
                  01
                </span>
                <span>
                  Your spot is queued in our Founding Member shipment list.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs font-semibold text-sand">
                  02
                </span>
                <span>
                  When we confirm your shipment batch, your saved card is
                  charged and your recurring delivery begins.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs font-semibold text-sand">
                  03
                </span>
                <span>
                  Changed your mind? You can cancel anytime before dispatch at
                  zero cost.
                </span>
              </li>
            </ol>
          </div>

          <div className="mt-9 flex flex-wrap gap-3">
            <Link
              href="/"
              className="inline-flex h-11 items-center rounded-pill bg-forest px-6 text-sm font-medium text-cream transition-colors hover:bg-heritage"
            >
              Back to Miswak Club
            </Link>
          </div>
        </div>
      </Container>
    </section>
  );
}
