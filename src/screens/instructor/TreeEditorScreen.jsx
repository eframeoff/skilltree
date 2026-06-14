import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useStore } from '../../context/StoreContext.jsx';
import EditorCanvas from '../../components/EditorCanvas.jsx';
import { PASS_LABEL } from '../../data/treeUtils.js';
import {
  BackIcon, PlusIcon, LinkIcon, TrashIcon, SettingsIcon, CloseIcon, ShareIcon, PencilIcon,
  BookIcon, VideoIcon, GradCapIcon,
} from '../../components/icons.jsx';

// Inspector field kit — one input voice everywhere (Figma-calm, no glow).
const field =
  'w-full rounded-lg border border-tunnel-line bg-bg-void px-3 py-2 text-sm text-ink-primary placeholder-ink-muted transition-colors focus:border-accent-plasma/60 focus:outline-none focus:ring-1 focus:ring-accent-plasma/25';
const label = 'mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted';

// Node types as a segmented control: shape language spelled out with the same
// monochrome SVG icons the canvas uses (no emoji in a pro tool).
const NODE_TYPES = [
  { value: 'test', label: 'Тест', Icon: BookIcon },
  { value: 'practice', label: 'Практика', Icon: VideoIcon },
  { value: 'exam', label: 'Зачёт', Icon: GradCapIcon },
];

function TypeSegments({ value, onChange }) {
  return (
    <div className="grid grid-cols-3 gap-1 rounded-xl border border-tunnel-line bg-bg-void p-1">
      {NODE_TYPES.map(({ value: v, label: l, Icon }) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          className={`flex flex-col items-center gap-1 rounded-lg py-2 text-[10px] font-semibold transition-colors ${
            value === v
              ? 'bg-accent-plasma/15 text-accent-plasma ring-1 ring-accent-plasma/40'
              : 'text-ink-muted hover:text-ink-secondary'
          }`}
        >
          <Icon className="w-4 h-4" />
          {l}
        </button>
      ))}
    </div>
  );
}

// ── Quiz editor (for 'test' nodes) ──────────────────────────────────────────
function QuizEditor({ tree, node, store }) {
  const quiz = node.quiz || [];
  const setQuiz = (q) => store.updateNode(tree.id, node.id, { quiz: q });
  const patchQ = (i, patch) => setQuiz(quiz.map((q, qi) => (qi === i ? { ...q, ...patch } : q)));

  return (
    <div>
      <span className={label}>Вопросы автотеста</span>
      <div className="space-y-3">
        {quiz.map((q, i) => (
          <div key={i} className="rounded-xl border border-tunnel-line bg-tunnel-bg p-2.5">
            <div className="mb-2 flex items-center gap-2">
              <span className="text-[11px] font-bold text-slate-500">#{i + 1}</span>
              <input className={field} value={q.q} placeholder="Текст вопроса"
                onChange={(e) => patchQ(i, { q: e.target.value })} />
              <button onClick={() => setQuiz(quiz.filter((_, qi) => qi !== i))}
                className="shrink-0 rounded-lg p-2 text-rose-400 active:scale-90" aria-label="Удалить вопрос">
                <TrashIcon className="w-4 h-4" />
              </button>
            </div>
            <textarea className={`${field} min-h-[64px]`} value={q.options.join('\n')}
              placeholder={'Варианты ответа\n(каждый с новой строки)'}
              onChange={(e) => {
                const options = e.target.value.split('\n');
                patchQ(i, { options, answer: Math.min(q.answer, Math.max(0, options.length - 1)) });
              }} />
            <div className="mt-2 flex items-center gap-2">
              <span className="text-[11px] text-slate-400">Правильный:</span>
              <select className={`${field} !w-auto`} value={q.answer}
                onChange={(e) => patchQ(i, { answer: Number(e.target.value) })}>
                {q.options.map((opt, oi) => (
                  <option key={oi} value={oi}>{oi + 1}. {opt.slice(0, 30) || '—'}</option>
                ))}
              </select>
            </div>
          </div>
        ))}
      </div>
      <button
        onClick={() => setQuiz([...quiz, { q: '', options: ['Вариант 1', 'Вариант 2'], answer: 0 }])}
        className="mt-2 flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-tunnel-line py-2 text-xs text-skill-available active:scale-95">
        <PlusIcon className="w-4 h-4" /> Добавить вопрос
      </button>
    </div>
  );
}

// ── Selected-node inspector ─────────────────────────────────────────────────
function NodeInspector({ tree, node, store, onDelete }) {
  const patch = (p) => store.updateNode(tree.id, node.id, p);
  const prereqTitle = (id) => tree.nodes.find((n) => n.id === id)?.title || id;

  return (
    <div className="space-y-4">
      <div>
        <span className={label}>Название навыка</span>
        <input className={field} value={node.title} onChange={(e) => patch({ title: e.target.value })} />
      </div>

      <div>
        <span className={label}>Тип узла</span>
        <TypeSegments value={node.type} onChange={(type) => patch({ type })} />
      </div>
      <div>
        <span className={label}>Уровень</span>
        <select className={field} value={node.level} onChange={(e) => patch({ level: Number(e.target.value) })}>
          {tree.levels.map((l) => <option key={l.level} value={l.level}>{l.level} · {l.label}</option>)}
        </select>
      </div>
      <p className="rounded-lg bg-tunnel-bg px-3 py-2 text-[11px] text-slate-400">
        Условие сдачи: {PASS_LABEL[node.type]}
      </p>

      <div>
        <span className={label}>Описание</span>
        <textarea className={`${field} min-h-[72px]`} value={node.description || ''}
          placeholder="Что осваивает ученик в этом узле…"
          onChange={(e) => patch({ description: e.target.value })} />
      </div>

      <div>
        <span className={label}>Шаги инструкции (по строке на шаг)</span>
        <textarea className={`${field} min-h-[72px]`} value={(node.steps || []).join('\n')}
          placeholder={'1-я строка — первый шаг\n2-я строка — второй шаг…'}
          onChange={(e) => patch({ steps: e.target.value.split('\n').filter((s) => s.trim()) })} />
      </div>

      <label className="flex items-center justify-between rounded-xl bg-tunnel-bg px-3 py-2.5">
        <span className="text-sm text-slate-200">Side-quest (не блокирует прогресс)</span>
        <input type="checkbox" checked={!!node.optional}
          onChange={(e) => patch({ optional: e.target.checked || undefined })}
          className="h-4 w-4 accent-accent-violet" />
      </label>

      {node.prereqs.length > 0 && (
        <div>
          <span className={label}>Открывается после</span>
          <div className="flex flex-wrap gap-1.5">
            {node.prereqs.map((p) => (
              <span key={p} className="flex items-center gap-1 rounded-full bg-tunnel-bg px-2.5 py-1 text-xs text-slate-300">
                {prereqTitle(p)}
                <button onClick={() => store.toggleEdge(tree.id, p, node.id)}
                  className="text-slate-500 hover:text-rose-400" aria-label="Убрать связь">
                  <CloseIcon className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      {node.type === 'test' && <QuizEditor tree={tree} node={node} store={store} />}

      <button onClick={onDelete}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/50 py-2.5 text-sm font-medium text-rose-300 active:scale-95">
        <TrashIcon className="w-4 h-4" /> Удалить узел
      </button>
    </div>
  );
}

// ── Tree-level settings inspector ───────────────────────────────────────────
function TreeInspector({ tree, store, studentsCount, onCopyInvite, onDeleteTree }) {
  const patch = (p) => store.updateTree(tree.id, p);

  return (
    <div className="space-y-4">
      <div>
        <span className={label}>Название дерева</span>
        <input className={field} value={tree.title} placeholder="Например: Гитара с нуля"
          onChange={(e) => patch({ title: e.target.value })} />
      </div>

      <div className="grid grid-cols-[64px,1fr] gap-3">
        <div>
          <span className={label}>Эмодзи</span>
          <input className={`${field} text-center text-lg`} value={tree.emoji} maxLength={4}
            onChange={(e) => patch({ emoji: e.target.value })} />
        </div>
        <div>
          <span className={label}>Категория</span>
          <input className={field} value={tree.category} onChange={(e) => patch({ category: e.target.value })} />
        </div>
      </div>

      <div>
        <span className={label}>Описание программы</span>
        <textarea className={`${field} min-h-[80px]`} value={tree.description}
          placeholder="Чему научится ученик, для кого программа…"
          onChange={(e) => patch({ description: e.target.value })} />
      </div>

      <div>
        <span className={label}>Уровни (открываются последовательно)</span>
        <div className="space-y-2">
          {tree.levels.map((lv) => (
            <div key={lv.level} className="flex items-center gap-2">
              <span className="w-5 text-center font-mono text-xs text-slate-500">{lv.level}</span>
              <input className={field} value={lv.label}
                onChange={(e) => store.updateLevel(tree.id, lv.level, { label: e.target.value })} />
              {/* Round colour swatch (the native picker stays one tap away) */}
              <input type="color" value={lv.color}
                onChange={(e) => store.updateLevel(tree.id, lv.level, { color: e.target.value })}
                title="Цвет уровня"
                className="h-9 w-10 shrink-0 cursor-pointer rounded-lg border border-tunnel-line bg-bg-void p-1.5
                           [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:rounded-full [&::-webkit-color-swatch]:border-none
                           [&::-moz-color-swatch]:rounded-full [&::-moz-color-swatch]:border-none" />
            </div>
          ))}
        </div>
        <button onClick={() => store.addLevel(tree.id)}
          className="mt-2 flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-tunnel-line py-2 text-xs text-skill-available active:scale-95">
          <PlusIcon className="w-4 h-4" /> Добавить уровень
        </button>
      </div>

      <div className="rounded-xl bg-tunnel-bg p-3 text-xs text-slate-400">
        <div className="mb-1 font-semibold text-slate-300">Статистика</div>
        {tree.nodes.length} узлов · {tree.nodes.filter((n) => n.type === 'exam').length} зачётов · {studentsCount} учеников
      </div>

      <button onClick={onCopyInvite}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-tunnel-line py-2.5 text-sm text-skill-available active:scale-95">
        <ShareIcon className="w-4 h-4" /> Скопировать инвайт-ссылку
      </button>

      <button onClick={onDeleteTree}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/50 py-2.5 text-sm font-medium text-rose-300 active:scale-95">
        <TrashIcon className="w-4 h-4" /> Удалить дерево
      </button>
    </div>
  );
}

// ── The no-code builder screen ──────────────────────────────────────────────
export default function TreeEditorScreen() {
  const { treeId } = useParams();
  const { user } = useAuth();
  const store = useStore();
  const navigate = useNavigate();
  const apiRef = useRef(null);

  const [selectedId, setSelectedId] = useState(null);
  const [connectMode, setConnectMode] = useState(false);
  const [connectFrom, setConnectFrom] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const tree = store.tree(treeId);
  if (!tree || tree.authorId !== user.id) {
    return <div className="p-6 text-sm text-slate-400">Дерево не найдено или принадлежит другому автору.</div>;
  }

  const selectedNode = tree.nodes.find((n) => n.id === selectedId) || null;
  const studentsCount = store.studentsOnTree(treeId).length;
  const flash = (m) => { setToast(m); setTimeout(() => setToast(null), 1800); };

  const handleNodeClick = (id) => {
    if (!connectMode) { setSelectedId(id); return; }
    if (!connectFrom) { setConnectFrom(id); return; }
    if (connectFrom === id) { setConnectFrom(null); return; }
    const ok = store.toggleEdge(treeId, connectFrom, id);
    flash(ok ? '🔗 Связь обновлена' : '⚠ Так нельзя — получится цикл');
    setConnectFrom(null);
  };

  const handleAddNode = () => {
    const at = apiRef.current?.center() || { x: 400, y: 400 };
    const level = selectedNode?.level ?? tree.levels[0]?.level ?? 1;
    const id = store.addNode(treeId, { level, x: at.x, y: at.y });
    setConnectMode(false);
    setSelectedId(id);
  };

  const handleDeleteNode = () => {
    store.deleteNode(treeId, selectedId);
    setSelectedId(null);
    flash('🗑 Узел удалён');
  };

  const handleDeleteTree = () => {
    const warn = studentsCount > 0 ? ` Прогресс ${studentsCount} учеников будет потерян.` : '';
    if (!window.confirm(`Удалить дерево «${tree.title}»?${warn} Это действие необратимо.`)) return;
    store.deleteTree(treeId);
    navigate('/coach/trees');
  };

  const togglePublish = () => {
    if (tree.status === 'draft' && tree.nodes.length === 0) {
      flash('⚠ Добавьте хотя бы один узел перед публикацией');
      return;
    }
    store.updateTree(treeId, { status: tree.status === 'published' ? 'draft' : 'published' });
    flash(tree.status === 'published' ? '📦 Дерево скрыто в черновики' : '🚀 Дерево опубликовано в каталоге');
  };

  const copyInvite = () => {
    const url = `${window.location.origin}${window.location.pathname}#/join/${treeId}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(
        () => flash('🔗 Инвайт-ссылка скопирована'),
        () => flash(url)
      );
    } else flash(url);
  };

  const panelVisibleMobile = !!selectedNode || settingsOpen;

  return (
    <div className="flex h-full flex-col">
      {/* Top bar */}
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-tunnel-line bg-tunnel-panel px-3 py-2">
        <button onClick={() => navigate('/coach/trees')} className="text-slate-300 active:scale-90" aria-label="К списку деревьев">
          <BackIcon className="w-5 h-5" />
        </button>
        <span className="text-lg">{tree.emoji}</span>
        <div className="relative min-w-0 flex-1">
          <input
            value={tree.title}
            onChange={(e) => store.updateTree(treeId, { title: e.target.value })}
            placeholder="Название дерева…"
            title="Название дерева — кликните, чтобы изменить"
            className="w-full rounded-lg border border-tunnel-line bg-bg-void px-2 py-1.5 pr-8 text-sm font-bold text-ink-primary placeholder-ink-muted transition-colors focus:border-accent-plasma/60 focus:outline-none focus:ring-1 focus:ring-accent-plasma/25"
          />
          <PencilIcon className="pointer-events-none absolute right-2 top-1/2 w-3.5 h-3.5 -translate-y-1/2 text-slate-500" />
        </div>
        <span className={`hidden rounded-full px-2 py-0.5 text-[10px] font-semibold sm:inline ${
          tree.status === 'published' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-600/30 text-slate-300'
        }`}>
          {tree.status === 'published' ? 'опубликовано' : 'черновик'}
        </span>
        <button onClick={copyInvite} aria-label="Инвайт-ссылка"
          className="rounded-xl border border-tunnel-line p-2 text-skill-available active:scale-90">
          <LinkIcon className="w-4 h-4" />
        </button>
        <button onClick={togglePublish}
          className={`rounded-xl px-3 py-2 text-xs font-bold active:scale-95 ${
            tree.status === 'published'
              ? 'border border-tunnel-line text-slate-300'
              : 'bg-skill-gold text-black'
          }`}>
          {tree.status === 'published' ? 'В черновик' : 'Опубликовать'}
        </button>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {/* Canvas */}
        <div className="relative min-w-0 flex-1">
          <EditorCanvas
            tree={tree}
            selectedId={selectedId}
            connectFrom={connectFrom}
            onNodeClick={handleNodeClick}
            onBackgroundClick={() => { setSelectedId(null); setConnectFrom(null); }}
            onMoveNode={(id, x, y) => store.updateNode(treeId, id, { x, y })}
            apiRef={apiRef}
          />

          {/* Floating toolbar */}
          <div className="absolute left-3 top-3 z-30 flex items-center gap-2">
            <button onClick={handleAddNode}
              className="flex items-center gap-1 rounded-xl bg-skill-available px-3 py-2 text-xs font-bold text-black shadow-lg active:scale-95">
              <PlusIcon className="w-4 h-4" /> Узел
            </button>
            <button
              onClick={() => { setConnectMode((c) => !c); setConnectFrom(null); }}
              className={`flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold shadow-lg active:scale-95 ${
                connectMode ? 'bg-warning text-black' : 'glass border border-tunnel-line text-white'
              }`}>
              <LinkIcon className="w-4 h-4" /> Связи
            </button>
            <button onClick={() => { setSettingsOpen(true); setSelectedId(null); }}
              className="rounded-xl glass border border-tunnel-line p-2 text-white shadow-lg active:scale-90 lg:hidden"
              aria-label="Настройки дерева">
              <SettingsIcon className="w-4 h-4" />
            </button>
          </div>

          {connectMode && (
            <div className="absolute left-1/2 top-3 z-30 -translate-x-1/2 rounded-full bg-warning/90 px-3 py-1.5 text-[11px] font-semibold text-black shadow-lg">
              {connectFrom
                ? 'Теперь кликните узел, который ОТКРЫВАЕТСЯ после него'
                : 'Кликните узел-пререквизит (повторный клик по паре удаляет связь)'}
            </div>
          )}
        </div>

        {/* Inspector: bottom sheet < lg, side panel ≥ lg */}
        <div className={`${panelVisibleMobile ? 'absolute' : 'hidden'} inset-x-0 bottom-0 z-40 max-h-[62%] overflow-y-auto rounded-t-sheet border-t border-tunnel-line bg-tunnel-panel
                         lg:static lg:block lg:max-h-none lg:w-[360px] lg:shrink-0 lg:overflow-y-auto lg:rounded-none lg:border-l lg:border-t-0`}>
          <div className="flex items-center justify-between px-4 pt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              {selectedNode ? 'Узел' : 'Настройки дерева'}
            </h3>
            <button onClick={() => { setSelectedId(null); setSettingsOpen(false); }}
              className="rounded-full p-1.5 text-slate-400 active:scale-90 lg:hidden" aria-label="Закрыть панель">
              <CloseIcon className="w-4 h-4" />
            </button>
          </div>
          <div className="p-4">
            {selectedNode ? (
              <NodeInspector tree={tree} node={selectedNode} store={store} onDelete={handleDeleteNode} />
            ) : (
              <TreeInspector tree={tree} store={store} studentsCount={studentsCount}
                onCopyInvite={copyInvite} onDeleteTree={handleDeleteTree} />
            )}
          </div>
        </div>
      </div>

      {toast && (
        <div className="glass fixed bottom-20 left-1/2 z-[60] -translate-x-1/2 rounded-full border border-white/10 px-4 py-2 text-sm text-ink-primary shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
