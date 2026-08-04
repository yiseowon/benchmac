import { migrate, pool } from './db.js';
import { slugify } from './core.js';

const keywords = /freelanc|client|contract|startup|agency|consult|price|salary|remote|project/i;
const angles = [
  'A “quick” project is just a normal project wearing a fake moustache.',
  'If nobody can explain what “done” means, the quote is fiction.',
  'The cheapest time to discuss scope is before you start. The second cheapest is right now.',
  'Clients rarely plan to create scope creep. That does not make the extra work free.'
];
const getJson = url => fetch(url, { signal: AbortSignal.timeout(8000) }).then(r => {
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
});

async function getStory() {
  const ids = await getJson('https://hacker-news.firebaseio.com/v0/topstories.json');
  const items = await Promise.all(ids.slice(0, 40).map(storyId => getJson(`https://hacker-news.firebaseio.com/v0/item/${storyId}.json`).catch(() => null)));
  const item = items.find(candidate => candidate?.title && keywords.test(candidate.title));
  if (item) return item;
  return { id: new Date().toISOString().slice(0, 10), title: 'The brief is not the scope', url: process.env.PUBLIC_URL };
}

async function postBluesky(text) {
  if (!process.env.BLUESKY_HANDLE || !process.env.BLUESKY_APP_PASSWORD) return;
  const auth = await fetch('https://bsky.social/xrpc/com.atproto.server.createSession', { method: 'POST', signal: AbortSignal.timeout(8000), headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifier: process.env.BLUESKY_HANDLE, password: process.env.BLUESKY_APP_PASSWORD }) }).then(r => r.json());
  if (!auth.accessJwt) throw new Error('Bluesky login failed');
  await fetch('https://bsky.social/xrpc/com.atproto.repo.createRecord', { method: 'POST', signal: AbortSignal.timeout(8000), headers: { authorization: `Bearer ${auth.accessJwt}`, 'content-type': 'application/json' }, body: JSON.stringify({ repo: auth.did, collection: 'app.bsky.feed.post', record: { text, createdAt: new Date().toISOString(), $type: 'app.bsky.feed.post' } }) });
}

async function postMastodon(text) {
  if (!process.env.MASTODON_BASE_URL || !process.env.MASTODON_ACCESS_TOKEN) return;
  await fetch(`${process.env.MASTODON_BASE_URL.replace(/\/$/, '')}/api/v1/statuses`, { method: 'POST', signal: AbortSignal.timeout(8000), headers: { authorization: `Bearer ${process.env.MASTODON_ACCESS_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ status: text, visibility: 'public' }) });
}

await migrate();
const story = await getStory();
const day = Math.floor(Date.now() / 86400000);
const angle = angles[day % angles.length];
const title = `${angle} A note on “${story.title}”`;
const slug = `${new Date().toISOString().slice(0, 10)}-${slugify(story.title)}`;
const body = `${angle}\n\nThe useful question is not whether the work sounds easy. It is whether both sides can list the deliverables, revision limit, and definition of done without hand-waving. If they cannot, pad the quote or narrow the scope. Preferably both.`;
const inserted = await pool.query('INSERT INTO posts(slug,title,body,source_url) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING slug', [slug, title, body, story.url || `https://news.ycombinator.com/item?id=${story.id}`]);
if (inserted.rowCount) {
  const url = `${process.env.PUBLIC_URL}/notes/${slug}`;
  const social = `${angle}\n\nWrote this after seeing “${story.title}”. ${url}`.slice(0, 290);
  await Promise.allSettled([postBluesky(social), postMastodon(social)]);
  console.log(`Published ${url}`);
} else console.log('Today’s post already exists');
await pool.end();
