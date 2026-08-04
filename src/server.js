import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import Stripe from 'stripe';
import { z } from 'zod';
import { analyzeBrief, escapeHtml as e, id, proposalPack } from './core.js';
import { migrate, pool } from './db.js';

const required = ['DATABASE_URL', 'PUBLIC_URL', 'STRIPE_SECRET_KEY'];
for (const key of required) if (!process.env[key]) throw new Error(`Missing ${key}`);
const base = new URL(process.env.PUBLIC_URL).origin;
const price = Number(process.env.PRICE_USD || 900);
if (!Number.isSafeInteger(price) || price < 100 || price > 1_000_000) throw new Error('PRICE_USD must be cents between 100 and 1000000');
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], formAction: ["'self'", 'https://checkout.stripe.com'], frameAncestors: ["'none'"] } }, referrerPolicy: { policy: 'no-referrer' } }));
app.use((req, res, next) => {
  const origin = req.get('origin');
  const sameHost = `${req.protocol}://${req.get('host')}`;
  if (origin === base || origin === sameHost) res.set('Access-Control-Allow-Origin', origin);
  res.set('Vary', 'Origin');
  next();
});
app.use(rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: 'draft-8', legacyHeaders: false }));

app.post('/stripe/webhook', express.raw({ type: 'application/json', limit: '256kb' }), async (req, res) => {
  try {
    const event = stripe.webhooks.constructEvent(req.body, req.get('stripe-signature'), process.env.STRIPE_WEBHOOK_SECRET);
    if (event.type === 'checkout.session.completed' && event.data.object.payment_status === 'paid') {
      await pool.query('UPDATE quotes SET paid=true, stripe_session=$1 WHERE id=$2', [event.data.object.id, event.data.object.metadata.quoteId]);
    }
    res.json({ received: true });
  } catch { res.status(400).json({ error: 'Invalid webhook' }); }
});

app.use(express.urlencoded({ extended: false, limit: '32kb' }));
app.use(express.json({ limit: '32kb' }));
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.path !== '/stripe/webhook') {
    const origin = req.get('origin');
    const sameHost = `${req.protocol}://${req.get('host')}`;
    if (origin && origin !== base && origin !== sameHost) return res.status(403).send('Origin rejected');
  }
  next();
});

const briefSchema = z.object({ brief: z.string().trim().min(30).max(5000), budget: z.coerce.number().int().min(0).max(10_000_000).default(0) });
const checkoutSchema = briefSchema.extend({ email: z.email().max(254), project: z.string().trim().min(2).max(100), client: z.string().trim().max(100).default('') });
const layout = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="Free scope creep checker and quote guide for freelancers."><title>${e(title)} · ScopeSane</title><style>${css}</style></head><body><nav><a href="/">ScopeSane</a><a href="/notes">Field notes</a></nav><main>${body}</main><footer>Built for freelancers who are tired of “one tiny change.”</footer></body></html>`;
const css = `:root{color-scheme:light;--ink:#171717;--paper:#f5f1e8;--red:#dc4d36}*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:17px/1.55 ui-monospace,SFMono-Regular,Menlo,monospace}nav,main,footer{max-width:820px;margin:auto;padding:24px}nav{display:flex;justify-content:space-between}a{color:inherit;font-weight:700}h1{font:clamp(42px,8vw,78px)/.95 Georgia,serif;letter-spacing:-.04em}.card{border:2px solid;padding:22px;background:#fff;box-shadow:7px 7px 0 var(--ink);margin:28px 0}label{display:block;font-weight:700;margin:14px 0 5px}textarea,input{width:100%;padding:12px;border:2px solid;font:inherit;background:#fff}textarea{min-height:180px}button{margin-top:16px;padding:13px 18px;border:2px solid;background:var(--red);color:white;font:bold 16px inherit;cursor:pointer}.score{font:64px Georgia;color:var(--red)}small{opacity:.7}.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}@media(max-width:600px){.grid{grid-template-columns:1fr}}pre{white-space:pre-wrap;background:#fff;padding:20px;border:2px solid}footer{font-size:13px}`;

app.get('/', (_req, res) => res.send(layout('Scope creep reality check', `<h1>Price the job.<br>Not the fantasy.</h1><p>Paste the client brief. We’ll flag the bits that usually turn into unpaid weekends and give you a quote range.</p><div class="card"><form action="/analyze" method="post"><label>Client brief</label><textarea name="brief" maxlength="5000" required placeholder="Paste the whole thing. Messy is fine."></textarea><label>Their budget, if they gave one ($)</label><input name="budget" type="number" min="0" max="10000000" value="0"><button>Check this brief →</button></form><small>No account. We don’t sell your brief. That would be grim.</small></div>`)));

app.post('/analyze', (req, res) => {
  const parsed = briefSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).send(layout('Fix the brief', '<h1>Give us a little more to work with.</h1><p>The brief needs 30–5,000 characters.</p>'));
  const result = analyzeBrief(parsed.data.brief, parsed.data.budget);
  res.send(layout('Brief result', `<h1>${e(result.label)}</h1><div class="card"><div class="score">${result.score}/100</div><p>Suggested quote: <b>$${result.range[0]}–$${result.range[1]}</b></p><ul>${result.flags.map(x => `<li>${e(x)}</li>`).join('')}</ul></div><h2>Want the awkward bits written for you?</h2><p>$${price / 100} gets you a tailored scope, exclusions, payment terms, and the sentence to send when “one more thing” lands.</p><form action="/checkout" method="post"><input type="hidden" name="brief" value="${e(parsed.data.brief)}"><input type="hidden" name="budget" value="${parsed.data.budget}"><div class="grid"><div><label>Your email</label><input name="email" type="email" required></div><div><label>Project name</label><input name="project" required maxlength="100"></div></div><label>Client name (optional)</label><input name="client" maxlength="100"><button>Get the boundary pack — $${price / 100}</button></form>`));
});

app.post('/checkout', rateLimit({ windowMs: 15 * 60_000, limit: 10 }), async (req, res, next) => {
  try {
    const parsed = checkoutSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).send(layout('Check the form', '<h1>Something’s missing.</h1><p>Check the email, project name, and brief.</p>'));
    const quoteId = id();
    await pool.query('INSERT INTO quotes(id,email,project,client,brief,budget) VALUES($1,$2,$3,$4,$5,$6)', [quoteId, parsed.data.email, parsed.data.project, parsed.data.client, parsed.data.brief, parsed.data.budget]);
    const session = await stripe.checkout.sessions.create({
      mode: 'payment', customer_email: parsed.data.email,
      line_items: [{ price_data: { currency: 'usd', unit_amount: price, product_data: { name: 'ScopeSane Boundary Pack' } }, quantity: 1 }],
      metadata: { quoteId }, success_url: `${base}/success?session_id={CHECKOUT_SESSION_ID}`, cancel_url: `${base}/`
    });
    res.redirect(303, session.url);
  } catch (err) { next(err); }
});

app.get('/success', async (req, res, next) => {
  try {
    if (!/^cs_[\w]+$/.test(String(req.query.session_id))) return res.status(400).send('Invalid session');
    const session = await stripe.checkout.sessions.retrieve(req.query.session_id);
    if (session.payment_status !== 'paid') return res.status(402).send(layout('Payment pending', '<h1>Payment is still pending.</h1>'));
    const { rows } = await pool.query('UPDATE quotes SET paid=true,stripe_session=$1 WHERE id=$2 RETURNING *', [session.id, session.metadata.quoteId]);
    if (!rows[0]) return res.status(404).send('Pack not found');
    const pack = proposalPack(rows[0]);
    res.send(layout('Your boundary pack', `<h1>Nice. Save this somewhere safe.</h1><p>Copy it, edit the details, then send it before the work starts.</p><pre>${e(pack)}</pre>`));
  } catch (err) { next(err); }
});

app.get('/notes', async (_req, res) => {
  const { rows } = await pool.query('SELECT slug,title,created_at FROM posts ORDER BY created_at DESC LIMIT 30');
  res.send(layout('Field notes', `<h1>Field notes</h1>${rows.length ? rows.map(p => `<p><a href="/notes/${e(p.slug)}">${e(p.title)}</a><br><small>${new Date(p.created_at).toISOString().slice(0, 10)}</small></p>`).join('') : '<p>Nothing here yet. The first note lands tomorrow.</p>'}`));
});
app.get('/notes/:slug', async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM posts WHERE slug=$1', [req.params.slug]);
  if (!rows[0]) return res.status(404).send('Not found');
  res.send(layout(rows[0].title, `<article><h1>${e(rows[0].title)}</h1>${rows[0].body.split('\n\n').map(x => `<p>${e(x)}</p>`).join('')}<p><a href="${e(rows[0].source_url)}" rel="nofollow noopener">What kicked this off ↗</a></p><div class="card"><b>Got a vague brief?</b><p>Run it through the free scope check before you quote.</p><a href="/">Check a brief →</a></div></article>`));
});
app.get('/healthz', async (_req, res) => { await pool.query('SELECT 1'); res.json({ ok: true }); });
app.get('/robots.txt', (_req, res) => res.type('text').send(`User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`));
app.get('/sitemap.xml', async (_req, res) => {
  const { rows } = await pool.query('SELECT slug,created_at FROM posts ORDER BY created_at DESC LIMIT 1000');
  const urls = ['/', '/notes', ...rows.map(x => `/notes/${x.slug}`)];
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((url, i) => `<url><loc>${base}${e(url)}</loc>${i > 1 ? `<lastmod>${new Date(rows[i - 2].created_at).toISOString()}</lastmod>` : ''}</url>`).join('')}</urlset>`);
});
app.use((_err, _req, res, _next) => res.status(500).send(layout('Something broke', '<h1>Well, that broke.</h1><p>Try again in a minute.</p>')));

await migrate();
app.listen(Number(process.env.PORT || 3000), '0.0.0.0', () => console.log('ScopeSane listening'));
