-- ביטול או סירוב של הזמנה על ידי הצוות, עם סיבה שהסטודנט רואה.
-- אם מומשו נקודות וההזמנה כבר אושרה, הנקודות כבר ירדו מהחשבון (staff_approve), ולכן הן חוזרות.
alter table public.orders add column if not exists cancel_note text;

create or replace function public.staff_cancel(oid bigint, reason text)
 returns void language plpgsql security definer set search_path to ''
as $function$
declare o public.orders;
begin
  if not public.is_staff() then raise exception 'not allowed'; end if;
  if coalesce(trim(reason),'') = '' then raise exception 'missing reason'; end if;
  select * into o from public.orders
   where id = oid and status in ('quote','unpaid','urgent','paywait','fix','queued','prep','printing','finishing','failed') for update;
  if not found then raise exception 'not allowed'; end if;
  update public.orders set status='cancelled', cancelled_at=now(), cancel_note=left(trim(reason),500) where id = oid;
  if o.approved_at is not null and coalesce(o.redeem_points,0) > 0 then
    update public.profiles set points = points + o.redeem_points where id = o.student_id;
  end if;
  insert into public.order_events(order_id,actor,kind,note) values (oid, auth.uid(), 'staff_cancel', 'בוטלה על ידי הצוות: '||left(trim(reason),500));
end $function$;
revoke all on function public.staff_cancel(bigint,text) from public, anon;
grant execute on function public.staff_cancel(bigint,text) to authenticated;
