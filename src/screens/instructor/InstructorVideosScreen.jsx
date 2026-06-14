import { useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useStore } from '../../context/StoreContext.jsx';
import { getUser } from '../../data/users.js';
import { Card, StatusPill, Avatar, Screen, btn } from '../../components/ui.jsx';
import StarRating from '../../components/StarRating.jsx';
import VideoPlayerPlaceholder from '../../components/VideoPlayerPlaceholder.jsx';
import { ShareIcon, VideoIcon } from '../../components/icons.jsx';

export default function InstructorVideosScreen() {
  const { user } = useAuth();
  const store = useStore();
  const [tab, setTab] = useState('review');
  const [toast, setToast] = useState(null);
  const flash = (m) => { setToast(m); setTimeout(() => setToast(null), 1600); };

  const mine = store.videosForCoach(user.id);
  const pending = mine.filter((v) => v.status === 'pending');
  const reel = mine.filter((v) => v.compilation_ready || v.is_featured);

  const titleOf = (v) => store.nodeOf(v.treeId, v.nodeId)?.title || '—';
  const treeEmoji = (v) => store.tree(v.treeId)?.emoji || '🌳';
  const studentName = (v) => getUser(v.studentId)?.name;

  const reject = (v) => {
    const reason = window.prompt('Причина отказа (ученик увидит её в чате узла):');
    if (!reason?.trim()) return;
    store.rejectVideo(v.id, reason.trim());
    store.sendMessage(v.treeId, v.studentId, v.nodeId, {
      id: `m-${Date.now()}`,
      senderId: user.id,
      name: user.name.split(' ')[0],
      body: `❌ Попытка отклонена. Причина: ${reason.trim()}`,
      at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
    flash('↩ Попытка отклонена — причина отправлена в чат узла');
  };

  return (
    <Screen wide>
      <h1 className="font-display text-lg font-bold text-ink-primary">Проверка видео</h1>

      {/* Tabs — segmented control, same voice as the editor inspector */}
      <div className="flex rounded-xl border border-tunnel-line bg-bg-void p-1">
        {[['review', `Проверка (${pending.length})`], ['reel', `Подборка (${reel.length})`]].map(([k, lbl]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`flex-1 rounded-lg py-2 text-sm font-medium transition ${
              tab === k
                ? 'bg-accent-plasma/15 text-accent-plasma ring-1 ring-accent-plasma/40'
                : 'text-ink-muted hover:text-ink-secondary'
            }`}>
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'review' && (
        <div className="grid gap-3 lg:grid-cols-2">
          {pending.length === 0 && <p className="text-sm text-ink-muted">Нечего проверять — всё разобрано! 🎉</p>}
          {pending.map((v) => (
            <Card key={v.id} className="p-3">
              <div className="mb-2 flex items-center gap-2">
                <Avatar user={getUser(v.studentId)} size={28} />
                <div className="flex-1">
                  <div className="text-sm font-semibold text-ink-primary">{studentName(v)}</div>
                  <div className="text-[11px] text-ink-secondary">{treeEmoji(v)} {titleOf(v)} · {v.type === 'exam' ? 'зачёт' : 'практика'}</div>
                </div>
                <StatusPill status={v.status} />
              </div>
              <VideoPlayerPlaceholder thumb={v.thumb} label={v.label} duration={v.duration} onPlay={() => flash(`▶ ${v.label}`)} />
              <div className="mt-3 space-y-2 rounded-xl bg-bg-void p-2.5 ring-1 ring-white/5">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-ink-primary/90">Принять с оценкой</span>
                  <StarRating value={0} onRate={(s) => {
                    store.acceptVideo(v.id, s);
                    flash(`✅ ${studentName(v)}: принято на ${s}★`);
                  }} />
                </div>
                <button onClick={() => reject(v)}
                  className="w-full rounded-lg border border-danger/50 py-2 text-sm text-rose-300 transition hover:bg-danger/10 active:scale-95">
                  Отклонить попытку (причина → в чат)
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {tab === 'reel' && (
        <div className="space-y-3">
          <Card className="relative overflow-hidden">
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-skill-gold/15 via-transparent to-transparent" />
            <div className="relative flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-skill-gold/15 text-skill-gold ring-1 ring-skill-gold/30">
                  <VideoIcon className="w-5 h-5" />
                </span>
                <div>
                  <div className="font-semibold text-ink-primary">Подборка группы</div>
                  <div className="text-xs text-ink-secondary">{reel.length} клипов · авто-нарезка</div>
                </div>
              </div>
              <button onClick={() => flash('🚀 Нарезка поставлена в очередь (Фаза 2)')} className={`${btn.gold} shrink-0 !py-2 !text-xs`}>Создать</button>
            </div>
          </Card>
          <div className="grid gap-3 lg:grid-cols-2">
            {reel.map((v) => (
              <Card key={v.id} className="p-3">
                <VideoPlayerPlaceholder thumb={v.thumb} label={titleOf(v)} duration={v.duration} onPlay={() => flash(`▶ ${titleOf(v)}`)} />
                <div className="mt-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Avatar user={getUser(v.studentId)} size={24} />
                    <div>
                      <div className="text-sm text-ink-primary">{studentName(v)}</div>
                      {v.rating > 0 && <StarRating value={v.rating} size="w-3 h-3" />}
                    </div>
                  </div>
                  <button onClick={() => flash('🔗 Опубликовано в соцсетях (Фаза 2)')}
                    className="flex items-center gap-1 rounded-lg border border-tunnel-line px-3 py-2 text-xs text-accent-plasma transition hover:border-accent-plasma/40 active:scale-90">
                    <ShareIcon className="w-4 h-4" /> Репост
                  </button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {toast && (
        <div className="glass fixed bottom-20 left-1/2 z-[60] -translate-x-1/2 rounded-full border border-white/10 px-4 py-2 text-sm text-ink-primary shadow-xl">{toast}</div>
      )}
    </Screen>
  );
}
