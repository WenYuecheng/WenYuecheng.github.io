'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  ExternalLink,
  GraduationCap,
  LoaderCircle,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { routeFor, type Locale } from '../data/site';
import { accountError, accountName, ApiError, useAuth } from './Auth';
import { WallScene } from './WallScene';
import { PRIVACY_VERSION } from '../data/legal';
import { useIdentity } from './PrivateContent';
import { UpdatesAdmin } from './Journal';
import { celebrate, say } from '../lib/fx';
import { sfxPageTurn, sfxStamp } from '../lib/sound';

export function ProtectedProjectLink({
  locale,
  slug,
  linkKey,
  label,
}: {
  locale: Locale;
  slug: string;
  linkKey: string;
  label: string;
}) {
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function open() {
    if (!auth.user) {
      router.push(`${routeFor(locale, '/auth/')}?next=${encodeURIComponent(pathname)}`);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await auth.api<{ url: string }>(
        `/projects/${encodeURIComponent(slug)}/links/${encodeURIComponent(linkKey)}`,
        { authenticated: true },
      );
      const url = new URL(result.url);
      if (url.protocol !== 'https:') throw Error('Invalid project destination');
      window.location.assign(url.href);
    } catch (e) {
      setError(accountError(e, locale));
      setBusy(false);
    }
  }

  return (
    <div className="protected-project-link">
      <button className="glass" onClick={open} disabled={busy || auth.loading}>
        <span>
          {busy ? <LoaderCircle className="spin" size={18} /> : <ExternalLink size={18} />}
          <span>{label}</span>
        </span>
        <span className="link-access-label">
          {auth.user ? (
            <ArrowRight size={18} />
          ) : (
            <>
              {locale === 'zh' ? '登录后访问' : 'Sign in to visit'} <ShieldCheck size={15} />
            </>
          )}
        </span>
      </button>
      {error && <p role="status">{error}</p>}
    </div>
  );
}

export function AccountNav({ locale }: { locale: Locale }) {
  const { user } = useAuth();
  return (
    <Link
      className="account-control"
      href={routeFor(locale, '/auth/')}
      aria-label={
        locale === 'zh'
          ? user
            ? '我的账号'
            : '注册 / 登录'
          : user
            ? 'My account'
            : 'Register / sign in'
      }
    >
      <GraduationCap size={18} />
      <span>
        {user ? (locale === 'zh' ? '账号' : 'Account') : locale === 'zh' ? '登录' : 'Sign in'}
      </span>
    </Link>
  );
}

const pendingKey = 'eugene-pending-verification';
type PendingVerification = {
  email: string;
  challengeId: string;
  expiresAt: number;
  resendAt: number;
  privacyVersion: string;
};

function savePending(value: PendingVerification | null) {
  try {
    if (value) sessionStorage.setItem(pendingKey, JSON.stringify(value));
    else sessionStorage.removeItem(pendingKey);
  } catch {}
}

function safeNext(value: string | null, locale: Locale, admin = false) {
  return value &&
    /^\/(?:zh\/)?(?:(?:projects(?:\/(?:weyra|solaceai))?|guestbook|contact)\/)?$/.test(value)
    ? value
    : routeFor(locale, admin ? '/admin/' : '/guestbook/');
}

export function AuthPage({ locale }: { locale: Locale }) {
  const { name } = useIdentity();
  const auth = useAuth();
  const router = useRouter();
  const zh = locale === 'zh';

  const [agreed, setAgreed] = useState(false);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState('');
  const [deadline, setDeadline] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState('');
  const [stamped, setStamped] = useState(false);
  const [status, setStatus] = useState('');
  const [config, setConfig] = useState<{
    deliveryMode: string;
    devMailbox: boolean;
    privacyVersion?: string;
  } | null>(null);
  const [configError, setConfigError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [localCode, setLocalCode] = useState('');

  useEffect(() => {
    try {
      const pending = JSON.parse(
        sessionStorage.getItem(pendingKey) || 'null',
      ) as PendingVerification | null;
      if (
        pending &&
        typeof pending.email === 'string' &&
        pending.email.length <= 254 &&
        typeof pending.challengeId === 'string' &&
        pending.challengeId.length <= 64 &&
        Number.isFinite(pending.expiresAt) &&
        pending.expiresAt > Date.now() &&
        pending.expiresAt <= Date.now() + 600_000 &&
        Number.isFinite(pending.resendAt) &&
        pending.privacyVersion === PRIVACY_VERSION
      ) {
        setEmail(pending.email);
        setChallenge(pending.challengeId);
        setDeadline(pending.resendAt);
        setStatus(
          zh
            ? '验证码请求已恢复，可继续输入最新邮件中的验证码，无需重新发送。'
            : 'Your verification request is restored. Use the latest email code; there is no need to resend.',
        );
      } else {
        savePending(null);
      }
    } catch {
      savePending(null);
    }
  }, [zh]);

  useEffect(() => {
    const controller = new AbortController();
    setConfigError(false);
    auth
      .api<{ deliveryMode: string; devMailbox: boolean; privacyVersion?: string }>(
        '/auth/config',
        { signal: controller.signal },
      )
      .then(setConfig)
      .catch(() => {
        if (!controller.signal.aborted) setConfigError(true);
      });
    return () => controller.abort();
  }, [auth.api, attempt]);

  useEffect(() => {
    if (!deadline) {
      setSeconds(0);
      return;
    }
    const tick = () => setSeconds(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [deadline]);

  const policyCurrent = !config?.privacyVersion || config.privacyVersion === PRIVACY_VERSION;

  async function send() {
    if (!agreed || !policyCurrent) {
      setStatus(
        zh
          ? '请先阅读并同意当前隐私协议。'
          : 'Please read and agree to the current privacy agreement.',
      );
      return;
    }
    setBusy('send');
    setStatus('');
    setLocalCode('');
    setCode('');
    try {
      const result = await auth.api<{
        challengeId: string;
        expiresIn?: number;
        resendAfter: number;
        deliveryMode: string;
      }>('/auth/request-code', {
        method: 'POST',
        body: { email, privacyAccepted: agreed, privacyVersion: PRIVACY_VERSION },
      });
      const resendAt = Date.now() + result.resendAfter * 1000;
      setChallenge(result.challengeId);
      setDeadline(resendAt);
      sfxPageTurn();
      savePending({
        email,
        challengeId: result.challengeId,
        expiresAt: Date.now() + (result.expiresIn || 600) * 1000,
        resendAt,
        privacyVersion: PRIVACY_VERSION,
      });
      setStatus(
        result.deliveryMode === 'local'
          ? zh
            ? '验证码已写入本地测试收件箱，不会发送真实邮件。'
            : 'The code is in the local test mailbox. No real email was sent.'
          : zh
            ? '验证码已发送，10 分钟内有效，通常 60 秒后可重发；每个邮箱每小时最多 3 封。重新发送后旧码会失效。'
            : 'The code is valid for 10 minutes. Resend is normally available after 60 seconds, up to 3 emails per hour. Resending replaces the old code.',
      );
    } catch (e) {
      if (e instanceof ApiError && e.status === 429 && e.retryAfter > 0) {
        setDeadline(Date.now() + e.retryAfter * 1000);
        setStatus(
          zh
            ? `为防止邮件滥发，请在 ${e.retryAfter} 秒后重试；已有的最新验证码在有效期内仍可使用。`
            : `Please wait ${e.retryAfter} seconds before resending. Your latest code remains usable until it expires.`,
        );
      } else {
        if (e instanceof ApiError && e.status === 503) {
          setChallenge('');
          savePending(null);
        }
        setStatus(accountError(e, locale));
      }
    } finally {
      setBusy('');
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!challenge || busy || !agreed || !policyCurrent) return;
    setBusy('verify');
    setStatus('');
    try {
      const user = await auth.signIn(challenge, code, agreed);
      savePending(null);
      setStamped(true);
      sfxStamp();
      void celebrate();
      say(zh ? '验证成功，欢迎来到小小宇宙' : 'Signed in — welcome');
      const dest = safeNext(
        new URLSearchParams(window.location.search).get('next'),
        locale,
        user.role === 'admin',
      );
      const still =
        document.documentElement.dataset.motion === 'off' ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (still) {
        router.push(dest);
      } else {
        await new Promise(resolve => setTimeout(resolve, 260));
        router.push(dest);
      }
    } catch (e) {
      setStatus(
        e instanceof ApiError && e.status === 400
          ? zh
            ? '验证码不匹配或已失效，请使用最近一次发送邮件中的验证码，或重新发送后再试。'
            : 'This code does not match or has expired. Use the newest email, or request a new code.'
          : accountError(e, locale),
      );
    } finally {
      setBusy('');
    }
  }

  async function mailbox() {
    setBusy('mailbox');
    try {
      const data = await auth.api<{ messages: { code: string }[] }>(
        `/dev/mailbox?email=${encodeURIComponent(email)}`,
      );
      const latest = data.messages[data.messages.length - 1];
      if (!latest) throw Error('No local code');
      setLocalCode(latest.code);
    } catch (e) {
      setStatus(accountError(e, locale));
    } finally {
      setBusy('');
    }
  }

  return (
    <WallScene className="account-page">
      <div className="wrap account-layout">
        <section className="account-intro paper-sheet">
          <p className="section-kicker">
            <GraduationCap size={19} />
            {zh ? '以一封邮件，开启一次相遇' : 'A small hello, verified by email'}
          </p>
          <h1>{zh ? '好奇的人，\n在这里相遇。' : 'A little curiosity.\nA place to connect.'}</h1>
          <p>
            {zh
              ? '使用 edu 教育邮箱登录，留下你的想法，或继续探索项目。学生与教职工都欢迎。'
              : 'Sign in with an edu education email to leave a note or follow project links. Students and faculty are welcome.'}
          </p>
          <div className="account-promises">
            <span>
              <Mail size={16} />
              {zh ? '邮箱验证码验证归属' : 'Verify mailbox ownership'}
            </span>
            <span>
              <ShieldCheck size={16} />
              {zh ? '邮箱不在留言墙公开' : 'Your email stays private'}
            </span>
          </div>
        </section>

        <section
          className={`glass auth-card auth-envelope-folio ${challenge ? 'has-code-slip' : ''} ${stamped ? 'is-verified-stamped' : ''}`}
        >
          {/* Decorative top envelope flap & wax seal */}
          <div className="auth-envelope-crest" aria-hidden="true">
            <span className="auth-flap-line" />
            <span className="auth-wax-emblem">E</span>
            <span className="auth-flap-line" />
          </div>

          {stamped && (
            <div className="auth-verified-stamp" aria-hidden="true">
              <strong>{zh ? '核验通过' : 'VERIFIED'}</strong>
              <small>✦ EUGENE POST ✦</small>
            </div>
          )}

          {auth.loading ? (
            <p role="status">{zh ? '正在确认登录状态…' : 'Checking your session…'}</p>
          ) : auth.user ? (
            <>
              <p className="section-kicker">
                <Check size={16} />
                {zh ? '很高兴，又见到你' : 'Welcome back'}
              </p>
              <h2>{auth.user.role === 'admin' ? name : accountName(auth.user, locale)}</h2>
              <p className="account-email">{auth.user.email}</p>
              <span className="account-role">
                {auth.user.role === 'admin'
                  ? zh
                    ? '站主管理员'
                    : 'Site owner'
                  : zh
                    ? '已验证教育邮箱'
                    : 'Verified education email'}
              </span>
              <div className="account-actions">
                <Link className="button primary" href={routeFor(locale, '/guestbook/')}>
                  {zh ? '去留言墙' : 'Visit the wall'}
                  <ArrowRight size={17} />
                </Link>
                {auth.user.role === 'admin' && (
                  <Link className="button secondary" href={routeFor(locale, '/admin/')}>
                    {zh ? '审核留言' : 'Moderate notes'}
                    <ShieldCheck size={17} />
                  </Link>
                )}
                <button
                  className="button secondary"
                  onClick={() => {
                    void auth
                      .logout()
                      .catch(() =>
                        setStatus(zh ? '当前浏览器已退出。' : 'Signed out in this browser.'),
                      );
                  }}
                >
                  <LogOut size={16} />
                  {zh ? '退出登录' : 'Sign out'}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="section-kicker">
                <Mail size={16} />
                {zh ? '邮箱登录 / 注册' : 'Email sign-in / registration'}
              </p>
              <h2>{zh ? '欢迎，新的朋友。' : 'Welcome, fellow explorer.'}</h2>
              <p className="auth-explanation">
                {zh
                  ? '每次使用邮箱和验证码登录，无需密码。首次验证后，邮箱会对应一个固定、不重名的意境小名，无需自己起名。支持 .edu 和 .edu.xx 教育邮箱。'
                  : 'Sign in with your email and a code each time. Your first verification assigns a fixed, unique poetic name to that email. No password or nickname is needed. Supports .edu and .edu.xx education emails.'}
              </p>
              {auth.unavailable && (
                <div className="auth-notice">
                  <p>
                    {zh ? '暂时无法确认已有会话。' : 'Your existing session could not be checked.'}
                  </p>
                  <button onClick={() => void auth.refresh()} className="text-link">
                    {zh ? '重试确认' : 'Retry session check'}
                  </button>
                </div>
              )}
              {configError ? (
                <div className="auth-notice">
                  <p>{zh ? '账户服务暂时无法连接。' : 'The account service is unavailable.'}</p>
                  <button className="text-link" onClick={() => setAttempt(a => a + 1)}>
                    <RefreshCw size={15} />
                    {zh ? '重新连接' : 'Retry connection'}
                  </button>
                </div>
              ) : (
                <form onSubmit={submit} className="auth-form">
                  <label>
                    <span>
                      {zh
                        ? '邮箱（教育邮箱或站主邮箱）'
                        : 'Email (education or owner email)'}
                    </span>
                    <input
                      type="email"
                      disabled={!!busy}
                      required
                      autoComplete="email"
                      value={email}
                      maxLength={254}
                      placeholder="you@university.edu.cn"
                      onChange={e => {
                        setEmail(e.target.value);
                        savePending(null);
                        setChallenge('');
                        setCode('');
                        setDeadline(0);
                        setLocalCode('');
                        setStatus('');
                      }}
                    />
                  </label>
                  <div className="auth-agreement">
                    <label className="consent-choice">
                      <input
                        type="checkbox"
                        required
                        checked={agreed}
                        disabled={!!busy}
                        onChange={e => {
                          setAgreed(e.target.checked);
                          if (!e.target.checked) {
                            setChallenge('');
                            setCode('');
                          }
                        }}
                        aria-label={
                          zh
                            ? '我已阅读并同意隐私协议，知悉版权说明'
                            : 'I have read and agree to the Privacy agreement and acknowledge the Copyright notice'
                        }
                      />
                      <span>
                        {zh ? '我已阅读并同意' : 'I have read and agree to the '}
                        <Link href={routeFor(locale, '/privacy/')} target="_blank" rel="noreferrer">
                          {zh ? '《隐私协议》' : 'Privacy agreement'}
                        </Link>
                        {zh ? '，并知悉' : ' and acknowledge the '}
                        <Link
                          href={routeFor(locale, '/copyright/')}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {zh ? '《版权说明》' : 'Copyright notice'}
                        </Link>
                        {zh ? '。' : '.'}
                      </span>
                    </label>
                    <p>
                      {zh
                        ? '请特别阅读隐私协议中的服务边界与责任说明。不同意不影响公开浏览。'
                        : 'Please review the service scope and responsibility section. Declining does not affect public browsing.'}
                    </p>
                    {!policyCurrent && (
                      <p role="status">
                        {zh
                          ? '协议已有更新，请刷新页面后阅读最新版本。'
                          : 'The agreement has changed. Refresh to read the current version.'}
                      </p>
                    )}
                  </div>

                  {/* Perforated verification code letter slip */}
                  <div className={`verification-slip ${challenge ? 'is-unfolded' : ''}`}>
                    <div className="verification-row">
                      <label>
                        <span>{zh ? '邮箱验证码' : 'Email verification code'}</span>
                        <input
                          disabled={!!busy}
                          inputMode="numeric"
                          pattern="[0-9]{6}"
                          autoComplete="one-time-code"
                          value={code}
                          maxLength={6}
                          onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
                          placeholder={zh ? '6 位验证码' : '6-digit code'}
                          required
                        />
                      </label>
                      <button
                        type="button"
                        className="button secondary"
                        disabled={
                          !email || !!busy || seconds > 0 || !config || !agreed || !policyCurrent
                        }
                        onClick={() => void send()}
                      >
                        {busy === 'send' ? (
                          <LoaderCircle size={16} className="spin" />
                        ) : seconds > 0 ? (
                          `${seconds}s`
                        ) : zh ? (
                          '发送验证码'
                        ) : (
                          'Send code'
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    className="button primary auth-submit"
                    disabled={!challenge || code.length !== 6 || !!busy || !agreed || !policyCurrent}
                  >
                    {busy === 'verify' ? (
                      <LoaderCircle size={16} className="spin" />
                    ) : (
                      <ShieldCheck size={17} />
                    )}{' '}
                    {zh ? '验证并登录' : 'Verify and sign in'}
                  </button>
                </form>
              )}
              {config?.devMailbox && (
                <div className="local-mailbox">
                  <strong>{zh ? '本地联调模式' : 'Local preview mode'}</strong>
                  <p>
                    {zh
                      ? '验证码只写入本机测试收件箱，不会发到真实邮箱。'
                      : 'Codes stay in the local test mailbox; no real email is sent.'}
                  </p>
                  <button
                    className="text-link"
                    disabled={!challenge || !!busy}
                    onClick={() => void mailbox()}
                  >
                    {zh ? '查看本地测试验证码' : 'View the local test code'}
                  </button>
                  {localCode && <output className="local-code">{localCode}</output>}
                </div>
              )}
            </>
          )}
          {status && (
            <p className="auth-status" role="status">
              {status}
            </p>
          )}
          <noscript>
            <p>{zh ? '登录功能需要启用 JavaScript。' : 'Enable JavaScript to sign in.'}</p>
          </noscript>
        </section>
      </div>
    </WallScene>
  );
}

type Review = {
  id: string;
  name: string;
  message: string;
  createdAt: string;
  status: string;
  email?: string;
};

export function AdminPage({ locale }: { locale: Locale }) {
  const auth = useAuth();
  const zh = locale === 'zh';
  const [filter, setFilter] = useState('pending');
  const [notes, setNotes] = useState<Review[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState('');
  const [status, setStatus] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (auth.user?.role !== 'admin') {
      setNotes([]);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setStatus('');
    auth
      .api<{ messages: Review[] }>(`/admin/messages?status=${filter}`, {
        authenticated: true,
        signal: controller.signal,
      })
      .then(data => {
        if (!controller.signal.aborted) setNotes(data.messages);
      })
      .catch(e => {
        if (!controller.signal.aborted) setStatus(accountError(e, locale));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [auth.api, auth.user, filter, attempt, locale]);

  async function review(id: string, decision: string) {
    setBusy(id);
    setStatus('');
    try {
      const updated = await auth.api<Review>(
        `/admin/messages/${encodeURIComponent(id)}/review`,
        { method: 'POST', body: { decision }, authenticated: true },
      );
      setNotes(items =>
        items
          .filter(item => item.id !== id || updated.status === filter)
          .map(item => (item.id === id ? updated : item)),
      );
      setStatus(zh ? '审核结果已保存。' : 'Review saved.');
    } catch (e) {
      setStatus(accountError(e, locale));
    } finally {
      setBusy('');
    }
  }

  return (
    <WallScene className="admin-page admin-workbench">
      <div className="wrap moderation-wrap">
        <div className="wall-heading workbench-header">
          <p className="section-kicker">
            <ShieldCheck size={18} />
            {zh ? '站主工作台' : 'The owner’s workbench'}
          </p>
          <h1>{zh ? '让每一次相遇，\n都被认真对待。' : 'A thoughtful space,\ncarefully tended.'}</h1>
        </div>
        <UpdatesAdmin locale={locale} />
        {auth.loading ? (
          <p className="glass access-panel">{zh ? '正在确认权限…' : 'Checking access…'}</p>
        ) : auth.user?.role !== 'admin' ? (
          <div className="glass access-panel">
            <h2>{zh ? '这里仅对站主开放' : 'This space is for the owner'}</h2>
            <p>
              {zh
                ? '普通账号不能读取或审核待公开留言。'
                : 'Member accounts cannot read or review unpublished notes.'}
            </p>
            <Link
              className="button primary"
              href={routeFor(locale, auth.user ? '/guestbook/' : '/auth/')}
            >
              {auth.user
                ? zh
                  ? '返回留言墙'
                  : 'Back to the wall'
                : zh
                  ? '登录站主账号'
                  : 'Owner sign-in'}
            </Link>
          </div>
        ) : (
          <section className="workbench-moderation-desk">
            <div className="moderation-toolbar glass">
              <div
                className="moderation-tabs"
                role="tablist"
                aria-label={zh ? '审核状态' : 'Review status'}
              >
                {[
                  ['pending', zh ? '待审核' : 'Pending'],
                  ['approved', zh ? '已通过' : 'Approved'],
                  ['rejected', zh ? '已拒绝' : 'Rejected'],
                ].map(([value, label]) => (
                  <button
                    role="tab"
                    aria-selected={filter === value}
                    onClick={() => setFilter(value)}
                    key={value}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                className="icon-button"
                aria-label={zh ? '刷新待审留言' : 'Refresh review queue'}
                onClick={() => setAttempt(a => a + 1)}
              >
                <RefreshCw size={18} />
              </button>
            </div>
            {status && (
              <p className="glass review-status" role="status">
                {status}
              </p>
            )}
            {loading ? (
              <p className="glass access-panel" role="status">
                {zh ? '正在打开审核队列…' : 'Opening the review queue…'}
              </p>
            ) : notes.length === 0 ? (
              <p className="glass access-panel">
                {zh ? '这个分类暂时没有留言。' : 'There are no notes in this category.'}
              </p>
            ) : (
              <div className="review-grid">
                {notes.map(note => (
                  <article className="glass review-card" key={note.id}>
                    <header>
                      <strong>{note.name}</strong>
                      <small>{note.email}</small>
                    </header>
                    <p>{note.message}</p>
                    <time>{new Date(note.createdAt).toLocaleString(zh ? 'zh-CN' : 'en-GB')}</time>
                    <div className="review-actions">
                      {note.status !== 'approved' && (
                        <button
                          className="button primary"
                          disabled={!!busy}
                          onClick={() => void review(note.id, 'approved')}
                        >
                          <Check size={16} />
                          {zh ? '通过并公开' : 'Approve and publish'}
                        </button>
                      )}
                      {note.status !== 'rejected' && (
                        <button
                          className="button secondary"
                          disabled={!!busy}
                          onClick={() => void review(note.id, 'rejected')}
                        >
                          <X size={16} />
                          {zh ? '拒绝 / 下架' : 'Reject / unpublish'}
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </WallScene>
  );
}
