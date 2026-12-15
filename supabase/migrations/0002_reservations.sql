-- Miswak Club — Subscription reservation ("save card now, charge on shipment") schema.
-- Run in the Supabase SQL editor, or via `supabase db push`.

create table if not exists public.subscription_reservations (
  id uuid primary key default gen_random_uuid(),
  waitlist_user_id uuid references public.waitlist_users (id) on delete set null,

  -- Customer contact
  first_name text not null check (char_length(trim(first_name)) between 2 and 60),
  last_name text not null check (char_length(trim(last_name)) between 1 and 60),
  email text not null check (position('@' in email) > 1),
  phone text not null check (char_length(trim(phone)) between 6 and 24),

  -- Selected subscription intent
  plan_slug text not null check (plan_slug in ('essential', 'duo', 'family')),
  delivery_frequency text not null check (delivery_frequency in ('weekly', 'biweekly', 'monthly')),

  -- Shipping destination
  shipping_address_line1 text not null check (char_length(trim(shipping_address_line1)) between 3 and 200),
  shipping_address_line2 text,
  shipping_city text not null check (char_length(trim(shipping_city)) between 2 and 100),
  shipping_country text not null check (char_length(trim(shipping_country)) between 2 and 10),
  shipping_postal_code text,
  delivery_notes text,

  -- Payment method (saved off-session; never raw card numbers)
  payment_provider text not null default 'stripe' check (payment_provider in ('stripe', 'demo')),
  stripe_customer_id text,
  stripe_setup_checkout_session_id text,
  stripe_setup_intent_id text,
  stripe_payment_method_id text,
  card_brand text,
  card_last4 text,
  card_exp_month integer,
  card_exp_year integer,

  -- Fulfillment & billing state (populated only when admin confirms shipment)
  stripe_subscription_id text,
  stripe_invoice_id text,
  stripe_hosted_invoice_url text,
  status text not null default 'pending_card' check (
    status in (
      'pending_card',
      'card_saved',
      'charging',
      'shipment_confirmed',
      'action_required',
      'charge_failed',
      'cancelled'
    )
  ),
  consent_accepted_at timestamptz not null default now(),
  shipment_batch text,
  confirmed_at timestamptz,
  last_error text,

  -- Marketing attribution
  referral_code text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  utm_term text,
  landing_page text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists subscription_reservations_status_idx
  on public.subscription_reservations (status, created_at desc);

create index if not exists subscription_reservations_email_idx
  on public.subscription_reservations (lower(email));

create unique index if not exists subscription_reservations_checkout_session_key
  on public.subscription_reservations (stripe_setup_checkout_session_id)
  where stripe_setup_checkout_session_id is not null;

-- Keep updated_at fresh on every update.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists subscription_reservations_touch_updated_at
  on public.subscription_reservations;

create trigger subscription_reservations_touch_updated_at
before update on public.subscription_reservations
for each row execute function public.touch_updated_at();

-- Row Level Security: server-only via service role key.
alter table public.subscription_reservations enable row level security;
revoke all on public.subscription_reservations from anon, authenticated;
