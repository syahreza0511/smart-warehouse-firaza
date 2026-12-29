-- Run as postgres in an isolated database named firaza_stock_history_test
-- after applying the migrations. Requires the Supabase auth schema and API
-- roles or local fixtures with equivalent claim and session behavior.
\set ON_ERROR_STOP on

begin;

do $$
begin
  if current_database() <> 'firaza_stock_history_test' then
    raise exception 'Run only in the isolated firaza_stock_history_test database';
  end if;
end;
$$;

-- Different from Jakarta on purpose. Fixtures straddle Jakarta midnight.
set local timezone to 'UTC';

insert into auth.users (id, email, email_confirmed_at) values
  ('a0000000-0000-4000-8000-000000000001', 'history-owner@example.test', now()),
  ('a0000000-0000-4000-8000-000000000002', 'history-staff@example.test', now());
insert into auth.sessions (id, user_id) values
  ('a0000000-0000-4000-8000-000000000011', 'a0000000-0000-4000-8000-000000000001'),
  ('a0000000-0000-4000-8000-000000000012', 'a0000000-0000-4000-8000-000000000002');
insert into public.profiles (id, name, role) values
  ('a0000000-0000-4000-8000-000000000001', '[TEST] History Owner', 'OWNER'),
  ('a0000000-0000-4000-8000-000000000002', '[TEST] History Staff', 'STAFF_WAREHOUSE');
insert into public.categories (id, name)
values ('b0000000-0000-4000-8000-000000000001', '[TEST] Handuk');

insert into public.materials (id, category_id, name, unit, current_stock, minimum_stock, created_at)
select id::uuid, 'b0000000-0000-4000-8000-000000000001', name, 'pcs', stock, 12,
       now() - age_days * interval '1 day'
from (values
  ('c0000000-0000-4000-8000-000000000001', '[TEST] Seven days', 20, 10),
  ('c0000000-0000-4000-8000-000000000002', '[TEST] Empty ledger', 0, 10),
  ('c0000000-0000-4000-8000-000000000003', '[TEST] New material', 8, 2),
  ('c0000000-0000-4000-8000-000000000004', '[TEST] Ledger mismatch', 7, 10),
  ('c0000000-0000-4000-8000-000000000005', '[TEST] Archived', 0, 10)
) as fixture(id, name, stock, age_days);

update public.materials
set archived_at = now(), archived_by = 'a0000000-0000-4000-8000-000000000001'
where id = 'c0000000-0000-4000-8000-000000000005';

-- Prove the complete card list is not truncated by a 1,000-row API cap.
insert into public.materials (category_id, name, unit, minimum_stock)
select 'b0000000-0000-4000-8000-000000000001', '[TEST] Extra ' || n, 'pcs', 0
from generate_series(1, 1001) as series(n);

insert into public.inventory_transactions (material_id, type, quantity_delta, created_by, created_at)
select material_id::uuid, (case when delta > 0 then 'STOCK_IN' else 'STOCK_OUT' end)::public.transaction_type,
       delta, 'a0000000-0000-4000-8000-000000000002',
       (((now() at time zone 'Asia/Jakarta')::date + offset_days)::timestamp + offset_time)
         at time zone 'Asia/Jakarta'
from (values
  ('c0000000-0000-4000-8000-000000000001',  30, -8, interval '0 hours'),
  ('c0000000-0000-4000-8000-000000000001',  -5, -4, interval '0 hours'),
  ('c0000000-0000-4000-8000-000000000001',   4, -3, interval '0 hours'),
  ('c0000000-0000-4000-8000-000000000001', -14, -1, interval '23:59:59'),
  ('c0000000-0000-4000-8000-000000000001',   5,  0, interval '0 hours'),
  ('c0000000-0000-4000-8000-000000000003',   8, -1, interval '0 hours'),
  ('c0000000-0000-4000-8000-000000000004',   8, -8, interval '0 hours')
) as fixture(material_id, delta, offset_days, offset_time);

set local role authenticated;

do $$
declare
  user_suffix text;
  snapshot jsonb;
  cards jsonb;
  material jsonb;
  stocks integer[];
  today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  foreach user_suffix in array array['1', '2'] loop
    perform set_config('request.jwt.claims', jsonb_build_object(
      'sub', 'a0000000-0000-4000-8000-00000000000' || user_suffix,
      'session_id', 'a0000000-0000-4000-8000-00000000001' || user_suffix
    )::text, true);

    snapshot := public.dashboard_stock_history();
    cards := snapshot -> 'materials';
    if jsonb_array_length(cards) is distinct from 1005 then
      raise exception 'Expected all 1,005 active materials for each logged-in role';
    end if;
    if jsonb_array_length(snapshot -> 'dates') is distinct from 7
      or (snapshot -> 'dates' ->> 0)::date is distinct from today - 6
      or (snapshot -> 'dates' ->> 6)::date is distinct from today then
      raise exception 'Expected the seven Jakarta dates ending today';
    end if;

    select card into material from jsonb_array_elements(cards) as card where card ->> 'name' = '[TEST] Seven days';
    select array_agg((point ->> 'stock')::integer order by point ->> 'date')
      into stocks from jsonb_array_elements(material -> 'history') as point;
    if stocks is distinct from array[30, 30, 25, 29, 29, 15, 20]
      or (material ->> 'current_stock')::int is distinct from 20
      or (material ->> 'minimum_stock')::int is distinct from 12 then
      raise exception 'Incorrect Jakarta closing balance or current material values';
    end if;

    if (select count(*) from jsonb_array_elements(cards) as card
        where card ->> 'name' in ('[TEST] Empty ledger', '[TEST] New material', '[TEST] Ledger mismatch')
          and card -> 'history' = 'null'::jsonb) <> 3 then
      raise exception 'Incomplete or inconsistent history must be null while the card stays visible';
    end if;
    if exists (select 1 from jsonb_array_elements(cards) as card where card ->> 'name' = '[TEST] Archived') then
      raise exception 'Archived material returned';
    end if;
  end loop;

  perform set_config('request.jwt.claims', '{}', true);
  if (public.dashboard_stock_history() -> 'materials') is distinct from '[]'::jsonb then
    raise exception 'Invalid session bypassed RLS';
  end if;

  if has_function_privilege('anon', 'public.dashboard_stock_history()', 'execute')
    or has_function_privilege('service_role', 'public.dashboard_stock_history()', 'execute') then
    raise exception 'Unexpected RPC execute grant';
  end if;
end;
$$;

rollback;
