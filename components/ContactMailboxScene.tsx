'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  BookOpen,
  Check,
  Code2,
  Mail,
  Sparkles,
} from 'lucide-react';
import { content, routeFor, site, type Locale } from '../data/site';
import { useIdentity } from './PrivateContent';
import { VerifiedGitHubLink } from './VerifiedGitHubLink';
import { say } from '../lib/fx';
import { sfxPageTurn, sfxStamp } from '../lib/sound';

function StampCopyEmail({ locale, email }: { locale: Locale; email: string }) {
  const [state, setState] = useState<'idle' | 'ok' | 'failed'>('idle');
  const t = content[locale].contact;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return (
    <div className="stamp-copy-wrap">
      <button
        type="button"
        className={`copy-button ${state === 'ok' ? 'is-stamped' : ''}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(email);
            setState('ok');
            sfxStamp();
            say(t.copied);
          } catch {
            setState('failed');
          }
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => setState('idle'), 3200);
        }}
      >
        {state === 'ok' ? <Check size={15} /> : null}
        <span role="status">
          {state === 'ok' ? t.copied : state === 'failed' ? t.copyFail : t.copy}
        </span>
      </button>
      {state === 'ok' && (
        <span className="postmark-seal-stamp" aria-hidden="true">
          <span>{locale === 'zh' ? '已盖邮戳' : 'POSTMARKED'}</span>
          <small>✦ EUGENE ✦</small>
        </span>
      )}
    </div>
  );
}

export function ContactMailboxScene({ locale }: { locale: Locale }) {
  const t = content[locale];
  const zh = locale === 'zh';
  const { home, name } = useIdentity();
  const [mailboxOpened, setMailboxOpened] = useState(false);
  const cardsRef = useRef<HTMLDivElement>(null);

  const triggerMailbox = () => {
    setMailboxOpened(v => !v);
    sfxPageTurn();
    cardsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  return (
    <main id="main" className={`contact-page ${mailboxOpened ? 'is-mailbox-open' : ''}`}>
      <section className="contact-hero">
        <div className="contact-hero-shade" />
        <div className="wrap">
          <p className="hero-greeting">{t.contact.eyebrow}</p>
          <h1>
            {t.contact.title.split('\n').map((line, i) => (
              <span key={i}>{line}</span>
            ))}
          </h1>
          <p>{t.contact.intro}</p>
        </div>

        {/* Interactive Hotspot aligned with the real painted sage-green garden mailbox on the right */}
        <button
          type="button"
          className={`garden-mailbox-hotspot ${mailboxOpened ? 'is-open' : ''}`}
          aria-expanded={mailboxOpened}
          aria-controls="contact-stamps-deck"
          onClick={triggerMailbox}
        >
          <span className="mailbox-flag-indicator" aria-hidden="true">
            ✉
          </span>
          <span className="mailbox-hotspot-label">
            {mailboxOpened
              ? zh
                ? '信笺已展开'
                : 'Letters unfolded'
              : zh
                ? '轻点花园信箱 · 取出信笺'
                : 'Open the garden mailbox'}
          </span>
        </button>
      </section>

      <div id="contact-stamps-deck" ref={cardsRef} className="wrap contact-content">
        <div className={`contact-cards philatelic-deck ${mailboxOpened ? 'is-fanned' : ''}`}>
          {home?.contact.email && (
            <article className="glass email-card postage-stamp-card stamp-rose">
              <span className="stamp-denomination" aria-hidden="true">
                AIR MAIL · 01
              </span>
              <span className="contact-icon">
                <Mail size={25} />
              </span>
              <h2>{t.contact.email}</h2>
              <a className="email-address" href={`mailto:${home.contact.email}`}>
                {home.contact.email}
                <ArrowUpRight size={18} />
              </a>
              <StampCopyEmail locale={locale} email={home.contact.email} />
            </article>
          )}

          <a
            className="glass xiaohongshu-contact postage-stamp-card stamp-coral"
            href={site.xiaohongshu}
            target="_blank"
            rel="noreferrer"
          >
            <span className="stamp-denomination" aria-hidden="true">
              GARDEN · 02
            </span>
            <span className="xiaohongshu-mark">小红书</span>
            <h2>{zh ? '在小红书相遇' : 'Meet me on Xiaohongshu'}</h2>
            <span>
              5327759236 <ArrowUpRight size={18} />
            </span>
          </a>

          {home && (
            <>
              <VerifiedGitHubLink
                locale={locale}
                className="glass social-contact postage-stamp-card stamp-indigo"
              >
                <span className="stamp-denomination" aria-hidden="true">
                  CODE · 03
                </span>
                <Code2 size={30} />
                <h2>{t.contact.github}</h2>
                <span>
                  {name}
                  <ArrowUpRight size={18} />
                </span>
              </VerifiedGitHubLink>

              <a
                className="glass social-contact postage-stamp-card stamp-amber"
                href={home.contact.csdn}
                target="_blank"
                rel="noreferrer"
              >
                <span className="stamp-denomination" aria-hidden="true">
                  NOTES · 04
                </span>
                <BookOpen size={30} />
                <h2>{t.contact.csdn}</h2>
                <span>
                  {name}
                  <ArrowUpRight size={18} />
                </span>
              </a>
            </>
          )}
        </div>

        <Link className="guestbook-invitation glass paper-sheet" href={routeFor(locale, '/guestbook/')}>
          <div className="envelope-illustration">
            <span>✧</span>
            <Mail size={42} />
            <i>♡</i>
          </div>
          <div>
            <p className="section-kicker">
              {zh ? '无需郑重，一句你好就好' : 'No perfect words needed'}
            </p>
            <h2>{t.contact.guestbook}</h2>
            <p>{t.contact.guestbookSub}</p>
          </div>
          <ArrowUpRight size={26} />
        </Link>

        {home && (
          <button
            className="feedback-invitation glass"
            onClick={() => window.dispatchEvent(new Event('eugene-report'))}
          >
            <Sparkles size={26} />
            <span>
              <strong>{zh ? '发现了一个小问题？' : 'Something could be better?'}</strong>
              <small>{zh ? '给我留一封改进的小信' : 'Send a little improvement note'}</small>
            </span>
            <ArrowUpRight size={22} />
          </button>
        )}

        {/* Cinematic Finale: Letter flying into the horizon while distant warm lights gradually brighten */}
        <section className="contact-finale-horizon" aria-label={zh ? '远方灯火与飞信' : 'Horizon lights and flying letter'}>
          <svg
            className="finale-horizon-svg"
            viewBox="0 0 880 148"
            fill="none"
            aria-hidden="true"
          >
            {/* Distant hills & coast */}
            <path
              d="M0 128 Q 180 88, 360 112 T 720 96 T 880 116 L 880 148 L 0 148 Z"
              fill="currentColor"
              fillOpacity="0.08"
            />
            {/* Flight trajectory arc */}
            <path
              d="M 86 118 C 260 44, 520 26, 768 58"
              stroke="currentColor"
              strokeOpacity="0.28"
              strokeWidth="1.3"
              strokeDasharray="4 6"
            />
            {/* Warm distant village/harbor lights brightening sequentially */}
            {[
              { cx: 486, cy: 108, d: '0s' },
              { cx: 528, cy: 103, d: '0.6s' },
              { cx: 582, cy: 105, d: '1.2s' },
              { cx: 648, cy: 99, d: '1.8s' },
              { cx: 706, cy: 96, d: '2.4s' },
              { cx: 758, cy: 101, d: '3.0s' },
            ].map((lamp, idx) => (
              <g
                key={idx}
                className="finale-distant-lamp"
                style={{ animationDelay: lamp.d }}
              >
                <circle cx={lamp.cx} cy={lamp.cy} r="9" fill="#E8B876" fillOpacity="0.24" />
                <circle cx={lamp.cx} cy={lamp.cy} r="3" fill="#FFE6B3" />
              </g>
            ))}
            {/* Gliding folded letter */}
            <g className="finale-flying-letter">
              <path
                d="M -18 -8 L 18 -2 L 4 11 L -2 3 Z"
                fill="#FFF8EF"
                stroke="#C99383"
                strokeWidth="1.2"
              />
              <path d="M -2 3 L 18 -2" stroke="#C99383" strokeWidth="1" />
            </g>
          </svg>
          <p className="contact-ending">
            {t.contact.line}
            <span>✦</span>
          </p>
        </section>
      </div>
    </main>
  );
}
