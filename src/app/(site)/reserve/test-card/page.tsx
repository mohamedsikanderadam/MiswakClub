import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { TestCardSimulator } from "@/components/reserve/TestCardSimulator";
import { Container } from "@/components/ui/Layout";
import { getFrequency, getPlan } from "@/config/subscriptions";
import { isStripeConfigured } from "@/lib/payments/stripe";
import { getReservationById } from "@/lib/reservations";

export const metadata: Metadata = {
  title: "Save test card",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function TestCardPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  if (isStripeConfigured()) {
    redirect("/reserve");
  }

  const params = await searchParams;
  const rawId = params.id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const reservation = id ? await getReservationById(id) : null;

  if (!reservation) {
    return (
      <section className="bg-cream py-20">
        <Container width="narrow" className="text-center">
          <h1 className="font-serif text-3xl text-forest">
            Reservation not found
          </h1>
          <p className="mt-3 text-sm text-charcoal/70">
            Start a new reservation to save your card.
          </p>
          <Link
            href="/reserve"
            className="mt-6 inline-flex h-11 items-center rounded-pill bg-forest px-6 text-sm font-medium text-cream"
          >
            Back to Reserve
          </Link>
        </Container>
      </section>
    );
  }

  const plan = getPlan(reservation.plan_slug);
  const freq = getFrequency(reservation.delivery_frequency);

  return (
    <section className="bg-cream py-16 sm:py-24">
      <Container>
        <TestCardSimulator
          reservationId={reservation.id}
          customerEmail={reservation.email}
          planSummary={`${plan.name} · ${freq.label}`}
        />
      </Container>
    </section>
  );
}
