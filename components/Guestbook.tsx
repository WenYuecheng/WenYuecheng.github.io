'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Flower2,
  LayoutGrid,
  LoaderCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  Trees,
} from 'lucide-react';
import { content, routeFor, type Locale } from '../data/site';
import { accountError, accountName, useAuth } from './Auth';
import { useIdentity } from './PrivateContent';
import { WishingTreeStage, type WallNoteItem } from './WishingTreeScene';
import { celebrate, say } from '../lib/fx';
import { sfxWindChime } from '../lib/sound';

type NotePage = {
  messages: WallNoteItem[];
  page?: number;
  pageSize?: number;
  total?: number;
  totalPages?: number;
};

export default function Guestbook({ locale }: { locale: Locale }) {
  const { name } = useIdentity();
  const auth = useAuth();
  const t = content[locale].guestbook;
  const zh = locale === 'zh';

  const [notes, setNotes] = useState<WallNoteItem[]>([]);
  const [mine, setMine] = useState<WallNoteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [status, setStatus] = useState('');
  const [mineError, setMineError] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState('');
  const [sending, setSending] = useState(false);
  const [delivering, setDelivering] = useState(false);
  const [viewMode, setViewMode] = useState<'tree' | 'list'>('tree');
  const [attempt, setAttempt] = useState(0);
  const [mineAttempt, setMineAttempt] = useState(0);
  const [showMine, setShowMine] = useState(false);

  const composeRef = useRef<HTMLElement>(null);
  const deliveryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const authenticated = !!auth.user && !auth.loading && !auth.unavailable;
  const scope = `${authenticated ? auth.revision + ':' + auth.user!.id + auth.user!.role : 'anonymous'}:${locale}`;
  const [notesScope, setNotesScope] = useState('');
  const visibleNotes = notesScope === scope ? notes : [];
  const post = useRef<AbortController | null>(null);
  const loadVersion = useRef(0);
  const [page, setPage] = useState(1);
  const [pageInfo, setPageInfo] = useState({ page: 1, total: 0, totalPages: 1 });

  useEffect(
    () => () => {
      post.current?.abort();
      if (deliveryTimer.current) clearTimeout(deliveryTimer.current);
    },
    [],
  );

  const load = useCallback(
    async (signal?: AbortSignal) => {
      const version = ++loadVersion.current;
      try {
        const result = await auth.api<NotePage>(
          `/messages?page=${page}&pageSize=12&locale=${locale}`,
          { signal, authenticated },
        );
        if (!signal?.aborted && version === loadVersion.current) {
          const messages = Array.isArray(result.messages) ? result.messages : [];
          setNotes(messages);
          setNotesScope(scope);
          const current = result.page ?? page;
          setPageInfo({
            page: current,
            total: result.total ?? messages.length,
            totalPages: result.totalPages ?? 1,
          });
          if (current !== page) setPage(current);
          setError(false);
        }
      } catch {
        if (!signal?.aborted && version === loadVersion.current) setError(true);
      } finally {
        if (!signal?.aborted && version === loadVersion.current) setLoading(false);
      }
    },
    [auth.api, page, authenticated, locale, scope],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    void load(controller.signal);
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void load(controller.signal);
    }, 30_000);
    const focus = () => void load(controller.signal);
    window.addEventListener('focus', focus);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener('focus', focus);
    };
  }, [load, attempt]);

  useEffect(() => {
    if (!auth.user) {
      setMine([]);
      setMineError('');
      return;
    }
    const controller = new AbortController();
    setMineError('');
    auth
      .api<{ messages: WallNoteItem[] }>(`/messages/mine?locale=${locale}`, {
        authenticated: true,
        signal: controller.signal,
      })
      .then(result => {
        if (!controller.signal.aborted) setMine(result.messages);
      })
      .catch(e => {
        if (!controller.signal.aborted) setMineError(accountError(e, locale));
      });
    return () => controller.abort();
  }, [auth.api, auth.user, mineAttempt, locale]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!message.trim() || !auth.user || sending) return;
    setSending(true);
    setStatus('');
    const controller = new AbortController();
    post.current = controller;
    try {
      const note = await auth.api<WallNoteItem>('/messages', {
        method: 'POST',
        body: { message, website },
        authenticated: true,
        signal: controller.signal,
      });
      if (note.status !== 'pending') throw Error('Missing review state');
      if (controller.signal.aborted) return;
      setMessage('');
      setDelivering(true);
      if (deliveryTimer.current) clearTimeout(deliveryTimer.current);
      deliveryTimer.current = setTimeout(() => setDelivering(false), 1500);
      sfxWindChime();
      setStatus(
        zh
          ? '留言已提交，待站主审核后公开展示。'
          : 'Your note is submitted and will appear publicly after the owner approves it.',
      );
      setShowMine(true);
      setMineAttempt(a => a + 1);
      void celebrate();
      say(zh ? '纸签已折叠投递，等待站主审核' : 'Note folded & delivered for review');
    } catch (e) {
      if (!controller.signal.aborted) setStatus(accountError(e, locale));
    } finally {
      if (post.current === controller) post.current = null;
      if (!controller.signal.aborted) setSending(false);
    }
  }

  const states = {
    pending: zh ? '待审核' : 'Pending review',
    approved: zh ? '已公开' : 'Published',
    rejected: zh ? '未通过 / 已下架' : 'Not approved / unpublished',
  };

  function changePage(next: number) {
    setLoading(true);
    setPage(next);
    setAttempt(a => a + 1);
  }

  const authorDisplay = auth.user
    ? auth.user.role === 'admin'
      ? name
      : accountName(auth.user, locale)
    : '';

  return (
    <div className="wall-content wrap">
      <div className="wall-toolbar glass">
        <div>
          <Flower2 size={20} />
          <h2>{zh ? '星光许愿树上的纸签' : 'Wishing tags left by explorers'}</h2>
          <span>{pageInfo.total}</span>
        </div>

        <div className="wall-toolbar-actions">
          <div
            className="wall-view-switch"
            role="group"
            aria-label={zh ? '留言墙浏览模式' : 'Message wall view mode'}
          >
            <button
              type="button"
              aria-pressed={viewMode === 'tree'}
              className={viewMode === 'tree' ? 'is-active' : ''}
              onClick={() => setViewMode('tree')}
            >
              <Trees size={14} />
              <span>{zh ? '树景' : 'Tree'}</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'list'}
              className={viewMode === 'list' ? 'is-active' : ''}
              onClick={() => setViewMode('list')}
            >
              <LayoutGrid size={14} />
              <span>{zh ? '列表' : 'List'}</span>
            </button>
          </div>

          <button
            className="icon-button"
            aria-label={zh ? '刷新公开留言' : 'Refresh public notes'}
            onClick={() => setAttempt(a => a + 1)}
          >
            <RefreshCw size={18} />
          </button>
        </div>
      </div>

      {loading && visibleNotes.length === 0 ? (
        <>
          <p className="glass wall-empty" role="status">
            {t.loading}
          </p>
          <div className="skeleton-grid notes" aria-hidden="true">
            {Array.from({ length: 6 }, (_, i) => (
              <div className="skeleton-note" key={i}>
                <div className="skeleton-line mid" />
                <div className="skeleton-line" />
                <div className="skeleton-line short" />
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          {error && (
            <p className="glass wall-error" role="status">
              {zh
                ? '暂时无法更新留言，请稍后刷新。'
                : 'Notes could not be updated. Please refresh in a moment.'}
            </p>
          )}
          <WishingTreeStage
            notes={visibleNotes}
            locale={locale}
            mode={viewMode}
            onInviteWrite={() =>
              composeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
            }
          />
        </>
      )}

      {pageInfo.totalPages > 1 && (
        <nav
          className="wall-pagination glass"
          aria-label={zh ? '留言分页' : 'Message pages'}
          aria-busy={loading}
        >
          <button
            type="button"
            disabled={loading || pageInfo.page <= 1}
            onClick={() => changePage(pageInfo.page - 1)}
          >
            <ChevronLeft size={16} />
            {zh ? '上一页' : 'Previous'}
          </button>
          <span aria-live="polite">
            {pageInfo.page} / {pageInfo.totalPages}
          </span>
          <button
            type="button"
            disabled={loading || pageInfo.page >= pageInfo.totalPages}
            onClick={() => changePage(pageInfo.page + 1)}
          >
            {zh ? '下一页' : 'Next'}
            <ChevronRight size={16} />
          </button>
        </nav>
      )}

      <section ref={composeRef} className="glass wall-compose paper-sheet">
        <div className="compose-heading">
          <div>
            <p className="section-kicker">
              <Send size={16} />
              {zh ? '写下此刻的想法' : 'Leave a little thought'}
            </p>
            <h2>{zh ? '一封挂上星光树的来信。' : 'A small letter for the wishing tree.'}</h2>
          </div>
          <ShieldCheck size={25} />
        </div>
        <p className="compose-intro">
          {zh
            ? '留言需要登录教育邮箱，提交后由站主审核。公开展示昵称与内容，邮箱不会公开。'
            : 'Sign in with an education email. The owner reviews every note; only your nickname and message appear publicly.'}
        </p>

        {delivering && (
          <div className="origami-delivery-banner" aria-live="polite">
            <span className="origami-flying-envelope" aria-hidden="true">
              ✉
            </span>
            <span>
              {zh
                ? '纸签已折叠飞向许愿树 · 当前状态：待审核'
                : 'Letter folded & delivered · Status: Pending review'}
            </span>
          </div>
        )}

        {auth.loading ? (
          <p role="status">{zh ? '正在确认登录状态…' : 'Checking your session…'}</p>
        ) : !auth.user ? (
          <div className="wall-signin">
            <Link
              className="button primary"
              href={`${routeFor(locale, '/auth/')}?next=${encodeURIComponent(routeFor(locale, '/guestbook/'))}`}
            >
              {zh ? '登录 / 注册后留言' : 'Sign in / register to leave a note'}
              <ShieldCheck size={17} />
            </Link>
          </div>
        ) : (
          <div className="compose-split-workbench">
            <form className="note-form" onSubmit={submit}>
              <div className="signed-author">
                <span>{authorDisplay}</span>
                <small>{zh ? '以此昵称留言' : 'Posting with this nickname'}</small>
                {auth.user.role === 'admin' && (
                  <Link className="text-link" href={routeFor(locale, '/admin/')}>
                    {zh ? '审核留言' : 'Moderate notes'}
                    <ShieldCheck size={15} />
                  </Link>
                )}
              </div>
              <label className="honeypot" aria-hidden="true">
                Website
                <input
                  value={website}
                  onChange={e => setWebsite(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                />
              </label>
              <label className="wall-message-label">
                <span>{t.message}</span>
                <textarea
                  rows={4}
                  maxLength={500}
                  required
                  value={message}
                  onChange={e => setMessage(e.target.value)}
                  placeholder={
                    zh
                      ? '一句问候、一个想法，或者一个想交流的问题。'
                      : 'A greeting, an idea, or a question you would like to explore.'
                  }
                />
                <small>{message.length} / 500</small>
              </label>
              <div className="form-bottom">
                <p role="status">{status || t.max}</p>
                <button className="button primary" disabled={sending || !message.trim()}>
                  {sending ? <LoaderCircle className="spin" size={16} /> : <Send size={16} />}{' '}
                  {sending ? t.sending : zh ? '提交审核' : 'Submit for review'}
                </button>
              </div>
            </form>

            {/* Real-time hanging stationery preview while typing */}
            <aside
              className="live-wishing-preview"
              aria-label={zh ? '实时信纸预览' : 'Live stationery preview'}
            >
              <span className="preview-ribbon-tag">
                {zh ? '实时纸签预览' : 'Live Tag Preview'}
              </span>
              <div className="preview-tag-card">
                <span className="wishing-tag-hole" aria-hidden="true" />
                <p className={message.trim() ? '' : 'is-placeholder'}>
                  {message.trim() ||
                    (zh ? '落笔时，这里会同步浮现你的纸签模样…' : 'Your wishing tag takes shape here as you write…')}
                </p>
                <footer>
                  <strong>{authorDisplay}</strong>
                  <span>{zh ? '待审核后挂上树梢' : 'Pending owner review'}</span>
                </footer>
              </div>
            </aside>
          </div>
        )}
        <noscript>
          <p className="no-script-note">
            {zh
              ? '登录与留言需要启用 JavaScript；公开页面仍可浏览。'
              : 'Enable JavaScript to sign in and post. The public portfolio remains readable.'}
          </p>
        </noscript>
      </section>

      {auth.user && (
        <section className="glass my-notes">
          <button
            className="my-notes-heading"
            aria-expanded={showMine}
            onClick={() => setShowMine(v => !v)}
          >
            <span>{zh ? '我的留言与审核状态' : 'My notes and review status'}</span>
            <small>
              {zh ? '仅自己可见' : 'Visible only to you'} · {mine.length}
            </small>
          </button>
          {showMine && (
            <>
              {mineError ? (
                <p role="status">
                  {mineError}
                  <button className="text-link" onClick={() => setMineAttempt(a => a + 1)}>
                    {zh ? '重试' : 'Retry'}
                  </button>
                </p>
              ) : mine.length === 0 ? (
                <p>{zh ? '你还没有留下纸条。' : 'You have not left any notes yet.'}</p>
              ) : (
                <div className="own-notes-list">
                  {mine.map(note => (
                    <article key={note.id}>
                      <span className={`review-badge ${note.status}`}>
                        {states[note.status || 'pending']}
                      </span>
                      <p>{note.message}</p>
                      <time>
                        {new Date(note.createdAt).toLocaleDateString(zh ? 'zh-CN' : 'en-GB')}
                      </time>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
