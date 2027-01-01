-- הערה פנימית של הצוות על הזמנה. נשמרת בנפרד מ-orders.staff_note, שהסטודנט רואה בהצעת המחיר ובמייל.
create table if not exists public.order_notes (
  order_id bigint primary key references public.orders(id) on delete cascade,
  note text not null default '',
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now()
);
alter table public.order_notes enable row level security;
revoke all on public.order_notes from anon, authenticated;
grant select, insert, update, delete on public.order_notes to authenticated;
create policy order_notes_staff on public.order_notes for all to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));
