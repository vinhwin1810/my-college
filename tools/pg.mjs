// A throw-away Postgres in a temporary folder with the few pieces of Supabase the schema relies on. Used by the database test and by the local stand-in server.
import { execFileSync, execFile, spawn } from 'child_process'; import { existsSync, mkdtempSync, readdirSync, rmSync } from 'fs'; import { tmpdir } from 'os'; import { join } from 'path'
const bin = () => { const c = ['/Applications/Postgres.app/Contents/Versions/latest/bin', '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin']; try { for (const v of readdirSync('/usr/lib/postgresql').sort().reverse()) c.unshift(`/usr/lib/postgresql/${v}/bin`) } catch { } return c.find(d => existsSync(join(d, 'initdb'))) }
export async function tempPostgres() {
  const B = bin(); if (!B) return null; const dir = mkdtempSync(join(tmpdir(), 'mc-')), env = { ...process.env, LC_ALL: 'C' }; execFileSync(join(B, 'initdb'), ['-D', dir + '/d', '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--no-sync'], { stdio: 'ignore', env })
  const p = spawn(join(B, 'postgres'), ['-D', dir + '/d', '-k', dir, '-c', 'listen_addresses=', '-c', 'fsync=off'], { stdio: 'ignore', env }), args = ['-h', dir, '-U', 'postgres', '-d', 'postgres', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1']
  const sql = q => new Promise((ok, no) => execFile(join(B, 'psql'), [...args, '-c', q], { env }, (e, out, err) => e ? no(Error(err.trim().split('\n')[0])) : ok(out.trim()))), file = f => execFileSync(join(B, 'psql'), [...args, '-f', f], { env, stdio: ['ignore', 'ignore', 'pipe'] })
  for (let i = 0; ; i++) { try { await sql('select 1'); break } catch (e) { if (i > 50) throw e; await new Promise(r => setTimeout(r, 100)) } }
  await sql(`create role anon nologin; create role authenticated nologin; create schema auth; create schema realtime; grant usage on schema auth, realtime, public to anon, authenticated;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '') $$;
    create table realtime.messages (topic text not null, extension text not null, payload jsonb, event text, private boolean default false); alter table realtime.messages enable row level security; grant select, insert on realtime.messages to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated; alter default privileges in schema public grant execute on functions to anon, authenticated;`)
  file(new URL('../supabase/schema.sql', import.meta.url).pathname); file(new URL('../supabase/schema.sql', import.meta.url).pathname)      // twice: it must be safe to run again
  const q = s => "'" + String(s).replaceAll("'", "''") + "'"
  // one statement as a signed-in person, the way Supabase's API runs it. The notice tag is dropped, the last line is the answer
  const as = (user, stmt, topic = '') => sql(`begin; select set_config('request.jwt.claims', ${q(user ? JSON.stringify({ sub: user, role: 'authenticated' }) : '{}')}, true), set_config('realtime.topic', ${q(topic)}, true); set local role ${user ? 'authenticated' : 'anon'}; ${stmt}; commit;`).then(o => o.split('\n').slice(1).join('\n'))
  return { sql, as, q, stop: () => new Promise(r => { p.on('exit', () => { rmSync(dir, { recursive: true, force: true }); r() }); p.kill('SIGINT') }) }
}
