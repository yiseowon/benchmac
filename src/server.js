import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { escapeHtml as e, projectLocalLlm, safeEqual, slugify } from './core.js';
import { latestRuns, migrate, pool } from './db.js';
import { chips, macs, models, quants } from './catalog.js';

const required = ['DATABASE_URL', 'PUBLIC_URL', 'BENCHMARK_INGEST_TOKEN'];
for (const key of required) if (!process.env[key]) throw new Error(`Missing ${key}`);
const base = new URL(process.env.PUBLIC_URL).origin;
const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: { directives: {
    defaultSrc: ["'self'"], styleSrc: ["'self'"], scriptSrc: ["'self'"],
    imgSrc: ["'self'", 'data:'], connectSrc: ["'self'"], formAction: ["'self'"], frameAncestors: ["'none'"]
  } },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
}));
app.use('/assets', express.static('src/public', { immutable: true, maxAge: '7d', index: false }));
app.use(rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: 'draft-8', legacyHeaders: false }));

const benchmarkSchema = z.object({
  schema_version: z.literal(1),
  run_id: z.string().regex(/^[a-f0-9]{64}$/),
  measured_at: z.iso.datetime({ offset: true }),
  hardware: z.object({
    chip: z.string().min(2).max(80), memory_gb: z.number().int().min(4).max(1024),
    cpu_cores: z.number().int().min(1).max(512), gpu_cores: z.number().int().min(1).max(512),
    os_version: z.string().min(2).max(40)
  }).strict(),
  model: z.object({
    slug: z.string().regex(/^[a-z0-9-]{2,80}$/), name: z.string().min(2).max(120),
    repo: z.string().min(3).max(240), quant: z.string().min(2).max(40),
    params: z.number().int().positive().max(2_000_000_000_000),
    bytes: z.number().int().positive().max(2_000_000_000_000),
    context_limit: z.number().int().min(512).max(2_000_000),
    kv_bytes_per_token: z.number().int().min(1024).max(1_048_576)
  }).strict(),
  metrics: z.object({
    prompt_tps: z.number().positive(), generation_tps: z.number().positive(),
    prompt_stddev: z.number().nonnegative(), generation_stddev: z.number().nonnegative()
  }).strict(),
  checks: z.object({ strict_json: z.boolean(), task_correct: z.boolean() }).strict(),
  raw: z.record(z.string(), z.unknown())
}).strict();

const checkSchema = z.object({
  mac: z.string().regex(/^[a-z0-9-]{2,80}$/),
  model: z.string().regex(/^[a-z0-9.-]{2,80}$/),
  quant: z.enum(['q4', 'q5', 'q6', 'q8']),
  memory: z.coerce.number().int().min(8).max(256),
  context: z.coerce.number().int().refine(value => [4096, 8192, 16384, 32768, 65536, 131072].includes(value))
});

const formatBytes = bytes => `${(Number(bytes) / 1_000_000_000).toFixed(2)} GB`;
const formatParams = params => Number(params) >= 1e9 ? `${(Number(params) / 1e9).toFixed(1)}B` : `${Math.round(Number(params) / 1e6)}M`;
const language = req => req.query.lang === 'ko' ? 'ko' : 'en';
const words = {
  en: { models: 'Models', method: 'Method', footer: 'Straight answers for running local LLMs on a Mac.', how: 'How it works', raw: 'Measured data', other: '한국어' },
  ko: { models: '모델', method: '계산 방식', footer: '맥에서 로컬 LLM 돌릴 때 필요한 답만.', how: '계산 방식', raw: '실측 데이터', other: 'English' }
};
const layout = (title, description, body, lang = 'en') => {
  const t = words[lang];
  const other = lang === 'ko' ? 'en' : 'ko';
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="${e(description)}"><title>${e(title)} · BenchMac</title><link rel="stylesheet" href="/assets/app.css?v=3"><script src="/assets/app.js?v=3" defer></script></head><body><nav><a class="brand" href="/?lang=${lang}"><span>BM</span>BenchMac</a><div><a href="/?lang=${lang}#models">${t.models}</a><a href="/method?lang=${lang}">${t.method}</a><a class="language" href="/?lang=${other}">${t.other}</a></div></nav><main>${body}</main><footer><div><b>BenchMac</b><p>${t.footer}</p></div><div><a href="/method?lang=${lang}">${t.how}</a><a href="/api/runs">${t.raw}</a></div></footer></body></html>`;
};

const runCard = run => `<article class="run-card">
  <div class="run-top"><span class="live-dot"></span><span>MEASURED</span><time>${new Date(run.measured_at).toISOString().slice(0, 10)}</time></div>
  <h3><a href="/models/${e(run.model_slug)}">${e(run.model_name)}</a></h3>
  <p>${e(run.quant)} · ${formatParams(run.params)} params · ${formatBytes(run.model_bytes)}</p>
  <div class="metrics"><div><strong>${Number(run.generation_tps).toFixed(1)}</strong><span>generation tok/s</span></div><div><strong>${Number(run.prompt_tps).toFixed(0)}</strong><span>prompt tok/s</span></div></div>
  <div class="hardware">${e(run.chip)} · ${run.memory_gb} GB · Metal</div>
</article>`;

app.get('/', async (_req, res, next) => {
  try {
    const lang = language(_req);
    const ko = lang === 'ko';
    const selectedMac = macs.find(item => item.id === 'mini-m4');
    const macOptions = macs.map(mac => `<option value="${mac.id}" data-memory="${mac.memory.join(',')}" ${mac.id === selectedMac.id ? 'selected' : ''}>${e(ko ? mac.ko : mac.en)} · ${e(chips[mac.chip].name)}</option>`).join('');
    const modelOptions = models.map(model => `<option value="${model.id}">${e(model.name)} · ${model.params}B</option>`).join('');
    const board = [...models].sort((a, b) => a.params - b.params).map(model => {
      const q4Gb = model.params * quants.q4.bits / 8 * 1.05 + 8192 * model.kv / 1e9 + 1.2;
      const tier = [8,16,24,32,48,64,96,128,192,256].find(memory => memory * .8 >= q4Gb) || '256+';
      return `<tr><td><b>${e(model.name)}</b><small>${e(model.tags.join(' · '))}</small></td><td>${model.params}B</td><td>${model.context}K</td><td>${tier} GB</td><td><a href="#calculator" data-model-pick="${model.id}">${ko ? '선택' : 'Pick'} →</a></td></tr>`;
    }).join('');
    res.send(layout(
      ko ? '내 맥에서 이 모델 돌아갈까?' : 'Will this model run on my Mac?',
      ko ? 'Apple Silicon 맥에서 로컬 LLM의 메모리와 속도를 바로 계산하세요.' : 'Estimate local LLM memory and speed across Apple Silicon Macs.',
      `<section class="hero"><div class="eyebrow">${ko ? 'M1부터 M5까지 · 로컬 LLM 계산기' : 'M1 TO M5 · THE LOCAL LLM CHECKER'}</div><h1>${ko ? '내 맥에서<br><em>돌아갈까?</em>' : 'Will it run<br>on <em>my Mac?</em>'}</h1><p>${ko ? '맥이랑 모델만 고르세요. 필요한 메모리, 예상 속도, 실제로 쓸 만한지 바로 보여드립니다.' : 'Pick your Mac and model. Get the memory, speed, and the bit that matters: whether it’ll feel usable.'}</p></section>
      <section class="checker" id="calculator"><form action="/check" method="get"><input type="hidden" name="lang" value="${lang}"><div class="wide"><label for="mac">${ko ? '내 맥' : 'Your Mac'}</label><select id="mac" name="mac" required>${macOptions}</select></div><div><label for="memory">${ko ? '메모리' : 'Memory'}</label><select id="memory" name="memory">${selectedMac.memory.map(value => `<option>${value}</option>`).join('')}</select><small>GB</small></div><div class="wide"><label for="model">LLM</label><select id="model" name="model" required>${modelOptions}</select></div><div><label for="quant">${ko ? '양자화' : 'Quant'}</label><select id="quant" name="quant"><option value="q4">Q4_K_M</option><option value="q5">Q5_K_M</option><option value="q6">Q6_K</option><option value="q8">Q8_0</option></select></div><div><label for="context">${ko ? '컨텍스트' : 'Context'}</label><select id="context" name="context"><option value="4096">4K</option><option value="8192" selected>8K</option><option value="16384">16K</option><option value="32768">32K</option><option value="65536">64K</option><option value="131072">128K</option></select></div><button>${ko ? '확인' : 'Check it'} <span>→</span></button></form><p class="fineprint">${ko ? 'macOS가 쓸 메모리까지 남겨두고 계산합니다. 속도는 llama.cpp + Metal 기준 범위입니다.' : 'Leaves room for macOS. Speed ranges assume llama.cpp with Metal.'}</p></section>
      <section class="section-head" id="models"><div><span>${ko ? '모델 보드' : 'MODEL BOARD'}</span><h2>${ko ? '뭘 돌릴지부터 고르자.' : 'Find something worth running.'}</h2></div><input class="model-search" type="search" placeholder="${ko ? '모델 검색' : 'Search models'}" aria-label="${ko ? '모델 검색' : 'Search models'}"></section>
      <div class="model-table"><table><thead><tr><th>${ko ? '모델' : 'Model'}</th><th>${ko ? '크기' : 'Size'}</th><th>${ko ? '최대 컨텍스트' : 'Max context'}</th><th>${ko ? 'Q4 최소 메모리' : 'Q4 min memory'}</th><th></th></tr></thead><tbody>${board}</tbody></table></div>
      <section class="proof"><div><strong>${macs.length}</strong><span>${ko ? '출시된 맥 구성' : 'released Mac configs'}</span></div><div><strong>${models.length}</strong><span>${ko ? '로컬 모델' : 'local models'}</span></div><div><strong>M1–M5</strong><span>${ko ? 'Apple Silicon 세대' : 'Apple Silicon generations'}</span></div></section>`, lang));
  } catch (error) { next(error); }
});

app.get('/check', async (req, res, next) => {
  try {
    const lang = language(req);
    const ko = lang === 'ko';
    const parsed = checkSchema.safeParse(req.query);
    if (!parsed.success) return res.status(400).send(layout(ko ? '잘못된 선택' : 'Bad selection', '', `<section class="plain"><h1>${ko ? '조합을 다시 골라주세요.' : 'Pick that again.'}</h1></section>`, lang));
    const mac = macs.find(item => item.id === parsed.data.mac);
    const model = models.find(item => item.id === parsed.data.model);
    if (!mac || !model || !mac.memory.includes(parsed.data.memory)) return res.status(400).send(layout(ko ? '잘못된 선택' : 'Bad selection', '', `<section class="plain"><h1>${ko ? '실제로 출시된 구성이 아닙니다.' : 'That Mac configuration was never sold.'}</h1></section>`, lang));
    const chip = chips[mac.chip];
    const quant = quants[parsed.data.quant];
    const result = projectLocalLlm({ mac, chip, model, quant, memoryGb: parsed.data.memory, contextTokens: parsed.data.context });
    const nextMemory = mac.memory.find(value => value * .8 >= result.workingGb);
    const verdict = result.fit === 'good' ? (ko ? '된다. 꽤 괜찮다.' : 'Yep. This works.') : result.fit === 'tight' ? (ko ? '돌아간다. 앱은 좀 끄자.' : 'It runs. Close some apps.') : (ko ? '무리다. 더 작은 걸 고르자.' : 'Nope. Pick something smaller.');
    const feel = result.generation[0] >= 30 ? (ko ? '대화가 꽤 빠릿합니다.' : 'Chat should feel snappy.') : result.generation[0] >= 15 ? (ko ? '일상적으로 쓸 만합니다.' : 'Comfortably usable for everyday chat.') : result.generation[0] >= 7 ? (ko ? '쓸 수는 있지만 답답할 수 있습니다.' : 'Usable, but you will notice the wait.') : (ko ? '기다리는 시간이 꽤 깁니다.' : 'Expect a lot of waiting.');
    const verdictClass = result.fit === 'good' ? 'good' : result.fit === 'tight' ? 'warn' : 'bad';
    res.send(layout(`${model.name} · ${chip.name}`, '', `<section class="result-hero"><a href="/?lang=${lang}#calculator">← ${ko ? '다시 고르기' : 'Try another'}</a><div class="estimate-tag">${e(ko ? mac.ko : mac.en)} · ${e(chip.name)} · ${parsed.data.memory} GB</div><h1 class="${verdictClass}">${verdict}</h1><p>${e(model.name)} · ${quant.name} · ${(parsed.data.context / 1024).toFixed(0)}K context</p></section>
      <section class="result-grid"><article><span>${ko ? '필요 메모리' : 'Memory needed'}</span><strong>${result.workingGb} GB</strong><p>${ko ? '모델, 컨텍스트, 실행 여유분 포함.' : 'Model, context, and runtime included.'}</p></article><article><span>${ko ? '생성 속도' : 'Generation speed'}</span><strong>${result.fit === 'no' ? '—' : `${result.generation[0]}–${result.generation[1]}`}</strong><p>${result.fit === 'no' ? (ko ? '메모리에 안 올라가 속도 계산이 의미 없습니다.' : 'It does not fit in memory, so speed is beside the point.') : `tokens/sec · ${feel}`}</p></article><article><span>${ko ? '프롬프트 처리' : 'Prompt processing'}</span><strong>${result.fit === 'no' ? '—' : `${result.prompt[0]}–${result.prompt[1]}`}</strong><p>${result.fit === 'no' ? (ko ? '스왑이 시작되면 체감 성능이 무너집니다.' : 'Swap will wreck the experience.') : 'tokens/sec · llama.cpp + Metal'}</p></article></section>
      <section class="caveat"><b>${ko ? '한 줄 요약' : 'The short version'}</b><p>${result.fit === 'no' ? (nextMemory ? (ko ? `이 맥의 ${nextMemory}GB 구성으로 올리거나 더 작은 모델을 고르세요.` : `Move to the ${nextMemory}GB configuration of this Mac, or pick a smaller model.`) : (ko ? '이 맥에서는 무리입니다. 더 작은 모델을 고르세요.' : 'This Mac tops out too low. Pick a smaller model.')) : (ko ? `${chip.name}의 메모리 대역폭과 ${parsed.data.memory}GB 구성 기준입니다. 백그라운드 앱이 많으면 느려질 수 있습니다.` : `Based on ${chip.name} memory bandwidth and the ${parsed.data.memory}GB configuration. Heavy background apps can slow it down.`)}</p></section>`, lang));
  } catch (error) { next(error); }
});

app.get('/runs', async (_req, res, next) => {
  try {
    const runs = await latestRuns(100);
    res.send(layout('Benchmark runs', 'Reproducible Apple Silicon local AI benchmark runs.', `<section class="plain"><div class="eyebrow">THE RECEIPTS</div><h1>Benchmark runs.</h1><p>Every card below came from a real model loaded on a real Mac. Repeats, versions, and raw data included.</p></section><section class="run-grid">${runs.map(runCard).join('')}</section>`));
  } catch (error) { next(error); }
});

app.get('/models/:slug', async (req, res, next) => {
  try {
    if (!/^[a-z0-9-]{2,80}$/.test(req.params.slug)) return res.status(404).send('Not found');
    const { rows } = await pool.query('SELECT * FROM benchmark_runs WHERE model_slug=$1 ORDER BY measured_at DESC LIMIT 50', [req.params.slug]);
    if (!rows[0]) return res.status(404).send('Not found');
    const run = rows[0];
    res.send(layout(`${run.model_name} benchmarks`, `Measured ${run.model_name} performance on Apple Silicon.`, `<section class="plain"><div class="eyebrow">MODEL FILE · ${e(run.quant)}</div><h1>${e(run.model_name)}</h1><p>${formatParams(run.params)} parameters · ${formatBytes(run.model_bytes)} · ${e(run.repo)}</p></section><section class="result-grid"><article><span>Generation</span><strong>${Number(run.generation_tps).toFixed(1)} tok/s</strong></article><article><span>Prompt processing</span><strong>${Number(run.prompt_tps).toFixed(0)} tok/s</strong></article><article><span>JSON obedience</span><strong>${run.strict_json ? 'Passed' : 'Missed'}</strong><p>${run.task_correct ? 'Answer was correct.' : 'Answer was wrong.'}</p></article></section><section class="section-head"><div><span>MEASURED HISTORY</span><h2>${e(run.chip)} · ${run.memory_gb} GB</h2></div></section><section class="run-grid">${rows.map(runCard).join('')}</section>`));
  } catch (error) { next(error); }
});

app.get('/method', (req, res) => {
  const lang = language(req);
  const ko = lang === 'ko';
  res.send(layout(ko ? '계산 방식' : 'How it works', '', `<section class="plain method"><div class="eyebrow">${ko ? '쓸데없이 어렵게 안 합니다' : 'NO MYSTERY MATH'}</div><h1>${ko ? '어떻게 계산하나.' : 'How it works.'}</h1><h2>${ko ? '메모리가 먼저입니다.' : 'Memory comes first.'}</h2><p>${ko ? '모델 가중치, 선택한 컨텍스트의 KV 캐시, llama.cpp 실행 여유분을 더하고 macOS 몫 20%를 남깁니다.' : 'We add model weights, the KV cache for your context, and llama.cpp overhead, while leaving 20% for macOS.'}</p><h2>${ko ? '속도는 대역폭과 GPU로 잡습니다.' : 'Bandwidth sets the pace.'}</h2><p>${ko ? '각 Apple 칩의 메모리 대역폭과 GPU 코어, 팬 유무를 반영하고 이 Mac mini의 Metal 실측값으로 보정합니다.' : 'Each estimate uses the chip’s memory bandwidth, GPU cores, and cooling, calibrated against Metal runs on this Mac mini.'}</p><h2>${ko ? '환경 차이는 당연히 있습니다.' : 'Your setup still matters.'}</h2><p>${ko ? 'Ollama, LM Studio, llama.cpp 버전과 백그라운드 앱에 따라 숫자는 달라집니다. 그래서 한 숫자 대신 현실적인 범위를 보여줍니다.' : 'Ollama, LM Studio, llama.cpp versions, and background apps move the number. That is why we show a useful range instead of fake precision.'}</p><h2>${ko ? '웹에서는 모델을 실행하지 않습니다.' : 'The website cannot run models.'}</h2><p>${ko ? '공개 웹은 계산과 저장된 결과만 읽습니다. 모델 다운로드와 Metal 실행기는 맥 호스트 안쪽에 분리돼 있습니다.' : 'The public app only calculates and reads stored results. Model downloads and the Metal runner stay isolated on the host.'}</p></section>`, lang));
});

app.post('/internal/benchmarks', rateLimit({ windowMs: 60 * 60_000, limit: 20 }), express.json({ limit: '128kb', type: 'application/json' }), async (req, res, next) => {
  try {
    const token = req.get('authorization')?.replace(/^Bearer\s+/i, '');
    if (!safeEqual(token, process.env.BENCHMARK_INGEST_TOKEN)) return res.status(401).json({ error: 'unauthorized' });
    const parsed = benchmarkSchema.safeParse(req.body);
    if (!parsed.success) {
      console.warn('Rejected benchmark', parsed.error.issues.map(issue => ({ path: issue.path.join('.'), code: issue.code })));
      return res.status(400).json({ error: 'invalid benchmark' });
    }
    if (parsed.data.model.slug !== slugify(parsed.data.model.name)) return res.status(400).json({ error: 'invalid benchmark slug' });
    const value = parsed.data;
    const result = await pool.query(`INSERT INTO benchmark_runs(
      run_id,schema_version,measured_at,model_slug,model_name,repo,quant,params,model_bytes,context_limit,kv_bytes_per_token,
      chip,memory_gb,cpu_cores,gpu_cores,os_version,prompt_tps,generation_tps,prompt_stddev,generation_stddev,strict_json,task_correct,raw
    ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
    ON CONFLICT DO NOTHING`, [value.run_id,value.schema_version,value.measured_at,value.model.slug,value.model.name,value.model.repo,value.model.quant,value.model.params,value.model.bytes,value.model.context_limit,value.model.kv_bytes_per_token,value.hardware.chip,value.hardware.memory_gb,value.hardware.cpu_cores,value.hardware.gpu_cores,value.hardware.os_version,value.metrics.prompt_tps,value.metrics.generation_tps,value.metrics.prompt_stddev,value.metrics.generation_stddev,value.checks.strict_json,value.checks.task_correct,value.raw]);
    res.status(result.rowCount ? 201 : 200).json({ stored: Boolean(result.rowCount), run_id: value.run_id });
  } catch (error) { next(error); }
});

app.get('/api/runs', async (_req, res, next) => {
  try {
    const runs = await latestRuns(100);
    res.set('Access-Control-Allow-Origin', base).set('Cache-Control', 'public, max-age=300').json(runs.map(run => ({
      run_id: run.run_id, measured_at: run.measured_at, model: { slug: run.model_slug, name: run.model_name, repo: run.repo, quant: run.quant },
      hardware: { chip: run.chip, memory_gb: run.memory_gb }, metrics: { prompt_tps: run.prompt_tps, generation_tps: run.generation_tps }, checks: { strict_json: run.strict_json, task_correct: run.task_correct }
    })));
  } catch (error) { next(error); }
});

app.get('/healthz', async (_req, res) => { await pool.query('SELECT 1'); res.json({ ok: true }); });
app.get('/robots.txt', (_req, res) => res.type('text').send(`User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`));
app.get('/sitemap.xml', async (_req, res) => {
  const { rows } = await pool.query('SELECT DISTINCT model_slug FROM benchmark_runs ORDER BY model_slug');
  const urls = ['/', '/runs', '/method', ...rows.map(row => `/models/${row.model_slug}`)];
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(url => `<url><loc>${base}${e(url)}</loc></url>`).join('')}</urlset>`);
});
app.use((_req, res) => res.status(404).send(layout('Not found', 'Page not found.', '<section class="plain"><h1>Nothing here.</h1><p>The model may have moved, or the URL is just wrong.</p></section>')));
app.use((error, _req, res, _next) => { console.error(error); res.status(500).send(layout('Something broke', 'Temporary server error.', '<section class="plain"><h1>That one is on us.</h1><p>Try again in a minute.</p></section>')); });

await migrate();
app.listen(Number(process.env.PORT || 3000), '0.0.0.0', () => console.log('BenchMac listening'));
