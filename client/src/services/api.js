import axios from 'axios';
import { adapter, saveFile } from '@backend';
import { read, write } from '../utils/storage.js';

let token = read('teamos.token');
let workspaceId = read('teamos.workspace');
export const getToken = () => token;
export const setToken = (v) => { token = v; write('teamos.token', v); };
export const getWorkspaceId = () => workspaceId;
export const setWorkspaceId = (v) => { workspaceId = v; write('teamos.workspace', v); };

export const api = axios.create({ baseURL: '/api', ...(adapter && { adapter }) });
api.interceptors.request.use((c) => {
  if (token) c.headers.set('Authorization', `Bearer ${token}`);
  if (workspaceId) c.headers.set('X-Workspace-Id', workspaceId);
  return c;
});
let onExpired = () => {};
export const setOnExpired = (fn) => { onExpired = fn; };
api.interceptors.response.use((r) => r.data, async (err) => {
  let data = err.response?.data;
  if (data instanceof Blob) { try { data = JSON.parse(await data.text()); } catch { data = null; } }
  const out = new Error(data?.message || (err.response ? 'Something went wrong. Please try again.' : 'Cannot reach the server. Check your connection and try again.'));
  out.status = err.response?.status; out.fields = data?.fields || {};
  if (out.status === 401 && token && !String(err.config?.url).includes('/auth/login')) onExpired();
  throw out;
});

export const uploadFile = (file, fields = {}) => {
  const f = new FormData();
  f.append('file', file);
  Object.entries(fields).forEach(([k, v]) => v && f.append(k, v));
  return api.post('/documents', f);
};
export const fetchFile = (id) => api.get(`/documents/${id}/download`, { responseType: 'blob' });
export const downloadDoc = async (doc) => saveFile(await fetchFile(doc._id), doc.name);
export { saveFile };
