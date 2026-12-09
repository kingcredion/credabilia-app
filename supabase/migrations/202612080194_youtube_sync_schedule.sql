-- Kept separate from 202612080193_youtube_videos.sql because the PGlite test suite never loads pg_cron/pg_net. Reads the YouTube feed every hour at 25 past, so a new
-- video reaches its story within the hour. Reuses the 'service_role_key' Vault secret created by 202609250019_escrow_release_schedule.sql.
select cron.schedule('youtube-sync', '25 * * * *', $$
  select net.http_post(
    url:='https://zedgmuovulbyclprokub.supabase.co/functions/v1/youtube-sync',
    headers:=jsonb_build_object('Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='service_role_key'))
  );
$$);
