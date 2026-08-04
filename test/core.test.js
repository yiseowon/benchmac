import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeBrief, escapeHtml, proposalPack } from '../src/core.js';

test('risky vague briefs score higher and output stays escaped', () => {
  const risky = analyzeBrief('Simple urgent job, unlimited revisions and future work. Just make whatever tweaks are needed.');
  const clear = analyzeBrief('Deliverable: one landing page. Complete means approved desktop and mobile layouts. Two revisions.', 1000);
  assert.ok(risky.score > clear.score);
  assert.equal(escapeHtml('<script>'), '&lt;script&gt;');
  assert.match(proposalPack({ brief: 'Deliverable is a landing page completed after two revisions.', project: 'Launch', client: 'Lee', budget: 1000 }), /CHANGE REQUEST LINE/);
});
