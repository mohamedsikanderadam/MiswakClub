"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Badge, Container, Eyebrow, Heading, Section } from "@/components/ui/Layout";
import { Reveal } from "@/components/ui/Reveal";
import { useWaitlist } from "@/components/waitlist/WaitlistProvider";
import {
  deliveryFrequencies,
  resolveDisplayPrice,
  subscriptionPlans,
  type DeliveryFrequency,
} from "@/config/subscriptions";
import { plans } from "@/content/home";
import { trackEvent } from "@/lib/analytics";
import { cn } from "@/lib/cn";

export function Plans() {
  const { open } = useWaitlist();
  const [frequency, setFrequency] = useState<DeliveryFrequency>("biweekly");

  return (
    <Section id="plans" tone="white" aria-labelledby="plans-heading">
      <Container width="wide">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <Reveal className="max-w-2xl">
            <Eyebrow className="text-sand">{plans.eyebrow}</Eyebrow>
            <Heading id="plans-heading" size="xl" className="mt-5 text-forest">
              {plans.headline}
            </Heading>
            <p className="mt-5 leading-relaxed text-charcoal/75">
              Reserve your plan with <strong>0 charged today</strong>. Your card
              is only charged when we select and confirm your shipment batch.
            </p>
          </Reveal>

          {/* Mobbin-inspired segmented frequency toggle */}
          <Reveal delay={80}>
            <div
              role="radiogroup"
              aria-label="Choose delivery frequency"
              className="inline-flex rounded-pill border border-forest/15 bg-cream p-1"
            >
              {deliveryFrequencies.map((item) => {
                const active = item.value === frequency;
                return (
                  <button
                    key={item.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setFrequency(item.value)}
                    className={cn(
                      "rounded-pill px-4 py-2 text-xs font-medium transition-all duration-200 sm:text-sm",
                      active
                        ? "bg-forest text-cream shadow-soft"
                        : "text-charcoal/70 hover:text-forest",
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </Reveal>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {subscriptionPlans.map((plan, index) => (
            <Reveal key={plan.slug} delay={index * 90}>
              <div
                className={cn(
                  "group flex h-full flex-col overflow-hidden rounded-lg border transition-all duration-300 ease-brand hover:-translate-y-1 hover:shadow-soft",
                  plan.popular
                    ? "border-forest bg-cream shadow-soft"
                    : "border-forest/12 bg-cream/70 hover:border-forest/25",
                )}
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-soft-sand/40">
                  <Image
                    src={plan.image.src}
                    alt={plan.image.alt}
                    fill
                    sizes="(max-width: 1024px) 92vw, 28vw"
                    className="object-cover transition-transform duration-700 ease-brand group-hover:scale-[1.03]"
                  />
                  <div className="absolute top-3 left-3 flex gap-2">
                    {plan.popular ? (
                      <Badge tone="forest">Most Popular</Badge>
                    ) : (
                      <Badge>{plans.badge}</Badge>
                    )}
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-7">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="font-serif text-3xl text-forest">
                      {plan.name}
                    </h3>
                    <span className="text-xs font-semibold tracking-[0.12em] text-[#8a6428] uppercase">
                      0 today
                    </span>
                  </div>
                  <p className="mt-2 font-medium text-charcoal/85">
                    {plan.sticksLabel}
                  </p>
                  <p className="mt-1 text-sm text-charcoal/60">
                    {plan.tagline}
                  </p>

                  <ul className="mt-5 flex flex-col gap-2 border-t border-forest/10 pt-5 text-sm text-charcoal/75">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className="mt-0.5 text-forest"
                        >
                          ✓
                        </span>
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>

                  <p className="mt-5 text-xs text-charcoal/55">
                    {resolveDisplayPrice(plan.slug, frequency) ??
                      "Recurring price confirmed before first shipment."}
                  </p>

                  <div className="mt-6 flex flex-col gap-2.5 pt-1">
                    <Link
                      href={`/reserve?plan=${plan.slug}&frequency=${frequency}`}
                      onClick={() =>
                        trackEvent("subscription_preview_clicked", {
                          plan: plan.name,
                          frequency,
                          intent: "reserve",
                        })
                      }
                      className="inline-flex h-11 w-full items-center justify-center rounded-pill bg-forest px-5 text-sm font-medium text-cream transition-colors hover:bg-heritage"
                    >
                      Reserve &amp; Save Card
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        trackEvent("subscription_preview_clicked", {
                          plan: plan.name,
                          frequency,
                          intent: "waitlist",
                        });
                        open(`plan_${plan.slug}`);
                      }}
                      className="inline-flex h-9 w-full items-center justify-center text-xs font-medium text-forest/75 underline decoration-sand/70 underline-offset-4 transition-colors hover:text-forest"
                    >
                      Or join free waitlist
                    </button>
                  </div>
                </div>
              </div>
            </Reveal>
          ))}
        </div>

        <Reveal delay={200}>
          <p className="mt-8 text-sm text-charcoal/55">
            Plan sizes, frequencies and pricing are confirmed before your first
            shipment is dispatched. Cancel anytime before shipment at zero cost.
          </p>
        </Reveal>
      </Container>
    </Section>
  );
}
