-- Miswak Club: UAE-only delivery details (area + GPS / Google Maps location pin)

alter table public.subscription_reservations
  alter column shipping_country set default 'AE';

alter table public.subscription_reservations
  add column if not exists shipping_area text,
  add column if not exists shipping_location_url text,
  add column if not exists shipping_latitude double precision,
  add column if not exists shipping_longitude double precision;
