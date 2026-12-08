// Stand-ins for Supabase platform pieces PGlite does not have, so the database tests can apply
// every migration exactly as production does instead of skipping the ones that schedule jobs.
// Run this after the test's own setup (it needs the `extensions` schema) and before the migrations.
export const PLATFORM_STUBS = `
  create schema if not exists cron;
  create table if not exists cron.job(jobid bigserial primary key, jobname text unique, schedule text, command text, active boolean not null default true);
  create table if not exists cron.job_run_details(runid bigserial primary key, jobid bigint, status text, return_message text, start_time timestamptz, end_time timestamptz);
  create or replace function cron.schedule(p_jobname text, p_schedule text, p_command text) returns bigint language plpgsql as $$
    declare new_id bigint; begin
      insert into cron.job(jobname, schedule, command) values (p_jobname, p_schedule, p_command)
        on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command
        returning jobid into new_id;
      return new_id; end; $$;
  create or replace function cron.unschedule(p_jobname text) returns boolean language plpgsql as $$
    begin delete from cron.job where jobname = p_jobname; return found; end; $$;
  create or replace function extensions.gen_random_bytes(p_len integer) returns bytea language sql as
    $$select decode(md5(random()::text||clock_timestamp()::text),'hex')$$;
`;

// The real pg_cron / pg_net extensions cannot load in PGlite; the stand-ins above (and each test's own
// net stub) take their place, so the statements that switch them on are dropped.
export const forPglite = sql => sql.replace(/create extension if not exists pg_(cron|net)[^;]*;/gi, '');
