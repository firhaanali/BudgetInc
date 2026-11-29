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
alter table recurring add column if not exists account text not null default 'Rekening Payroll';
update transactions set account = 'Rekening Payroll' where account is null and source in ('salary', 'recurring');
create index if not exists transactions_needs_review_idx on transactions (occurred_at desc) where needs_review;
