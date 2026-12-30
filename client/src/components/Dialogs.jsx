import { useWorkspace } from '../context/WorkspaceContext.jsx';
import TaskPanel from './TaskPanel.jsx';
import { TaskForm, ProjectForm, EventForm, MeetingForm, ChannelForm, UploadForm } from './forms.jsx';

const KINDS = { task: TaskPanel, newTask: TaskForm, project: ProjectForm, event: EventForm, meeting: MeetingForm, channel: ChannelForm, upload: UploadForm };
/** One host for every dialog, so any screen can open any of them. */
export default function Dialogs() {
  const { dialog, close } = useWorkspace();
  const C = dialog && KINDS[dialog.kind];
  return C ? <C key={dialog.kind + (dialog.props.id || '')} {...dialog.props} onClose={close} /> : null;
}
