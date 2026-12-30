import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { api } from '../services/api.js';
import { useApi } from '../hooks/useApi.js';
import { useSocketEvent } from '../context/SocketContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Menu, IconButton } from './ui.jsx';
import { ago, cx } from '../utils/format.js';

export default function Notifications() {
  const list = useApi('/notifications'); const nav = useNavigate(); const { open } = useWorkspace(); const toast = useToast();
  const { items = [], unread = 0 } = list.data || {};
  useSocketEvent('notification:new', (n) => list.setData((d) => ({ items: [n, ...(d?.items || [])], unread: (d?.unread || 0) + 1 })));
  const mark = async (n, read) => {
    list.setData((d) => ({ items: d.items.map((x) => (x._id === n._id ? { ...x, read } : x)), unread: d.unread + (read ? -1 : 1) * (n.read === read ? 0 : 1) }));
    try { await api.put(`/notifications/${n._id}`, { read }); } catch (e) { toast(e.message, 'error'); list.reload(); }
  };
  const go = (n) => { if (!n.read) mark(n, true); const t = n.link?.match(/[?&]task=([a-f\d]{24})/); if (t) open('task', { id: t[1] }); else if (n.link) nav(n.link); };
  const all = async () => { try { await api.put('/notifications/read-all'); list.reload(); } catch (e) { toast(e.message, 'error'); } };
  return (
    <Menu width="w-[min(23rem,calc(100vw-24px))] max-sm:-right-24" button={(p) => <span className="relative inline-flex"><IconButton {...p} icon={Bell} label={unread ? `Notifications, ${unread} unread` : 'Notifications'} />{unread > 0 && <span aria-hidden="true" className="pointer-events-none absolute top-1 right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-mint px-1 text-[11px] font-bold text-[#06201c]">{unread > 99 ? '99+' : unread}</span>}</span>}>
      <div className="flex items-center justify-between py-1 pr-1 pl-3"><p className="font-semibold">Notifications</p><button onClick={all} disabled={!unread} className="flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm text-sub hover:text-ink disabled:opacity-50"><CheckCheck size={15} />Mark all as read</button></div>
      {list.error && <p className="p-3 text-sm text-red">{list.error.message}</p>}
      {!items.length && !list.loading && <p className="px-3 py-8 text-center text-sm text-sub">You have no notifications.</p>}
      {items.map((n) => (
        <div key={n._id} className="group flex items-start rounded-lg hover:bg-hover">
          <button data-item onClick={() => go(n)} className="min-w-0 flex-1 px-3 py-2.5 text-left"><span className={cx('block', n.read ? 'text-sub' : 'font-medium')}>{n.title}</span><span className="line-clamp-2 text-sm text-sub">{n.body}</span><span className="text-[13px] text-dim">{ago(n.createdAt)}</span></button>
          <button onClick={() => mark(n, !n.read)} aria-label={n.read ? 'Mark as unread' : 'Mark as read'} title={n.read ? 'Mark as unread' : 'Mark as read'} className="grid h-10 w-9 place-items-center"><span className={cx('h-2.5 w-2.5 rounded-full border', n.read ? 'border-line2' : 'border-mint bg-mint')} /></button>
        </div>))}
    </Menu>
  );
}
