'use client';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import {
  CheckCircle2,
  Cpu,
  GitBranch,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Terminal,
  Wrench,
} from 'lucide-react';
import type { Locale } from '../data/site';
import {
  computePeftMetrics,
  formatParamCount,
  getAgentScenarios,
  getRsiCases,
  resolveCustomAgentScenario,
  type LabTab,
  type PeftTarget,
  type RsiOutcome,
} from '../lib/research-lab';
import { useEnvironment } from './EnvironmentProvider';
import { sfxPageTurn } from '../lib/sound';

const RANKS = [1, 2, 4, 8, 16, 32, 64] as const;
const HIDDEN_DIMS = [2048, 4096, 8192] as const;
const LAYER_COUNTS = [24, 32, 40] as const;

export function AgentResearchLab({
  locale,
  initialTab = 'agent',
}: {
  locale: Locale;
  initialTab?: LabTab;
}) {
  const zh = locale === 'zh';
  const { motionEnabled } = useEnvironment();
  const [tab, setTab] = useState<LabTab>(initialTab);

  // Sync URL hash deep-links (#lab-agent, #lab-rsi, #lab-peft)
  useEffect(() => {
    const applyHash = () => {
      const h = window.location.hash;
      if (h === '#lab-agent') setTab('agent');
      else if (h === '#lab-rsi') setTab('rsi');
      else if (h === '#lab-peft') setTab('peft');
    };
    applyHash();
    window.addEventListener('hashchange', applyHash);
    return () => window.removeEventListener('hashchange', applyHash);
  }, []);

  /* ---- Agent Tab State ---- */
  const presets = useMemo(() => getAgentScenarios(locale), [locale]);
  const [agentPresetId, setAgentPresetId] = useState<string>('papers');
  const [customInput, setCustomInput] = useState('');
  const [submittedCustom, setSubmittedCustom] = useState('');
  const [agentStep, setAgentStep] = useState(0);
  const [agentPlaying, setAgentPlaying] = useState(false);

  const activeScenario = useMemo(() => {
    if (agentPresetId === 'custom' && submittedCustom) {
      return resolveCustomAgentScenario(submittedCustom, locale);
    }
    return presets.find(s => s.id === agentPresetId) ?? presets[0];
  }, [agentPresetId, submittedCustom, presets, locale]);

  useEffect(() => {
    if (!agentPlaying) return;
    const timer = window.setTimeout(() => {
      if (agentStep < 3) {
        setAgentStep(s => s + 1);
      } else {
        setAgentPlaying(false);
      }
    }, 1550);
    return () => window.clearTimeout(timer);
  }, [agentPlaying, agentStep]);

  const runCustomTask = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = customInput.trim();
    if (!trimmed) return;
    setSubmittedCustom(trimmed);
    setAgentPresetId('custom');
    setAgentStep(0);
    setAgentPlaying(motionEnabled);
    sfxPageTurn();
  };

  /* ---- RSI Tab State ---- */
  const rsiCases = useMemo(() => getRsiCases(locale), [locale]);
  const [rsiOutcome, setRsiOutcome] = useState<RsiOutcome>('accept');
  const [rsiStep, setRsiStep] = useState(4);
  const [rsiPlaying, setRsiPlaying] = useState(false);
  const activeRsi = rsiCases[rsiOutcome];

  useEffect(() => {
    if (!rsiPlaying) return;
    const timer = window.setTimeout(() => {
      if (rsiStep < 4) {
        setRsiStep(s => s + 1);
      } else {
        setRsiPlaying(false);
      }
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [rsiPlaying, rsiStep]);

  /* ---- PEFT Tab State ---- */
  const [rank, setRank] = useState<number>(8);
  const [hiddenSize, setHiddenSize] = useState<number>(4096);
  const [numLayers, setNumLayers] = useState<number>(32);
  const [target, setTarget] = useState<PeftTarget>('qkvo');

  const peft = useMemo(
    () => computePeftMetrics({ hiddenSize, numLayers, rank, target }),
    [hiddenSize, numLayers, rank, target],
  );

  const tabs: { id: LabTab; title: string; subtitle: string; icon: typeof Terminal }[] = [
    {
      id: 'agent',
      title: 'Agent',
      subtitle: zh ? '意图理解 · 工具调用闭环' : 'Intent, tools & feedback loop',
      icon: Terminal,
    },
    {
      id: 'rsi',
      title: 'RSI',
      subtitle: zh ? '候选演进 · 独立验证与回滚' : 'Skill update, verify & rollback',
      icon: GitBranch,
    },
    {
      id: 'peft',
      title: 'PEFT',
      subtitle: zh ? 'LoRA 秩调节 · 实时参数矩阵' : 'LoRA rank & live matrix math',
      icon: Cpu,
    },
  ];

  // Visual bottleneck thickness in SVG proportional to log2(rank)
  const rankThickness = 6 + Math.log2(rank + 1) * 5.2;

  return (
    <section
      id="research-lab"
      className="research-lab paper-sheet"
      aria-labelledby="research-lab-title"
    >
      <div className="lab-header">
        <div>
          <p className="section-kicker">
            <Sparkles size={15} />
            <span>
              {zh
                ? '公开交互导览 · 本地确定性原理示意'
                : 'Open Interactive Tour · Deterministic Conceptual Simulation'}
            </span>
          </p>
          <h2 id="research-lab-title">
            {zh ? '智能体研究室' : 'Agent & Adaptation Research Lab'}
          </h2>
          <p className="lab-disclaimer">
            {zh
              ? '面向所有访客开放的三组技术推演台：采用本地确定性示例与真实矩阵维度公式实时演算，用于直观呈现系统原理，非远程模型实时执行。'
              : 'Open to every visitor: three hands-on conceptual tours powered by deterministic local traces and exact matrix-dimension math (illustrative simulation, not live remote inference).'}
          </p>
        </div>
        <div className="lab-tabs" role="tablist" aria-label={zh ? '研究方向导览切换' : 'Research tour tabs'}>
          {tabs.map(item => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                id={`tab-${item.id}`}
                aria-selected={active}
                aria-controls={`panel-${item.id}`}
                className={`lab-tab ${active ? 'is-active' : ''}`}
                onClick={() => {
                  setTab(item.id);
                  sfxPageTurn();
                }}
              >
                {active && (
                  <m.span
                    layoutId="research-lab-tab-pill"
                    className="lab-tab-pill"
                    transition={
                      motionEnabled
                        ? { type: 'spring', stiffness: 420, damping: 34 }
                        : { duration: 0 }
                    }
                    aria-hidden="true"
                  />
                )}
                <Icon size={16} aria-hidden="true" />
                <span className="lab-tab-copy">
                  <strong>{item.title}</strong>
                  <small>{item.subtitle}</small>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* PANEL 1: AGENT */}
      {tab === 'agent' && (
        <div
          id="panel-agent"
          role="tabpanel"
          aria-labelledby="tab-agent"
          className="lab-panel lab-panel-agent"
        >
          <div className="lab-controls-bar">
            <div className="lab-preset-chips" role="group" aria-label={zh ? '示例任务' : 'Sample tasks'}>
              {presets.map(preset => (
                <button
                  key={preset.id}
                  type="button"
                  className={`lab-chip ${agentPresetId === preset.id ? 'is-selected' : ''}`}
                  aria-pressed={agentPresetId === preset.id}
                  onClick={() => {
                    setAgentPresetId(preset.id);
                    setCustomInput(preset.prompt);
                    setAgentStep(0);
                    setAgentPlaying(motionEnabled);
                    sfxPageTurn();
                  }}
                >
                  {preset.chip}
                </button>
              ))}
            </div>
            <form className="lab-task-form" onSubmit={runCustomTask}>
              <input
                type="text"
                value={customInput}
                maxLength={96}
                onChange={e => setCustomInput(e.target.value)}
                aria-label={zh ? '输入示例任务' : 'Enter a sample task'}
                placeholder={
                  zh
                    ? '输入或选择示例任务，例如：检索记忆论文 / 排查 LoRA 损失…'
                    : 'Type or pick a sample task, e.g. compare memory papers…'
                }
              />
              <button type="submit" className="button primary lab-run-btn">
                <Play size={14} />
                {zh ? '推演流程' : 'Run trace'}
              </button>
            </form>
          </div>

          <div className="agent-stage-diagram">
            <svg
              className="agent-diagram-svg"
              viewBox="0 0 760 112"
              aria-hidden="true"
              focusable="false"
            >
              {[0, 1, 2].map(i => {
                const x1 = 112 + i * 212;
                const x2 = x1 + 124;
                const passed = agentStep > i;
                return (
                  <g key={i}>
                    <line
                      x1={x1}
                      y1={56}
                      x2={x2}
                      y2={56}
                      className={`lab-edge ${passed ? 'is-passed' : ''}`}
                    />
                    {agentStep === i && motionEnabled && (
                      <circle r="4.5" cy={56} className="lab-signal-dot">
                        <animate
                          attributeName="cx"
                          from={x1}
                          to={x2}
                          dur="1.2s"
                          repeatCount="indefinite"
                        />
                      </circle>
                    )}
                  </g>
                );
              })}
            </svg>

            <div className="agent-stage-nodes" role="group" aria-label={zh ? '智能体执行阶段' : 'Agent execution stages'}>
              {activeScenario.stages.map((st, idx) => {
                const current = idx === agentStep;
                const done = idx < agentStep;
                return (
                  <button
                    key={st.key}
                    type="button"
                    aria-pressed={current}
                    className={`agent-node ${current ? 'is-current' : ''} ${done ? 'is-done' : ''}`}
                    onClick={() => {
                      setAgentPlaying(false);
                      setAgentStep(idx);
                    }}
                  >
                    <span className="agent-node-index">
                      {done ? <CheckCircle2 size={15} /> : idx + 1}
                    </span>
                    <strong>{st.label}</strong>
                    <small>{st.headline}</small>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lab-inspector">
            <div className="lab-inspector-top">
              <span className="lab-task-banner">
                <Wrench size={14} />
                <span>{activeScenario.prompt}</span>
              </span>
              <div className="lab-playback-btns">
                <button
                  type="button"
                  className="lab-mini-btn"
                  onClick={() => setAgentPlaying(p => !p)}
                >
                  {agentPlaying ? <Pause size={13} /> : <Play size={13} />}
                  <span>{agentPlaying ? (zh ? '暂停' : 'Pause') : zh ? '自动播放' : 'Auto-step'}</span>
                </button>
                <button
                  type="button"
                  className="lab-mini-btn"
                  onClick={() => {
                    setAgentPlaying(false);
                    setAgentStep(0);
                  }}
                >
                  <RotateCcw size={13} />
                  <span>{zh ? '重置' : 'Reset'}</span>
                </button>
              </div>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <m.div
                key={`${activeScenario.id}-${agentStep}`}
                initial={motionEnabled ? { opacity: 0, y: 8 } : false}
                animate={{ opacity: 1, y: 0 }}
                exit={motionEnabled ? { opacity: 0, y: -6 } : undefined}
                transition={{ duration: motionEnabled ? 0.2 : 0 }}
                className="lab-inspector-body"
              >
                <div>
                  <h3>{activeScenario.stages[agentStep].headline}</h3>
                  <p>{activeScenario.stages[agentStep].detail}</p>
                </div>
                <pre className="lab-code-trace">
                  <code>{activeScenario.stages[agentStep].artifact}</code>
                </pre>
              </m.div>
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* PANEL 2: RSI */}
      {tab === 'rsi' && (
        <div
          id="panel-rsi"
          role="tabpanel"
          aria-labelledby="tab-rsi"
          className="lab-panel lab-panel-rsi"
        >
          <div className="lab-controls-bar">
            <div className="lab-preset-chips" role="group" aria-label={zh ? '候选修改结果路径' : 'Candidate modification outcome'}>
              {(['accept', 'rollback'] as const).map(mode => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={rsiOutcome === mode}
                  className={`lab-chip ${rsiOutcome === mode ? 'is-selected' : ''} ${mode === 'rollback' ? 'is-warn' : ''}`}
                  onClick={() => {
                    setRsiOutcome(mode);
                    setRsiStep(0);
                    setRsiPlaying(motionEnabled);
                    sfxPageTurn();
                  }}
                >
                  {rsiCases[mode].badge}
                </button>
              ))}
            </div>
            <div className="lab-playback-btns">
              <button
                type="button"
                className="lab-mini-btn"
                onClick={() => {
                  if (rsiStep >= 4) setRsiStep(0);
                  setRsiPlaying(p => !p);
                }}
              >
                {rsiPlaying ? <Pause size={13} /> : <Play size={13} />}
                <span>{rsiPlaying ? (zh ? '暂停推演' : 'Pause') : zh ? '逐步回放闭环' : 'Replay loop'}</span>
              </button>
              <span className={`rsi-version-pill ${rsiOutcome}`}>
                {rsiOutcome === 'accept' ? <CheckCircle2 size={14} /> : <ShieldAlert size={14} />}
                {activeRsi.versionAfter}
              </span>
            </div>
          </div>

          <div className="rsi-pipeline" role="group" aria-label={zh ? 'RSI 演进节点' : 'RSI loop stages'}>
            {activeRsi.nodes.map((node, idx) => {
              const active = idx === rsiStep;
              const reached = idx <= rsiStep;
              const isRollbackEnd = idx === 4 && rsiOutcome === 'rollback';
              return (
                <button
                  key={node.key}
                  type="button"
                  aria-pressed={active}
                  className={`rsi-node ${active ? 'is-current' : ''} ${reached ? 'is-reached' : ''} ${isRollbackEnd ? 'is-rollback' : ''}`}
                  onClick={() => {
                    setRsiPlaying(false);
                    setRsiStep(idx);
                  }}
                >
                  <span className="rsi-step-dot" />
                  <strong>{node.label}</strong>
                </button>
              );
            })}
          </div>

          <div className="rsi-detail-grid">
            <div className="lab-inspector">
              <h3>{activeRsi.nodes[rsiStep].label}</h3>
              <p>{activeRsi.nodes[rsiStep].summary}</p>
              <pre className="lab-code-trace">
                <code>{activeRsi.nodes[rsiStep].code}</code>
              </pre>
            </div>
            <div className="rsi-verifier-card">
              <h4>{zh ? '独立验证门禁（Isolated Verifier）' : 'Isolated Verification Gates'}</h4>
              <ul>
                {activeRsi.checks.map(chk => (
                  <li key={chk.name} className={chk.passed ? 'is-pass' : 'is-fail'}>
                    <span>{chk.passed ? '✓' : '✕'}</span>
                    <span>{chk.name}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* PANEL 3: PEFT / LoRA */}
      {tab === 'peft' && (
        <div
          id="panel-peft"
          role="tabpanel"
          aria-labelledby="tab-peft"
          className="lab-panel lab-panel-peft"
        >
          <div className="peft-layout">
            <div className="peft-controls">
              <div className="peft-control-group">
                <div className="peft-label-row">
                  <label htmlFor="peft-rank-range">
                    {zh ? 'LoRA 秩参数 (Rank r)' : 'LoRA Rank (r)'}
                  </label>
                  <output htmlFor="peft-rank-range" className="peft-rank-value">
                    r = {rank}
                  </output>
                </div>
                <input
                  id="peft-rank-range"
                  type="range"
                  min={0}
                  max={RANKS.length - 1}
                  step={1}
                  value={RANKS.indexOf(rank as (typeof RANKS)[number])}
                  aria-label={zh ? '调节 LoRA 秩 r' : 'Adjust LoRA rank r'}
                  onChange={e => setRank(RANKS[Number(e.target.value)] ?? 8)}
                />
                <div className="peft-rank-pills">
                  {RANKS.map(rVal => (
                    <button
                      key={rVal}
                      type="button"
                      className={rank === rVal ? 'is-active' : ''}
                      aria-pressed={rank === rVal}
                      onClick={() => setRank(rVal)}
                    >
                      r={rVal}
                    </button>
                  ))}
                </div>
              </div>

              <div className="peft-control-row">
                <div>
                  <span className="peft-sublabel">{zh ? '隐藏层维度 d' : 'Hidden dim d'}</span>
                  <div className="peft-seg">
                    {HIDDEN_DIMS.map(d => (
                      <button
                        key={d}
                        type="button"
                        aria-pressed={hiddenSize === d}
                        className={hiddenSize === d ? 'is-active' : ''}
                        onClick={() => setHiddenSize(d)}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="peft-sublabel">{zh ? 'Transformer 层数 L' : 'Layers L'}</span>
                  <div className="peft-seg">
                    {LAYER_COUNTS.map(l => (
                      <button
                        key={l}
                        type="button"
                        aria-pressed={numLayers === l}
                        className={numLayers === l ? 'is-active' : ''}
                        onClick={() => setNumLayers(l)}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <span className="peft-sublabel">{zh ? '注入目标投影矩阵' : 'Target projection matrices'}</span>
                <div className="peft-seg">
                  {(
                    [
                      ['qv', zh ? '注意力 Q/V (2×/层)' : 'Attn Q/V (2×/layer)'],
                      ['qkvo', zh ? '全注意力 Q/K/V/O (4×/层)' : 'Attn Q/K/V/O (4×/layer)'],
                      ['all_linear', zh ? '注意力 + SwiGLU MLP (7×/层)' : 'Attn + MLP (7×/layer)'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={target === key}
                      className={target === key ? 'is-active' : ''}
                      onClick={() => setTarget(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="peft-metrics-grid" aria-live="polite">
                <div className="peft-metric">
                  <span>{zh ? '冻结主干权重 W₀' : 'Frozen Base Weights W₀'}</span>
                  <strong data-testid="peft-frozen-params">
                    {formatParamCount(peft.frozenParams, locale)}
                  </strong>
                  <small>
                    {peft.numLayers} × (4×{peft.dModel}² + 3×{peft.dModel}×{peft.dFf})
                  </small>
                </div>
                <div className="peft-metric is-highlight">
                  <span>{zh ? '可训练 LoRA 参数量' : 'Trainable LoRA Params'}</span>
                  <strong data-testid="peft-trainable-params">
                    {formatParamCount(peft.trainableParams, locale)}
                  </strong>
                  <small>
                    {peft.trainableParams.toLocaleString()} ({peft.trainablePercent.toFixed(3)}%)
                  </small>
                </div>
                <div className="peft-metric">
                  <span>{zh ? '参数压缩倍数' : 'Parameter Reduction'}</span>
                  <strong data-testid="peft-compression">
                    {peft.compressionFactor.toFixed(0)}×
                  </strong>
                  <small>
                    {zh
                      ? `单层单矩阵：${formatParamCount(peft.singleMatrixLora, locale)} vs ${formatParamCount(peft.singleMatrixFrozen, locale)}`
                      : `Per matrix: ${formatParamCount(peft.singleMatrixLora, locale)} vs ${formatParamCount(peft.singleMatrixFrozen, locale)}`}
                  </small>
                </div>
              </div>
            </div>

            <div className="peft-visual">
              <svg
                viewBox="0 0 380 260"
                className="peft-matrix-svg"
                role="img"
                aria-label={
                  zh
                    ? `LoRA 低秩分解示意：冻结矩阵 ${peft.dModel}×${peft.dModel} 与低秩支路 r=${rank}`
                    : `LoRA decomposition diagram: frozen ${peft.dModel}x${peft.dModel} weight matrix alongside rank r=${rank} adapter`
                }
              >
                {/* Input x -> Output h */}
                <text x="190" y="238" textAnchor="middle" className="peft-svg-label">
                  {zh ? `输入向量 x (d = ${peft.dModel})` : `Input x (d = ${peft.dModel})`}
                </text>
                <text x="190" y="22" textAnchor="middle" className="peft-svg-label">
                  {zh ? '输出 h = W₀x + ΔWx = W₀x + B(Ax)' : 'Output h = W₀x + B(Ax)'}
                </text>

                {/* Left branch: Frozen W_0 */}
                <path d="M 155 220 C 105 215, 95 195, 95 178" className="peft-wire frozen" />
                <rect x="42" y="76" width="106" height="102" rx="10" className="peft-box-frozen" />
                <text x="95" y="118" textAnchor="middle" className="peft-box-title">
                  W₀ ({zh ? '冻结' : 'Frozen'})
                </text>
                <text x="95" y="138" textAnchor="middle" className="peft-box-sub">
                  {peft.dModel} × {peft.dModel}
                </text>
                <text x="95" y="156" textAnchor="middle" className="peft-box-sub">
                  ❄ grad = 0
                </text>
                <path d="M 95 76 C 95 52, 130 40, 175 36" className="peft-wire frozen" />

                {/* Right branch: Trainable LoRA A (d -> r) and B (r -> d) */}
                <path d="M 225 220 C 272 215, 282 198, 282 186" className="peft-wire active" />
                {/* Matrix A: trapezoid narrowing to rankThickness */}
                <polygon
                  points={`232,184 332,184 ${282 + rankThickness},148 ${282 - rankThickness},148`}
                  className="peft-box-lora"
                />
                <text x="282" y="172" textAnchor="middle" className="peft-lora-text">
                  A ({rank} × {peft.dModel})
                </text>

                {/* Bottleneck r */}
                <rect
                  x={282 - rankThickness}
                  y="116"
                  width={rankThickness * 2}
                  height="28"
                  rx="4"
                  className="peft-bottleneck"
                />
                <text x="282" y="134" textAnchor="middle" className="peft-rank-tag">
                  r={rank}
                </text>

                {/* Matrix B: trapezoid expanding from rankThickness back to d */}
                <polygon
                  points={`${282 - rankThickness},112 ${282 + rankThickness},112 332,76 232,76`}
                  className="peft-box-lora"
                />
                <text x="282" y="96" textAnchor="middle" className="peft-lora-text">
                  B ({peft.dModel} × {rank})
                </text>
                <path d="M 282 76 C 282 52, 245 40, 205 36" className="peft-wire active" />

                {/* Addition node */}
                <circle cx="190" cy="36" r="11" className="peft-sum-node" />
                <text x="190" y="40" textAnchor="middle" className="peft-sum-plus">
                  +
                </text>
              </svg>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
