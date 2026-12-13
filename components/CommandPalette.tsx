'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Command } from 'cmdk';
import {
  ArrowUpRight,
  Bell,
  BookOpen,
  CloudSun,
  CornerDownLeft,
  FileText,
  Gauge,
  Home,
  Languages,
  Mail,
  MessageCircle,
  Moon,
  Music2,
  PenLine,
  Play,
  Search,
  Shield,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { papers } from '../data/reading';
import { routeFor, type Locale } from '../data/site';
import { MOTION_TIER_LABELS, MOTION_TIERS, SEASON_LABELS, SEASONS } from '../lib/environment';

export const PALETTE_EVENT = 'eugene-palette';
export type ShellAction =
  | 'theme'
  | 'motion'
  | 'music'
  | 'replay'
  | 'sfx'
  | 'companion-show'
  | `season:${'auto' | 'spring' | 'summer' | 'autumn' | 'winter'}`
  | `tier:${'immersive' | 'lite' | 'static'}`;

export const runShellAction = (action: ShellAction) =>
  window.dispatchEvent(new CustomEvent('eugene-action', { detail: action }));

export function CommandPalette({ locale }: { locale: Locale }) {
  const zh = locale === 'zh';
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const opener = useRef<HTMLElement | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    setQuery('');
  }, []);

  useEffect(() => {
    const toggle = () =>
      setOpen(value => {
        if (!value) opener.current = document.activeElement as HTMLElement;
        return !value;
      });
    const key = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        toggle();
      }
    };
    window.addEventListener('keydown', key);
    window.addEventListener(PALETTE_EVENT, toggle);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener(PALETTE_EVENT, toggle);
    };
  }, []);

  useEffect(() => {
    close();
  }, [pathname, close]);

  useEffect(() => {
    const html = document.documentElement;
    if (open) html.dataset.palette = 'open';
    else {
      delete html.dataset.palette;
      opener.current?.focus?.();
    }
    return () => {
      delete html.dataset.palette;
    };
  }, [open]);

  const pages = useMemo(
    () => [
      { path: '/', label: zh ? '首页 · 晨光来信' : 'Home · Morning Letter', icon: Home },
      { path: '/projects/', label: zh ? '项目 · 智能体研究室' : 'Projects · Agent Lab', icon: Sparkles },
      { path: '/reading/', label: zh ? '阅读 · 云端藏书室' : 'Reading · Cloud Library', icon: BookOpen },
      { path: '/updates/', label: zh ? '动态 · 时光邮局' : 'Updates · Time Post Office', icon: PenLine },
      { path: '/guestbook/', label: zh ? '留言墙 · 星光许愿树' : 'Wall · Starlight Wishing Tree', icon: MessageCircle },
      { path: '/contact/', label: zh ? '联系 · 花园信箱' : 'Contact · Garden Mailbox', icon: Mail },
      { path: '/auth/', label: zh ? '注册 / 登录' : 'Sign in', icon: UserRound },
      { path: '/privacy/', label: zh ? '隐私协议' : 'Privacy', icon: Shield },
      { path: '/copyright/', label: zh ? '版权说明' : 'Copyright', icon: FileText },
    ],
    [zh],
  );

  const actions: { id: ShellAction; label: string; icon: typeof Moon }[] = [
    { id: 'theme', label: zh ? '切换日夜主题' : 'Toggle day / night', icon: Moon },
    { id: 'motion', label: zh ? '开关背景动效' : 'Toggle background motion', icon: Sparkles },
    { id: 'music', label: zh ? '播放 / 暂停黑胶音乐' : 'Play / pause vinyl music', icon: Music2 },
    { id: 'sfx', label: zh ? '开关翻书与风铃环境音' : 'Toggle page & chime ambient SFX', icon: Bell },
    { id: 'replay', label: zh ? '原地重播日出开屏（恢复当前位置）' : 'Replay sunrise opening in place', icon: Play },
    { id: 'companion-show', label: zh ? '唤回 / 复位桌宠小伙伴' : 'Restore little companion', icon: Sparkles },
  ];

  const go = (path: string) => {
    close();
    router.push(routeFor(locale, path));
  };
  const act = (id: ShellAction) => {
    close();
    setTimeout(() => runShellAction(id), 40);
  };
  const otherLocale = locale === 'zh' ? 'en' : 'zh';

  if (!open) return null;
  return (
    <div
      className="palette-backdrop"
      onMouseDown={event => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <Command
        className="palette"
        label={zh ? '宇宙索引' : 'Quick index'}
        loop
        onKeyDown={event => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            close();
          }
        }}
      >
        <div className="palette-input">
          <Search size={17} aria-hidden="true" />
          <Command.Input
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder={
              zh ? '搜索页面、四季、论文或操作…' : 'Search pages, seasons, papers or actions…'
            }
          />
          <kbd>esc</kbd>
        </div>
        <Command.List>
          <Command.Empty>
            {zh ? '没有找到，换个词试试。' : 'Nothing found. Try another word.'}
          </Command.Empty>
          <Command.Group heading={zh ? '前往章节' : 'Chapters'}>
            {pages.map(({ path, label, icon: Icon }) => (
              <Command.Item
                key={path}
                value={`page ${label} ${path}`}
                onSelect={() => go(path)}
              >
                <Icon size={16} />
                <span>{label}</span>
                <CornerDownLeft size={13} className="palette-hint" />
              </Command.Item>
            ))}
          </Command.Group>
          <Command.Group heading={zh ? '快捷操作' : 'Actions'}>
            {actions.map(({ id, label, icon: Icon }) => (
              <Command.Item key={id} value={`action ${label}`} onSelect={() => act(id)}>
                <Icon size={16} />
                <span>{label}</span>
              </Command.Item>
            ))}
            <Command.Item
              value={`action language ${zh ? 'English 切换语言' : '中文 switch language'}`}
              onSelect={() => {
                close();
                router.push(routeFor(otherLocale, pathname));
              }}
            >
              <Languages size={16} />
              <span>{zh ? '切换到 English' : '切换到中文'}</span>
            </Command.Item>
          </Command.Group>
          <Command.Group heading={zh ? '四季与动效档位' : 'Seasons & Motion Tiers'}>
            {SEASONS.map(s => (
              <Command.Item
                key={s}
                value={`season ${SEASON_LABELS[s].zh} ${SEASON_LABELS[s].en} ${SEASON_LABELS[s].poeticZh}`}
                onSelect={() => act(`season:${s}`)}
              >
                <CloudSun size={16} />
                <span>
                  {SEASON_LABELS[s].symbol}{' '}
                  {zh
                    ? `切换至${SEASON_LABELS[s].zh}季（${SEASON_LABELS[s].poeticZh}）`
                    : `Switch to ${SEASON_LABELS[s].en} (${SEASON_LABELS[s].poeticEn})`}
                </span>
              </Command.Item>
            ))}
            {MOTION_TIERS.map(tr => (
              <Command.Item
                key={tr}
                value={`motion tier ${MOTION_TIER_LABELS[tr].zh} ${MOTION_TIER_LABELS[tr].en}`}
                onSelect={() => act(`tier:${tr}`)}
              >
                <Gauge size={16} />
                <span>
                  {zh
                    ? `动效档位：${MOTION_TIER_LABELS[tr].zh}模式`
                    : `Motion tier: ${MOTION_TIER_LABELS[tr].en}`}
                </span>
              </Command.Item>
            ))}
          </Command.Group>
          <Command.Group heading={zh ? `论文 · ${papers.length}` : `Papers · ${papers.length}`}>
            {papers.map(paper => (
              <Command.Item
                key={paper.id}
                value={`paper ${paper.title} ${paper.tags.join(' ')} ${paper.summary[locale]}`}
                onSelect={() => {
                  close();
                  window.open(paper.url, '_blank', 'noopener,noreferrer');
                }}
              >
                <BookOpen size={16} />
                <span className="palette-paper">
                  {paper.title}
                  <small>{paper.tags.join(' · ')}</small>
                </span>
                <ArrowUpRight size={13} className="palette-hint" />
              </Command.Item>
            ))}
          </Command.Group>
        </Command.List>
      </Command>
    </div>
  );
}
