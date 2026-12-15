"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

const TEST_CARDS = [
  { brand: "visa" as const, label: "Visa", last4: "4242" },
  { brand: "mastercard" as const, label: "Mastercard", last4: "5555" },
];

export function TestCardSimulator({
  reservationId,
  customerEmail,
  planSummary,
}: {
  reservationId: string;
  customerEmail: string;
  planSummary: string;
}) {
  const [selected, setSelected] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function saveTestCard() {
    setSaving(true);
    setError(null);
    const card = TEST_CARDS[selected]!;
    try {
      const res = await fetch("/api/reservations/simulate-card", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservationId,
          brand: card.brand,
          last4: card.last4,
        }),
      });
      const body = (await res.json()) as {
        ok?: boolean;
        redirectUrl?: string;
        error?: string;
      };
      if (res.ok && body.redirectUrl) {
        window.location.href = body.redirectUrl;
        return;
      }
      setError(body.error ?? "Could not complete test card save.");
    } catch {
      setError("Network error while saving test card.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg rounded-lg border border-forest/15 bg-white p-7 shadow-lift sm:p-9">
      <p className="inline-flex rounded-pill bg-sand/20 px-3 py-1 text-[0.65rem] font-semibold tracking-[0.18em] text-[#8a6428] uppercase">
        Stripe Test Simulation · No real card
      </p>
      <h1 className="mt-4 font-serif text-3xl text-forest">
        Save a test card
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-charcoal/70">
        When you add <code>STRIPE_SECRET_KEY</code>, this step redirects
        automatically to hosted Stripe Checkout (<code>mode: &quot;setup&quot;</code>).
        For now, pick a test card to simulate saving a payment method with{" "}
        <strong>0 charged today</strong>.
      </p>

      <dl className="mt-5 rounded-md bg-cream px-4 py-3 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-charcoal/60">Member</dt>
          <dd className="font-medium text-forest">{customerEmail}</dd>
        </div>
        <div className="mt-1.5 flex justify-between gap-4">
          <dt className="text-charcoal/60">Plan</dt>
          <dd className="font-medium text-forest">{planSummary}</dd>
        </div>
        <div className="mt-1.5 flex justify-between gap-4">
          <dt className="text-charcoal/60">Charged today</dt>
          <dd className="font-semibold text-forest">0</dd>
        </div>
      </dl>

      <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
        {TEST_CARDS.map((card, idx) => (
          <button
            key={card.last4}
            type="button"
            onClick={() => setSelected(idx)}
            className={cn(
              "rounded-lg border px-4 py-3 text-left text-sm transition-colors",
              selected === idx
                ? "border-forest bg-forest text-cream"
                : "border-forest/15 bg-white text-forest hover:border-forest/40",
            )}
          >
            <span className="block font-medium">{card.label}</span>
            <span
              className={cn(
                "font-mono text-xs",
                selected === idx ? "text-cream/80" : "text-charcoal/60",
              )}
            >
              •••• •••• •••• {card.last4}
            </span>
          </button>
        ))}
      </div>

      {error ? (
        <p role="alert" className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-900">
          {error}
        </p>
      ) : null}

      <Button
        type="button"
        size="lg"
        fullWidth
        className="mt-6"
        disabled={saving}
        onClick={saveTestCard}
      >
        {saving ? "Saving card…" : "Save Test Card · 0 Charged Today"}
      </Button>
    </div>
  );
}
