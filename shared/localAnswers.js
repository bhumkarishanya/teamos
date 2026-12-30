// Built-in question answering. It reads only the records it is given, so it cannot
// invent a task or a name. The API uses it when no Groq key is configured or Groq is
// unreachable; the browser demo uses it too.
import { dayOf, relativeDay, shortDay, addDays } from './dates.js';
import { LABELS } from './constants.js';
import { isOpen, isOverdue, projectStats, rankNext, upcoming, weekProgress, workload, taskSummary, insightText } from './metrics.js';

const norm = (s) => (s || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const STOP = new Set('the a an is are has have had been be of in on for to my me our we us team task tasks project projects what which who when how many much does do did done with and or it this that yet still please tell show give list any all from by completed complete finished finish status remaining pending'.split(' '));

/** Finds the record whose name best matches the words in the question. */
function matchByName(items, key, q, minScore = 0.6) {
  const words = new Set(norm(q).split(' '));
  let best = null; let bestScore = 0;
  for (const item of items) {
    const all = norm(item[key]).split(' ').filter((w) => w.length > 1);
    const name = all.filter((w) => !STOP.has(w));
    const use = name.length ? name : all;
    const hit = use.filter((w) => words.has(w)).length;
    const score = norm(q).includes(norm(item[key])) ? 2 : hit / use.length;
    if (score > bestScore) { best = item; bestScore = score; }
  }
  return bestScore >= minScore ? best : null;
}
const matchMember = (members, q) => {
  const words = new Set(norm(q).split(' '));
  return members.find((m) => norm(q).includes(norm(m.name))) || members.find((m) => words.has(norm(m.name).split(' ')[0])) || null;
};

export function answerQuestion(question, data) {
  const { projects, tasks, members, activity = [], meetings = [], discussions = [], user, today, tz } = data;
  const q = norm(question);
  const nameOf = (id) => members.find((m) => m._id === id)?.name || 'Unassigned';
  const projOf = (id) => projects.find((p) => p._id === id)?.name || 'No project';
  const line = (t, { who = true, proj = true } = {}) => {
    const bits = [];
    if (who) bits.push(nameOf(t.assigneeId));
    if (proj) bits.push(projOf(t.projectId));
    bits.push(LABELS[t.priority]);
    if (t.dueDate && isOpen(t)) bits.push(isOverdue(t, today) ? `was due ${shortDay(t.dueDate)}, ${relativeDay(t.dueDate, today)}` : `due ${relativeDay(t.dueDate, today)}`);
    if (t.status === 'blocked') bits.push(`blocked${t.blockedReason ? `: ${t.blockedReason}` : ''}`);
    return `- **${t.title}** · ${bits.join(' · ')}`;
  };
  const listOf = (arr, opts, max = 10) => arr.slice(0, max).map((t) => line(t, opts)).join('\n') + (arr.length > max ? `\n- and ${arr.length - max} more` : '');
  const reply = (text, extra = {}) => ({ text, proposals: [], ...extra });
  const has = (...w) => w.some((x) => new RegExp(`\\b${x}`).test(q));

  /* --- Requests to change something become proposals; nothing is written here. --- */
  const raw = question.trim();
  let m = raw.match(/^(?:please\s+)?(?:create|add|make)\s+(?:a\s+|an\s+)?(?:new\s+)?(?:(urgent|high|medium|low)(?:\s+priority)?\s+)?task\s*(?:called|named|titled|to|:|for)?\s*["“']?(.+)$/i);
  if (m) {
    let rest = m[2].replace(/["”']/g, '');
    const who = matchMember(members, rest);
    const project = matchByName(projects, 'name', rest) || projects[0];
    let dueDate = null;
    if (/\btomorrow\b/i.test(rest)) dueDate = addDays(today, 1);
    else if (/\btoday\b/i.test(rest)) dueDate = today;
    else dueDate = rest.match(/\d{4}-\d{2}-\d{2}/)?.[0] || null;
    rest = rest.replace(/\s+(?:in|on|under)\s+(?:the\s+)?[\w\s]*?project\b.*$/i, '').replace(/\s*(?:,\s*)?(?:and\s+)?(?:assign(?:ed)?\s+(?:it\s+)?to|by|due|for)\s+.*$/i, '').trim();
    if (project) rest = rest.replace(new RegExp(`\\s+(?:in|on|under)\\s+(?:the\\s+)?${project.name}.*$`, 'i'), '');
    if (!project) return reply('Create a project first, then I can propose tasks inside it.');
    return reply(`Here is the task I would create in **${project.name}**. Nothing changes until you approve it.`, {
      proposals: [{ type: 'create_task', params: { title: rest.charAt(0).toUpperCase() + rest.slice(1), projectId: project._id, assigneeId: who?._id || null, priority: (m[1] || 'medium').toLowerCase(), dueDate } }],
    });
  }
  m = raw.match(/^(?:please\s+)?(?:mark|set|move|change)\s+(.+?)\s+(?:as|to)\s+(?:a\s+)?(done|complete[d]?|to ?do|in progress|in review|review|blocked)\b/i);
  if (m) {
    const task = matchByName(tasks, 'title', m[1], 0.5);
    const map = { done: 'completed', complete: 'completed', completed: 'completed', todo: 'todo', 'to do': 'todo', 'in progress': 'in_progress', 'in review': 'in_review', review: 'in_review', blocked: 'blocked' };
    if (!task) return reply(`I could not find a task that matches "${m[1]}" in the projects you can see.`);
    return reply('I can make this change once you approve it.', { proposals: [{ type: 'update_task_status', params: { taskId: task._id, status: map[m[2].toLowerCase()] } }] });
  }
  m = raw.match(/^(?:please\s+)?(?:re)?assign\s+(.+?)\s+to\s+(.+?)[.?!]?$/i);
  if (m) {
    const task = matchByName(tasks, 'title', m[1], 0.5);
    const who = matchMember(members, m[2]);
    if (!task) return reply(`I could not find a task that matches "${m[1]}".`);
    if (!who) return reply(`I could not find a team member called "${m[2]}".`);
    return reply('I can reassign this once you approve it.', { proposals: [{ type: 'assign_task', params: { taskId: task._id, assigneeId: who._id } }] });
  }

  m = raw.match(/^(?:please\s+)?(?:schedule|book|set up|create|add)\s+(?:a\s+|an\s+)?(?:new\s+)?meeting\s*(?:called|named|titled|about|for|:)?\s*(.*)$/i);
  if (m) {
    const rest = m[1].replace(/["“”']/g, '');
    const iso = rest.match(/\d{4}-\d{2}-\d{2}/)?.[0];
    const date = iso || (/\btoday\b/i.test(rest) ? today : /\btomorrow\b/i.test(rest) ? addDays(today, 1) : null);
    const clock = rest.match(/\bat\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
    if (!date || !clock) return reply('Tell me the day and time, for example: "Schedule a meeting called Launch review tomorrow at 15:00 with Priya and Arjun".');
    let hour = Number(clock[1]);
    if (/pm/i.test(clock[3] || '') && hour < 12) hour += 12;
    if (/am/i.test(clock[3] || '') && hour === 12) hour = 0;
    const words = new Set(norm(rest).split(' '));
    const title = rest.replace(/\s*\b(?:today|tomorrow|on\s+\d|at\s+\d|with)\b.*$/i, '').replace(/\s*\d{4}-.*$/, '').trim() || 'Team meeting';
    return reply('Here is the meeting I would schedule. Nothing is sent until you approve it.', { proposals: [{ type: 'schedule_meeting', params: { title: title.charAt(0).toUpperCase() + title.slice(1), date, time: `${String(hour).padStart(2, '0')}:${clock[2] || '00'}`, minutes: 30, participants: /\b(everyone|team|all)\b/i.test(rest) ? members.filter((x) => x.active !== false).map((x) => x._id) : members.filter((x) => words.has(norm(x.name).split(' ')[0])).map((x) => x._id) } }] });
  }

  /* --- Questions --- */
  const project = matchByName(projects, 'name', q);
  const others = members.filter((x) => x._id !== user._id);
  const person = matchMember(others, q);
  const isMe = /\b(i|my|me|mine)\b/.test(q);
  const scopeTasks = tasks.filter((t) => (!project || t.projectId === project._id) && (!person || t.assigneeId === person._id) && (!isMe || person || t.assigneeId === user._id));
  const scopeName = [person ? `for ${person.name}` : isMe ? 'for you' : '', project ? `in ${project.name}` : ''].filter(Boolean).join(' ');
  const scoped = scopeName ? ` ${scopeName}` : '';
  const open = scopeTasks.filter(isOpen);

  if (/\b(what should i|work on next|do next|prioriti[sz]e|focus)\b/.test(q)) {
    const mineRank = rankNext(tasks.filter((t) => t.assigneeId === user._id && (!project || t.projectId === project._id)), today);
    const team = /\bteam\b/.test(q) || !mineRank.length;
    const ranked = team ? rankNext(scopeTasks.length ? tasks.filter((t) => !project || t.projectId === project._id) : tasks, today) : mineRank;
    if (!ranked.length) return reply('There is no open work to prioritise. Everything is completed.');
    const intro = team && !/\bteam\b/.test(q) ? 'You have no open tasks. For the team, the most pressing work is:' : 'In order, based on deadline and priority:';
    return reply(`${intro}\n\n${ranked.slice(0, 5).map((t, i) => `${i + 1}. ${line(t, { who: team }).slice(2)}`).join('\n')}`);
  }
  if (has('project') && has('delay', 'late\\b', 'risk', 'behind', 'track') && !project) {
    const rows = projects.map((p) => ({ p, s: projectStats(p, tasks, today) }));
    const late = rows.filter((r) => ['late', 'at_risk'].includes(r.s.health));
    if (!late.length) return reply('No project is delayed. Every active project is on track.');
    return reply(`${plural(late.length, 'project')} need${late.length === 1 ? 's' : ''} attention:\n\n${late.map((r) => `- **${r.p.name}** · ${r.s.health === 'late' ? 'past its deadline' : 'at risk'} · ${r.s.progress}% complete\n${r.s.reasons.map((x) => `  - ${x}`).join('\n')}`).join('\n')}`);
  }
  if (has('week') && has('progress', 'report', 'summary', 'summar', 'how')) {
    const w = weekProgress(scopeTasks, today, tz);
    const over = scopeTasks.filter((t) => isOverdue(t, today));
    const s = taskSummary(scopeTasks, today);
    return reply([
      `**Week of ${shortDay(w.from)} to ${shortDay(w.to)}${scoped}**`,
      `${w.rate}% of this week's work is done: ${plural(w.done.length, 'task')} completed, ${w.open.length} still open and due by Sunday. Overall, ${s.completed} of ${s.total} tasks are complete.`,
      w.done.length ? `**Completed this week**\n${listOf(w.done, {}, 8)}` : '**Completed this week**\nNothing has been completed yet this week.',
      over.length ? `**Overdue**\n${listOf(over, {}, 8)}` : '**Overdue**\nNothing is overdue.',
      `**Next 7 days**\n${listOf(upcoming(scopeTasks, today, 7), {}, 6) || 'No deadlines.'}`,
    ].join('\n\n'));
  }
  if (has('meeting')) {
    const next = meetings.filter((x) => x.status === 'scheduled' && Date.parse(x.end) > Date.now()).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
    if (has('note', 'decision', 'decid', 'summar')) {
      const last = meetings.filter((x) => x.notes).sort((a, b) => Date.parse(b.start) - Date.parse(a.start))[0];
      if (!last) return reply('No meeting has notes yet.');
      return reply(`Notes from **${last.title}** (${shortDay(dayOf(last.start, tz))}):\n\n${last.summary || last.notes}${last.decisions?.length ? `\n\n**Decisions**\n${last.decisions.map((d) => `- ${d}`).join('\n')}` : ''}`);
    }
    if (!next.length) return reply('No meetings are scheduled.');
    return reply(`${plural(next.length, 'upcoming meeting')}:\n\n${next.slice(0, 8).map((x) => `- **${x.title}** · ${new Date(x.start).toLocaleString('en-GB', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${x.participants.map(nameOf).join(', ')}`).join('\n')}`);
  }
  if (has('discussion', 'conversation', 'chat', 'message')) {
    if (!discussions.length) return reply('There are no recent messages in the channels you belong to.');
    return reply(`The latest messages in your channels:\n\n${discussions.slice(0, 8).map((d) => `- **${d.channel}** · ${d.sender}: ${d.text.slice(0, 160)}`).join('\n')}`);
  }
  if (has('happen', 'activit') || (has('today') && has('team', 'summar'))) {
    const todays = activity.filter((a) => dayOf(a.createdAt, tz) === today);
    const list = todays.length ? todays : activity.slice(0, 8);
    const s = taskSummary(tasks, today);
    const status = `Right now: ${s.completed} completed, ${s.pending} pending, ${s.overdue} overdue. ${insightText({ projects, tasks, members, today, tz })}`;
    if (!list.length) return reply(`No activity has been recorded yet.\n\n${status}`);
    return reply(`${todays.length ? `**Today so far** (${plural(todays.length, 'update')})` : 'Nothing has been logged today. The latest activity was:'}\n\n${list.slice(0, 10).map((a) => `- ${nameOf(a.userId)} ${a.summary}`).join('\n')}\n\n${status}`);
  }
  if (has('block', 'stuck')) {
    const b = scopeTasks.filter((t) => t.status === 'blocked');
    return reply(b.length ? `${plural(b.length, 'task')} ${b.length === 1 ? 'is' : 'are'} blocked${scoped}:\n\n${listOf(b)}` : `Nothing is blocked${scoped}.`);
  }
  if (has('overdue', 'delay', 'late\\b', 'missed')) {
    const o = scopeTasks.filter((t) => isOverdue(t, today)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    return reply(o.length ? `${plural(o.length, 'task')} ${o.length === 1 ? 'is' : 'are'} overdue${scoped}:\n\n${listOf(o)}` : `Nothing is overdue${scoped}.`);
  }
  if (/\bwho\b/.test(q) || has('workload', 'capacity')) {
    const w = workload(members, project ? tasks.filter((t) => t.projectId === project._id) : tasks, today).filter((x) => x.pending);
    if (!w.length) return reply('Nobody has open tasks. All assigned work is completed.');
    if (has('most') && w[1]?.pending === w[0].pending) {
      const tied = w.filter((x) => x.pending === w[0].pending);
      return reply(`${tied.map((x) => `**${x.name}**`).join(' and ')} are tied with ${plural(w[0].pending, 'open task')} each.\n\n${w.map((x) => `- ${x.name}: ${x.pending} open${x.overdue ? `, ${x.overdue} overdue` : ''}`).join('\n')}`);
    }
    if (has('most')) return reply(`**${w[0].name}** has the most open work: ${plural(w[0].pending, 'task')}${w[0].overdue ? `, ${w[0].overdue} overdue` : ''}.\n\n${w.slice(1).map((x) => `- ${x.name}: ${x.pending}`).join('\n')}`);
    const un = tasks.filter((t) => isOpen(t) && !t.assigneeId && (!project || t.projectId === project._id)).length;
    return reply(`Open tasks by person${project ? ` in ${project.name}` : ''}:\n\n${w.map((x) => `- **${x.name}** · ${x.pending} open${x.overdue ? `, ${x.overdue} overdue` : ''} · ${x.completed} completed`).join('\n')}${un ? `\n\n${plural(un, 'open task')} ${un === 1 ? 'has' : 'have'} no assignee.` : ''}`);
  }
  if (has('deadline', 'due', 'approach', 'upcoming')) {
    const days = has('month') ? 30 : has('today') ? 0 : 7;
    const u = upcoming(scopeTasks, today, days);
    const label = days === 0 ? 'today' : `in the next ${days} days`;
    const pj = projects.filter((p) => p.status !== 'completed' && p.endDate >= today && p.endDate <= addDays(today, 30) && (!project || p._id === project._id));
    return reply(`${u.length ? `${plural(u.length, 'task')} due ${label}${scoped}:\n\n${listOf(u)}` : `No tasks are due ${label}${scoped}.`}${pj.length ? `\n\n**Project deadlines within 30 days**\n${pj.map((p) => `- ${p.name}: ${shortDay(p.endDate)}`).join('\n')}` : ''}`);
  }
  const named = matchByName(tasks, 'title', q, 0.6);
  if (named && !project) {
    return reply(`**${named.title}** is marked **${LABELS[named.status]}** and is assigned to ${nameOf(named.assigneeId)} (${projOf(named.projectId)}${named.dueDate ? `, due ${shortDay(named.dueDate)}` : ''}).${named.blockedReason && named.status === 'blocked' ? ` It is blocked: ${named.blockedReason}.` : ''}`);
  }
  if (has('complet', 'finish', 'done') && !/\bnot\b/.test(q)) {
    let done = scopeTasks.filter((t) => t.status === 'completed');
    let when = '';
    if (has('today')) { done = done.filter((t) => t.completedAt && dayOf(t.completedAt, tz) === today); when = ' today'; }
    else if (has('week')) { done = weekProgress(scopeTasks, today, tz).done; when = ' this week'; }
    done.sort((a, b) => Date.parse(b.completedAt || 0) - Date.parse(a.completedAt || 0));
    return reply(done.length ? `${plural(done.length, 'task')} completed${when}${scoped}:\n\n${done.slice(0, 12).map((t) => `- **${t.title}** · ${nameOf(t.assigneeId)} · ${projOf(t.projectId)}${t.completedAt ? ` · ${shortDay(dayOf(t.completedAt, tz))}` : ''}`).join('\n')}${done.length > 12 ? `\n- and ${done.length - 12} more` : ''}` : `No tasks were completed${when}${scoped}.`);
  }
  if (has('remain', 'pending', 'open', 'left', 'incomplete', 'task', 'todo') && !(project && has('progress', 'status'))) {
    if (!open.length) return reply(`There are no remaining tasks${scoped}.`);
    const hi = open.filter((t) => ['high', 'urgent'].includes(t.priority)).length;
    const ov = open.filter((t) => isOverdue(t, today)).length;
    return reply(`${plural(open.length, 'task')} remaining${scoped}. ${hi} high priority or urgent, ${ov} overdue.\n\n${listOf(rankNext(open, today), { who: !isMe, proj: !project })}`);
  }
  if (project) {
    const s = projectStats(project, tasks, today);
    return reply(`**${project.name}** is ${s.progress}% complete (${s.completed} of ${s.total} tasks), managed by ${nameOf(project.managerId)}, due ${shortDay(project.endDate)}.\n\n${s.reasons.length ? `Needs attention:\n${s.reasons.map((r) => `- ${r}`).join('\n')}` : 'It is on track.'}`);
  }
  if (person) {
    const s = taskSummary(scopeTasks, today);
    return reply(`**${person.name}** (${person.title || LABELS[person.role]}) has ${s.pending} open and ${s.completed} completed tasks, ${s.overdue} overdue.${open.length ? `\n\n${listOf(rankNext(open, today), { who: false })}` : ''}`);
  }
  if (has('progress', 'status', 'summar', 'risk', 'report', 'overview')) {
    return reply(`${insightText({ projects, tasks, members, today, tz })}\n\n${projects.map((p) => { const s = projectStats(p, tasks, today); return `- **${p.name}** · ${s.progress}% · ${s.completed}/${s.total} tasks${s.overdue ? ` · ${s.overdue} overdue` : ''}`; }).join('\n')}`);
  }
  return reply('I could not match that to your workspace data. Try asking about remaining, completed, overdue or blocked tasks, a project or person by name, upcoming deadlines, this week\'s progress, or what to work on next.', { unmatched: true });
}

/** Rule-based reading of meeting notes, for when no language model is available. */
export function analyseNotes(notes, members) {
  const lines = notes.split(/\n+|(?<=[.!?])\s+/).map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim()).filter(Boolean);
  const decisions = lines.filter((l) => /\b(decided|decision|agreed|approved|confirmed|we will go with)\b/i.test(l)).map((l) => l.replace(/^decision:\s*/i, ''));
  const actionItems = lines.filter((l) => /\b(action|todo|to do|will|needs? to|must|should)\b/i.test(l) && !decisions.includes(l.replace(/^decision:\s*/i, '')))
    .map((l) => ({ title: l.replace(/^(action|todo)( item)?:\s*/i, '').replace(/[.]$/, ''), assigneeId: matchMember(members, l)?._id || null, dueDate: null }));
  return { summary: lines.slice(0, 3).join(' '), decisions, actionItems };
}
