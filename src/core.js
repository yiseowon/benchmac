import crypto from 'node:crypto';

export const escapeHtml = (value = '') => String(value).replace(/[&<>'"]/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
})[c]);

const rules = [
  [/\b(asap|urgent|rush|tomorrow|today)\b/i, 18, 'Rush deadline'],
  [/\b(unlimited|as many|ongoing|whatever it takes)\b/i, 24, 'Open-ended scope'],
  [/\b(simple|easy|quick|small change|should only)\b/i, 12, 'Effort is being minimized'],
  [/\b(revision|feedback|iterate|tweak)\b/i, 10, 'Revision risk'],
  [/\b(exposure|portfolio|future work|revenue share)\b/i, 22, 'Payment may be shaky'],
  [/\b(admin|dashboard|payment|auth|login|integration|api)\b/i, 8, 'Hidden technical surface']
];

export function analyzeBrief(brief, budget = 0) {
  const hits = rules.filter(([re]) => re.test(brief));
  const words = brief.trim().split(/\s+/).length;
  let score = hits.reduce((sum, [, points]) => sum + points, 0);
  if (words < 35) { score += 16; hits.push([null, 16, 'Brief is too thin']); }
  if (!/\b(deliverable|acceptance|done|complete)\b/i.test(brief)) {
    score += 12; hits.push([null, 12, 'No definition of done']);
  }
  score = Math.min(100, score);
  const complexity = 1 + hits.length * .18 + Math.min(words, 500) / 500;
  const floor = Math.max(250, budget || Math.round(600 * complexity / 50) * 50);
  return {
    score,
    label: score >= 65 ? 'Walk carefully' : score >= 35 ? 'Needs boundaries' : 'Mostly sane',
    flags: hits.map(([, , label]) => label),
    range: [floor, Math.round(floor * (1.35 + score / 180) / 50) * 50]
  };
}

export function proposalPack({ brief, project, client, budget }) {
  const result = analyzeBrief(brief, budget);
  const deliverables = brief.split(/[.\n]/).map(s => s.trim()).filter(s => s.length > 18).slice(0, 4);
  return `PROJECT BOUNDARY PACK\n\nProject: ${project}\nClient: ${client || 'Client'}\n\nSCOPE\n${deliverables.map((x, i) => `${i + 1}. ${x}`).join('\n') || '1. Deliverables must be confirmed in writing before work starts.'}\n\nNOT INCLUDED\n- New features not listed above\n- Third-party fees, copywriting, or asset licensing\n- More than two revision rounds\n\nPRICE & TIMING\nSuggested range: $${result.range[0]}–$${result.range[1]}\nWork begins after a 50% deposit. Dates move when feedback or assets arrive late.\n\nCHANGE REQUEST LINE\n“Yep, I can add that. It sits outside the agreed scope, so I’ll send the price and timing before I touch it.”\n\nHANDOFF\nFinal files transfer after the remaining balance clears. Bug fixes cover agreed behavior for 14 days; new requests are quoted separately.\n`;
}

export const slugify = value => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70);
export const id = () => crypto.randomUUID();
