'use client';
import { useEffect, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Code2,
  ChevronRight,
  Flower2,
  GraduationCap,
  Heart,
  Layers3,
  Mail,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import { content, routeFor, site, type Locale } from '../data/site';
import PageTransition from './PageTransition';
import Guestbook from './Guestbook';
import { Walkthrough } from './Walkthrough';
import { ProtectedProjectLink } from './AccountPages';
import { WallScene } from './WallScene';
import { VerifiedGitHubLink } from './VerifiedGitHubLink';
import { useAuth } from './Auth';
import { JournalHome } from './Journal';
import { HomeWindowScene } from './HomeWindowScene';
import { AgentResearchLab } from './AgentResearchLab';
import { ContactMailboxScene } from './ContactMailboxScene';
import {
  PrivateImage,
  useIdentity,
  usePrivateResource,
  type PrivateProject,
} from './PrivateContent';

function SectionHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="section-heading">
      <p className="section-kicker">
        <span /> {eyebrow}
      </p>
      <h2>{title}</h2>
      {description && <p className="section-description">{description}</p>}
    </div>
  );
}

function LockedPanel({
  locale,
  heading,
  subtitle,
}: {
  locale: Locale;
  heading?: string;
  subtitle?: string;
}) {
  return (
    <div className="glass locked-panel sealed-letter-panel">
      <span className="sealed-wax-badge" aria-hidden="true">
        ✧
      </span>
      <h2>
        {heading ||
          (locale === 'zh' ? '这一封信，登录后再拆阅。' : 'A sealed letter, after signing in.')}
      </h2>
      <p>
        {subtitle ||
          (locale === 'zh'
            ? '教育成长历程、下一章去向与完整工程项目仅向已验证的教育邮箱访客开放。'
            : 'Academic milestones, the next chapter, and private engineering projects are shared with verified visitors.')}
      </p>
      <Link className="button primary" href={routeFor(locale, '/auth/')}>
        {locale === 'zh' ? '邮箱登录 / 注册' : 'Email sign in / register'}
        <ArrowRight size={16} />
      </Link>
    </div>
  );
}

export function ProjectCard({
  project,
  locale,
  compact = false,
}: {
  project: PrivateProject;
  locale: Locale;
  compact?: boolean;
}) {
  const p = project;
  const t = content[locale];
  const themeClass = project.slug === 'weyra' ? 'theme-weyra' : project.slug === 'solaceai' ? 'theme-solaceai' : '';

  return (
    <Link
      className={`project-card glass ${project.accent} ${themeClass} ${compact ? 'compact' : ''}`}
      href={routeFor(locale, `/projects/${project.slug}/`)}
    >
      <span className="border-beam" aria-hidden="true" />
      <div className="project-cover">
        <PrivateImage
          asset={project.coverAsset}
          alt={p.title}
          loading="lazy"
          width="1536"
          height="1024"
        />
        <span className="project-cover-motif" aria-hidden="true" />
        <span className="project-open-icon">
          <ArrowUpRight size={22} />
        </span>
        <span className="cover-name">{p.title}</span>
      </div>
      <div className="project-card-body">
        <div className="project-tags">
          {project.tags.map(tag => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
        <h3>{p.title}</h3>
        <p>{p.summary}</p>
        <span className="card-link">
          {t.projects.open}
          <ArrowRight size={17} />
        </span>
      </div>
    </Link>
  );
}

export function HomePage({ locale }: { locale: Locale }) {
  const { home, name } = useIdentity();
  const catalog = usePrivateResource<{ projects: PrivateProject[] }>(
    `/content/projects?locale=${locale}`,
  );
  const base = content[locale];
  const t = { ...base, name };
  const zh = locale === 'zh';

  return (
    <PageTransition>
      <main id="main" className="home-page">
        <HomeWindowScene locale={locale} title={t.hero.title} authorName={t.name} />

        <div className="home-content wrap">
          <section id="profile" className="profile-section">
            <div className="profile-heading paper-ribbon-heading">
              <p className="section-kicker">
                <Flower2 size={16} />
                {t.profile.eyebrow}
              </p>
              <span className="handwritten">{t.tagline}</span>
            </div>

            <div className="profile-layout">
              {/* Photo-print fox portrait with deckled paper border, masking tape & handwritten caption */}
              <article className="portrait-card photo-print-card glass">
                <span className="washi-tape tape-top-left" aria-hidden="true" />
                <span className="washi-tape tape-top-right" aria-hidden="true" />
                <div className="portrait-photo-sheet">
                  <div className="portrait-frame public-avatar">
                    <img
                      src={site.portrait}
                      alt={t.profile.photoAlt}
                      width="600"
                      height="780"
                      loading="lazy"
                    />
                  </div>
                  <span className="photo-hand-signature" aria-hidden="true">
                    Eugene · ✦
                  </span>
                </div>
                <h2>{t.name}</h2>
                <p>{t.profile.motto}</p>
                <div className="portrait-socials">
                  {home && (
                    <VerifiedGitHubLink locale={locale} ariaLabel="GitHub">
                      <Code2 size={18} />
                    </VerifiedGitHubLink>
                  )}
                  <a
                    href={site.xiaohongshu}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={zh ? '小红书主页' : 'Xiaohongshu profile'}
                  >
                    <Heart size={18} />
                  </a>
                  {home?.contact.email && (
                    <a
                      href={`mailto:${home.contact.email}`}
                      aria-label={zh ? '发送邮件' : 'Send email'}
                    >
                      <Mail size={18} />
                    </a>
                  )}
                  <Link href={routeFor(locale, '/contact/')} aria-label={t.nav.contact}>
                    <MessageCircle size={18} />
                  </Link>
                </div>
                <span className="portrait-location">✧ {t.tagline}</span>
              </article>

              {/* Unfolded correspondence letter sheet for self-introduction & research areas */}
              <article className="intro-card letter-sheet-card glass">
                <span className="letter-fold-crease" aria-hidden="true" />
                <span className="tiny-flower" aria-hidden="true">
                  ✺
                </span>
                <h2>
                  {t.profile.title.split('\n').map((line, i) => (
                    <span key={i}>{line}</span>
                  ))}
                </h2>
                <p>{t.profile.text}</p>
                {typeof home?.interestsNote === 'string' && home.interestsNote.trim() !== '' && (
                  <p>{home.interestsNote}</p>
                )}

                <section
                  id="interests"
                  className="interest-section"
                  aria-labelledby="interests-title"
                >
                  <div className="interest-title">
                    <span aria-hidden="true">✧</span>
                    <h3 id="interests-title">
                      {zh ? '最近关注的领域' : 'Things I’m exploring'}
                    </h3>
                    <Link className="interest-lab-entry text-link" href={routeFor(locale, '/projects/#research-lab')}>
                      {zh ? '进入交互研究室' : 'Interactive Lab'}
                      <ArrowUpRight size={13} />
                    </Link>
                  </div>
                  <div className="interest-grid">
                    {t.interests.map((item, i) => (
                      <article className={`interest-card interest-${i}`} key={item.title}>
                        <h4>{item.title}</h4>
                        <h5>{item.sub}</h5>
                        <p>{item.body}</p>
                      </article>
                    ))}
                  </div>
                </section>
              </article>

              {/* Embossed Admission Letter Folio (authenticated) OR single unified anonymous sign-in invitation */}
              {home ? (
                <aside className="admission-card admission-letter-folio glass">
                  <span className="border-beam" aria-hidden="true" />
                  <span className="admission-gold-trim" aria-hidden="true" />
                  <span className="admission-wax-crest" aria-hidden="true">
                    ✦
                  </span>
                  <PrivateImage asset="emblem" className="admission-emblem" alt="" />
                  <div className="admission-top">
                    <GraduationCap size={23} />
                    <span>{zh ? '录取来信 · 下一章' : 'Admission Letter · Next chapter'}</span>
                  </div>
                  <div className="admission-letters">
                    {home.education.shortName}
                    <span>{home.education.startYear}</span>
                  </div>
                  <h3>{home.education.next}</h3>
                  <p>{home.education.nextDegree}</p>
                  <div className="little-divider" />
                  <p className="admission-note">{t.tagline}</p>
                  <Link className="text-link" href={routeFor(locale, '/contact/')}>
                    {t.hero.contact}
                    <ArrowUpRight size={15} />
                  </Link>
                </aside>
              ) : (
                <LockedPanel
                  locale={locale}
                  heading={zh ? '下一章与成长历程' : 'Next chapter & journey'}
                />
              )}
            </div>
          </section>

          {/* Campus Illustration & Timeline (only rendered when authenticated; duplicate anonymous prompt merged above) */}
          <section
            id="education"
            className={`education-section ${home ? '' : 'is-merged-anonymous'}`}
          >
            {home && (
              <>
                <SectionHeading eyebrow={home.education.eyebrow} title={home.education.title} />
                <div
                  className="education-layout"
                  style={{ '--education-art': `url(${site.art.profile})` } as CSSProperties}
                >
                  <article className="education-card glass">
                    <div className="school-header">
                      <GraduationCap className="school-mark" />
                      <div>
                        <h3>{home.education.current}</h3>
                        <p>{home.education.degree}</p>
                        <small>{home.education.period}</small>
                      </div>
                      <GraduationCap className="school-ornament" size={62} />
                    </div>

                    {/* Chronological campus journey timeline */}
                    <div className="campus-timeline-strip" aria-hidden="true">
                      <div className="campus-milestone is-current">
                        <span className="milestone-dot" />
                        <strong>{home.education.period}</strong>
                        <small>{home.education.current}</small>
                      </div>
                      <span className="campus-timeline-connector" />
                      <div className="campus-milestone is-next">
                        <span className="milestone-dot" />
                        <strong>{home.education.startYear}</strong>
                        <small>{home.education.next}</small>
                      </div>
                    </div>

                    <div className="academic-metrics">
                      {home.education.values.map((value, i) => (
                        <div key={i}>
                          <strong>{value}</strong>
                          <span>{home.education.metrics[i]}</span>
                        </div>
                      ))}
                    </div>
                  </article>
                </div>
              </>
            )}
          </section>

          {home && (
            <section className="selected-projects">
              <div className="selected-projects-heading">
                <h2>{t.nav.projects}</h2>
                <Link className="text-link" href={routeFor(locale, '/projects/')}>
                  {t.projects.all}
                  <ArrowRight size={16} />
                </Link>
              </div>
              <div className="project-grid">
                {catalog.data?.projects.map(p => (
                  <ProjectCard key={p.slug} project={p} locale={locale} compact />
                ))}
              </div>
              {catalog.error && (
                <p role="status">
                  {zh
                    ? '暂时无法加载项目，请稍后刷新。'
                    : 'Projects are temporarily unavailable. Please refresh.'}
                </p>
              )}
            </section>
          )}

          <JournalHome locale={locale} />

          <section className="home-invitation paper-sheet glass">
            <span className="border-beam" aria-hidden="true" />
            <div>
              <p className="section-kicker">
                {zh ? '谢谢你，读到这里' : 'Glad you stopped by'}
              </p>
              <h2>{zh ? '好想法，值得被听见。' : 'Good ideas deserve a conversation.'}</h2>
            </div>
            <Link className="button primary" href={routeFor(locale, '/contact/')}>
              {t.hero.contact}
              <ArrowUpRight size={17} />
            </Link>
          </section>
        </div>
      </main>
    </PageTransition>
  );
}

export function ProjectsPage({ locale }: { locale: Locale }) {
  const t = content[locale];
  const zh = locale === 'zh';
  const auth = useAuth();
  const catalog = usePrivateResource<{ projects: PrivateProject[] }>(
    `/content/projects?locale=${locale}`,
  );

  return (
    <PageTransition>
      <main id="main" className="inner-page projects-page">
        <div className="page-banner projects-banner">
          <div className="page-banner-shade" />
          <div className="wrap">
            <p className="hero-greeting">{t.projects.eyebrow}</p>
            <h1>{zh ? '智能体研究室' : t.projects.title}</h1>
            <p>{t.projects.intro}</p>
          </div>
          <span className="banner-bottom" />
        </div>

        <div className="wrap projects-body">
          {/* Open to ALL visitors: Agent, RSI & PEFT interactive technical tours */}
          <AgentResearchLab locale={locale} />

          {/* Authenticated Engineering Projects Vault */}
          <section className="authenticated-projects-vault" aria-labelledby="projects-vault-heading">
            <div className="vault-section-header">
              <p className="section-kicker">
                <Sparkles size={15} />
                <span>{zh ? '工程实践与完整架构' : 'Engineering Systems & Case Studies'}</span>
              </p>
              <h2 id="projects-vault-heading">{t.projects.title}</h2>
            </div>

            {!auth.user || auth.loading || auth.unavailable ? (
              <LockedPanel
                locale={locale}
                heading={zh ? '登录后探索完整工程项目' : 'Sign in to explore full project case studies'}
              />
            ) : catalog.error ? (
              <p className="glass access-panel" role="status">
                {zh
                  ? '暂时无法加载项目，请稍后刷新。'
                  : 'Projects are temporarily unavailable. Please refresh.'}
              </p>
            ) : (
              <div className="project-grid">
                {catalog.data?.projects.map(project => (
                  <ProjectCard key={project.slug} project={project} locale={locale} />
                ))}
              </div>
            )}
            {catalog.loading && (
              <p role="status">{zh ? '正在打开项目…' : 'Opening projects…'}</p>
            )}
          </section>
        </div>
      </main>
    </PageTransition>
  );
}

function ProjectThemeBackdrop({ slug }: { slug: string }) {
  if (slug === 'weyra') {
    // Weyra: Deep-blue star tracks, dynamic orbital nodes & tool-call trajectories
    return (
      <svg
        className="project-theme-motif motif-weyra"
        viewBox="0 0 920 340"
        fill="none"
        aria-hidden="true"
      >
        <ellipse
          cx="700"
          cy="170"
          rx="230"
          ry="92"
          transform="rotate(-16 700 170)"
          stroke="currentColor"
          strokeOpacity="0.24"
          strokeDasharray="4 8"
        />
        <ellipse
          cx="700"
          cy="170"
          rx="150"
          ry="58"
          transform="rotate(14 700 170)"
          stroke="currentColor"
          strokeOpacity="0.32"
        />
        <path
          d="M 480 210 Q 610 105, 738 148 T 870 112"
          stroke="#E8B876"
          strokeOpacity="0.48"
          strokeWidth="1.5"
          strokeDasharray="5 5"
        />
        {[
          [532, 168, 5],
          [644, 126, 7],
          [738, 148, 8],
          [818, 198, 5],
        ].map(([cx, cy, r], i) => (
          <g key={i} className="weyra-orbit-node">
            <circle cx={cx} cy={cy} r={r * 2.2} fill="currentColor" fillOpacity="0.12" />
            <circle cx={cx} cy={cy} r={r} fill="#E8B876" />
          </g>
        ))}
      </svg>
    );
  }
  // SolaceAI: Gentle lake ripples, breathing light aura & empathetic dialogue wave trajectories
  return (
    <svg
      className="project-theme-motif motif-solaceai"
      viewBox="0 0 920 340"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="720" cy="155" r="110" className="solace-breathing-halo" fill="#E9A9B8" fillOpacity="0.16" />
      <ellipse cx="720" cy="235" rx="195" ry="26" stroke="currentColor" strokeOpacity="0.24" />
      <ellipse cx="720" cy="235" rx="125" ry="15" stroke="currentColor" strokeOpacity="0.34" />
      <path
        d="M 440 175 C 535 135, 610 215, 705 168 C 775 134, 835 188, 900 160"
        stroke="#E9A9B8"
        strokeOpacity="0.52"
        strokeWidth="1.8"
      />
    </svg>
  );
}

export function ProjectPage({ locale, slug }: { locale: Locale; slug: string }) {
  const auth = useAuth();
  const result = usePrivateResource<{ project: PrivateProject }>(
    `/content/projects/${encodeURIComponent(slug)}?locale=${locale}`,
  );
  const t = content[locale];
  const project = result.data?.project;
  const p = project;
  const [activeId, setActiveId] = useState('about');

  useEffect(() => {
    if (!project) return;
    const ids = ['about', 'architecture', 'implementation', 'walkthrough', 'links'];
    const elements = ids
      .map(id => document.getElementById(id))
      .filter((el): el is HTMLElement => !!el);
    if (!elements.length || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(
      entries => {
        const visible = entries
          .filter(e => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) setActiveId(visible[0].target.id);
      },
      { rootMargin: '-120px 0px -55% 0px', threshold: 0.05 },
    );
    elements.forEach(el => io.observe(el));
    return () => io.disconnect();
  }, [project]);

  if (!auth.user || auth.loading || auth.unavailable)
    return (
      <PageTransition>
        <main id="main" className="wrap private-route">
          <LockedPanel locale={locale} />
        </main>
      </PageTransition>
    );

  if (!project || !p)
    return (
      <main id="main" className="wrap private-route">
        <p className="glass access-panel" role="status">
          {result.error
            ? locale === 'zh'
              ? '暂时无法打开项目，请稍后刷新。'
              : 'The project is temporarily unavailable. Please refresh.'
            : locale === 'zh'
              ? '正在打开项目…'
              : 'Opening the project…'}
        </p>
      </main>
    );

  const admin = auth.user.role === 'admin';
  return (
    <PageTransition>
      <main
        id="main"
        data-project={project.slug}
        className={`project-detail ${project.accent} theme-${project.slug}`}
      >
        <section className="project-detail-hero">
          <div className="project-detail-shade" />
          <ProjectThemeBackdrop slug={project.slug} />
          <div className="wrap">
            <Link className="back-link" href={routeFor(locale, '/projects/')}>
              <ArrowLeft size={15} />
              {t.projects.back}
            </Link>
            <p className="hero-greeting">{p.kicker}</p>
            <h1>{p.title}</h1>
            <p className="detail-summary">{p.summary}</p>
            <div className="detail-tags">
              {project.tags.map(tag => (
                <span key={tag}>{tag}</span>
              ))}
            </div>
          </div>
        </section>

        <div className={`wrap detail-body ${admin ? '' : 'member-detail'}`}>
          <div className="detail-content">
            <section className="glass detail-intro paper-sheet" id="about">
              <p className="section-kicker">
                {locale === 'zh' ? '进一步了解' : 'Learn more'}
              </p>
              <h2>{p.kicker}</h2>
              <p>{p.description}</p>
              {admin && p.role && <p className="role-copy">{p.role}</p>}
            </section>

            {admin && p.architecture && (
              <section id="architecture" className="detail-section">
                <SectionHeading
                  eyebrow={locale === 'zh' ? '从输入，到行动' : 'From input to action'}
                  title={t.projects.architecture}
                />
                <div className="architecture-card glass">
                  {p.architecture.map((line, i) => (
                    <div key={line} className="architecture-step-row">
                      <span>
                        <Layers3 size={18} />
                      </span>
                      <p>{line}</p>
                      {i < p.architecture!.length - 1 && (
                        <ArrowDown size={14} className="architecture-arrow" />
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {admin && p.features && (
              <section id="implementation" className="detail-section">
                <SectionHeading
                  eyebrow={
                    locale === 'zh' ? '让想法落地的细节' : 'The details that make it work'
                  }
                  title={t.projects.contributions}
                />
                <div className="feature-grid">
                  {p.features.map((f, i) => (
                    <article className="glass feature-card paper-sheet" key={f.title}>
                      <span className="feature-symbol">{['✦', '❋', '✧', '✺'][i]}</span>
                      <h3>{f.title}</h3>
                      <p>{f.body}</p>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {admin && p.stages && p.walkthrough && (
              <section id="walkthrough" className="detail-section">
                <SectionHeading eyebrow={t.projects.demoNote} title={t.projects.demo} />
                <Walkthrough
                  stages={p.stages}
                  explanations={p.walkthrough}
                  locale={locale}
                  slug={project.slug}
                />
              </section>
            )}

            <section id="links" className="detail-section">
              <SectionHeading
                eyebrow={locale === 'zh' ? '沿着好奇，继续探索' : 'Follow your curiosity'}
                title={locale === 'zh' ? '进一步探索' : 'Explore further'}
              />
              <div className="project-link-list">
                {project.links.map(link => (
                  <ProtectedProjectLink
                    key={link.key}
                    locale={locale}
                    slug={project.slug}
                    linkKey={link.key}
                    label={locale === 'zh' ? link.zh || link.label : link.label}
                  />
                ))}
              </div>
            </section>
          </div>

          {admin && (
            <aside className="detail-sidebar">
              <div className="glass table-of-contents">
                <span>✦ {p.title}</span>
                {[
                  ['about', locale === 'zh' ? '进一步了解' : 'Learn more'],
                  ['architecture', t.projects.architecture],
                  ['implementation', t.projects.contributions],
                  ['walkthrough', t.projects.demo],
                  ['links', t.projects.links],
                ].map(([id, label]) => (
                  <a
                    href={`#${id}`}
                    key={id}
                    className={activeId === id ? 'is-active' : undefined}
                  >
                    {label}
                    <ChevronRight size={13} />
                  </a>
                ))}
              </div>
            </aside>
          )}
        </div>
      </main>
    </PageTransition>
  );
}

export function ContactPage({ locale }: { locale: Locale }) {
  return (
    <PageTransition>
      <ContactMailboxScene locale={locale} />
    </PageTransition>
  );
}

export function GuestbookPage({ locale }: { locale: Locale }) {
  const zh = locale === 'zh';
  return (
    <PageTransition>
      <WallScene className="message-wall-page">
        <div className="wrap wall-heading">
          <p className="section-kicker">
            <Flower2 size={18} />
            {zh ? '星光落在枝头，话留在这里' : 'Starlight on the branches. A few words left here.'}
          </p>
          <h1>
            {zh
              ? '挂一张祈愿签，\n等一次温柔的回响。'
              : 'Hang a little wishing note.\nLet a connection grow.'}
          </h1>
          <p>
            {zh
              ? '这里收集问候、想法与有趣的问题。每张公开的挂签，都经过站主认真阅读。'
              : 'A space for greetings, ideas and curious questions. Every public note on the tree has been read and approved by the owner.'}
          </p>
        </div>
        <Guestbook locale={locale} />
      </WallScene>
    </PageTransition>
  );
}
