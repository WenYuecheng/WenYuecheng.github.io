import type { Locale } from '../data/site';

export type LabTab = 'agent' | 'rsi' | 'peft';

/* ---------------- 1. PEFT / LoRA Exact Matrix Math ---------------- */

export type PeftTarget = 'qv' | 'qkvo' | 'all_linear';

export type PeftConfig = {
  hiddenSize: number; // d_model (e.g. 2048, 4096, 8192)
  numLayers: number;  // L (e.g. 24, 32, 40)
  rank: number;       // r (1, 2, 4, 8, 16, 32, 64)
  target: PeftTarget;
};

export type PeftMetrics = {
  dModel: number;
  dFf: number;
  numLayers: number;
  rank: number;
  adaptedMatricesPerLayer: number;
  frozenParams: number;
  trainableParams: number;
  totalParams: number;
  trainablePercent: number;
  compressionFactor: number;
  singleMatrixFrozen: number;
  singleMatrixLora: number;
};

/** Standard SwiGLU intermediate size rounded to a 256-multiple. */
export function computeSwigluDim(dModel: number): number {
  const raw = Math.floor((8 * dModel) / 3);
  return Math.ceil(raw / 256) * 256;
}

/**
 * Exact matrix-dimension parameter calculation for a decoder-only Transformer backbone
 * and Low-Rank Adaptation (LoRA: Delta W = B * A, with A in R^{r x d_in}, B in R^{d_out x r}).
 */
export function computePeftMetrics(cfg: PeftConfig): PeftMetrics {
  const d = Math.max(64, Math.round(cfg.hiddenSize));
  const L = Math.max(1, Math.round(cfg.numLayers));
  const r = Math.max(1, Math.min(d, Math.round(cfg.rank)));
  const dFf = computeSwigluDim(d);

  // Per-layer base linear weights: W_q, W_k, W_v, W_o (4 * d * d) + W_gate, W_up, W_down (3 * d * d_ff)
  const perLayerBase = 4 * d * d + 3 * d * dFf;
  const frozenParams = L * perLayerBase;

  let perLayerLora = 0;
  let adaptedMatricesPerLayer = 0;
  if (cfg.target === 'qv') {
    adaptedMatricesPerLayer = 2;
    perLayerLora = 2 * (d * r + r * d);
  } else if (cfg.target === 'qkvo') {
    adaptedMatricesPerLayer = 4;
    perLayerLora = 4 * (d * r + r * d);
  } else {
    adaptedMatricesPerLayer = 7;
    // 4 attention (d -> d) + 2 gate/up (d -> d_ff) + 1 down (d_ff -> d)
    perLayerLora = 4 * (2 * d * r) + 3 * (d * r + dFf * r);
  }

  const trainableParams = L * perLayerLora;
  const totalParams = frozenParams + trainableParams;
  const trainablePercent = (trainableParams / totalParams) * 100;
  const compressionFactor = frozenParams / Math.max(1, trainableParams);

  return {
    dModel: d,
    dFf,
    numLayers: L,
    rank: r,
    adaptedMatricesPerLayer,
    frozenParams,
    trainableParams,
    totalParams,
    trainablePercent,
    compressionFactor,
    singleMatrixFrozen: d * d,
    singleMatrixLora: 2 * d * r,
  };
}

export function formatParamCount(n: number, locale: Locale): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return locale === 'zh' ? `${n}` : String(n);
}

/* ---------------- 2. Agent Deterministic Scenarios ---------------- */

export type AgentStage = {
  key: 'understand' | 'tool' | 'feedback' | 'complete';
  label: string;
  headline: string;
  detail: string;
  artifact: string;
};

export type AgentScenario = {
  id: string;
  prompt: string;
  chip: string;
  stages: [AgentStage, AgentStage, AgentStage, AgentStage];
};

const SCENARIOS_ZH: AgentScenario[] = [
  {
    id: 'papers',
    chip: '检索记忆论文并对比',
    prompt: '检索近期智能体长期记忆论文，提炼读写机制差异并生成阅读清单',
    stages: [
      {
        key: 'understand',
        label: '1 · 任务理解',
        headline: '拆解意图与约束边界',
        detail: '识别核心目标为「长期记忆机制对比」，划定三步子计划：目录检索 → 读写策略抽取 → 结构化汇总。',
        artifact: 'goal: compare_agent_memory\nsubtasks: [catalog_query, schema_extract, table_synthesis]',
      },
      {
        key: 'tool',
        label: '2 · 工具调用',
        headline: '调用本地文献索引工具',
        detail: '构造类型化参数检索 Memory 与 Agents 交叉标签论文，避免无依据生成。',
        artifact: 'tool: reading.query({ tags: ["Memory", "Agents"], limit: 4 })',
      },
      {
        key: 'feedback',
        label: '3 · 结果反馈',
        headline: '校验观测并更新工作记忆',
        detail: '读取返回的 4 篇论文摘要，发现「情景记忆压缩」与「检索触发时机」两类关键分歧，补充比对维度。',
        artifact: 'observation: 4 verified entries\nmemory.write("axes", ["episodic_compression", "write_gate"])',
      },
      {
        key: 'complete',
        label: '4 · 完成交付',
        headline: '输出可溯源对比小结',
        detail: '确认每条结论均对应已核验文献条目，生成附带原文跳转与标签索引的结构化阅读卡片。',
        artifact: 'status: VERIFIED_COMPLETE · 4 citations anchored, 0 unverified claims',
      },
    ],
  },
  {
    id: 'debug',
    chip: '排查微调损失异常',
    prompt: '定位 LoRA 训练第 400 步损失突增的原因，并验证稳定修复配置',
    stages: [
      {
        key: 'understand',
        label: '1 · 任务理解',
        headline: '建立故障排查假设树',
        detail: '围绕 step=400 梯度尖峰列出候选假设：学习率预热结束过陡、异常长序列样本或缩放系数 α/r 失配。',
        artifact: 'hypotheses: [lr_schedule_spike, outlier_batch_400, lora_alpha_scaling]',
      },
      {
        key: 'tool',
        label: '2 · 工具调用',
        headline: '读取梯度范数与批次统计',
        detail: '调用训练日志探针检查第 395–405 步各层 grad_norm 与 token 分布。',
        artifact: 'tool: metrics.inspect({ stepRange: [395, 405], fields: ["grad_norm", "lr"] })',
      },
      {
        key: 'feedback',
        label: '3 · 结果反馈',
        headline: '锁定 α/r 缩放与梯度裁剪阈值',
        detail: '观测到 q_proj 在高秩 r=32 下未同步缩放 alpha 且未开启 max_grad_norm=1.0，修正配置后在小批量重放验证。',
        artifact: 'observation: grad_norm=18.4 -> patch: { lora_alpha: 32, max_grad_norm: 1.0 }',
      },
      {
        key: 'complete',
        label: '4 · 完成交付',
        headline: '回归曲线平稳收敛',
        detail: '重放 380–450 步训练曲线无尖峰，验证集困惑度下降，输出可复现实验记录。',
        artifact: 'status: CONVERGED · max_grad_norm <= 0.92, eval_loss: 1.41 -> 1.28',
      },
    ],
  },
  {
    id: 'plan',
    chip: '编排多阶段评测流水线',
    prompt: '为新技能模块编排单元测试、对比度检查与沙盒回归三阶段流水线',
    stages: [
      {
        key: 'understand',
        label: '1 · 任务理解',
        headline: '解析依赖拓扑与门禁条件',
        detail: '确立「快速静态检查优先、隔离沙盒评测殿后」的拓扑顺序与失败即停门禁。',
        artifact: 'dag: typecheck -> unit_suite -> isolated_e2e_sandbox',
      },
      {
        key: 'tool',
        label: '2 · 工具调用',
        headline: '在隔离环境执行测试套件',
        detail: '调用沙盒执行器并发运行纯函数断言与边界回归任务。',
        artifact: 'tool: verifier.run({ suite: "full_regression", isolated: true })',
      },
      {
        key: 'feedback',
        label: '3 · 结果反馈',
        headline: '捕获移动端窄视口溢出反馈',
        detail: '前两阶段通过，第 3 阶段反馈 320px 视口工具栏换行挤压；自动收缩次要筛选器至弹出面板并重测。',
        artifact: 'feedback: overflow_at_320px -> adjust: toolbar_compact_popover -> rerun: PASS',
      },
      {
        key: 'complete',
        label: '4 · 完成交付',
        headline: '全门禁绿灯放行',
        detail: '生成含耗时、覆盖视口与零回归签名的验收清单。',
        artifact: 'status: ALL_GATES_PASSED · 7 viewports clear, 0 regressions',
      },
    ],
  },
];

const SCENARIOS_EN: AgentScenario[] = [
  {
    id: 'papers',
    chip: 'Compare agent memory papers',
    prompt: 'Find recent long-term agent memory papers, compare read/write gates, and draft a reading list',
    stages: [
      {
        key: 'understand',
        label: '1 · Intent & Plan',
        headline: 'Decompose goal & constraints',
        detail: 'Identifies comparative literature synthesis goal and plans three grounded steps: catalog lookup, mechanism extraction, and structured table.',
        artifact: 'goal: compare_agent_memory\nsubtasks: [catalog_query, schema_extract, table_synthesis]',
      },
      {
        key: 'tool',
        label: '2 · Tool Call',
        headline: 'Query verified bibliography index',
        detail: 'Invokes typed local catalog search across Memory and Agents tags instead of guessing citations.',
        artifact: 'tool: reading.query({ tags: ["Memory", "Agents"], limit: 4 })',
      },
      {
        key: 'feedback',
        label: '3 · Observation',
        headline: 'Inspect results & update working memory',
        detail: 'Extracts 4 matched papers, identifies episodic compression vs. write-trigger gating as core trade-offs, and stores comparison axes.',
        artifact: 'observation: 4 verified entries\nmemory.write("axes", ["episodic_compression", "write_gate"])',
      },
      {
        key: 'complete',
        label: '4 · Completion',
        headline: 'Deliver citation-anchored brief',
        detail: 'Verifies every takeaway maps to an indexed paper URL and outputs an actionable reading digest.',
        artifact: 'status: VERIFIED_COMPLETE · 4 citations anchored, 0 unverified claims',
      },
    ],
  },
  {
    id: 'debug',
    chip: 'Diagnose LoRA loss spike',
    prompt: 'Trace why LoRA fine-tuning spiked at step 400 and verify a stable fix',
    stages: [
      {
        key: 'understand',
        label: '1 · Intent & Plan',
        headline: 'Formulate diagnostic hypotheses',
        detail: 'Enumerates candidate causes around step 400: warmup boundary jump, outlier sequence length, or alpha/rank scaling mismatch.',
        artifact: 'hypotheses: [lr_schedule_spike, outlier_batch_400, lora_alpha_scaling]',
      },
      {
        key: 'tool',
        label: '2 · Tool Call',
        headline: 'Inspect layer gradient norms',
        detail: 'Queries step 395–405 telemetry for per-layer grad_norm and learning-rate trajectory.',
        artifact: 'tool: metrics.inspect({ stepRange: [395, 405], fields: ["grad_norm", "lr"] })',
      },
      {
        key: 'feedback',
        label: '3 · Observation',
        headline: 'Pinpoint scaling & clipping threshold',
        detail: 'Finds unscaled alpha at rank r=32 without gradient clipping; applies normalized scaling + max_grad_norm=1.0 in replay.',
        artifact: 'observation: grad_norm=18.4 -> patch: { lora_alpha: 32, max_grad_norm: 1.0 }',
      },
      {
        key: 'complete',
        label: '4 · Completion',
        headline: 'Confirm smooth replay convergence',
        detail: 'Step 380–450 replay converges cleanly without spikes and lowers validation loss.',
        artifact: 'status: CONVERGED · max_grad_norm <= 0.92, eval_loss: 1.41 -> 1.28',
      },
    ],
  },
  {
    id: 'plan',
    chip: 'Orchestrate verification pipeline',
    prompt: 'Run a 3-stage verification pipeline covering unit tests, contrast checks, and sandbox regressions',
    stages: [
      {
        key: 'understand',
        label: '1 · Intent & Plan',
        headline: 'Order dependency DAG & gates',
        detail: 'Orders fast deterministic checks before full browser sandbox suites with fail-fast gating.',
        artifact: 'dag: typecheck -> unit_suite -> isolated_e2e_sandbox',
      },
      {
        key: 'tool',
        label: '2 · Tool Call',
        headline: 'Execute isolated verification runner',
        detail: 'Dispatches unit assertions and multi-viewport layout probes inside an isolated harness.',
        artifact: 'tool: verifier.run({ suite: "full_regression", isolated: true })',
      },
      {
        key: 'feedback',
        label: '3 · Observation',
        headline: 'Resolve narrow-viewport feedback',
        detail: 'Catches a 320px toolbar wrap warning, collapses secondary tags into a popover, and re-verifies cleanly.',
        artifact: 'feedback: overflow_at_320px -> adjust: toolbar_compact_popover -> rerun: PASS',
      },
      {
        key: 'complete',
        label: '4 · Completion',
        headline: 'Sign off zero-regression report',
        detail: 'Delivers verified summary across all 7 viewport widths with zero regressions.',
        artifact: 'status: ALL_GATES_PASSED · 7 viewports clear, 0 regressions',
      },
    ],
  },
];

export function getAgentScenarios(locale: Locale): AgentScenario[] {
  return locale === 'zh' ? SCENARIOS_ZH : SCENARIOS_EN;
}

/** Deterministically resolve free-text input to a grounded local demonstration trace. */
export function resolveCustomAgentScenario(rawInput: string, locale: Locale): AgentScenario {
  const list = getAgentScenarios(locale);
  const clean = rawInput.trim().slice(0, 96);
  if (!clean) return list[0];
  const lower = clean.toLowerCase();
  if (/lora|loss|train|peft|grad|微调|损失|梯度|训练/.test(lower)) {
    return { ...list[1], prompt: clean };
  }
  if (/test|verify|pipeline|e2e|评测|测试|验证|流水线/.test(lower)) {
    return { ...list[2], prompt: clean };
  }
  if (/paper|memory|read|arxiv|论文|记忆|检索|阅读/.test(lower)) {
    return { ...list[0], prompt: clean };
  }
  // Deterministic custom task synthesis using the visitor's own prompt label
  if (locale === 'zh') {
    return {
      id: 'custom',
      chip: '自定义示例',
      prompt: clean,
      stages: [
        {
          key: 'understand',
          label: '1 · 任务理解',
          headline: `解析目标：「${clean.slice(0, 22)}${clean.length > 22 ? '…' : ''}」`,
          detail: '提取输入意图中的核心产出、前置信息需求与可验证完成条件，拆分为受控子步骤。',
          artifact: `task: ${JSON.stringify(clean.slice(0, 42))}\nplan: [retrieve_context, execute_tool, verify_output]`,
        },
        {
          key: 'tool',
          label: '2 · 工具调用',
          headline: '调度受控工作区检索与计算工具',
          detail: '以最小权限原则发起结构化工具调用，获取确定性上下文事实。',
          artifact: 'tool: workspace.inspect({ mode: "read_only", schema: "structured" })',
        },
        {
          key: 'feedback',
          label: '3 · 结果反馈',
          headline: '交叉核对工具返回与边界条件',
          detail: '检查返回数据完整性与一致性，剔除未验证假设并写入短期记忆槽位。',
          artifact: 'observation: context_verified=true · constraints_satisfied: 3/3',
        },
        {
          key: 'complete',
          label: '4 · 完成交付',
          headline: '生成经校验的结构化结果',
          detail: '汇总执行轨迹与证据链，完成本轮确定性闭环演示。',
          artifact: 'status: COMPLETED · deterministic local trace finished',
        },
      ],
    };
  }
  return {
    id: 'custom',
    chip: 'Custom task',
    prompt: clean,
    stages: [
      {
        key: 'understand',
        label: '1 · Intent & Plan',
        headline: `Parse goal: "${clean.slice(0, 26)}${clean.length > 26 ? '…' : ''}"`,
        detail: 'Extracts target deliverable, required context, and verifiable completion criteria.',
        artifact: `task: ${JSON.stringify(clean.slice(0, 42))}\nplan: [retrieve_context, execute_tool, verify_output]`,
      },
      {
        key: 'tool',
        label: '2 · Tool Call',
        headline: 'Invoke read-only context & compute tool',
        detail: 'Executes a schema-checked tool call under least-privilege boundaries.',
        artifact: 'tool: workspace.inspect({ mode: "read_only", schema: "structured" })',
      },
      {
        key: 'feedback',
        label: '3 · Observation',
        headline: 'Cross-check tool observation & invariants',
        detail: 'Validates returned facts against task constraints and records grounded state in memory.',
        artifact: 'observation: context_verified=true · constraints_satisfied: 3/3',
      },
      {
        key: 'complete',
        label: '4 · Completion',
        headline: 'Deliver verified output',
        detail: 'Synthesizes the final answer anchored to the verified execution trace.',
        artifact: 'status: COMPLETED · deterministic local trace finished',
      },
    ],
  };
}

/* ---------------- 3. RSI (Recursive Self-Improvement) Cases ---------------- */

export type RsiOutcome = 'accept' | 'rollback';

export type RsiNode = {
  key: 'initial' | 'feedback' | 'candidate' | 'verify' | 'decision';
  label: string;
  summary: string;
  code: string;
};

export type RsiCase = {
  outcome: RsiOutcome;
  badge: string;
  title: string;
  versionAfter: string;
  checks: { name: string; passed: boolean }[];
  nodes: [RsiNode, RsiNode, RsiNode, RsiNode, RsiNode];
};

export function getRsiCases(locale: Locale): Record<RsiOutcome, RsiCase> {
  if (locale === 'zh') {
    return {
      accept: {
        outcome: 'accept',
        badge: '候选方案 A · 通过独立验证并接受',
        title: '空结果重试与引用校验补丁（晋升 Skill v1.1 → v1.2）',
        versionAfter: 'Skill v1.2 (已接受)',
        checks: [
          { name: '基准集准确率 (94% → 98%)', passed: true },
          { name: '历史回归用例 (24 / 24)', passed: true },
          { name: '无限重试防护上限 (maxRetries=2)', passed: true },
          { name: '延迟预算 (< 180ms)', passed: true },
        ],
        nodes: [
          {
            key: 'initial',
            label: '1 · 初始技能',
            summary: 'Skill v1.1 使用精确词匹配检索文献，遇到同义缩写（如 LoRA / 低秩适配）时偶发返回空集。',
            code: 'skill: citation-lookup@1.1\nmatchMode: "exact_token" // 缩写词召回不足',
          },
          {
            key: 'feedback',
            label: '2 · 反馈信号',
            summary: '执行日志捕获到 3 次空召回反馈信号，触发受控技能改进提议。',
            code: 'feedback: empty_recall on query="PEFT 低秩"\nsignal: recall_score=0.0 < threshold(0.8)',
          },
          {
            key: 'candidate',
            label: '3 · 候选修改',
            summary: '生成带最大重试上限（maxRetries=2）的双语别名扩展补丁，并保存 v1.1 快照。',
            code: '- queryTokens = tokenize(q)\n+ queryTokens = expandAliases(tokenize(q), { maxHop: 1 })\n+ assert(retries <= 2)',
          },
          {
            key: 'verify',
            label: '4 · 独立验证',
            summary: '独立验证器（与生成器隔离）在 24 组历史回归集与边界用例上完成盲测，4 项指标全绿。',
            code: 'verifier: 24/24 regression PASS · recall +4.2% · 0 side-effects',
          },
          {
            key: 'decision',
            label: '5 · 接受晋升',
            summary: '所有独立门禁通过，候选补丁原子提交为 Skill v1.2，旧快照归档备查。',
            code: 'decision: ACCEPT -> promote citation-lookup@1.2 (reversible snapshot retained)',
          },
        ],
      },
      rollback: {
        outcome: 'rollback',
        badge: '候选方案 B · 检出回归并自动回滚',
        title: '激进宽泛匹配补丁（验证拦截 → 安全回滚至 Skill v1.1）',
        versionAfter: 'Skill v1.1 (已安全回滚)',
        checks: [
          { name: '目标反馈用例召回', passed: true },
          { name: '历史回归用例 (19 / 24 · 检出误召回)', passed: false },
          { name: '引用精确度门禁 (>= 95%)', passed: false },
          { name: '延迟预算 (< 180ms)', passed: true },
        ],
        nodes: [
          {
            key: 'initial',
            label: '1 · 初始技能',
            summary: '同样从稳定的 Skill v1.1 快照出发，准备响应缩写词空召回反馈。',
            code: 'skill: citation-lookup@1.1 (baseline snapshot locked)',
          },
          {
            key: 'feedback',
            label: '2 · 反馈信号',
            summary: '收到相同的空召回反馈，尝试另一条更激进的模糊子串改写路径。',
            code: 'feedback: empty_recall on query="PEFT 低秩"',
          },
          {
            key: 'candidate',
            label: '3 · 候选修改',
            summary: '候选补丁直接放宽为单字符模糊匹配，虽覆盖了当前报错，但潜藏误匹配风险。',
            code: '- matchThreshold = 0.82\n+ matchThreshold = 0.25 // 过度放宽导致噪声混入',
          },
          {
            key: 'verify',
            label: '4 · 独立验证',
            summary: '独立验证器在历史回归集中检出 5 例无关论文误召回，精确度跌至 76%，立即触发红灯拦截！',
            code: 'verifier: FAIL · precision=0.76 (< 0.95) · 5 false-positive regressions',
          },
          {
            key: 'decision',
            label: '5 · 自动回滚',
            summary: '拒绝污染线上技能库，毫秒级原子回滚至 Skill v1.1，并将失败原因写入负样本经验池。',
            code: 'decision: ROLLBACK -> restore citation-lookup@1.1 · log negative_lesson',
          },
        ],
      },
    };
  }

  return {
    accept: {
      outcome: 'accept',
      badge: 'Candidate A · Passes Verification & Promoted',
      title: 'Bounded bilingual alias patch (Promotes Skill v1.1 → v1.2)',
      versionAfter: 'Skill v1.2 (Accepted)',
      checks: [
        { name: 'Target recall benchmark (94% → 98%)', passed: true },
        { name: 'Historical regression suite (24 / 24)', passed: true },
        { name: 'Bounded retry guard (maxRetries=2)', passed: true },
        { name: 'Latency budget (< 180ms)', passed: true },
      ],
      nodes: [
        {
          key: 'initial',
          label: '1 · Initial Skill',
          summary: 'Skill v1.1 relies on exact token matching and occasionally misses bilingual acronyms (e.g. LoRA / low-rank).',
          code: 'skill: citation-lookup@1.1\nmatchMode: "exact_token"',
        },
        {
          key: 'feedback',
          label: '2 · Feedback',
          summary: 'Runtime telemetry logs 3 zero-recall queries, triggering a scoped improvement proposal.',
          code: 'feedback: empty_recall on query="PEFT low-rank"\nsignal: recall_score=0.0 < 0.8',
        },
        {
          key: 'candidate',
          label: '3 · Candidate Edit',
          summary: 'Proposes a bounded 1-hop alias expansion patch with an explicit retry cap while snapshotting v1.1.',
          code: '- queryTokens = tokenize(q)\n+ queryTokens = expandAliases(tokenize(q), { maxHop: 1 })\n+ assert(retries <= 2)',
        },
        {
          key: 'verify',
          label: '4 · Verification',
          summary: 'An isolated verifier evaluates all 24 held-out regression tests and latency gates—all 4 checks pass.',
          code: 'verifier: 24/24 regression PASS · recall +4.2% · 0 side-effects',
        },
        {
          key: 'decision',
          label: '5 · Accept',
          summary: 'Promotes candidate atomically to Skill v1.2 while retaining the reversible v1.1 snapshot.',
          code: 'decision: ACCEPT -> promote citation-lookup@1.2',
        },
      ],
    },
    rollback: {
      outcome: 'rollback',
      badge: 'Candidate B · Regression Caught & Rolled Back',
      title: 'Overly permissive fuzzy patch (Blocked → Reverts to Skill v1.1)',
      versionAfter: 'Skill v1.1 (Rolled Back Safely)',
      checks: [
        { name: 'Target feedback query recall', passed: true },
        { name: 'Historical regression suite (19 / 24 · false positives)', passed: false },
        { name: 'Citation precision gate (>= 95%)', passed: false },
        { name: 'Latency budget (< 180ms)', passed: true },
      ],
      nodes: [
        {
          key: 'initial',
          label: '1 · Initial Skill',
          summary: 'Starts from the locked Skill v1.1 baseline snapshot before testing the candidate edit.',
          code: 'skill: citation-lookup@1.1 (baseline snapshot locked)',
        },
        {
          key: 'feedback',
          label: '2 · Feedback',
          summary: 'Receives the same zero-recall signal and explores an aggressive threshold-lowering edit.',
          code: 'feedback: empty_recall on query="PEFT low-rank"',
        },
        {
          key: 'candidate',
          label: '3 · Candidate Edit',
          summary: 'Drops similarity threshold to 0.25—fixing the single failure case at the cost of noisy matches.',
          code: '- matchThreshold = 0.82\n+ matchThreshold = 0.25 // introduces noisy false positives',
        },
        {
          key: 'verify',
          label: '4 · Verification',
          summary: 'Independent verifier catches 5 false-positive regressions (precision drops to 76%) and blocks promotion.',
          code: 'verifier: FAIL · precision=0.76 (< 0.95) · 5 regressions caught',
        },
        {
          key: 'decision',
          label: '5 · Rollback',
          summary: 'Atomically reverts to Skill v1.1 with zero production drift and records the failed hypothesis.',
          code: 'decision: ROLLBACK -> restore citation-lookup@1.1 · log negative_lesson',
        },
      ],
    },
  };
}
