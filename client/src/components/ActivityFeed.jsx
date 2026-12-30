import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { Avatar } from './ui.jsx';
import { ago } from '../utils/format.js';

export default function ActivityFeed({ items }) {
  const { memberOf, nameOf } = useWorkspace();
  if (!items.length) return <p className="px-5 py-8 text-center text-sm text-sub">Activity will show up here as the team works.</p>;
  return <ol className="px-5 py-2">{items.map((a) => <li key={a._id} className="flex gap-3 py-2.5"><Avatar user={memberOf(a.userId)} size={30} /><p className="min-w-0 flex-1 leading-snug"><span className="font-medium">{nameOf(a.userId)}</span> <span className="break-words text-sub">{a.summary}</span><span className="block text-[13px] text-dim">{ago(a.createdAt)}</span></p></li>)}</ol>;
}
