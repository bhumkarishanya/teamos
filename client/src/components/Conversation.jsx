import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Download, Hash, Paperclip, Pencil, Reply, Search, SendHorizontal, Users, X } from 'lucide-react';
import { api, downloadDoc, fetchFile, uploadFile } from '../services/api.js';
import { useSocket, useSocketEvent } from '../context/SocketContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Avatar, Button, IconButton, LoadError } from './ui.jsx';
import { fileIcon } from './DocumentList.jsx';
import { ACCEPT } from './forms.jsx';
import { cx, fileSize, localDay, longDay, plural, time } from '../utils/format.js';

function Attachment({ doc }) {
  const [src, setSrc] = useState(null); const toast = useToast(); const image = doc.mimeType?.startsWith('image/');
  useEffect(() => { if (!image) return undefined; let url; let live = true; fetchFile(doc._id).then((b) => { if (live) { url = URL.createObjectURL(b); setSrc(url); } }, () => {}); return () => { live = false; if (url) URL.revokeObjectURL(url); }; }, [doc._id, image]);
  const get = () => downloadDoc(doc).catch((e) => toast(e.message, 'error')); const Icon = fileIcon(doc.extension);
  return <div className="mt-1.5 w-fit max-w-full">{src && <img src={src} alt={doc.name} className="mb-1.5 max-h-64 max-w-full rounded-xl border" />}<button onClick={get} className="flex min-h-11 max-w-full items-center gap-3 rounded-xl border border-line2 bg-bg px-3 text-left text-sm hover:bg-hover"><Icon size={18} className="shrink-0 text-cyan" /><span className="truncate">{doc.name}</span><span className="shrink-0 text-dim">{fileSize(doc.size)}</span><Download size={15} className="shrink-0 text-dim" /></button></div>;
}
export const channelTitle = (c, me, nameOf) => (c.type === 'direct' ? nameOf(c.members.find((m) => m !== me)) : c.name);

/** One conversation: history, live messages, typing, replies, mentions, files and search. */
export default function Conversation({ channel, onBack }) {
  const { user } = useAuth(); const { memberOf, nameOf, members, open } = useWorkspace(); const { emit } = useSocket(); const toast = useToast();
  const [items, setItems] = useState(null); const [error, setError] = useState(null); const [more, setMore] = useState(false);
  const [text, setText] = useState(''); const [files, setFiles] = useState([]); const [reply, setReply] = useState(null); const [busy, setBusy] = useState(false);
  const [typing, setTyping] = useState({}); const [q, setQ] = useState(null); const [found, setFound] = useState(null);
  const box = useRef(null); const input = useRef(null); const stick = useRef(true); const keep = useRef(null); const id = channel._id;
  const read = useCallback(() => { if (document.visibilityState === 'visible') api.post(`/channels/${id}/read`).catch(() => {}); }, [id]);
  const load = useCallback(async () => { try { const l = await api.get('/messages', { params: { channelId: id } }); /* keep anything that arrived while this was loading */ setItems((cur) => [...l, ...(cur || []).filter((m) => !l.some((x) => x._id === m._id) && (!l.length || Date.parse(m.createdAt) >= Date.parse(l.at(-1).createdAt)))]); setMore(l.length === 50); setError(null); read(); } catch (e) { setError(e); } }, [id, read]);
  useEffect(() => { stick.current = true; load(); }, [load]);
  useSocketEvent('reconnected', load);
  useSocketEvent('message:new', (m) => { if (m.channelId !== id) return; setItems((l) => (l?.some((x) => x._id === m._id) ? l : [...(l || []), m])); setTyping((t) => ({ ...t, [m.senderId]: 0 })); if (m.senderId !== user._id) read(); });
  useSocketEvent('typing', ({ channelId, userId }) => { if (channelId === id) setTyping((t) => ({ ...t, [userId]: Date.now() })); });
  useEffect(() => { const t = setInterval(() => setTyping((o) => { const n = Object.fromEntries(Object.entries(o).filter(([, at]) => Date.now() - at < 3000)); return Object.keys(n).length === Object.keys(o).length ? o : n; }), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { if (!q?.trim()) { setFound(null); return undefined; } let live = true; const t = setTimeout(() => api.get('/messages', { params: { channelId: id, q: q.trim() } }).then((r) => live && setFound(r), (e) => toast(e.message, 'error')), 200); return () => { live = false; clearTimeout(t); }; }, [q, id, toast]);
  useLayoutEffect(() => { const b = box.current; if (!b) return; if (keep.current != null) { b.scrollTop = b.scrollHeight - keep.current; keep.current = null; } else if (stick.current) b.scrollTop = b.scrollHeight; }, [items, typing]);

  const older = async () => { try { const l = await api.get('/messages', { params: { channelId: id, before: items[0].createdAt } }); keep.current = box.current.scrollHeight - box.current.scrollTop; setMore(l.length === 50); setItems((x) => [...l, ...x]); } catch (e) { toast(e.message, 'error'); } };
  const send = async (e) => {
    e?.preventDefault(); if (busy || (!text.trim() && !files.length)) return;
    setBusy(true); stick.current = true;
    try {
      const attachments = [];
      for (const f of files) attachments.push((await uploadFile(f, { channelId: id }))._id);
      const mentions = members.filter((m) => text.includes(`@${m.name}`) && channel.members.includes(m._id)).map((m) => m._id);
      const m = await api.post('/messages', { channelId: id, text, attachments, mentions, replyTo: reply?._id || null });
      setItems((l) => (l.some((x) => x._id === m._id) ? l : [...l, m])); setText(''); setFiles([]); setReply(null);
    } catch (err) { toast(err.message, 'error'); } finally { setBusy(false); input.current?.focus(); }
  };
  const pickFile = (e) => { const f = [...e.target.files]; e.target.value = ''; setFiles((x) => [...x, ...f].slice(0, 5)); };
  const at = text.match(/(?:^|\s)@([\p{L} ]{0,30})$/u); const people = at ? members.filter((m) => m._id !== user._id && channel.members.includes(m._id) && m.name.toLowerCase().startsWith(at[1].toLowerCase()) && m.name !== at[1].trim()).slice(0, 5) : [];
  const mention = (m) => { setText(`${text.slice(0, text.length - at[1].length)}${m.name} `); input.current?.focus(); };
  const other = channel.type === 'direct' && memberOf(channel.members.find((m) => m !== user._id));
  const typers = Object.entries(typing).filter(([k, v]) => v && k !== user._id).map(([k]) => nameOf(k).split(' ')[0]); const list = found || items || [];
  const withMentions = (t) => { const names = members.map((m) => `@${m.name}`); const re = new RegExp(`(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') || '$^'})`, 'g'); return t.split(re).map((p, i) => (names.includes(p) ? <span key={i} className="rounded bg-mintdeep px-1 font-medium text-mint">{p}</span> : p)); };

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col">
      <header className="flex h-16 shrink-0 items-center gap-3 border-b px-3 sm:px-5">{onBack && <IconButton icon={ArrowLeft} label="Back to conversations" className="md:hidden" onClick={onBack} />}
        {other ? <Avatar user={other} size={36} presence /> : <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-raised text-cyan">{channel.type === 'project' ? <Hash size={17} /> : <Users size={17} />}</span>}
        <div className="min-w-0 flex-1"><h2 className="truncate font-semibold">{channelTitle(channel, user._id, nameOf)}</h2><p className="truncate text-sm text-dim">{other ? (other.online ? 'Online' : 'Offline') : `${plural(channel.members.length, 'member')}, ${channel.members.filter((m) => memberOf(m)?.online).length} online`}</p></div>
        {channel.type === 'group' && (channel.createdBy === user._id || user.role === 'admin') && <IconButton icon={Pencil} label="Edit group" onClick={() => open('channel', { channel })} />}
        <IconButton icon={q === null ? Search : X} label={q === null ? 'Search this conversation' : 'Close search'} onClick={() => setQ(q === null ? '' : null)} /></header>
      {q !== null && <div className="border-b p-3"><input autoFocus type="search" aria-label="Search messages" placeholder="Search this conversation" className="field" value={q} onChange={(e) => setQ(e.target.value)} />{found && <p className="mt-2 text-sm text-sub">{plural(found.length, 'message')} found</p>}</div>}
      <div ref={box} onScroll={(e) => { const b = e.currentTarget; stick.current = b.scrollHeight - b.scrollTop - b.clientHeight < 80; }} className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-5" role="log" aria-label="Messages">
        {error && <LoadError error={error} retry={load} />}{more && !found && <div className="pb-4 text-center"><Button size="sm" onClick={older}>Load earlier messages</Button></div>}
        {items && !items.length && <p className="grid h-full place-items-center text-sub">No messages yet. Say hello.</p>}
        {list.map((m, i) => { const prev = list[i - 1]; const day = localDay(m.createdAt); const newDay = !prev || localDay(prev.createdAt) !== day; const joined = !newDay && prev.senderId === m.senderId && Date.parse(m.createdAt) - Date.parse(prev.createdAt) < 300000 && !m.replyTo; return (
          <Fragment key={m._id}>{newDay && <p className="my-4 text-center text-sm text-dim">{longDay(day)}</p>}
            <div className={cx('group relative flex gap-3 rounded-xl px-2 py-1 hover:bg-card', !joined && 'mt-2')}><span className="w-9 shrink-0">{!joined && <Avatar user={memberOf(m.senderId)} size={36} />}</span>
              <div className="min-w-0 flex-1">{!joined && <p className="flex items-baseline gap-2"><span className="font-semibold">{nameOf(m.senderId)}</span><time dateTime={m.createdAt} className="text-[13px] text-dim">{time(m.createdAt)}</time></p>}
                {m.replyTo && <p className="my-1 truncate border-l-2 border-line2 pl-2.5 text-sm text-dim">{nameOf(m.replyTo.senderId)}: {m.replyTo.text || 'File'}</p>}{m.text && <p className="break-words whitespace-pre-wrap text-[#d9e1e2]">{withMentions(m.text)}</p>}{m.attachments?.map((d) => <Attachment key={d._id} doc={d} />)}</div>
              <IconButton icon={Reply} size={16} label={`Reply to ${nameOf(m.senderId)}`} className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 max-md:opacity-60" onClick={() => { setReply(m); input.current?.focus(); }} /></div></Fragment>); })}
        <p className="h-5 px-2 pt-1 text-sm text-sub" aria-live="polite">{typers.length > 0 && `${typers.join(', ')} ${typers.length === 1 ? 'is' : 'are'} typing`}</p>
      </div>
      <form onSubmit={send} className="relative shrink-0 border-t p-3 sm:px-5">
        {people.length > 0 && <div className="absolute bottom-full left-3 mb-1 w-64 rounded-xl border border-line2 bg-raised p-1.5 shadow-xl">{people.map((m) => <button key={m._id} type="button" onClick={() => mention(m)} className="flex h-10 w-full items-center gap-2 rounded-lg px-2 hover:bg-hover"><Avatar user={m} size={26} />{m.name}</button>)}</div>}
        {reply && <div className="mb-2 flex items-center gap-2 rounded-lg bg-raised pl-3 text-sm"><Reply size={14} className="shrink-0 text-mint" /><span className="min-w-0 flex-1 truncate">Replying to {nameOf(reply.senderId)}: {reply.text || 'File'}</span><IconButton icon={X} size={15} label="Cancel reply" onClick={() => setReply(null)} /></div>}
        {files.length > 0 && <div className="mb-2 flex flex-wrap gap-2">{files.map((f, i) => <span key={i} className="flex items-center gap-1 rounded-lg bg-raised pl-3 text-sm"><span className="max-w-48 truncate">{f.name}</span><IconButton icon={X} size={14} label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))} /></span>)}</div>}
        <div className="flex items-end gap-2"><label title="Attach a file" className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-[10px] text-sub focus-within:outline-2 focus-within:outline-mint hover:bg-hover hover:text-ink"><Paperclip size={18} /><span className="sr-only">Attach a file</span><input type="file" multiple accept={ACCEPT} className="sr-only" onChange={pickFile} /></label>
          <textarea ref={input} rows={1} aria-label="Message" placeholder="Write a message, or @ to mention someone" className="field max-h-40 !min-h-11 resize-none [field-sizing:content]" value={text} onChange={(e) => { setText(e.target.value); emit('typing', id); }} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { if (people.length) { e.preventDefault(); mention(people[0]); } else send(e); } }} />
          <Button type="submit" variant="primary" className="!h-11 !px-3.5" busy={busy} disabled={!text.trim() && !files.length} aria-label="Send">{!busy && <SendHorizontal size={18} />}</Button></div>
      </form>
    </div>
  );
}
