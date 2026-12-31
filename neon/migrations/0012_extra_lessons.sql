-- Extra editions remain in History. Like earlier versions they are outside the
-- partial unique indexes for the daily column, but never displace its lesson.
create function pilar.publish_extra(owner_id pilar.account_id, edition jsonb, daily_id uuid)
returns date language plpgsql security invoker set search_path = '' as $$
declare
  track pilar.tracks;
  daily pilar.lessons;
  source_id text := edition->>'connector_id';
  local_day date;
begin
  select * into strict track from pilar.tracks
    where user_id = owner_id and id = (edition->>'track_id')::uuid for update;
  select * into daily from pilar.lessons
    where user_id = owner_id and track_id = track.id and not superseded and available_at <= now()
    order by day desc limit 1;
  if not found or daily.id is distinct from daily_id or daily.day is distinct from (edition->>'day')::int then
    raise sqlstate 'PT409' using message = 'This lesson has changed. Refresh your library.';
  end if;
  if source_id is null or track.source_preferences->>source_id = 'hidden' then
    raise sqlstate 'PT409' using message = 'Source unavailable. Please choose another.';
  end if;
  local_day := (now() at time zone (track.cron_schedule->>'timezone'))::date;
  insert into pilar.lessons(user_id,id,track_id,day,date,available_at,cefr,connector_id,connector_source,
                             source_title,source_url,superseded,content)
  values (owner_id,(edition->>'id')::uuid,track.id,daily.day,local_day,now(),edition->>'cefr',source_id,
          edition->>'connector_source',edition->>'source_title',edition->>'source_url',true,
          (edition - array['id','track_id','day','date','cefr','connector_id','connector_source','source_title',
                           'source_url','superseded']) || '{"extra":true}'::jsonb);
  return local_day;
end;
$$;
revoke all on function pilar.publish_extra(pilar.account_id, jsonb, uuid) from public;
