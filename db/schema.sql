create table if not exists settings (
  id int primary key default 1 check (id = 1),
  salary_amount bigint not null default 0,
  salary_since timestamptz,
  created_at timestamptz not null default now()
);
insert into settings (id) values (1) on conflict do nothing;
alter table settings drop column if exists failed_logins;
alter table settings drop column if exists locked_until;

create table if not exists recurring (
  id serial primary key,
  name text not null,
  kind text not null check (kind in ('installment', 'subscription', 'bill')),
  amount bigint not null check (amount > 0),
  category text not null,
  day_of_month int not null check (day_of_month between 1 and 31),
  start_month date not null,
  end_month date,
  active boolean not null default true,
  track_from timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists transactions (
  id serial primary key,
  type text not null check (type in ('expense', 'income')),
  amount bigint not null check (amount > 0),
  category text not null,
  merchant text,
  note text,
  source text not null check (source in ('manual', 'ai', 'email', 'recurring', 'salary')),
  occurred_at timestamptz not null,
  recurring_id int references recurring(id) on delete set null,
  dedupe_key text unique,
  created_at timestamptz not null default now()
);
create index if not exists transactions_occurred_at_idx on transactions (occurred_at desc);

alter table transactions add column if not exists account text;
alter table transactions add column if not exists needs_review boolean not null default false;
alter table recurring add column if not exists account text not null default 'Cash';
create index if not exists transactions_needs_review_idx on transactions (occurred_at desc) where needs_review;

create table if not exists accounts (
  id serial primary key,
  name text not null unique,
  created_at timestamptz not null default now()
);
update transactions set account = 'Payroll' where account = 'Rekening Payroll';
update recurring set account = 'Payroll' where account = 'Rekening Payroll';
alter table recurring alter column account set default 'Payroll';
insert into accounts (name) values ('Cash') on conflict do nothing;
alter table transactions add column if not exists to_account text;
alter table transactions drop constraint if exists transactions_type_check;
alter table transactions add constraint transactions_type_check check (type in ('expense', 'income', 'transfer'));
alter table accounts add column if not exists opening_balance bigint not null default 0;
alter table accounts add column if not exists balance_at timestamptz;

create table if not exists wishlist (
  id serial primary key,
  name text not null,
  price bigint not null check (price > 0),
  need boolean not null default false,
  bought_at timestamptz,
  created_at timestamptz not null default now()
);
alter table accounts add column if not exists kind text not null default 'cash';
alter table accounts add column if not exists due_day int;

create table if not exists category_budgets (
  category text primary key,
  amount bigint not null check (amount > 0)
);

create table if not exists push_subscriptions (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

-- Reminders already sent, so none is sent twice
create table if not exists notification_log (
  key text primary key,
  sent_at timestamptz not null default now()
);

-- Category and account the user chose for a merchant, reused for later entries
create table if not exists merchant_rules (
  key text primary key,
  category text not null,
  account text,
  updated_at timestamptz not null default now()
);

-- owe is money the user owes a friend, owed is money a friend owes the user
alter table accounts drop constraint if exists accounts_kind_check;
alter table accounts add constraint accounts_kind_check check (kind in ('cash', 'credit', 'owe', 'owed') and (due_day is null or due_day between 1 and 31));

alter table settings add column if not exists reconciled_at timestamptz;
alter table settings add column if not exists payday_day int not null default 25 check (payday_day between 1 and 31);
alter table settings add column if not exists payday_shift text not null default 'before' check (payday_shift in ('before', 'after', 'none'));
-- Null until chosen, then the first cash account is used
alter table settings add column if not exists salary_account text;

-- Day a credit statement closes. Null means it follows the calendar month
alter table accounts add column if not exists close_day int check (close_day between 1 and 31);

-- Value of all investments as shown in the investment app, entered by the user from time to time
create table if not exists investment_values (
  id serial primary key,
  value bigint not null check (value >= 0),
  recorded_at timestamptz not null default now()
);
alter table settings add column if not exists investment_target bigint check (investment_target > 0);

-- Month of the recurring due date a payment settles, so a bill paid early or late is not counted again
alter table transactions add column if not exists recurring_month date;
update transactions set recurring_month = date_trunc('month', occurred_at at time zone 'Asia/Jakarta')::date
  where recurring_id is not null and recurring_month is null;
-- Only charges that happen by themselves are written on the due date. Bills the user pays wait for the real payment
do $$ begin
  if not exists (select 1 from information_schema.columns where table_name = 'recurring' and column_name = 'autopay') then
    alter table recurring add column autopay boolean not null default false;
    update recurring r set autopay = true from accounts a where a.name = r.account and a.kind = 'credit';
  end if;
end $$;

-- WhatsApp number of a friend, keyed by their lowercased name, so bills can go straight to their chat
create table if not exists friends (
  key text primary key,
  name text not null,
  phone text not null check (phone ~ '^62[0-9]{8,13}$'),
  updated_at timestamptz not null default now()
);
