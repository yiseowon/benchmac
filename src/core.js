import crypto from 'node:crypto';

export const escapeHtml = (value = '') => String(value).replace(/[&<>'"]/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
})[character]);

export const slugify = value => String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
export const id = () => crypto.randomUUID();

export function fitEstimate({ memoryGb, modelBytes, contextTokens, kvBytesPerToken = 32768 }) {
  const usableGb = memoryGb * 0.78;
  const modelGb = modelBytes / 1_000_000_000;
  const contextGb = contextTokens * kvBytesPerToken / 1_000_000_000;
  const estimatedGb = modelGb * 1.08 + contextGb + 0.75;
  const headroomGb = usableGb - estimatedGb;
  const status = headroomGb >= 2 ? 'comfortable' : headroomGb >= 0 ? 'tight' : 'no';
  return {
    status,
    label: status === 'comfortable' ? 'Runs comfortably' : status === 'tight' ? 'Runs, but tight' : 'Not a sane setup',
    estimatedGb: Number(estimatedGb.toFixed(1)),
    headroomGb: Number(headroomGb.toFixed(1)),
    confidence: kvBytesPerToken === 32768 ? 'rough' : 'model-specific'
  };
}

export function projectLocalLlm({ mac, chip, model, quant, memoryGb, contextTokens }) {
  const weightsGb = model.params * quant.bits / 8 * 1.05;
  const contextGb = contextTokens * model.kv / 1e9;
  const workingGb = weightsGb + contextGb + 1.2;
  const usableGb = memoryGb * .8;
  const fit = workingGb <= usableGb - 2 ? 'good' : workingGb <= usableGb ? 'tight' : 'no';
  const bandwidthSpeed = chip.bandwidth / weightsGb * .72;
  const computeCeiling = chip.gpu * 9.2 * chip.generation;
  const generation = Math.max(1, Math.min(bandwidthSpeed, computeCeiling) * mac.cooling);
  const prompt = Math.max(generation * 4, chip.gpu * 115 * chip.generation * mac.cooling / Math.sqrt(Math.max(1, model.params / 1.5)));
  return {
    fit,
    workingGb: Number(workingGb.toFixed(1)),
    freeGb: Number((usableGb - workingGb).toFixed(1)),
    generation: [Math.max(1, Math.round(generation * .85)), Math.max(1, Math.round(generation * 1.15))],
    prompt: [Math.max(1, Math.round(prompt * .8)), Math.max(1, Math.round(prompt * 1.2))]
  };
}

export function safeEqual(left, right) {
  const a = Buffer.from(String(left || ''));
  const b = Buffer.from(String(right || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
