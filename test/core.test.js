import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, fitEstimate, projectLocalLlm, safeEqual, slugify } from '../src/core.js';
import { chips, macs, models, quants } from '../src/catalog.js';

test('fit estimates stay conservative and trust-boundary helpers work', () => {
  const small = fitEstimate({ memoryGb: 16, modelBytes: 400_000_000, contextTokens: 4096, kvBytesPerToken: 12288 });
  const oversized = fitEstimate({ memoryGb: 16, modelBytes: 15_000_000_000, contextTokens: 32768 });
  assert.equal(small.status, 'comfortable');
  assert.equal(oversized.status, 'no');
  assert.equal(escapeHtml('<script>'), '&lt;script&gt;');
  assert.equal(slugify('Qwen 2.5 / 0.5B'), 'qwen-2-5-0-5b');
  assert.equal(safeEqual('secret', 'secret'), true);
  assert.equal(safeEqual('secret', 'wrong'), false);
});

test('projection reacts to memory, model size, and chip bandwidth', () => {
  const mac = macs.find(item => item.id === 'mini-m4');
  const small = projectLocalLlm({ mac, chip: chips[mac.chip], model: models[1], quant: quants.q4, memoryGb: 16, contextTokens: 8192 });
  const large = projectLocalLlm({ mac, chip: chips[mac.chip], model: models.at(-1), quant: quants.q8, memoryGb: 16, contextTokens: 8192 });
  assert.equal(small.fit, 'good');
  assert.equal(large.fit, 'no');
  assert.ok(small.generation[0] > large.generation[0]);
});
