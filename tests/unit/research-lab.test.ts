import { describe, expect, it } from 'vitest';
import {
  computePeftMetrics,
  computeSwigluDim,
  formatParamCount,
  getAgentScenarios,
  getRsiCases,
  resolveCustomAgentScenario,
} from '../../lib/research-lab';

describe('PEFT / LoRA exact matrix-dimension calculation', () => {
  it('computes exact SwiGLU intermediate dimensions and base + LoRA parameters', () => {
    expect(computeSwigluDim(4096)).toBe(11008);

    const qv8 = computePeftMetrics({
      hiddenSize: 4096,
      numLayers: 32,
      rank: 8,
      target: 'qv',
    });
    // 2 matrices (Q, V) per layer * (4096 * 8 + 8 * 4096) * 32 layers = 4,194,304
    expect(qv8.adaptedMatricesPerLayer).toBe(2);
    expect(qv8.trainableParams).toBe(4_194_304);
    expect(qv8.singleMatrixFrozen).toBe(4096 * 4096);
    expect(qv8.singleMatrixLora).toBe(2 * 4096 * 8);

    const qkvo16 = computePeftMetrics({
      hiddenSize: 4096,
      numLayers: 32,
      rank: 16,
      target: 'qkvo',
    });
    // 4 matrices * (2 * 4096 * 16) * 32 = 16,777,216
    expect(qkvo16.adaptedMatricesPerLayer).toBe(4);
    expect(qkvo16.trainableParams).toBe(16_777_216);

    const allLinear8 = computePeftMetrics({
      hiddenSize: 4096,
      numLayers: 32,
      rank: 8,
      target: 'all_linear',
    });
    // Per layer: 4*(2*4096*8) + 3*(4096*8 + 11008*8) = 262,144 + 362,496 = 624,640 -> *32 = 19,988,480
    expect(allLinear8.adaptedMatricesPerLayer).toBe(7);
    expect(allLinear8.trainableParams).toBe(19_988_480);
    expect(allLinear8.totalParams).toBe(allLinear8.frozenParams + allLinear8.trainableParams);
  });

  it('scales trainable parameters linearly with LoRA rank r and formats human-readable units', () => {
    const r4 = computePeftMetrics({ hiddenSize: 2048, numLayers: 24, rank: 4, target: 'qkvo' });
    const r32 = computePeftMetrics({ hiddenSize: 2048, numLayers: 24, rank: 32, target: 'qkvo' });
    expect(r32.trainableParams).toBe(r4.trainableParams * 8);
    expect(r32.trainablePercent).toBeGreaterThan(r4.trainablePercent);
    expect(r4.compressionFactor).toBeGreaterThan(r32.compressionFactor);

    expect(formatParamCount(6_476_005_376, 'zh')).toBe('6.48B');
    expect(formatParamCount(16_777_216, 'en')).toBe('16.78M');
    expect(formatParamCount(65_536, 'en')).toBe('65.5K');
  });
});

describe('Agent & RSI deterministic local simulation', () => {
  it('provides four-stage bilingual Agent traces and maps custom prompts deterministically', () => {
    for (const locale of ['zh', 'en'] as const) {
      const presets = getAgentScenarios(locale);
      expect(presets.length).toBeGreaterThanOrEqual(3);
      for (const preset of presets) {
        expect(preset.stages.map(s => s.key)).toEqual(['understand', 'tool', 'feedback', 'complete']);
      }

      const custom = resolveCustomAgentScenario('Compare LoRA rank 8 vs 16 memory cost', locale);
      expect(custom.stages).toHaveLength(4);
      expect(custom.prompt).toContain('LoRA');
    }
  });

  it('distinguishes verified skill promotion from regression-triggered safe rollback in RSI', () => {
    for (const locale of ['zh', 'en'] as const) {
      const cases = getRsiCases(locale);
      expect(cases.accept.checks.every(c => c.passed)).toBe(true);
      expect(cases.accept.nodes).toHaveLength(5);
      expect(cases.accept.versionAfter).toContain('1.2');

      expect(cases.rollback.checks.some(c => !c.passed)).toBe(true);
      expect(cases.rollback.nodes).toHaveLength(5);
      expect(cases.rollback.versionAfter).toContain('1.1');
    }
  });
});
