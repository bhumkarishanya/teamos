import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Hash, MessageSquare, SquarePen, Users } from 'lucide-react';
import { useApi } from '../hooks/useApi.js';
import { useSocketEvent } from '../context/SocketContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { Avatar, Empty, IconButton, Loading, LoadError, Logo } from '../components/ui.jsx';
import Conversation, { channelTitle } from '../components/Conversation.jsx';
import AiChat from '../components/AiChat.jsx';
import { cx, localDay, time } from '../utils/format.js';
import { shortDay } from '@shared/dates.js';

export default function Messenger() {
  const { channelId } = useParams(); const nav = useNavigate(); const { user } = useAuth(); const { nameOf, memberOf, open } = useWorkspace(); const [q, setQ] = useState('');
  const state = useApi('/channels', { entities: ['channels', 'members'] });
  useSocketEvent('channels:changed', state.reload);
  useSocketEvent('message:new', (m) => state.setData((l) => { if (!l?.some((c) => c._id === m.channelId)) { state.reload(); return l; } return l.map((c) => (c._id === m.channelId ? { ...c, last: m, lastMessageAt: m.createdAt, unread: m.senderId === user._id || c._id === channelId ? 0 : c.unread + 1 } : c)).sort((a, b) => Date.parse(b.lastMessageAt) - Date.parse(a.lastMessageAt)); }));
  const select = (id) => { state.setData((l) => l?.map((c) => (c._id === id ? { ...c, unread: 0 } : c))); nav(`/messenger/${id}`); };
  // On a wide screen, open the latest conversation instead of an empty pane.
  const first = state.data?.[0]?._id;
  useEffect(() => { if (!channelId && first && window.matchMedia('(min-width: 768px)').matches) nav(`/messenger/${first}`, { replace: true }); }, [channelId, first, nav]);
  const all = state.data || []; const shown = all.filter((c) => channelTitle(c, user._id, nameOf).toLowerCase().includes(q.toLowerCase())); const current = all.find((c) => c._id === channelId);
  const groups = [['Projects', shown.filter((c) => c.type === 'project')], ['Groups', shown.filter((c) => c.type === 'group')], ['Direct messages', shown.filter((c) => c.type === 'direct')]];
  const item = 'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors';
  return (
    <div className="flex h-full">
      <aside className={cx('w-full shrink-0 flex-col border-r md:flex md:w-80', channelId ? 'hidden' : 'flex')}>
        <div className="flex h-16 shrink-0 items-center justify-between border-b pr-3 pl-5"><h1 className="text-lg font-semibold">Messenger</h1><IconButton icon={SquarePen} label="New conversation" onClick={() => open('channel')} /></div>
        <div className="p-3"><input type="search" aria-label="Search conversations" placeholder="Search conversations" className="field" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          <button onClick={() => nav('/messenger/ai')} className={cx(item, channelId === 'ai' ? 'nav-on' : 'hover:bg-card')}><Logo size={36} tone="cyan" /><span><span className="block font-medium">TeamOS AI</span><span className="text-sm text-dim">Ask about your workspace</span></span></button>
          {state.loading && <div className="pt-3"><Loading /></div>}{state.error && <LoadError error={state.error} retry={state.reload} />}
          {groups.map(([t, list]) => list.length > 0 && <section key={t}><h2 className="px-3 pt-4 pb-1 text-sm text-dim">{t}</h2>{list.map((c) => { const o = c.type === 'direct' && memberOf(c.members.find((m) => m !== user._id)); return (
            <button key={c._id} onClick={() => select(c._id)} aria-current={c._id === channelId} className={cx(item, c._id === channelId ? 'nav-on' : 'hover:bg-card')}>{o ? <Avatar user={o} size={36} presence /> : <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-raised text-cyan">{c.type === 'project' ? <Hash size={16} /> : <Users size={16} />}</span>}
              <span className="min-w-0 flex-1"><span className="flex items-baseline gap-2"><span className={cx('min-w-0 flex-1 truncate', c.unread ? 'font-semibold' : 'font-medium')}>{channelTitle(c, user._id, nameOf)}</span>{c.last && <span className="text-[13px] text-dim">{localDay(c.last.createdAt) === localDay() ? time(c.last.createdAt) : shortDay(localDay(c.last.createdAt))}</span>}</span><span className="flex items-center gap-2"><span className={cx('min-w-0 flex-1 truncate text-sm', c.unread ? 'text-ink' : 'text-dim')}>{c.last ? `${c.last.senderId === user._id ? 'You: ' : c.type === 'direct' ? '' : `${nameOf(c.last.senderId).split(' ')[0]}: `}${c.last.text || 'Sent a file'}` : 'No messages yet'}</span>{c.unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-mint px-1.5 text-xs font-semibold text-[#06201c]" aria-label={`${c.unread} unread`}>{c.unread}</span>}</span></span></button>); })}</section>)}
        </div>
      </aside>
      <div className={cx('min-w-0 flex-1', channelId ? 'flex' : 'hidden md:flex')}>{channelId === 'ai' ? <AiChat onBack={() => nav('/messenger')} /> : current ? <Conversation key={current._id} channel={current} onBack={() => nav('/messenger')} /> : <div className="m-auto"><Empty icon={MessageSquare} title={channelId && state.data ? 'This conversation is not available' : 'Choose a conversation'}>Or start a new one with the pencil button.</Empty></div>}</div>
    </div>
  );
}
