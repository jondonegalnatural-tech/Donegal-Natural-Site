-- Salesman pricing-ready sends write the same email log admin already writes.
-- Salesmen can insert only their own pricing_ready rows. They still cannot read the log.

drop policy if exists email_log_insert_salesman_pricing_ready on public.email_log;

create policy email_log_insert_salesman_pricing_ready
on public.email_log
for insert
to authenticated
with check (
  email_type = 'pricing_ready'
  and exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'salesman'
      and lower(p.email) = lower(email_log.sent_by_email)
  )
);
