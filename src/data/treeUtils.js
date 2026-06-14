// =============================================================================
// Pure helpers over a TREE DEFINITION + per-student progress map.
// A tree definition is a plain serializable object (what the no-code builder
// edits and what the future API will store):
//
//   {
//     id, title, category, emoji, color, description,
//     authorId, status: 'draft' | 'published',
//     levels: [{ level, label, color }],
//     nodes:  [{ id, type, title, level, x, y, prereqs: [ids],
//                description, steps?: [..], quiz?: [{q, options, answer}],
//                optional?: bool }],
//   }
//
// Node type → pass criterion: 'test' (auto-checked quiz/theory) ·
// 'practice' (video draft, coach approves) · 'exam' (video, graded 1–5★).
// =============================================================================

export const uid = (prefix) => `${prefix}-${Math.random().toString(36).slice(2, 9)}`;

export const LEVEL_PALETTE = ['#36C26E', '#FFB020', '#2DD4FF', '#7C5CFF', '#FF4D6D', '#FFD23F'];
export const levelColor = (i) => LEVEL_PALETTE[i % LEVEL_PALETTE.length];

export const TYPE_LABEL = { test: 'Теория / тест', practice: 'Практика', exam: 'Зачёт' };
export const PASS_LABEL = {
  test: 'Автотест: проходится в приложении',
  practice: 'Видео практики: тренер принимает с оценкой 1–5★',
  exam: 'Видео-экзамен: оценка 1–5★',
};

// ── Derived structure ───────────────────────────────────────────────────────

export const treeEdges = (tree) =>
  tree.nodes.flatMap((n) => n.prereqs.map((p) => ({ from: p, to: n.id })));

// Canvas extents derived from node positions (padding for labels/level bands).
export function treeCanvas(tree) {
  if (!tree.nodes.length) return { w: 1600, h: 1200 };
  const xs = tree.nodes.map((n) => n.x);
  const ys = tree.nodes.map((n) => n.y);
  return { w: Math.max(...xs) + 480, h: Math.max(...ys) + 280 };
}

// Required (non-optional) exams per level — completing them "masters" a level.
export function requiredExams(tree) {
  const map = {};
  for (const lv of tree.levels) {
    map[lv.level] = tree.nodes
      .filter((n) => n.level === lv.level && n.type === 'exam' && !n.optional)
      .map((n) => n.id);
  }
  return map;
}

export const sortedLevels = (tree) => [...tree.levels].sort((a, b) => a.level - b.level);

// ── Progress derivation ─────────────────────────────────────────────────────
// `prog` holds only FACTS: { nodeId: { status: 'completed'|'in_progress', rating? } }.
// Everything else ('available' / 'locked') is derived here on every read, so a
// coach editing a tree instantly re-flows every student's unlock state.

export function levelMastery(tree, prog = {}) {
  const req = requiredExams(tree);
  const map = {};
  for (const lv of tree.levels) {
    const r = req[lv.level] || [];
    map[lv.level] = r.length > 0 && r.every((id) => prog[id]?.status === 'completed');
  }
  return map;
}

// Unlock rule (single pass): a node becomes 'available' when all prereqs are
// completed AND its level gate is open (previous level mastered; first level
// has no gate). Mastery depends only on completed nodes, which this pass never
// changes, so one pass is sufficient.
export function recomputeProgress(tree, prog = {}) {
  const next = { ...prog };
  const mastery = levelMastery(tree, next);
  const levels = sortedLevels(tree);
  const gateOpen = {};
  levels.forEach((lv, i) => {
    gateOpen[lv.level] = i === 0 ? true : mastery[levels[i - 1].level];
  });
  for (const n of tree.nodes) {
    const cur = next[n.id]?.status;
    if (cur === 'completed' || cur === 'in_progress') continue;
    const prereqsOk = n.prereqs.every((p) => next[p]?.status === 'completed');
    const unlocked = prereqsOk && (gateOpen[n.level] ?? true);
    next[n.id] = { ...(next[n.id] || {}), status: unlocked ? 'available' : 'locked' };
  }
  return next;
}

// Tree nodes enriched with one student's derived status + rating.
export function enrichNodes(tree, prog = {}) {
  const full = recomputeProgress(tree, prog);
  return tree.nodes.map((n) => ({
    ...n,
    status: full[n.id]?.status || 'locked',
    rating: full[n.id]?.rating ?? null,
  }));
}

// Aggregate stats for one (student, tree) pair — drives dashboards.
export function treeStats(tree, prog = {}, videos = [], studentId = null) {
  const nodes = enrichNodes(tree, prog);
  const total = nodes.length;
  const completed = nodes.filter((n) => n.status === 'completed').length;
  const exams = nodes.filter((n) => n.type === 'exam');
  const examsPassed = exams.filter((n) => n.status === 'completed').length;
  const stars = nodes.reduce((sum, n) => sum + (n.rating || 0), 0);
  const pendingReview = videos.filter(
    (v) => v.treeId === tree.id && (!studentId || v.studentId === studentId) && v.status === 'pending'
  ).length;

  const mastery = levelMastery(tree, recomputeProgress(tree, prog));
  const levels = sortedLevels(tree);
  const levelsMastered = Object.values(mastery).filter(Boolean).length;
  let levelMeta = levels[levels.length - 1] || { level: 1, label: '', color: '#2DD4FF' };
  for (const lv of levels) { if (!mastery[lv.level]) { levelMeta = lv; break; } }
  const levelNodes = nodes.filter((n) => n.level === levelMeta.level);
  const levelDone = levelNodes.filter((n) => n.status === 'completed').length;

  return {
    completed,
    total,
    percent: total ? Math.round((completed / total) * 100) : 0,
    examsPassed,
    examsTotal: exams.length,
    stars,
    pendingReview,
    level: levelMeta.level,
    levelLabel: levelMeta.label,
    levelColor: levelMeta.color,
    levelPercent: levelNodes.length ? Math.round((levelDone / levelNodes.length) * 100) : 0,
    levelsMastered,
    levelCount: levels.length,
  };
}

// ── Builder factories / invariants ──────────────────────────────────────────

export function createTreeDef(authorId) {
  return {
    id: uid('tree'),
    title: 'Новое дерево навыков',
    category: 'Без категории',
    emoji: '🌳',
    color: '#2DD4FF',
    description: '',
    authorId,
    status: 'draft',
    levels: [{ level: 1, label: 'УРОВЕНЬ 1', color: levelColor(0) }],
    nodes: [],
  };
}

export function createNodeDef({ level = 1, x = 400, y = 400, type = 'practice' } = {}) {
  return {
    id: uid('node'),
    type,
    title: 'Новый навык',
    level,
    x,
    y,
    prereqs: [],
    description: '',
  };
}

// Would adding `prereqId` as a prerequisite of `nodeId` create a cycle?
// (True when nodeId is already an ancestor of prereqId.)
export function wouldCycle(tree, prereqId, nodeId) {
  const byId = Object.fromEntries(tree.nodes.map((n) => [n.id, n]));
  const seen = new Set();
  const stack = [prereqId];
  while (stack.length) {
    const cur = stack.pop();
    if (cur === nodeId) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    for (const p of byId[cur]?.prereqs || []) stack.push(p);
  }
  return false;
}
