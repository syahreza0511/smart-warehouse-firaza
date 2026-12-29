-- Read active materials and their seven Jakarta stock balances in one snapshot.
-- A single JSON value keeps the complete list intact under PostgREST max_rows.
create function public.dashboard_stock_history()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with period as (
    select pg_catalog.now() as as_of,
           (pg_catalog.now() at time zone 'Asia/Jakarta')::date - 6 as first_date
  ), days as (
    select first_date + n as date
    from period, pg_catalog.generate_series(0, 6) as series(n)
  ), cards as (
    select
      m.id, m.category_id, m.category_name, m.name, m.unit,
      m.current_stock, m.minimum_stock, m.stock_status, m.is_frozen, m.archived_at,
      case when (m.created_at at time zone 'Asia/Jakarta')::date <= p.first_date then (
        with movements as (
          -- Older movements count toward the first day's closing balance.
          select greatest((t.created_at at time zone 'Asia/Jakarta')::date, p.first_date) as date,
                 pg_catalog.sum(t.quantity_delta) as delta
          from public.inventory_transactions as t
          where t.material_id = m.id and t.created_at <= p.as_of
          group by 1
        ), balances as (
          -- Today uses the live balance. Subtract later signed movements
          -- to obtain the balance at each previous Jakarta day-end.
          select d.date, v.delta, m.current_stock - coalesce(pg_catalog.sum(v.delta) over (
            order by d.date rows between 1 following and unbounded following
          ), 0) as stock
          from days as d left join movements as v using (date)
        )
        -- Creation starts at zero, so the ledger total must agree with live stock.
        -- A missing ledger yields NULL from sum() even when the current stock is zero.
        select case when pg_catalog.sum(b.delta) = m.current_stock
                     and pg_catalog.bool_and(b.stock between 0 and 2147483647)
                    then pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                      'date', b.date, 'stock', b.stock
                    ) order by b.date)
               end
        from balances as b
      ) end as history
    from public.material_stock_status as m cross join period as p
    where m.archived_at is null
  )
  select pg_catalog.jsonb_build_object(
    'dates', (select pg_catalog.jsonb_agg(d.date order by d.date) from days as d),
    'materials', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(c) order by c.name, c.id) from cards as c
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.dashboard_stock_history()
  from public, anon, authenticated, service_role;

grant execute on function public.dashboard_stock_history() to authenticated;
