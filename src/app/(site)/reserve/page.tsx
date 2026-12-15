import type { Metadata } from "next";
import { Container, Eyebrow, Heading } from "@/components/ui/Layout";
import { ReserveFlow } from "@/components/reserve/ReserveFlow";
import { getFrequency, getPlan } from "@/config/subscriptions";
import { isStripeConfigured } from "@/lib/payments/stripe";

export const metadata: Metadata = {
  title: "Reserve your box",
  description:
    "Reserve your Miswak Club subscription and save your card with 0 charged today. Your card is only charged when we confirm your shipment.",
};

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ReservePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const plan = getPlan(first(params.plan));
  const freq = getFrequency(first(params.frequency));
  const cancelled = first(params.cancelled) === "1";

  return (
    <section className="bg-cream py-12 sm:py-16">
      <Container width="wide">
        <div className="max-w-2xl">
          <Eyebrow className="text-sand">Founding member reservation</Eyebrow>
          <Heading level={1} size="xl" className="mt-4 text-forest">
            Reserve your box. Pay only when we ship.
          </Heading>
          <p className="mt-4 text-base leading-relaxed text-charcoal/75">
            Lock in your preferred Miswak plan and delivery rhythm now. We save
            your card securely with <strong>0 charged today</strong> and only
            process payment when we confirm your shipment batch.
          </p>
        </div>

        <div className="mt-10">
          <ReserveFlow
            initialPlan={plan.slug}
            initialFrequency={freq.value}
            cancelled={cancelled}
            stripeConfigured={isStripeConfigured()}
          />
        </div>
      </Container>
    </section>
  );
}
