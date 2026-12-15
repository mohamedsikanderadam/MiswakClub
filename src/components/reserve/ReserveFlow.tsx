"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Field";
import { Badge } from "@/components/ui/Layout";
import { useWaitlist } from "@/components/waitlist/WaitlistProvider";
import { countries } from "@/config/site";
import {
  deliveryFrequencies,
  getFrequency,
  getPlan,
  resolveDisplayPrice,
  subscriptionPlans,
  type DeliveryFrequency,
  type PlanSlug,
} from "@/config/subscriptions";
import { trackEvent } from "@/lib/analytics";
import { getAttribution } from "@/lib/attribution";
import { cn } from "@/lib/cn";
import type { CreateReservationResponse } from "@/app/api/reservations/route";

const countryOptions = countries.map((c) => ({
  value: c.code,
  label: c.label,
}));

export function ReserveFlow({
  initialPlan,
  initialFrequency,
  cancelled,
  stripeConfigured,
}: {
  initialPlan: PlanSlug;
  initialFrequency: DeliveryFrequency;
  cancelled: boolean;
  stripeConfigured: boolean;
}) {
  const { open: openWaitlist } = useWaitlist();
  const [planSlug, setPlanSlug] = useState<PlanSlug>(initialPlan);
  const [frequency, setFrequency] =
    useState<DeliveryFrequency>(initialFrequency);
  const [cityPreview, setCityPreview] = useState("");
  const [countryPreview, setCountryPreview] = useState("AE");
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    cancelled
      ? "Card setup was cancelled — nothing was saved or charged. You can try again whenever you're ready."
      : null,
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const selectedPlan = getPlan(planSlug);
  const selectedFreq = getFrequency(frequency);
  const countryLabel =
    countries.find((c) => c.code === countryPreview)?.label ?? countryPreview;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const attribution = getAttribution();

    setSubmitting(true);
    setErrorMessage(null);
    setFieldErrors({});

    try {
      const response = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planSlug,
          deliveryFrequency: frequency,
          firstName: data.get("firstName"),
          lastName: data.get("lastName"),
          email: data.get("email"),
          phone: data.get("phone"),
          shippingAddressLine1: data.get("shippingAddressLine1"),
          shippingAddressLine2: data.get("shippingAddressLine2") ?? undefined,
          shippingCity: data.get("shippingCity"),
          shippingCountry: data.get("shippingCountry"),
          shippingPostalCode: data.get("shippingPostalCode") ?? undefined,
          deliveryNotes: data.get("deliveryNotes") ?? undefined,
          consentAccepted: consent,
          company: data.get("company") ?? undefined,
          referralCode: attribution.referral_code,
          utmSource: attribution.utm_source,
          utmMedium: attribution.utm_medium,
          utmCampaign: attribution.utm_campaign,
          utmContent: attribution.utm_content,
          utmTerm: attribution.utm_term,
          landingPage: attribution.landing_page,
        }),
      });

      const body = (await response.json()) as CreateReservationResponse;

      if (body.status === "checkout_ready" && body.checkoutUrl) {
        trackEvent("reservation_checkout_started", {
          plan: planSlug,
          frequency,
          mode: body.mode ?? "stripe",
        });
        window.location.href = body.checkoutUrl;
        return;
      }

      if (body.status === "invalid") {
        setFieldErrors(body.errors ?? {});
        setErrorMessage(
          body.errors?.form ??
            body.errors?.consentAccepted ??
            "Please check the highlighted fields.",
        );
      } else {
        setErrorMessage(
          body.message ?? "Something went wrong. Please try again in a moment.",
        );
      }
    } catch {
      setErrorMessage(
        "We couldn't reach Miswak Club. Please check your connection and try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      {/* 3-step progress bar (Postman / Otter AI pattern) */}
      <ol
        aria-label="Reservation steps"
        className="mb-10 grid grid-cols-3 gap-3 border-b border-forest/12 pb-6 text-xs sm:text-sm"
      >
        {[
          { num: "01", label: "Choose plan", active: true },
          { num: "02", label: "Delivery details", active: true },
          { num: "03", label: "Save card (0 today)", active: false },
        ].map((step) => (
          <li key={step.num} className="flex items-center gap-2.5">
            <span
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-pill font-mono text-[0.7rem] font-semibold",
                step.active
                  ? "bg-forest text-cream"
                  : "border border-forest/25 text-forest/70",
              )}
            >
              {step.num}
            </span>
            <span
              className={cn(
                "truncate font-medium",
                step.active ? "text-forest" : "text-charcoal/55",
              )}
            >
              {step.label}
            </span>
          </li>
        ))}
      </ol>

      <div className="grid items-start gap-10 lg:grid-cols-[1.25fr_0.85fr] lg:gap-14">
        {/* LEFT COLUMN: Plan + Delivery + Consent */}
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-10">
          {!stripeConfigured ? (
            <div className="rounded-lg border border-sand/50 bg-sand/12 px-5 py-3.5 text-sm text-forest">
              <strong className="font-semibold">Preview Test Mode:</strong>{" "}
              Stripe keys aren&apos;t connected yet, so clicking continue opens
              a simulated card-save step (no real card needed).
            </div>
          ) : null}

          {errorMessage ? (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
            >
              {errorMessage}
            </p>
          ) : null}

          {/* Step 01: Plan & Frequency (Kinfolk + Brilliant inspired) */}
          <fieldset className="flex flex-col gap-5">
            <legend className="font-serif text-2xl text-forest sm:text-3xl">
              1. Choose your Miswak plan
            </legend>

            <div className="grid gap-3.5 sm:grid-cols-3">
              {subscriptionPlans.map((plan) => {
                const selected = plan.slug === planSlug;
                return (
                  <button
                    key={plan.slug}
                    type="button"
                    onClick={() => setPlanSlug(plan.slug)}
                    aria-pressed={selected}
                    className={cn(
                      "group relative flex flex-col overflow-hidden rounded-lg border text-left transition-all duration-300 ease-brand",
                      selected
                        ? "border-forest bg-white shadow-soft ring-2 ring-forest/15"
                        : "border-forest/12 bg-white/75 hover:border-forest/30 hover:bg-white",
                    )}
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-soft-sand/40">
                      <Image
                        src={plan.image.src}
                        alt={plan.image.alt}
                        fill
                        sizes="(max-width: 640px) 92vw, 22vw"
                        className="object-cover"
                      />
                      {plan.popular ? (
                        <span className="absolute top-2.5 left-2.5 rounded-pill bg-forest px-2.5 py-0.5 text-[0.6rem] font-semibold tracking-[0.16em] text-cream uppercase">
                          Most popular
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-serif text-2xl text-forest">
                          {plan.name}
                        </span>
                        <span
                          aria-hidden="true"
                          className={cn(
                            "flex size-5 shrink-0 items-center justify-center rounded-pill border transition-colors",
                            selected
                              ? "border-forest bg-forest text-cream"
                              : "border-forest/25 bg-transparent",
                          )}
                        >
                          {selected ? (
                            <svg width="10" height="8" viewBox="0 0 10 8">
                              <path
                                d="M1 4l2.7 2.8L9 1"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.6"
                              />
                            </svg>
                          ) : null}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-medium text-charcoal/80">
                        {plan.sticksLabel}
                      </p>
                      <p className="mt-1 text-xs text-charcoal/55">
                        {plan.displayPrice ?? "Price confirmed before launch"}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-2">
              <p className="text-xs font-semibold tracking-[0.18em] text-charcoal/60 uppercase">
                Delivery frequency
              </p>
              <div
                role="radiogroup"
                aria-label="Delivery frequency"
                className="mt-2.5 grid gap-2.5 sm:grid-cols-3"
              >
                {deliveryFrequencies.map((item) => {
                  const selected = item.value === frequency;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setFrequency(item.value)}
                      className={cn(
                        "rounded-lg border px-4 py-3 text-left transition-all duration-200",
                        selected
                          ? "border-forest bg-forest text-cream shadow-soft"
                          : "border-forest/15 bg-white text-charcoal hover:border-forest/35",
                      )}
                    >
                      <span className="block text-sm font-medium">
                        {item.label}
                      </span>
                      <span
                        className={cn(
                          "mt-0.5 block text-xs",
                          selected ? "text-cream/75" : "text-charcoal/55",
                        )}
                      >
                        {item.cadenceNote}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </fieldset>

          {/* Step 02: Contact & Shipping */}
          <fieldset className="flex flex-col gap-4 border-t border-forest/12 pt-8">
            <legend className="font-serif text-2xl text-forest sm:text-3xl">
              2. Where should we deliver?
            </legend>
            <p className="text-sm text-charcoal/65">
              We&apos;ll confirm your address again before dispatching your
              first batch.
            </p>

            <div className="mt-1 grid gap-4 sm:grid-cols-2">
              <Input
                id="firstName"
                name="firstName"
                label="First name"
                autoComplete="given-name"
                required
                error={fieldErrors.firstName}
              />
              <Input
                id="lastName"
                name="lastName"
                label="Last name"
                autoComplete="family-name"
                required
                error={fieldErrors.lastName}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="email"
                name="email"
                type="email"
                inputMode="email"
                label="Email"
                autoComplete="email"
                required
                error={fieldErrors.email}
              />
              <Input
                id="phone"
                name="phone"
                type="tel"
                inputMode="tel"
                label="Mobile number"
                placeholder="+971 50 000 0000"
                autoComplete="tel"
                required
                error={fieldErrors.phone}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                id="shippingCountry"
                name="shippingCountry"
                label="Country"
                defaultValue="AE"
                options={countryOptions}
                onChange={(e) => setCountryPreview(e.target.value)}
                required
                error={fieldErrors.shippingCountry}
              />
              <Input
                id="shippingCity"
                name="shippingCity"
                label="City / Emirate"
                placeholder="Dubai"
                autoComplete="address-level2"
                onChange={(e) => setCityPreview(e.target.value)}
                required
                error={fieldErrors.shippingCity}
              />
            </div>

            <Input
              id="shippingAddressLine1"
              name="shippingAddressLine1"
              label="Street / Building / Villa"
              autoComplete="address-line1"
              required
              error={fieldErrors.shippingAddressLine1}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="shippingAddressLine2"
                name="shippingAddressLine2"
                label="Apartment / Floor (optional)"
                autoComplete="address-line2"
                error={fieldErrors.shippingAddressLine2}
              />
              <Input
                id="shippingPostalCode"
                name="shippingPostalCode"
                label="Postal / ZIP code (optional)"
                autoComplete="postal-code"
                error={fieldErrors.shippingPostalCode}
              />
            </div>

            <Input
              id="deliveryNotes"
              name="deliveryNotes"
              label="Delivery notes (optional)"
              placeholder="Gate code, preferred time, or leave with reception"
              error={fieldErrors.deliveryNotes}
            />
          </fieldset>

          {/* Step 03: Transparent Consent & Save Card CTA (Pipedrive / Zoom inspired) */}
          <div className="border-t border-forest/12 pt-8">
            <h2 className="font-serif text-2xl text-forest sm:text-3xl">
              3. Save your card — 0 charged today
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-charcoal/70">
              On the next screen you&apos;ll save your card securely. Nothing is
              charged today — your card is only charged once we select and
              confirm your shipment batch.
            </p>

            <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-lg border border-forest/15 bg-white p-4 text-sm text-charcoal/85">
              <input
                type="checkbox"
                name="consentAccepted"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 size-4 shrink-0 accent-forest"
              />
              <span>
                I agree to save my payment method for my Miswak Club
                subscription. I understand <strong>0 is charged today</strong>{" "}
                and my card will only be charged when my shipment is confirmed.
                I can cancel anytime before dispatch, per the{" "}
                <Link
                  href="/subscription-policy"
                  className="text-forest underline decoration-sand underline-offset-4"
                >
                  Subscription Policy
                </Link>
                .
              </span>
            </label>
            {fieldErrors.consentAccepted ? (
              <p className="mt-2 text-xs text-red-700">
                {fieldErrors.consentAccepted}
              </p>
            ) : null}

            {/* Honeypot */}
            <div aria-hidden="true" className="hidden">
              <label htmlFor="company">Company</label>
              <input
                id="company"
                name="company"
                tabIndex={-1}
                autoComplete="off"
              />
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button
                type="submit"
                size="lg"
                fullWidth
                disabled={submitting}
              >
                {submitting
                  ? "Opening secure card setup…"
                  : "Continue to Save Card · 0 Today"}
              </Button>
            </div>
          </div>
        </form>

        {/* RIGHT COLUMN: Sticky Reservation Summary (Zoom / Pipedrive / Framer inspired) */}
        <aside className="lg:sticky lg:top-24">
          <div className="overflow-hidden rounded-lg border border-forest/12 bg-white shadow-soft">
            <div className="bg-forest px-6 py-5 text-cream">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[0.65rem] font-semibold tracking-[0.24em] text-sand uppercase">
                  Reservation summary
                </span>
                <Badge tone="sand" className="bg-sand/20 text-cream">
                  0 Due Today
                </Badge>
              </div>
              <p className="mt-2 font-serif text-2xl">
                {selectedPlan.name} · {selectedFreq.label}
              </p>
            </div>

            <div className="p-6">
              <div className="flex items-center gap-4">
                <div className="relative size-16 shrink-0 overflow-hidden rounded-md bg-soft-sand/40">
                  <Image
                    src={selectedPlan.image.src}
                    alt={selectedPlan.image.alt}
                    fill
                    sizes="64px"
                    className="object-cover"
                  />
                </div>
                <div>
                  <p className="font-medium text-forest">
                    {selectedPlan.sticksLabel}
                  </p>
                  <p className="text-xs text-charcoal/65">
                    {selectedPlan.tagline}
                  </p>
                </div>
              </div>

              <dl className="mt-6 flex flex-col gap-3 border-t border-forest/10 pt-5 text-sm">
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-charcoal/65">Cadence</dt>
                  <dd className="font-medium text-forest">
                    {selectedFreq.shortLabel}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-charcoal/65">Shipping to</dt>
                  <dd className="text-right font-medium text-forest">
                    {cityPreview.trim()
                      ? `${cityPreview.trim()}, ${countryLabel}`
                      : countryLabel}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-charcoal/65">Recurring price</dt>
                  <dd className="text-right text-charcoal/80">
                    {resolveDisplayPrice(selectedPlan.slug, frequency) ??
                      "Confirmed before launch"}
                  </dd>
                </div>
              </dl>

              {/* Highlighted $0 due today block */}
              <div className="mt-5 rounded-md bg-cream px-4 py-3.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-medium text-forest">
                    Total charged today
                  </span>
                  <span className="font-serif text-2xl text-forest">0</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-charcoal/65">
                  Card saved only. Your first payment processes only when we
                  confirm your shipment batch.
                </p>
              </div>

              <ul className="mt-5 flex flex-col gap-2.5 text-xs text-charcoal/70">
                {[
                  "No charge until shipment is confirmed",
                  "Cancel or change frequency anytime before dispatch",
                  "Encrypted card vault powered by Stripe",
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <span
                      aria-hidden="true"
                      className="mt-0.5 text-forest"
                    >
                      ✓
                    </span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-6 border-t border-forest/10 pt-4 text-center">
                <button
                  type="button"
                  onClick={() => openWaitlist("reserve_sidebar_waitlist")}
                  className="text-xs font-medium text-forest/80 underline decoration-sand/70 underline-offset-4 transition-colors hover:text-forest"
                >
                  Not ready to save a card? Join the free waitlist instead
                </button>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
