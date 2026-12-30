import { useState } from 'react';
import { Upload } from 'lucide-react';
import { ALLOWED_EXTENSIONS } from '@shared/constants.js';
import { useApi } from '../hooks/useApi.js';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { Button, PageHead, Resource } from '../components/ui.jsx';
import DocumentList from '../components/DocumentList.jsx';
import { ProjectOptions } from '../components/forms.jsx';

export default function Documents() {
  const { open, nameOf } = useWorkspace(); const [q, setQ] = useState(''); const [project, setProject] = useState(''); const [ext, setExt] = useState(''); const state = useApi('/documents', { entities: ['documents'] });
  const match = (d) => (!q || `${d.name} ${d.description} ${nameOf(d.createdBy)}`.toLowerCase().includes(q.toLowerCase())) && (!project || (project === 'none' ? !d.projectId : d.projectId === project)) && (!ext || d.extension === ext);
  return (
    <><PageHead title="Documents"><Button variant="primary" icon={Upload} onClick={() => open('upload')}>Upload</Button></PageHead>
      <div className="mb-5 flex flex-wrap gap-2"><input type="search" aria-label="Search documents" placeholder="Search by name, description or person" className="field min-w-56 flex-1" value={q} onChange={(e) => setQ(e.target.value)} /><select aria-label="Project" className="field !w-auto !min-w-40" value={project} onChange={(e) => setProject(e.target.value)}><ProjectOptions none="All projects" /><option value="none">Whole workspace</option></select><select aria-label="Format" className="field !w-auto !min-w-32" value={ext} onChange={(e) => setExt(e.target.value)}><option value="">All formats</option>{ALLOWED_EXTENSIONS.map((e) => <option key={e} value={e}>{e.toUpperCase()}</option>)}</select></div>
      <Resource state={state}>{(all) => <DocumentList docs={all.filter(match)} empty={all.length ? 'No documents match' : 'No documents yet'} />}</Resource></>
  );
}
