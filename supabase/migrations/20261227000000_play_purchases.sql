-- Google Play Billing (D311): which account each Play purchase token
-- belongs to. The app records it when a signed-in person buys in the
-- Android app; Play's later notices (renewals, cancellations, refunds)
-- carry only the token, so this is how they find the account. Server
-- only: people never read or write it. Additive: no existing row changes.
create table public.play_purchases (
  purchase_token text primary key
    check (char_length(purchase_token) between 20 and 1000),
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id text not null check (char_length(product_id) between 1 and 100),
  created_at timestamptz not null default now()
);

create index play_purchases_user on public.play_purchases (user_id);

alter table public.play_purchases enable row level security;
revoke all on public.play_purchases from anon, authenticated;
grant all on public.play_purchases to service_role;

-- Rollback:
--   drop table public.play_purchases;
