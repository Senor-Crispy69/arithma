-- Data API privileges for Arithma. New Supabase projects no longer grant
-- API roles access to new tables automatically; RLS (0001) still filters rows.
-- Already applied to production by hand on 2026-12-30. Safe to re-run.

grant select on public.profiles, public.runs to anon;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete
  on public.user_sync_state, public.runs, public.run_replays to authenticated;
grant select, insert, delete on public.friendships to authenticated;

-- Status only: stops an addressee rewriting requester_id to fake a friendship.
grant update (status) on public.friendships to authenticated;

-- get_leaderboard (security invoker) reads friendships even for signed-out
-- callers. RLS returns no friendship rows to anon.
grant select on public.friendships to anon;
