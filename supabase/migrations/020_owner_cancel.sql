-- 020_owner_cancel — let an owner cancel an unpaid or paid order safely
-- Source: backend spec §14.4 (status transitions) and §15.3 (refund-order)
--
-- update_order_status only allows paid/preparing -> cancelled. The owner's
-- orders screen also needs to cancel a pending_payment order (for example a
-- customer who never paid). This function does that, releases a reserved
-- reward and writes the audit row. Refunds remain a separate action.

create or replace function cancel_order(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
begin
  select * into o from orders where id = p_order for update;
  if not found then raise exception 'order_not_found'; end if;

  if not (is_superadmin() or (o.business_id = current_business_id() and current_app_role() = 'owner')) then
    raise exception 'not_authorised';
  end if;

  if o.status not in ('pending_payment', 'paid', 'preparing') then
    raise exception 'invalid_transition % -> cancelled', o.status;
  end if;

  update orders
     set status = 'cancelled', cancelled_at = now()
   where id = o.id;

  if o.reward_id is not null then
    update loyalty_rewards
       set status = 'available', reserved_order_id = null
     where id = o.reward_id and status = 'reserved';
  end if;

  insert into audit_logs (business_id, actor_id, action, details)
  values (o.business_id, auth.uid(), 'order_cancelled',
          jsonb_build_object('order_id', o.id, 'from', o.status));
end $$;

revoke all on function cancel_order(uuid) from public;
grant execute on function cancel_order(uuid) to authenticated, service_role;
