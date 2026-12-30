import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderKanban, Plus } from 'lucide-react';
import { PROJECT_STATUSES, LABELS } from '@shared/constants.js';
import { shortDay } from '@shared/dates.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { AvatarStack, Badge, Button, Empty, LoadError, Loading, PageHead, Priority, Progress, Segmented } from '../components/ui.jsx';

export default function Projects() {
  const { canManage } = useAuth(); const { projects, projectsLoading, projectsError, reloadProjects, memberOf, nameOf, open } = useWorkspace(); const [status, setStatus] = useState('all');
  const list = projects.filter((p) => status === 'all' || p.status === status);
  return (
    <>
      <PageHead title="Projects">{canManage && <Button variant="primary" icon={Plus} onClick={() => open('project')}>New project</Button>}</PageHead>
      <div className="mb-5 overflow-x-auto"><Segmented label="Filter by status" value={status} onChange={setStatus} options={[['all', 'All'], ...PROJECT_STATUSES.map((s) => [s, LABELS[s]])]} /></div>
      {projectsLoading ? <Loading /> : projectsError ? <LoadError error={projectsError} retry={reloadProjects} /> : !list.length ? <div className="card"><Empty icon={FolderKanban} title={projects.length ? 'No projects with this status' : 'No projects yet'} action={canManage && !projects.length && <Button variant="primary" onClick={() => open('project')}>Create a project</Button>}>{!projects.length && !canManage && 'You will see projects here when you are added to one.'}</Empty></div> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{list.map((p) => (
          <Link key={p._id} to={`/projects/${p._id}`} className="card topline flex flex-col p-5 transition-colors hover:border-line2 hover:bg-raised">
            <div className="flex items-start justify-between gap-3"><h2 className="text-lg leading-snug font-semibold">{p.name}</h2><Badge value={p.status} /></div>
            <p className="mt-2 line-clamp-2 min-h-11 text-[15px] text-sub">{p.description || 'No description.'}</p>
            <div className="mt-5 flex items-baseline justify-between"><span className="text-[28px] leading-none font-semibold">{p.stats.progress}%</span><span className="text-sm text-sub">{p.stats.completed} of {p.stats.total} tasks{p.stats.overdue > 0 && <span className="text-red">, {p.stats.overdue} overdue</span>}</span></div>
            <div className="mt-3"><Progress value={p.stats.progress} label={`${p.name} progress`} /></div>
            <div className="mt-5 flex items-center justify-between gap-3 border-t pt-4 text-sm text-sub"><AvatarStack users={p.members.map(memberOf)} /><span className="flex items-center gap-4"><Priority value={p.priority} /><span className="whitespace-nowrap">Due {shortDay(p.endDate)}</span></span></div>
            <p className="sr-only">Managed by {nameOf(p.managerId)}</p>
          </Link>))}</div>)}
    </>
  );
}
