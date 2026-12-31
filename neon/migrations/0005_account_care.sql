-- Requests are reversible until the operator removes the identity in Neon Auth.
create table pilar.deletion_requests (
  user_id pilar.account_id primary key references neon_auth."user"(id) on delete cascade,
  requested_at timestamptz not null default now()
);

create table pilar.lesson_reports (
  user_id pilar.account_id not null,
  lesson_id uuid not null,
  reason text not null check (reason in ('accuracy','translation','quiz','audio','inappropriate')),
  reported_at timestamptz not null default now(),
  primary key (user_id, lesson_id),
  foreign key (user_id, lesson_id) references pilar.lessons on delete cascade
);

-- This short-lived queue must survive the cascade. Allow in-flight synthesis to finish.
create table pilar.audio_cleanup (
  user_id pilar.account_id primary key,
  queued_at timestamptz not null default now(),
  retry_at timestamptz not null default now() + interval '1 hour',
  attempts integer not null default 0
);
revoke all on pilar.deletion_requests, pilar.lesson_reports, pilar.audio_cleanup from public;

-- A managed Auth role can initiate the cascade. Limit this trigger to queuing
-- the former owner, with no provider access or writes to the managed schema.
create function pilar.queue_removed_audio()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from neon_auth."user" where id = old.user_id) then
    insert into pilar.audio_cleanup(user_id) values (old.user_id) on conflict do nothing;
  end if;
  return null;
end;
$$;
revoke all on function pilar.queue_removed_audio() from public;

-- Cover older tracks and interrupted generations that never published a track.
create trigger removed_track_audio after delete on pilar.tracks
  for each row execute function pilar.queue_removed_audio();
create trigger removed_usage_audio after delete on pilar.generation_usage
  for each row execute function pilar.queue_removed_audio();
create trigger removed_request_audio after delete on pilar.deletion_requests
  for each row execute function pilar.queue_removed_audio();
