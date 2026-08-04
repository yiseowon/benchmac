import { migrate, pool } from './db.js';

async function postBluesky(text) {
  if (!process.env.BLUESKY_HANDLE || !process.env.BLUESKY_APP_PASSWORD) return false;
  const auth = await fetch('https://bsky.social/xrpc/com.atproto.server.createSession', { method: 'POST', signal: AbortSignal.timeout(8000), headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifier: process.env.BLUESKY_HANDLE, password: process.env.BLUESKY_APP_PASSWORD }) }).then(response => response.json());
  if (!auth.accessJwt) throw new Error('Bluesky login failed');
  const response = await fetch('https://bsky.social/xrpc/com.atproto.repo.createRecord', { method: 'POST', signal: AbortSignal.timeout(8000), headers: { authorization: `Bearer ${auth.accessJwt}`, 'content-type': 'application/json' }, body: JSON.stringify({ repo: auth.did, collection: 'app.bsky.feed.post', record: { text, createdAt: new Date().toISOString(), $type: 'app.bsky.feed.post' } }) });
  if (!response.ok) throw new Error(`Bluesky HTTP ${response.status}`);
  return true;
}

async function postMastodon(text) {
  if (!process.env.MASTODON_BASE_URL || !process.env.MASTODON_ACCESS_TOKEN) return false;
  const response = await fetch(`${process.env.MASTODON_BASE_URL.replace(/\/$/, '')}/api/v1/statuses`, { method: 'POST', signal: AbortSignal.timeout(8000), headers: { authorization: `Bearer ${process.env.MASTODON_ACCESS_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ status: text, visibility: 'public' }) });
  if (!response.ok) throw new Error(`Mastodon HTTP ${response.status}`);
  return true;
}

await migrate();
const { rows } = await pool.query('SELECT * FROM benchmark_runs WHERE announced_at IS NULL ORDER BY measured_at ASC LIMIT 1');
const run = rows[0];
if (!run) console.log('No new run to announce');
else {
  const jsonNote = run.strict_json ? 'It followed the JSON instruction too.' : 'Correct answer, ignored the “JSON only” bit. Speed is not obedience.';
  const text = `${run.model_name} (${run.quant}) just ran at ${Number(run.generation_tps).toFixed(1)} tok/s on a ${run.chip} with ${run.memory_gb} GB. ${jsonNote}\n\n${process.env.PUBLIC_URL}/models/${run.model_slug}`.slice(0, 500);
  const results = await Promise.allSettled([postBluesky(text), postMastodon(text)]);
  const posted = results.some(result => result.status === 'fulfilled' && result.value === true);
  if (posted) await pool.query('UPDATE benchmark_runs SET announced_at=now() WHERE run_id=$1', [run.run_id]);
  console.log(posted ? `Announced ${run.run_id}` : 'Social credentials not configured');
}
await pool.end();
