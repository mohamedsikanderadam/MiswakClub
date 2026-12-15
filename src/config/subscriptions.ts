/**
 * Subscription reservation catalog and Stripe Price ID mapping.
 *
 * IMPORTANT: No prices are invented here. Until the owner confirms final
 * pricing and sets NEXT_PUBLIC_PLAN_PRICE_* / STRIPE_PRICE_* environment
 * variables, the UI displays an explicit placeholder ("Confirmed before launch")
 * and $0 / AED 0 due today.
 */

export type PlanSlug = "essential" | "duo" | "family";
export type DeliveryFrequency = "weekly" | "biweekly" | "monthly";

export type SubscriptionPlan = {
  slug: PlanSlug;
  name: string;
  sticksLabel: string;
  tagline: string;
  popular?: boolean;
  image: {
    src: string;
    alt: string;
  };
  features: string[];
  /** Optional display price set by owner via env; null renders placeholder. */
  displayPrice: string | null;
};

export const deliveryFrequencies: {
  value: DeliveryFrequency;
  label: string;
  shortLabel: string;
  cadenceNote: string;
}[] = [
  {
    value: "weekly",
    label: "Weekly",
    shortLabel: "Every week",
    cadenceNote: "Fresh sticks every 7 days",
  },
  {
    value: "biweekly",
    label: "Every 2 weeks",
    shortLabel: "Every 2 weeks",
    cadenceNote: "Most popular replacement rhythm",
  },
  {
    value: "monthly",
    label: "Monthly",
    shortLabel: "Every month",
    cadenceNote: "Once a month delivery",
  },
];

export const subscriptionPlans: SubscriptionPlan[] = [
  {
    slug: "essential",
    name: "Essential",
    sticksLabel: "1 Miswak per delivery",
    tagline: "For a single daily routine.",
    image: {
      src: "/product/single-stick-kraft.webp",
      alt: "Single Miswak stick in a kraft sleeve.",
    },
    features: [
      "1 individually sealed fresh Miswak",
      "Pause, skip or cancel anytime",
      "Charged only when shipment is confirmed",
    ],
    displayPrice: process.env.NEXT_PUBLIC_PLAN_PRICE_ESSENTIAL ?? null,
  },
  {
    slug: "duo",
    name: "Duo",
    sticksLabel: "2 Miswaks per delivery",
    tagline: "One for home, one for the bag.",
    popular: true,
    image: {
      src: "/product/tubes-linen.webp",
      alt: "Two Miswak Club travel cases beside a natural Miswak stick.",
    },
    features: [
      "2 individually sealed fresh Miswaks",
      "Founding Member priority dispatch",
      "Charged only when shipment is confirmed",
    ],
    displayPrice: process.env.NEXT_PUBLIC_PLAN_PRICE_DUO ?? null,
  },
  {
    slug: "family",
    name: "Family",
    sticksLabel: "Multiple Miswaks per delivery",
    tagline: "Enough to share across the household.",
    image: {
      src: "/product/subscription-box.webp",
      alt: "Open Miswak Club box holding multiple kraft-wrapped Miswak sticks.",
    },
    features: [
      "Multi-stick household box",
      "Founding Member priority dispatch",
      "Charged only when shipment is confirmed",
    ],
    displayPrice: process.env.NEXT_PUBLIC_PLAN_PRICE_FAMILY ?? null,
  },
];

export function getPlan(slug: string | null | undefined): SubscriptionPlan {
  return (
    subscriptionPlans.find((plan) => plan.slug === slug) ??
    subscriptionPlans[1]!
  );
}

export function getFrequency(
  value: string | null | undefined,
): (typeof deliveryFrequencies)[number] {
  return (
    deliveryFrequencies.find((item) => item.value === value) ??
    deliveryFrequencies[1]!
  );
}

/**
 * Server-side Stripe Price ID lookup.
 * TODO(owner): create recurring Price objects in Stripe (Test Mode first) and
 * add their `price_...` IDs to `.env.local` / Vercel env vars.
 */
export function resolveStripePriceId(
  plan: PlanSlug,
  frequency: DeliveryFrequency,
): string | null {
  const key = `STRIPE_PRICE_${plan.toUpperCase()}_${frequency.toUpperCase()}`;
  const specific = process.env[key]?.trim();
  if (specific) return specific;
  const planFallback = process.env[`STRIPE_PRICE_${plan.toUpperCase()}`]?.trim();
  return planFallback || null;
}
