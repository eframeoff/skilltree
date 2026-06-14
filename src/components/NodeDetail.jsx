import { useState } from 'react';
import VideoPlayerPlaceholder from './VideoPlayerPlaceholder.jsx';
import ContextChat from './ContextChat.jsx';
import StarRating from './StarRating.jsx';
import { StatusPill, btn } from './ui.jsx';
import {
  BackIcon, BookIcon, GradCapIcon, VideoIcon, ChatIcon, PlusIcon, LockIcon, CheckIcon, ClockIcon,
} from './icons.jsx';

const TYPE_LABEL = { test: 'Теория', practice: 'Практика', exam: 'Зачёт' };
const TYPE_ICON = { test: BookIcon, practice: VideoIcon, exam: GradCapIcon };
const STATUS_BADGE = {
  locked:      { text: 'Заблокировано', cls: 'bg-skill-locked/30 text-ink-secondary ring-1 ring-white/10' },
  available:   { text: 'Доступно',      cls: 'bg-accent-plasma/15 text-accent-plasma ring-1 ring-accent-plasma/30' },
  in_progress: { text: 'На проверке',   cls: 'bg-warning/15 text-warning ring-1 ring-warning/30' },
  completed:   { text: 'Пройдено',      cls: 'bg-skill-gold/15 text-skill-gold ring-1 ring-skill-gold/30' },
};

// Fallback instruction steps when the author hasn't written custom ones.
const DEFAULT_STEPS = [
  'Изучите видео-инструкцию и описание навыка.',
  'Повторите элемент медленно, контролируя каждое движение.',
  'Доведите выполнение до уверенного темпа.',
  'Запишите попытку на видео и отправьте тренеру.',
];

// Auto-checked quiz for 'test' nodes — the in-app «срез знаний».
function QuizBlock({ node, onPass }) {
  const quiz = node.quiz || [];
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null); // null | 'fail'
  const done = node.status === 'completed';

  if (done) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-success/30 bg-success/10 p-3 text-sm text-success">
        <CheckIcon className="w-4 h-4" /> Тест пройден — узел зачтён.
      </div>
    );
  }
  if (node.status === 'locked') {
    return (
      <div className="flex items-center gap-2 rounded-xl bg-bg-surface p-3 text-sm text-ink-secondary ring-1 ring-white/5">
        <LockIcon className="w-4 h-4" /> Сначала откройте этот узел.
      </div>
    );
  }

  // Theory node without a quiz: a simple self-check confirmation.
  if (!quiz.length) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-ink-primary/90">Изучите теорию во вкладке «Теория», затем отметьте узел пройденным.</p>
        <button onClick={onPass} className={`${btn.primary} w-full py-3`}>
          <CheckIcon className="w-4 h-4" /> Отметить изученным
        </button>
      </div>
    );
  }

  const submit = () => {
    const allCorrect = quiz.every((q, i) => answers[i] === q.answer);
    if (allCorrect) onPass();
    else setResult('fail');
  };

  return (
    <div className="space-y-4">
      {quiz.map((q, qi) => (
        <div key={qi} className="rounded-xl bg-bg-surface p-3 ring-1 ring-white/5">
          <div className="mb-2 text-sm font-semibold text-ink-primary">{qi + 1}. {q.q}</div>
          <div className="space-y-1.5">
            {q.options.map((opt, oi) => (
              <label key={oi}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
                  answers[qi] === oi
                    ? 'border-accent-plasma bg-accent-plasma/10 text-ink-primary'
                    : 'border-tunnel-line text-ink-secondary hover:border-accent-plasma/30'
                }`}>
                <input type="radio" name={`q-${node.id}-${qi}`} className="accent-accent-plasma"
                  checked={answers[qi] === oi}
                  onChange={() => { setAnswers((a) => ({ ...a, [qi]: oi })); setResult(null); }} />
                {opt}
              </label>
            ))}
          </div>
        </div>
      ))}
      {result === 'fail' && (
        <div className="rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-rose-300">
          Есть ошибки — перечитайте теорию и попробуйте ещё раз.
        </div>
      )}
      <button onClick={submit}
        disabled={Object.keys(answers).length < quiz.length}
        className={`${btn.gold} w-full py-3 disabled:opacity-40 disabled:shadow-none`}>
        Проверить ответы
      </button>
    </div>
  );
}

// Full-screen (mobile) / right-drawer (desktop) view for one tree node.
// Tabs: description, theory/video instruction, attempt-or-quiz, node chat.
export default function NodeDetail({
  node, videos, messages, viewerRole = 'student', prereqTitles = [],
  onClose, onSend, onPlay, onUpload, onQuizPass, onToggleComp, onAccept, onReject,
}) {
  const [tab, setTab] = useState('about');
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  if (!node) return null;

  const isInstructor = viewerRole === 'instructor';
  const isVideoNode = node.type !== 'test';
  const examVideo = videos.find((v) => v.type === 'exam');
  const drafts = videos.filter((v) => v.type === 'practice');
  const hasPending = videos.some((v) => v.status === 'pending');
  // "Best attempt" = approved exam if present, else latest draft.
  const bestAttempt =
    videos.find((v) => v.type === 'exam' && v.status === 'approved') ||
    examVideo || drafts[drafts.length - 1] || null;
  const badge = STATUS_BADGE[node.status];
  const chatAllowed = node.status !== 'locked';
  const steps = node.steps?.length ? node.steps : DEFAULT_STEPS;
  const pendingVideo = videos.find((v) => v.status === 'pending');
  const TypeIcon = TYPE_ICON[node.type] || BookIcon;

  // Coach review controls — live in the «Попытка» tab, right under the video:
  // accept with a 1–5★ grade, or reject with a reason that goes to the node chat.
  const coachReview = isInstructor && pendingVideo ? (
    <div className="space-y-3 rounded-xl border border-warning/40 bg-warning/10 p-3">
      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-warning">
        Проверка попытки · {pendingVideo.type === 'exam' ? 'зачёт' : 'практика'}
      </div>
      {!rejecting ? (
        <>
          <div className="flex items-center justify-between">
            <span className="text-sm text-ink-primary/90">Принять с оценкой</span>
            <StarRating value={0} onRate={(s) => onAccept?.(pendingVideo.id, s)} />
          </div>
          <button onClick={() => setRejecting(true)}
            className="w-full rounded-lg border border-danger/50 py-2 text-sm font-medium text-rose-300 transition hover:bg-danger/10 active:scale-95">
            Отклонить попытку
          </button>
        </>
      ) : (
        <>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            autoFocus
            placeholder="Причина отказа — ученик сразу увидит её в чате этого узла…"
            className="min-h-[72px] w-full rounded-xl border border-tunnel-line bg-bg-void px-3 py-2 text-sm text-ink-primary placeholder-ink-muted focus:border-rose-400 focus:outline-none"
          />
          <div className="flex gap-2">
            <button
              disabled={!reason.trim()}
              onClick={() => { onReject?.(pendingVideo.id, reason.trim()); setRejecting(false); setReason(''); }}
              className="flex-1 rounded-lg bg-danger py-2 text-sm font-bold text-white transition active:scale-95 disabled:opacity-40">
              Отклонить и отправить в чат
            </button>
            <button onClick={() => { setRejecting(false); setReason(''); }}
              className="rounded-lg border border-tunnel-line px-3 py-2 text-sm text-ink-secondary transition active:scale-95">
              Отмена
            </button>
          </div>
        </>
      )}
    </div>
  ) : null;

  const TABS = [
    { key: 'about',   label: 'Описание',   icon: BookIcon },
    { key: 'guide',   label: isVideoNode ? 'Инструкция' : 'Теория', icon: GradCapIcon },
    { key: 'attempt', label: isVideoNode ? 'Попытка' : 'Тест', icon: VideoIcon },
    { key: 'chat',    label: 'Чат',        icon: ChatIcon },
  ];

  return (
    <div className="absolute inset-0 z-50 flex flex-col bg-tunnel-bg lg:left-auto lg:w-[460px] lg:border-l lg:border-tunnel-line lg:shadow-2xl">
      {/* Header */}
      <header className="shrink-0 border-b border-tunnel-line bg-tunnel-panel px-4 pb-3 pt-3">
        <div className="flex items-center gap-2">
          <button onClick={onClose} className="text-ink-secondary transition hover:text-ink-primary active:scale-90" aria-label="Закрыть"><BackIcon /></button>
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-white/5 text-ink-secondary ring-1 ring-white/10">
            <TypeIcon className="w-3.5 h-3.5" />
          </span>
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
            {badge.text} · {TYPE_LABEL[node.type]}
          </span>
          {node.optional && (
            <span className="rounded-full bg-accent-violet/15 px-2 py-0.5 text-[10px] font-semibold text-accent-violet ring-1 ring-accent-violet/30">
              side-quest
            </span>
          )}
        </div>
        <h1 className="mt-2 font-display text-lg font-bold text-ink-primary">{node.title}</h1>
      </header>

      {/* Tabs */}
      <nav className="flex shrink-0 border-b border-tunnel-line bg-tunnel-panel">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => setTab(key)}
            className={`flex flex-1 flex-col items-center gap-0.5 border-b-2 py-2 text-[10px] font-medium transition-colors ${
              tab === key
                ? 'border-accent-plasma text-accent-plasma'
                : 'border-transparent text-ink-muted hover:text-ink-secondary'
            }`}>
            <Icon className="w-5 h-5" /> {label}
          </button>
        ))}
      </nav>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto no-scrollbar p-4">
        {/* ───── Описание ───── */}
        {tab === 'about' && (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-ink-primary/90">{node.description}</p>

            {prereqTitles.length > 0 && (
              <div>
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">Требуется до этого</div>
                <div className="flex flex-wrap gap-2">
                  {prereqTitles.map((t) => (
                    <span key={t} className="rounded-full bg-bg-surface px-2.5 py-1 text-xs text-ink-secondary ring-1 ring-white/5">{t}</span>
                  ))}
                </div>
              </div>
            )}

            {node.type === 'exam' && node.status === 'completed' && (
              <div className="flex items-center justify-between rounded-xl bg-bg-surface p-3 ring-1 ring-skill-gold/20">
                <span className="text-sm text-ink-secondary">Оценка тренера</span>
                <StarRating value={node.rating || 0} />
              </div>
            )}

            {/* Coach: jump to the attempt tab where review happens */}
            {isInstructor && pendingVideo && (
              <button onClick={() => setTab('attempt')}
                className="flex w-full items-center justify-between rounded-xl border border-warning/40 bg-warning/10 p-3 text-left transition hover:bg-warning/15 active:scale-[0.98]">
                <span className="flex items-center gap-1.5 text-sm text-warning"><ClockIcon className="w-4 h-4" /> Попытка ждёт проверки</span>
                <span className="text-sm font-bold text-warning">Смотреть и оценить →</span>
              </button>
            )}

            {/* Student actions */}
            {!isInstructor && node.status !== 'locked' && isVideoNode && (
              hasPending ? (
                <div className="flex items-center gap-2 rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm text-warning">
                  <ClockIcon className="w-4 h-4 shrink-0" /> Видео отправлено — ждёт проверки тренера. Подсказки появятся в чате.
                </div>
              ) : (
                <div className="flex gap-2">
                  {node.type === 'practice' && node.status !== 'completed' && (
                    <button onClick={() => onUpload?.('practice')}
                      className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-accent-plasma/40 bg-bg-surface py-3 text-sm font-medium text-accent-plasma transition hover:bg-accent-plasma/10 active:scale-95">
                      <PlusIcon className="w-4 h-4" /> Загрузить черновик
                    </button>
                  )}
                  {node.type === 'exam' && node.status !== 'completed' && (
                    <button onClick={() => onUpload?.('exam')} className={`${btn.gold} flex-1 py-3`}>
                      <PlusIcon className="w-4 h-4" /> Отправить зачёт
                    </button>
                  )}
                </div>
              )
            )}
            {!isInstructor && node.type === 'test' && node.status === 'available' && (
              <button onClick={() => setTab('attempt')} className={`${btn.primary} w-full py-3`}>
                Пройти тест
              </button>
            )}
          </div>
        )}

        {/* ───── Теория / видео-инструкция автора ───── */}
        {tab === 'guide' && (
          <div className="space-y-4">
            <VideoPlayerPlaceholder thumb="#1e3a8a" label="Инструкция тренера" duration="2:30"
              onPlay={() => onPlay?.({ label: 'Видео-инструкция', duration: '2:30' })} />
            <div>
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">Как выполнять</div>
              <ol className="space-y-2">
                {steps.map((s, i) => (
                  <li key={i} className="flex gap-3 text-sm text-ink-primary/90">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-plasma/15 text-xs font-bold text-accent-plasma ring-1 ring-accent-plasma/30">{i + 1}</span>
                    {s}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}

        {/* ───── Тест (для теории) / лучшая попытка (для видео-узлов) ───── */}
        {tab === 'attempt' && !isVideoNode && (
          <QuizBlock node={node} onPass={() => onQuizPass?.()} />
        )}
        {tab === 'attempt' && isVideoNode && (
          <div className="space-y-4">
            {bestAttempt ? (
              <>
                <div>
                  <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                    {pendingVideo ? 'Попытка на проверке' : 'Лучшая попытка'}
                  </div>
                  <VideoPlayerPlaceholder thumb={bestAttempt.thumb}
                    label={bestAttempt.type === 'exam' ? 'Зачёт' : 'Практика'}
                    duration={bestAttempt.duration} onPlay={() => onPlay?.(bestAttempt)} />
                  <div className="mt-2 flex items-center justify-between">
                    <StatusPill status={bestAttempt.status} />
                    {bestAttempt.rating > 0 && <StarRating value={bestAttempt.rating} size="w-4 h-4" />}
                  </div>
                  <div className="mt-3">{coachReview}</div>
                  {bestAttempt.feedback && <p className="mt-2 text-xs italic text-ink-secondary">«{bestAttempt.feedback}»</p>}
                  {bestAttempt.status === 'approved' && !isInstructor && (
                    <label className="mt-3 flex cursor-pointer items-center justify-between rounded-xl bg-bg-surface p-3 ring-1 ring-white/5">
                      <span className="text-sm text-ink-primary/90">⭐ В подборку лучших</span>
                      <input type="checkbox" checked={!!bestAttempt.compilation_ready}
                        onChange={() => onToggleComp?.(bestAttempt.id)} className="h-5 w-5 accent-skill-gold" />
                    </label>
                  )}
                </div>

                {drafts.length > 1 && (
                  <div>
                    <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">Все черновики ({drafts.length})</div>
                    <div className="grid grid-cols-2 gap-2">
                      {drafts.map((d) => (
                        <VideoPlayerPlaceholder key={d.id} thumb={d.thumb} label={d.label} duration={d.duration} onPlay={() => onPlay?.(d)} />
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-col items-center gap-3 py-10 text-center">
                <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-bg-surface ring-1 ring-white/5">
                  <VideoIcon className="w-8 h-8 text-ink-muted" />
                </span>
                <p className="text-sm text-ink-secondary">
                  {isInstructor ? 'Ученик ещё не загрузил попытку.' : 'Вы ещё не загружали видео сюда.'}
                </p>
                {!isInstructor && node.status !== 'locked' && (
                  <button onClick={() => onUpload?.(node.type === 'exam' ? 'exam' : 'practice')}
                    className={`${btn.gold} !py-2.5`}>
                    <PlusIcon className="w-4 h-4" /> Загрузить
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* ───── Чат с тренером ───── */}
        {tab === 'chat' && (
          chatAllowed ? (
            <ContextChat messages={messages} onSend={onSend} />
          ) : (
            <div className="flex items-center gap-2 rounded-xl bg-bg-surface p-3 text-sm text-ink-secondary ring-1 ring-white/5">
              <LockIcon className="w-4 h-4" /> Чат откроется, когда узел станет доступен.
            </div>
          )
        )}
      </div>
    </div>
  );
}
