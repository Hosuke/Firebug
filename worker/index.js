import { DurableObject } from 'cloudflare:workers';
import { CoopSimulation } from '../shared/coop-core.js';

const ROOM_PATH = /^\/(?:api\/coop|room)\/([A-Z0-9]{4,8})$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return Response.json({ ok: true, service: 'firebug-coop' });
    }
    const match = url.pathname.match(ROOM_PATH);
    if (!match) return new Response('Not found', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((origin) => origin.trim()).filter(Boolean);
    const origin = request.headers.get('Origin');
    if (allowed.length && !allowed.includes(origin)) return new Response('Origin denied', { status: 403 });
    const id = env.FIREBUG_ROOMS.idFromName(match[1]);
    return env.FIREBUG_ROOMS.get(id).fetch(request);
  }
};

export class FirebugRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sessions = new Map();
    this.simulation = null;
    this.loop = null;
    this.tick = 0;
    this.idleTimer = null;
  }

  async fetch(request) {
    if (this.sessions.size >= 2) return new Response('Room is full', { status: 403 });
    const url = new URL(request.url);
    const name = String(url.searchParams.get('name') || '训练者').replace(/[<>]/g, '').trim().slice(0, 12) || '训练者';
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    const slot = this.sessions.size;
    const session = {
      id: crypto.randomUUID(),
      name,
      slot,
      character: slot === 0 ? 'firebug' : 'waterbug'
    };
    server.accept();
    this.sessions.set(server, session);
    server.addEventListener('message', (event) => this.onMessage(server, event));
    server.addEventListener('close', () => this.onClose(server));
    server.addEventListener('error', () => this.onClose(server));
    this.send(server, { type: 'welcome', id: session.id, slot, character: session.character, room: matchRoom(url.pathname) });
    this.armIdleTimeout();
    this.broadcastLobby();
    return new Response(null, { status: 101, webSocket: client });
  }

  onMessage(socket, event) {
    if (typeof event.data !== 'string' || event.data.length > 2048) return;
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    const session = this.sessions.get(socket);
    if (!session || !message || typeof message.type !== 'string') return;

    if (message.type === 'input' && this.simulation) {
      this.simulation.setInput(session.id, message.input);
    } else if (message.type === 'skill' && this.simulation) {
      this.simulation.queueSkill(session.id, message.skill);
    } else if (message.type === 'start' && session.slot === 0 && this.sessions.size === 2) {
      if (!this.simulation || this.simulation.status !== 'playing') this.startSimulation();
    } else if (message.type === 'ping') {
      this.send(socket, { type: 'pong', time: Date.now() });
    }
  }

  onClose(socket) {
    const session = this.sessions.get(socket);
    if (!session) return;
    this.sessions.delete(socket);
    if (this.simulation) {
      this.simulation.setInput(session.id, {});
      const player = this.simulation.player(session.id);
      if (player && this.simulation.status === 'playing') {
        player.dead = true;
        player.downed = false;
        player.hp = 0;
        this.simulation.events.push({ type: 'disconnect', text: `${player.name} 已断开连接` });
      }
      this.broadcastSnapshot();
    }
    if (this.sessions.size === 0) {
      this.stopLoop();
      clearTimeout(this.idleTimer);
      this.simulation = null;
    } else {
      this.armIdleTimeout();
      this.broadcastLobby();
    }
  }

  startSimulation() {
    const players = [...this.sessions.values()].sort((a, b) => a.slot - b.slot);
    this.simulation = new CoopSimulation(players, Date.now());
    this.tick = 0;
    clearTimeout(this.idleTimer);
    this.broadcast({ type: 'started' });
    this.broadcastSnapshot();
    this.stopLoop();
    this.loop = setInterval(() => {
      if (!this.simulation) return;
      this.simulation.step(1 / 20);
      this.tick += 1;
      if (this.tick % 2 === 0 || this.simulation.status !== 'playing') this.broadcastSnapshot();
      if (this.simulation.status !== 'playing') {
        this.stopLoop();
        this.armIdleTimeout();
      }
    }, 50);
  }

  stopLoop() {
    if (this.loop !== null) clearInterval(this.loop);
    this.loop = null;
  }

  armIdleTimeout() {
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      if (this.simulation?.status === 'playing') return;
      for (const socket of this.sessions.keys()) socket.close(1000, 'Room idle');
    }, 5 * 60 * 1000);
  }

  broadcastLobby() {
    this.broadcast({
      type: 'lobby',
      players: [...this.sessions.values()].map((session) => ({
        id: session.id, name: session.name, slot: session.slot, character: session.character
      }))
    });
  }

  broadcastSnapshot() {
    if (this.simulation) this.broadcast(this.simulation.snapshot());
  }

  broadcast(message) {
    const data = JSON.stringify(message);
    for (const socket of this.sessions.keys()) {
      if (socket.readyState === 1) socket.send(data);
    }
  }

  send(socket, message) {
    if (socket.readyState === 1) socket.send(JSON.stringify(message));
  }
}

function matchRoom(pathname) {
  return pathname.match(ROOM_PATH)?.[1] || '';
}
