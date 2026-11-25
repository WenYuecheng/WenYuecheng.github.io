'use client';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {usePathname, useRouter} from 'next/navigation';
import {Command} from 'cmdk';
import {ArrowUpRight, BookOpen, CornerDownLeft, FileText, Home, Languages, Mail, MessageCircle, Moon, Music2, PenLine, Play, Search, Shield, Sparkles, UserRound} from 'lucide-react';
import {papers} from '../data/reading';
import {routeFor, type Locale} from '../data/site';

export const PALETTE_EVENT = 'eugene-palette';
const ACTIONS = ['theme', 'motion', 'music', 'replay'] as const;
export type ShellAction = typeof ACTIONS[number];
export const runShellAction = (action: ShellAction) => window.dispatchEvent(new CustomEvent('eugene-action', {detail: action}));

export function CommandPalette({locale}: {locale: Locale}) {
  const zh = locale === 'zh', router = useRouter(), pathname = usePathname();
  const [open, setOpen] = useState(false), [query, setQuery] = useState('');
  const opener = useRef<HTMLElement | null>(null);
  const close = useCallback(() => {setOpen(false); setQuery('');}, []);

  useEffect(() => {
    const toggle = () => setOpen(value => {if (!value) opener.current = document.activeElement as HTMLElement; return !value;});
    const key = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {event.preventDefault(); toggle();}
    };
    addEventListener('keydown', key); addEventListener(PALETTE_EVENT, toggle);
    return () => {removeEventListener('keydown', key); removeEventListener(PALETTE_EVENT, toggle);};
  }, []);
  useEffect(() => {close();}, [pathname, close]);
  useEffect(() => {
    const html = document.documentElement;
    if (open) html.dataset.palette = 'open'; else {delete html.dataset.palette; opener.current?.focus?.();}
    return () => {delete html.dataset.palette;};
  }, [open]);

  const pages = useMemo(() => [
    {path: '/', label: zh ? '首页' : 'Home', icon: Home},
    {path: '/projects/', label: zh ? '项目' : 'Projects', icon: Sparkles},
    {path: '/reading/', label: zh ? '阅读' : 'Reading', icon: BookOpen},
    {path: '/updates/', label: zh ? '动态' : 'Updates', icon: PenLine},
    {path: '/guestbook/', label: zh ? '留言墙' : 'Message wall', icon: MessageCircle},
    {path: '/contact/', label: zh ? '联系' : 'Contact', icon: Mail},
    {path: '/auth/', label: zh ? '注册 / 登录' : 'Sign in', icon: UserRound},
    {path: '/privacy/', label: zh ? '隐私协议' : 'Privacy', icon: Shield},
    {path: '/copyright/', label: zh ? '版权说明' : 'Copyright', icon: FileText},
  ], [zh]);
  const actions = [
    {id: 'theme' as const, label: zh ? '切换日夜主题' : 'Toggle day / night', icon: Moon},
    {id: 'motion' as const, label: zh ? '开关背景动效' : 'Toggle background motion', icon: Sparkles},
    {id: 'music' as const, label: zh ? '播放 / 暂停音乐' : 'Play / pause music', icon: Music2},
    {id: 'replay' as const, label: zh ? '重播日出开屏' : 'Replay the sunrise opening', icon: Play},
  ];
  const go = (path: string) => {close(); router.push(routeFor(locale, path));};
  const act = (id: ShellAction) => {close(); setTimeout(() => runShellAction(id), 40);};
  const otherLocale = locale === 'zh' ? 'en' : 'zh';

  if (!open) return null;
  return <div className="palette-backdrop" onMouseDown={event => {if (event.target === event.currentTarget) close();}}>
    <Command className="palette" label={zh ? '宇宙索引' : 'Quick index'} loop onKeyDown={event => {if (event.key === 'Escape') {event.stopPropagation(); close();}}}>
      <div className="palette-input"><Search size={17} aria-hidden="true"/>
        <Command.Input autoFocus value={query} onValueChange={setQuery} placeholder={zh ? '搜索页面、论文或操作…' : 'Search pages, papers or actions…'}/>
        <kbd>esc</kbd></div>
      <Command.List>
        <Command.Empty>{zh ? '没有找到，换个词试试。' : 'Nothing found. Try another word.'}</Command.Empty>
        <Command.Group heading={zh ? '前往' : 'Go to'}>
          {pages.map(({path, label, icon: Icon}) => <Command.Item key={path} value={`page ${label} ${path}`} onSelect={() => go(path)}><Icon size={16}/><span>{label}</span><CornerDownLeft size={13} className="palette-hint"/></Command.Item>)}
        </Command.Group>
        <Command.Group heading={zh ? '操作' : 'Actions'}>
          {actions.map(({id, label, icon: Icon}) => <Command.Item key={id} value={`action ${label}`} onSelect={() => act(id)}><Icon size={16}/><span>{label}</span></Command.Item>)}
          <Command.Item value={`action language ${zh ? 'English 切换语言' : '中文 switch language'}`} onSelect={() => {close(); router.push(routeFor(otherLocale, pathname));}}><Languages size={16}/><span>{zh ? '切换到 English' : '切换到中文'}</span></Command.Item>
        </Command.Group>
        <Command.Group heading={zh ? `论文 · ${papers.length}` : `Papers · ${papers.length}`}>
          {papers.map(paper => <Command.Item key={paper.id} value={`paper ${paper.title} ${paper.tags.join(' ')} ${paper.summary[locale]}`} onSelect={() => {close(); window.open(paper.url, '_blank', 'noopener,noreferrer');}}>
            <BookOpen size={16}/><span className="palette-paper">{paper.title}<small>{paper.tags.join(' · ')}</small></span><ArrowUpRight size={13} className="palette-hint"/></Command.Item>)}
        </Command.Group>
      </Command.List>
    </Command>
  </div>;
}
