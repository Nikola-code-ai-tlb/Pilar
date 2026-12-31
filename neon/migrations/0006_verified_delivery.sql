-- Check eligibility before claiming and charging the shared generation allowance.
-- Lock only the track. The Worker rechecks the identity before starting delivery.
create or replace function pilar.lease_next_track()
returns setof pilar.tracks language sql security invoker set search_path = '' as $$
  with candidate as (
    select t.user_id, t.id
    from pilar.tracks t join neon_auth."user" u on u.id = t.user_id
    where u."emailVerified" is true and u.banned is not true
      and t.next_delivery <= now() + interval '20 minutes'
      and (t.leased_until is null or t.leased_until < now())
      and cardinality(pilar.automatic_sources(t.source_preferences, t.topic_tags)) > 0
    order by greatest(t.next_delivery, t.leased_until), t.next_delivery
    limit 1 for update of t skip locked
  )
  update pilar.tracks t set leased_until = now() + interval '30 minutes'
  from candidate c where t.user_id = c.user_id and t.id = c.id returning t.*;
$$;
