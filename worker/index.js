import { DurableObject } from 'cloudflare:workers';
import { CoopSimulation } from '../shared/coop-core.js';

const ROOM_PATH = /^\/(?:api\/coop|room)\/([A-Z0-9]{4,8})$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((origin) => origin.trim()).filter(Boolean);
    const origin = request.headers.get('Origin');
    const corsOrigin = allowed.includes(origin) ? origin : allowed[0] || '*';
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': corsOrigin, 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Max-Age': '86400' } });
    }
    if (url.pathname === '/health') {
      return Response.json({ ok: true, service: 'firebug-coop', version: '0.10.0' }, { headers: { 'Access-Control-Allow-Origin': corsOrigin, 'Cache-Control': 'no-store' } });
    }
    const match = url.pathname.match(ROOM_PATH);
    if (!match) return new Response('Not found', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }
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
    this.lastSnapshot = null;
  }

  async fetch(request) {
    if (this.sessions.size >= 2) return new Response('Room is full', { status: 403 });
    if (['playing', 'upgrade'].includes(this.simulation?.status)) return new Response('Room already started', { status: 409 });
    const url = new URL(request.url);
    const name = String(url.searchParams.get('name') || '训练者').replace(/[<>]/g, '').trim().slice(0, 12) || '训练者';
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    const occupied = new Set([...this.sessions.values()].map((session) => session.slot));
    const slot = [0, 1].find((value) => !occupied.has(value));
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
    } else if (message.type === 'choose' && this.simulation) {
      this.simulation.chooseUpgrade(session.id, message.index);
    } else if (message.type === 'map' && session.slot === 0 && !['playing', 'upgrade'].includes(this.simulation?.status)) {
      this.mapId = ['standard', 'rain', 'ward', 'garden'].includes(message.mapId) ? message.mapId : 'standard';
      this.broadcastLobby();
    } else if (message.type === 'start' && session.slot === 0 && this.sessions.size === 2) {
      if (!this.simulation || !['playing', 'upgrade'].includes(this.simulation.status)) this.startSimulation();
    } else if (message.type === 'ping') {
      this.send(socket, { type: 'pong', time: Date.now() });
    }
  }

  onClose(socket) {
    const session = this.sessions.get(socket);
    if (!session) return;
    this.sessions.delete(socket);
    if (this.simulation) {
      this.simulation.disconnect(session.id);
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
    this.simulation = new CoopSimulation(players, Date.now(), this.mapId || 'standard');
    this.tick = 0;
    this.lastSnapshot = null;
    clearTimeout(this.idleTimer);
    this.broadcast({ type: 'started' });
    this.broadcastSnapshot();
    this.stopLoop();
    this.loop = setInterval(() => {
      if (!this.simulation) return;
      this.simulation.step(1 / 20);
      this.tick += 1;
      if (this.tick % 2 === 0 || !['playing', 'upgrade'].includes(this.simulation.status)) this.broadcastSnapshot();
      if (!['playing', 'upgrade'].includes(this.simulation.status)) {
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
      mapId: this.mapId || 'standard',
      players: [...this.sessions.values()].map((session) => ({
        id: session.id, name: session.name, slot: session.slot, character: session.character
      }))
    });
  }

  broadcastSnapshot() {
    if (!this.simulation) return;
    const current = this.simulation.snapshot();
    const full = !this.lastSnapshot || this.tick % 40 === 0;
    this.broadcast(full ? current : diffSnapshots(this.lastSnapshot, current));
    this.lastSnapshot = current;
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

function diffSnapshots(previous, current) {
  const previousEnemies = new Map(previous.enemies.map((enemy) => [enemy.id, enemy]));
  const currentEnemies = new Map(current.enemies.map((enemy) => [enemy.id, enemy]));
  const previousPlayers = new Map(previous.players.map((player) => [player.id, player]));
  const previousProjectiles = new Set(previous.projectiles.map((projectile) => projectile.id));
  const currentProjectiles = new Set(current.projectiles.map((projectile) => projectile.id));
  const previousRings = new Set(previous.rings.map((ring) => ring.id));
  return {
    type: 'delta',
    status: current.status,
    mapId: current.mapId,
    time: current.time,
    wave: current.wave,
    waveTimer: current.waveTimer,
    level: current.level,
    xp: current.xp,
    nextXp: current.nextXp,
    kills: current.kills,
    gold: current.gold,
    players: current.players.map((player) => {
      const before = previousPlayers.get(player.id);
      return {
        id: player.id, x: player.x, y: player.y, hp: player.hp, maxHp: player.maxHp, speed: player.speed,
        barrier: player.barrier, barrierMax: player.barrierMax, pollution: player.pollution,
        cooldownRate: player.cooldownRate, upgradeCount: player.upgradeCount,
        ...(before?.upgradeCount !== player.upgradeCount ? { upgradeNames: player.upgradeNames } : {}),
        facing: player.facing, moving: player.moving, downed: player.downed, dead: player.dead,
        bleedout: player.bleedout, rescue: player.rescue, overdrive: player.overdrive, relayGuard: player.relayGuard,
        dualCooldown: player.dualCooldown, flameCooldown: player.flameCooldown
      };
    }),
    enemiesAdded: current.enemies.filter((enemy) => !previousEnemies.has(enemy.id)),
    enemiesUpdated: current.enemies.filter((enemy) => {
      const before = previousEnemies.get(enemy.id);
      return before && (before.x !== enemy.x || before.y !== enemy.y || before.hp !== enemy.hp || before.facing !== enemy.facing || before.telegraph !== enemy.telegraph || before.shielded !== enemy.shielded || before.phase !== enemy.phase);
    }).map((enemy) => ({
      id: enemy.id, x: enemy.x, y: enemy.y, hp: enemy.hp, facing: enemy.facing,
      telegraph: enemy.telegraph, maxTelegraph: enemy.maxTelegraph, targetX: enemy.targetX, targetY: enemy.targetY,
      phase: enemy.phase, shielded: enemy.shielded, healWindup: enemy.healWindup
    })),
    enemiesRemoved: previous.enemies.filter((enemy) => !currentEnemies.has(enemy.id)).map((enemy) => enemy.id),
    projectilesAdded: current.projectiles.filter((projectile) => !previousProjectiles.has(projectile.id)),
    projectilesRemoved: previous.projectiles.filter((projectile) => !currentProjectiles.has(projectile.id)),
    gems: current.gems.map((gem) => ({ id: gem.id, x: gem.x, y: gem.y, value: gem.value })),
    ringsAdded: current.rings.filter((ring) => !previousRings.has(ring.id)),
    strikes: current.strikes,
    ward: current.ward,
    garden: current.garden,
    relay: current.relay,
    weatherFlash: current.weatherFlash,
    draft: current.draft,
    events: current.events
  };
}
