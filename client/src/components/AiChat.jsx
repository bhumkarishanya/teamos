import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, SendHorizontal, Trash2, X } from 'lucide-react';
import { api } from '../services/api.js';
import { useApi } from '../hooks/useApi.js';
import { useToast } from '../context/ToastContext.jsx';
import { Button, Confirm, IconButton, Logo, Resource } from './ui.jsx';
import Markdown from './Markdown.jsx';
import { cx } from '../utils/format.js';

const STARTERS = ['What tasks are remaining?', 'What should I work on next?', 'Which projects are delayed?', 'Who has the most pending tasks?', 'Give me a weekly progress report', 'Which tasks are blocked?', 'Summarize the latest project discussions', 'What happened in the team today?'];
const ENGINE = { groq: 'Answered by Groq from workspace data', assistant: 'Answered by TeamOS AI from the sample data', 'built-in': 'Answered by the built-in engine from workspace data' };

/** A change the assistant suggests. It runs only when this card is approved. */
function ActionCard({ action, onChange }) {
  const [busy, setBusy] = useState(''); const toast = useToast();
  const decide = async (verb) => { setBusy(verb); try { const a = await api.post(`/ai/actions/${action._id}/${verb}`); onChange(a); if (a.status === 'failed') toast(a.result, 'error'); else if (verb === 'approve') toast(a.result); } catch (e) { toast(e.message, 'error'); } finally { setBusy(''); } };
  return (
    <div className="mt-3 max-w-md topline rounded-2xl border border-line2 bg-card p-5"><p className="font-semibold">{action.label}</p>
      <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-[15px]">{action.details.map((d) => <div key={d.label} className="contents"><dt className="text-sub">{d.label}</dt><dd className="break-words">{d.value}</dd></div>)}</dl>
      {action.status === 'pending' ? <div className="mt-4 flex gap-2"><Button variant="primary" size="sm" icon={Check} busy={busy === 'approve'} disabled={!!busy} onClick={() => decide('approve')}>Approve</Button><Button size="sm" icon={X} disabled={!!busy} onClick={() => decide('reject')}>Decline</Button></div>
        : <p className={cx('mt-3 text-sm', action.status === 'approved' ? 'text-mint' : action.status === 'failed' ? 'text-red' : 'text-sub')}>{action.status === 'rejected' ? 'Declined. Nothing was changed.' : action.result}</p>}
    </div>
  );
}
export default function AiChat({ onBack }) {
  const state = useApi('/ai/history'); const [text, setText] = useState(''); const [waiting, setWaiting] = useState(null); const [clearing, setClearing] = useState(false); const toast = useToast(); const box = useRef(null); const input = useRef(null);
  const items = state.data?.messages || [];
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [items.length, waiting]);
  const ask = async (q) => {
    if (!q.trim() || waiting) return; setWaiting(q); setText('');
    try { const r = await api.post('/ai/chat', { message: q }); state.setData((d) => ({ ...d, messages: [...(d?.messages || []), r.question, r.reply] })); if (r.notice) toast(r.notice, 'error'); } catch (e) { setText(q); toast(e.message, 'error'); } finally { setWaiting(null); input.current?.focus(); }
  };
  const update = (a) => state.setData((d) => ({ ...d, messages: d.messages.map((m) => ({ ...m, actions: m.actions.map((x) => (x._id === a._id ? a : x)) })) }));
  const Mine = ({ children }) => <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md nav-on px-4 py-2.5 break-words whitespace-pre-wrap">{children}</div>;
  return (
    <div className="flex h-full min-w-0 flex-1 flex-col">
      <header className="flex h-16 shrink-0 items-center gap-3 border-b px-3 sm:px-5">{onBack && <IconButton icon={ArrowLeft} label="Back to conversations" className="md:hidden" onClick={onBack} />}<Logo size={34} tone="cyan" /><div className="min-w-0 flex-1"><h1 className="font-semibold">TeamOS AI</h1><p className="truncate text-sm text-dim">Sees only what you can see in this workspace</p></div>{items.length > 0 && <IconButton icon={Trash2} label="Clear conversation" onClick={() => setClearing(true)} />}</header>
      <div ref={box} className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6"><div className="mx-auto h-full max-w-3xl">
        <Resource state={state}>{() => (!items.length && !waiting ? (
          <div className="flex min-h-full flex-col justify-end pb-2"><p className="pill mb-4 w-fit">TeamOS AI</p><h2 className="text-[34px] leading-tight font-semibold">What do you want to know?</h2><p className="mt-2 max-w-lg text-sub">Ask about tasks, projects, people, meetings or discussions. I can also propose a change, and you decide whether it happens.</p>
            <div className="mt-7 grid gap-2 sm:grid-cols-2">{STARTERS.map((s) => <button key={s} onClick={() => ask(s)} className="min-h-12 rounded-xl border border-line2 bg-card px-4 py-2.5 text-left transition-colors hover:border-mint hover:bg-raised">{s}</button>)}</div></div>
        ) : <div className="space-y-6 pb-4">
          {items.map((m) => (m.role === 'user' ? <Mine key={m._id}>{m.content}</Mine> : <div key={m._id} className="flex gap-3"><Logo size={28} tone="cyan" /><div className="min-w-0 flex-1"><Markdown>{m.content}</Markdown>{m.actions.map((a) => <ActionCard key={a._id} action={a} onChange={update} />)}<p className="mt-2 text-[13px] text-dim">{ENGINE[m.engine] || ENGINE.assistant}</p></div></div>))}
          {waiting && <><Mine>{waiting}</Mine><div role="status" className="flex items-center gap-3 text-sub"><Logo size={28} tone="cyan" /><span className="animate-pulse">Reading your workspace</span></div></>}
        </div>)}</Resource></div></div>
      <form onSubmit={(e) => { e.preventDefault(); ask(text); }} className="shrink-0 border-t p-3 sm:px-6"><div className="mx-auto flex max-w-3xl items-end gap-2"><textarea ref={input} rows={1} aria-label="Ask TeamOS AI" placeholder="Ask a question, or say: Create a task..." className="field max-h-40 !min-h-11 resize-none [field-sizing:content]" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(text); } }} /><Button type="submit" variant="primary" className="!h-11 !px-3.5" busy={!!waiting} disabled={!text.trim()} aria-label="Ask">{!waiting && <SendHorizontal size={18} />}</Button></div></form>
      {clearing && <Confirm title="Clear this conversation?" action="Clear" onClose={() => setClearing(false)} onConfirm={async () => { await api.delete('/ai/history'); state.setData((d) => ({ ...d, messages: [] })); }}><p>Your questions and the answers will be deleted. Tasks and meetings are not affected.</p></Confirm>}
    </div>
  );
}
