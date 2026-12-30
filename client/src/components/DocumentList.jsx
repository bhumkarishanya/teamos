import { useState } from 'react';
import { Download, FileImage, FileSpreadsheet, FileText, Pencil, Trash2 } from 'lucide-react';
import { shortDay } from '@shared/dates.js';
import { api, downloadDoc } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Confirm, Empty, IconButton } from './ui.jsx';
import { fileSize, localDay } from '../utils/format.js';

export const fileIcon = (ext) => ({ xlsx: FileSpreadsheet, png: FileImage, jpg: FileImage, jpeg: FileImage }[ext] || FileText);
export default function DocumentList({ docs, hideProject, empty = 'No documents yet' }) {
  const { user, canManage } = useAuth(); const { nameOf, projectOf, open } = useWorkspace(); const toast = useToast(); const [removing, setRemoving] = useState(null);
  if (!docs.length) return <div className="card"><Empty icon={FileText} title={empty}>Upload PDF, Word, Excel or image files.</Empty></div>;
  return (
    <div className="card divide-y">
      {docs.map((d) => { const Icon = fileIcon(d.extension); const mine = canManage || d.createdBy === user._id; return (
        <div key={d._id} className="flex items-center gap-4 px-4 py-3 sm:px-5"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-raised text-cyan"><Icon size={20} /></span>
          <div className="min-w-0 flex-1"><p className="font-medium break-words">{d.name}</p>{d.description && <p className="line-clamp-2 text-sm text-sub">{d.description}</p>}<p className="text-sm text-dim">{d.extension.toUpperCase()}, {fileSize(d.size)}. {nameOf(d.createdBy)}, {shortDay(localDay(d.createdAt))}{!hideProject && `. ${d.projectId ? projectOf(d.projectId)?.name || '' : 'Whole workspace'}`}</p></div>
          <div className="flex shrink-0"><IconButton icon={Download} label={`Download ${d.name}`} onClick={() => downloadDoc(d).catch((e) => toast(e.message, 'error'))} />{mine && <><IconButton icon={Pencil} label={`Edit ${d.name}`} className="max-sm:hidden" onClick={() => open('upload', { document: d })} /><IconButton icon={Trash2} label={`Delete ${d.name}`} onClick={() => setRemoving(d)} /></>}</div></div>); })}
      {removing && <Confirm title="Delete this document?" onClose={() => setRemoving(null)} onConfirm={async () => { await api.delete(`/documents/${removing._id}`); toast('Document deleted.'); }}><p>"{removing.name}" will be deleted for everyone. This cannot be undone.</p></Confirm>}
    </div>
  );
}
