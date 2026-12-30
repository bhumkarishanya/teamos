import { Server } from 'socket.io';
import { userFromToken, workspaceFor } from '../middleware/auth.js';
import { Channel, User } from '../models/index.js';
import { setIo, userRoom, workspaceRoom, emitToUsers, emitToWorkspace, trackConnect, trackDisconnect } from '../services/realtime.js';

export function attachSockets(httpServer, corsOrigin) {
  const io = new Server(httpServer, { cors: { origin: corsOrigin }, maxHttpBufferSize: 100_000 });
  setIo(io);
  io.use(async (socket, next) => {
    try {
      const user = await userFromToken(socket.handshake.auth?.token || '');
      if (!user) return next(new Error('unauthorized'));
      socket.data.userId = String(user._id);
      return next();
    } catch { return next(new Error('unauthorized')); }
  });

  io.on('connection', (socket) => {
    const { userId } = socket.data;
    socket.join(userRoom(userId));
    const first = trackConnect(userId);

    socket.on('workspace:join', async (id) => {
      try {
        const user = await User.findById(userId);
        const ws = user?.active && typeof id === 'string' ? await workspaceFor(user, id) : null;
        if (!ws) return;
        [...socket.rooms].filter((r) => r.startsWith('ws:')).forEach((r) => socket.leave(r));
        socket.join(workspaceRoom(ws._id));
        socket.data.workspaceId = String(ws._id);
        if (first) emitToWorkspace(ws._id, 'presence', { userId, online: true });
      } catch (e) { console.error('workspace:join', e.message); }
    });

    let lastTyping = 0;
    socket.on('typing', async (channelId) => {
      if (typeof channelId !== 'string' || !/^[a-f\d]{24}$/i.test(channelId) || Date.now() - lastTyping < 800) return;
      lastTyping = Date.now();
      try {
        const c = await Channel.findOne({ _id: channelId, members: userId }).select('members').lean();
        if (c) emitToUsers(c.members.map(String).filter((m) => m !== userId), 'typing', { channelId, userId });
      } catch (e) { console.error('typing', e.message); }
    });

    socket.on('disconnect', async () => {
      if (!trackDisconnect(userId)) return;
      if (socket.data.workspaceId) emitToWorkspace(socket.data.workspaceId, 'presence', { userId, online: false });
      await User.updateOne({ _id: userId }, { lastSeenAt: new Date() }, { timestamps: false }).catch(() => {});
    });
  });
  return io;
}
