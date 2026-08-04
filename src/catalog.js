const chip = (name, gpu, bandwidth, generation = 1) => ({ name, gpu, bandwidth, generation });

export const chips = {
  m1: chip('M1', 8, 68, .76), 'm1-pro': chip('M1 Pro', 16, 200, .76),
  'm1-max': chip('M1 Max', 32, 400, .76), 'm1-ultra': chip('M1 Ultra', 64, 800, .76),
  m2: chip('M2', 10, 100, .84), 'm2-pro': chip('M2 Pro', 19, 200, .84),
  'm2-max': chip('M2 Max', 38, 400, .84), 'm2-ultra': chip('M2 Ultra', 76, 800, .84),
  m3: chip('M3', 10, 100, .92), 'm3-pro': chip('M3 Pro', 18, 150, .92),
  'm3-max': chip('M3 Max', 40, 400, .92), 'm3-ultra': chip('M3 Ultra', 80, 819, .92),
  m4: chip('M4', 10, 120), 'm4-pro': chip('M4 Pro', 20, 273),
  'm4-max': chip('M4 Max', 40, 546), m5: chip('M5', 10, 153, 1.08),
  'm5-pro': chip('M5 Pro', 20, 307, 1.08), 'm5-max-32': chip('M5 Max 32‑core', 32, 460, 1.08),
  'm5-max-40': chip('M5 Max 40‑core', 40, 614, 1.08)
};

const mac = (id, en, ko, chipId, memory, cooling = 1) => ({ id, en, ko, chip: chipId, memory, cooling });
export const macs = [
  mac('air13-m1', 'MacBook Air 13-inch (2020)', 'MacBook Air 13인치 (2020)', 'm1', [8,16], .88),
  mac('pro13-m1', 'MacBook Pro 13-inch (2020)', 'MacBook Pro 13인치 (2020)', 'm1', [8,16]),
  mac('mini-m1', 'Mac mini (2020)', 'Mac mini (2020)', 'm1', [8,16]),
  mac('imac-m1', 'iMac 24-inch (2021)', 'iMac 24인치 (2021)', 'm1', [8,16]),
  mac('pro14-m1-pro', 'MacBook Pro 14-inch (2021)', 'MacBook Pro 14인치 (2021)', 'm1-pro', [16,32]),
  mac('pro16-m1-pro', 'MacBook Pro 16-inch (2021)', 'MacBook Pro 16인치 (2021)', 'm1-pro', [16,32]),
  mac('pro-m1-max', 'MacBook Pro 14/16-inch (2021)', 'MacBook Pro 14/16인치 (2021)', 'm1-max', [32,64]),
  mac('studio-m1-max', 'Mac Studio (2022)', 'Mac Studio (2022)', 'm1-max', [32,64], 1.04),
  mac('studio-m1-ultra', 'Mac Studio (2022)', 'Mac Studio (2022)', 'm1-ultra', [64,128], 1.04),
  mac('air13-m2', 'MacBook Air 13-inch (2022)', 'MacBook Air 13인치 (2022)', 'm2', [8,16,24], .88),
  mac('air15-m2', 'MacBook Air 15-inch (2023)', 'MacBook Air 15인치 (2023)', 'm2', [8,16,24], .9),
  mac('pro13-m2', 'MacBook Pro 13-inch (2022)', 'MacBook Pro 13인치 (2022)', 'm2', [8,16,24]),
  mac('mini-m2', 'Mac mini (2023)', 'Mac mini (2023)', 'm2', [8,16,24]),
  mac('mini-m2-pro', 'Mac mini (2023)', 'Mac mini (2023)', 'm2-pro', [16,32]),
  mac('pro-m2-pro', 'MacBook Pro 14/16-inch (2023)', 'MacBook Pro 14/16인치 (2023)', 'm2-pro', [16,32]),
  mac('pro-m2-max', 'MacBook Pro 14/16-inch (2023)', 'MacBook Pro 14/16인치 (2023)', 'm2-max', [32,64,96]),
  mac('studio-m2-max', 'Mac Studio (2023)', 'Mac Studio (2023)', 'm2-max', [32,64,96], 1.04),
  mac('studio-m2-ultra', 'Mac Studio / Mac Pro (2023)', 'Mac Studio / Mac Pro (2023)', 'm2-ultra', [64,128,192], 1.04),
  mac('air13-m3', 'MacBook Air 13-inch (2024)', 'MacBook Air 13인치 (2024)', 'm3', [8,16,24], .88),
  mac('air15-m3', 'MacBook Air 15-inch (2024)', 'MacBook Air 15인치 (2024)', 'm3', [8,16,24], .9),
  mac('imac-m3', 'iMac 24-inch (2023)', 'iMac 24인치 (2023)', 'm3', [8,16,24]),
  mac('pro14-m3', 'MacBook Pro 14-inch (2023)', 'MacBook Pro 14인치 (2023)', 'm3', [8,16,24]),
  mac('pro-m3-pro', 'MacBook Pro 14/16-inch (2023)', 'MacBook Pro 14/16인치 (2023)', 'm3-pro', [18,36]),
  mac('pro-m3-max', 'MacBook Pro 14/16-inch (2023)', 'MacBook Pro 14/16인치 (2023)', 'm3-max', [36,48,64,96,128]),
  mac('studio-m3-ultra', 'Mac Studio (2025)', 'Mac Studio (2025)', 'm3-ultra', [96,256], 1.04),
  mac('air13-m4', 'MacBook Air 13-inch (2025)', 'MacBook Air 13인치 (2025)', 'm4', [16,24,32], .88),
  mac('air15-m4', 'MacBook Air 15-inch (2025)', 'MacBook Air 15인치 (2025)', 'm4', [16,24,32], .9),
  mac('pro14-m4', 'MacBook Pro 14-inch (2024)', 'MacBook Pro 14인치 (2024)', 'm4', [16,24,32]),
  mac('imac-m4', 'iMac 24-inch (2024)', 'iMac 24인치 (2024)', 'm4', [16,24,32]),
  mac('mini-m4', 'Mac mini (2024)', 'Mac mini (2024)', 'm4', [16,24,32]),
  mac('pro-m4-pro', 'MacBook Pro 14/16-inch (2024)', 'MacBook Pro 14/16인치 (2024)', 'm4-pro', [24,48,64]),
  mac('mini-m4-pro', 'Mac mini (2024)', 'Mac mini (2024)', 'm4-pro', [24,48,64]),
  mac('pro-m4-max', 'MacBook Pro 14/16-inch (2024)', 'MacBook Pro 14/16인치 (2024)', 'm4-max', [36,48,64,128]),
  mac('studio-m4-max', 'Mac Studio (2025)', 'Mac Studio (2025)', 'm4-max', [36,48,64,128], 1.04),
  mac('air13-m5', 'MacBook Air 13-inch (2026)', 'MacBook Air 13인치 (2026)', 'm5', [16,24,32], .88),
  mac('air15-m5', 'MacBook Air 15-inch (2026)', 'MacBook Air 15인치 (2026)', 'm5', [16,24,32], .9),
  mac('pro14-m5', 'MacBook Pro 14-inch (2026)', 'MacBook Pro 14인치 (2026)', 'm5', [16,24,32]),
  mac('pro-m5-pro', 'MacBook Pro 14/16-inch (2026)', 'MacBook Pro 14/16인치 (2026)', 'm5-pro', [24,48,64]),
  mac('pro-m5-max32', 'MacBook Pro 14/16-inch (2026)', 'MacBook Pro 14/16인치 (2026)', 'm5-max-32', [36]),
  mac('pro-m5-max40', 'MacBook Pro 14/16-inch (2026)', 'MacBook Pro 14/16인치 (2026)', 'm5-max-40', [48,64,128])
];

const model = (id, name, params, context, kv, score, tags) => ({ id, name, params, context, kv, score, tags });
export const models = [
  model('qwen2.5-0.5b', 'Qwen 2.5 0.5B', .5, 32, 12288, 31, ['tiny','chat']),
  model('qwen2.5-1.5b', 'Qwen 2.5 1.5B', 1.5, 32, 28672, 43, ['small','chat']),
  model('qwen2.5-3b', 'Qwen 2.5 3B', 3, 32, 36864, 52, ['small','chat']),
  model('qwen3-4b', 'Qwen3 4B', 4, 128, 49152, 61, ['chat','reasoning']),
  model('gemma3-4b', 'Gemma 3 4B', 4, 128, 32768, 58, ['chat','vision']),
  model('phi4-mini', 'Phi-4 Mini 3.8B', 3.8, 128, 49152, 57, ['chat','reasoning']),
  model('llama3.2-3b', 'Llama 3.2 3B', 3, 128, 65536, 49, ['chat']),
  model('qwen3-8b', 'Qwen3 8B', 8, 128, 65536, 69, ['chat','reasoning']),
  model('llama3.1-8b', 'Llama 3.1 8B', 8, 128, 131072, 63, ['chat']),
  model('deepseek-r1-7b', 'DeepSeek R1 Distill 7B', 7, 128, 65536, 67, ['reasoning']),
  model('gemma3-12b', 'Gemma 3 12B', 12, 128, 65536, 71, ['chat','vision']),
  model('phi4-14b', 'Phi-4 14B', 14, 16, 81920, 73, ['reasoning','code']),
  model('qwen3-14b', 'Qwen3 14B', 14, 128, 81920, 76, ['chat','reasoning']),
  model('deepseek-r1-14b', 'DeepSeek R1 Distill 14B', 14, 128, 81920, 75, ['reasoning']),
  model('gpt-oss-20b', 'gpt-oss-20b', 20, 128, 65536, 78, ['reasoning','tools']),
  model('mistral-small-24b', 'Mistral Small 24B', 24, 32, 98304, 77, ['chat','tools']),
  model('gemma3-27b', 'Gemma 3 27B', 27, 128, 98304, 79, ['chat','vision']),
  model('qwen3-30b-a3b', 'Qwen3 30B-A3B', 30, 128, 65536, 82, ['moe','reasoning']),
  model('qwen3-32b', 'Qwen3 32B', 32, 128, 131072, 83, ['reasoning','code']),
  model('deepseek-r1-32b', 'DeepSeek R1 Distill 32B', 32, 128, 131072, 82, ['reasoning']),
  model('llama3.3-70b', 'Llama 3.3 70B', 70, 128, 163840, 86, ['chat']),
  model('deepseek-r1-70b', 'DeepSeek R1 Distill 70B', 70, 128, 163840, 87, ['reasoning']),
  model('gpt-oss-120b', 'gpt-oss-120b', 117, 128, 131072, 90, ['moe','reasoning','tools'])
];

export const quants = { q4: { name: 'Q4_K_M', bits: 4.8 }, q5: { name: 'Q5_K_M', bits: 5.7 }, q6: { name: 'Q6_K', bits: 6.6 }, q8: { name: 'Q8_0', bits: 8.5 } };
