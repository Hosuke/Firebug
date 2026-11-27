const WIDTH = 640;
const HEIGHT = 360;
const TAU = Math.PI * 2;
const $ = (id) => document.getElementById(id);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

class FirebugCoop {
  constructor() {
    this.canvas = $('game');
    this.context = this.canvas.getContext('2d');
    this.context.imageSmoothingEnabled = false;
    this.sprites = {
      firebug: StackFactory.createFire(),
      waterbug: StackFactory.createWater(),
      elite: StackFactory.createElite()
    };
    this.crawlerFrames = StackFactory.createCrawler();
    this.socket = null;
    this.playerId = null;
    this.slot = null;
    this.room = '';
    this.snapshot = null;
    this.lobbyPlayers = [];
    this.playing = false;
    this.keys = new Set();
    this.mouse = { x: WIDTH / 2, y: HEIGHT / 2, active: false };
    this.camera = { x: 0, y: 0 };
    this.displays = new Map();
    this.lastTime = performance.now();
    this.demoTime = 0;
    this.ping = null;
    this.lastPingSent = 0;
    this.eventTimer = null;
    this.toastTimer = null;
    this.decor = this.createDecor();
    this.workerBase = new URLSearchParams(location.search).get('worker') || this.defaultWorkerBase();
    $('connection-message').textContent = location.hostname === '127.0.0.1' || location.hostname === 'localhost'
      ? '本地联机服务器：127.0.0.1:8787'
      : '联机服务器：当前站点 /api/coop';
    $('player-name').value = localStorage.getItem('firebug-coop-name') || '训练者';
    this.bindEvents();
    setInterval(() => this.sendInput(), 50);
    setInterval(() => this.sendPing(), 2000);
    requestAnimationFrame((time) => this.loop(time));
  }

  defaultWorkerBase() {
    if (['127.0.0.1', 'localhost'].includes(location.hostname)) return 'ws://127.0.0.1:8787/api/coop';
    return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/coop`;
  }

  createDecor() {
    let seed = 32020310;
    const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    return Array.from({ length: 80 }, () => ({ x: (random() - 0.5) * 1500, y: (random() - 0.5) * 1500, size: 4 + random() * 12 }));
  }

  bindEvents() {
    $('create-button').addEventListener('click', () => this.connect(this.makeRoomCode()));
    $('join-button').addEventListener('click', () => {
      const code = $('room-input').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (code.length !== 6) { this.connectionError('请输入六位房间码。'); return; }
      this.connect(code);
    });
    $('room-input').addEventListener('keydown', (event) => { if (event.key === 'Enter') $('join-button').click(); });
    $('room-code').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(this.room); this.toast('房间码已复制'); }
      catch { this.toast(`房间码：${this.room}`); }
    });
    $('start-coop-button').addEventListener('click', () => this.send({ type: 'start' }));
    $('restart-button').addEventListener('click', () => {
      $('result-screen').classList.add('hidden');
      this.send({ type: 'start' });
    });
    for (const id of ['leave-button', 'coop-leave-game', 'result-leave']) $(id).addEventListener('click', () => this.leave());
    $('skill-q').addEventListener('click', () => this.send({ type: 'skill', skill: 'dual' }));
    $('skill-e').addEventListener('click', () => this.send({ type: 'skill', skill: 'flame' }));
    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code) && this.playing) event.preventDefault();
      if (!this.playing) return;
      this.keys.add(event.code);
      if (event.repeat) return;
      if (event.code === 'KeyQ' || event.code === 'Space') this.send({ type: 'skill', skill: 'dual' });
      if (event.code === 'KeyE') this.send({ type: 'skill', skill: 'flame' });
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());
    this.canvas.addEventListener('pointermove', (event) => {
      const rect = this.canvas.getBoundingClientRect();
      const scale = Math.max(rect.width / WIDTH, rect.height / HEIGHT);
      const offsetX = (rect.width - WIDTH * scale) / 2;
      const offsetY = (rect.height - HEIGHT * scale) / 2;
      this.mouse.x = (event.clientX - rect.left - offsetX) / scale;
      this.mouse.y = (event.clientY - rect.top - offsetY) / scale;
      this.mouse.active = true;
    });
    this.canvas.addEventListener('pointerdown', (event) => {
      if (!this.playing) return;
      if (event.button === 0) this.send({ type: 'skill', skill: 'dual' });
      if (event.button === 2) this.send({ type: 'skill', skill: 'flame' });
    });
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  makeRoomCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const values = crypto.getRandomValues(new Uint8Array(6));
    return [...values].map((value) => alphabet[value % alphabet.length]).join('');
  }

  connect(room) {
    const name = $('player-name').value.trim().slice(0, 12) || '训练者';
    localStorage.setItem('firebug-coop-name', name);
    if (this.socket) this.socket.close();
    this.room = room;
    this.connectionError(`正在连接房间 ${room}…`, false);
    const url = `${this.workerBase}/${room}?name=${encodeURIComponent(name)}`;
    try { this.socket = new WebSocket(url); }
    catch { this.connectionError('联机地址无效。'); return; }
    this.socket.addEventListener('open', () => { $('server-status').textContent = 'SERVER · CONNECTED'; });
    this.socket.addEventListener('message', (event) => {
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      this.onMessage(message);
    });
    this.socket.addEventListener('error', () => this.connectionError('无法连接联机服务器，请确认 Worker 已启动。'));
    this.socket.addEventListener('close', () => {
      $('server-status').textContent = 'SERVER · OFFLINE';
      if (this.playing) {
        this.resetConnection();
        this.connectionError('与房间的连接已断开。');
      }
    });
  }

  onMessage(message) {
    if (message.type === 'welcome') {
      this.playerId = message.id;
      this.slot = message.slot;
      this.room = message.room;
      $('connection-setup').classList.add('hidden');
      $('room-lobby').classList.remove('hidden');
      $('room-code').textContent = this.room;
      $('hud-room').textContent = `ROOM / ${this.room}`;
    } else if (message.type === 'lobby') {
      this.lobbyPlayers = message.players;
      this.updateLobby();
    } else if (message.type === 'started') {
      this.playing = true;
      this.snapshot = null;
      this.displays.clear();
      $('lobby-screen').classList.add('hidden');
      $('result-screen').classList.add('hidden');
      $('hud').classList.remove('hidden');
    } else if (message.type === 'snapshot') {
      const previousStatus = this.snapshot?.status;
      this.snapshot = message;
      this.playing = message.status === 'playing';
      this.updateHUD();
      for (const event of message.events) this.toast(event.text);
      if (message.status !== 'playing' && previousStatus === 'playing') this.showResult();
    } else if (message.type === 'pong') {
      this.ping = Math.max(0, Math.round(performance.now() - this.lastPingSent));
    }
  }

  updateLobby() {
    const slots = [0, 1].map((slot) => this.lobbyPlayers.find((player) => player.slot === slot));
    $('lobby-players').innerHTML = slots.map((player, slot) => player
      ? `<div class="lobby-player ${slot ? 'water' : ''}"><span>0${slot + 1}</span><div><strong>${player.name}</strong><small>${slot ? '水虫 · 夜行水影' : '火虫 · 原初训练者'}</small></div><b>${slot === this.slot ? 'YOU' : 'READY'}</b></div>`
      : `<div class="lobby-player empty"><span>02</span><div><strong>等待连接</strong><small>水虫 · 夜行水影</small></div><b>EMPTY</b></div>`
    ).join('');
    const button = $('start-coop-button');
    button.disabled = this.lobbyPlayers.length !== 2;
    button.innerHTML = this.lobbyPlayers.length === 2
      ? this.slot === 0 ? '开始协同训练 <small>ENTER</small>' : '等待火虫开始 <small>READY</small>'
      : '等待另一名玩家 <small>02</small>';
    if (this.slot !== 0) button.disabled = true;
  }

  sendInput() {
    if (!this.playing || !this.snapshot) return;
    const local = this.snapshot.players.find((player) => player.id === this.playerId);
    if (!local) return;
    const screen = this.worldToScreen(local.x, local.y);
    const aim = this.mouse.active ? Math.atan2(this.mouse.y - screen.y, this.mouse.x - screen.x) : 0;
    this.send({
      type: 'input',
      input: {
        up: this.keys.has('KeyW') || this.keys.has('ArrowUp'),
        down: this.keys.has('KeyS') || this.keys.has('ArrowDown'),
        left: this.keys.has('KeyA') || this.keys.has('ArrowLeft'),
        right: this.keys.has('KeyD') || this.keys.has('ArrowRight'),
        aim
      }
    });
  }

  sendPing() {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    this.lastPingSent = performance.now();
    this.send({ type: 'ping' });
  }

  send(message) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  leave() {
    if (this.socket) this.socket.close();
    this.resetConnection();
  }

  resetConnection() {
    this.socket = null;
    this.playing = false;
    this.snapshot = null;
    this.playerId = null;
    this.slot = null;
    this.keys.clear();
    $('hud').classList.add('hidden');
    $('result-screen').classList.add('hidden');
    $('lobby-screen').classList.remove('hidden');
    $('connection-setup').classList.remove('hidden');
    $('room-lobby').classList.add('hidden');
  }

  connectionError(message, error = true) {
    $('connection-message').textContent = message;
    $('connection-message').classList.toggle('error', error);
  }

  localPlayer() { return this.snapshot?.players.find((player) => player.id === this.playerId); }

  updateHUD() {
    const snapshot = this.snapshot;
    if (!snapshot) return;
    const local = this.localPlayer();
    if (!local) return;
    $('wave-value').textContent = String(snapshot.wave).padStart(2, '0');
    $('wave-progress').style.width = `${clamp(snapshot.waveTimer / snapshot.waveDuration * 100, 0, 100)}%`;
    $('kill-value').textContent = snapshot.kills;
    $('ping-value').textContent = this.ping === null ? '--' : `${this.ping}ms`;
    $('level-value').textContent = snapshot.level;
    $('xp-value').textContent = `${snapshot.xp} / ${snapshot.nextXp}`;
    $('xp-fill').style.width = `${snapshot.xp / snapshot.nextXp * 100}%`;
    $('health-value').textContent = `${Math.ceil(Math.max(0, local.hp))} / ${local.maxHp}`;
    $('health-fill').style.width = `${clamp(local.hp / local.maxHp * 100, 0, 100)}%`;
    const water = local.character === 'waterbug';
    $('local-name').textContent = local.name;
    $('local-character').textContent = water ? '水虫 · 夜行水影' : '火虫 · 原初训练者';
    $('dual-name').textContent = water ? '飞镖' : '双枪';
    $('flame-name').textContent = water ? '暗噬' : '焰爆';
    $('local-portrait').style.filter = water ? 'hue-rotate(210deg) brightness(.75)' : '';
    this.updateSkill('skill-q', local.dualCooldown, water ? 11 : 10);
    this.updateSkill('skill-e', local.flameCooldown, water ? 8 : 9);
    $('network-readout').textContent = `20 HZ SIM · 10 HZ SYNC · ${snapshot.enemies.length} HOSTILES · ${this.ping === null ? '--' : this.ping + ' MS'}`;
    $('player-panels').innerHTML = snapshot.players.map((player) => `
      <div class="coop-player-panel ${player.character === 'waterbug' ? 'water' : ''} ${player.downed ? 'downed' : ''}">
        <div><strong>${player.name}${player.id === this.playerId ? ' / 你' : ''}</strong><small>${Math.ceil(Math.max(0, player.hp))} HP</small></div>
        <div class="player-health"><span style="width:${clamp(player.hp / player.maxHp * 100, 0, 100)}%"></span></div>
        ${player.downed ? `<p>倒地 · ${player.bleedout.toFixed(1)}s</p>` : player.dead ? '<p>连接或数据已丢失</p>' : ''}
      </div>`).join('');
    const downed = snapshot.players.find((player) => player.downed);
    $('rescue-prompt').classList.toggle('hidden', !downed);
    if (downed) {
      $('rescue-text').textContent = downed.id === this.playerId ? '你已倒地，等待队友靠近' : `靠近 ${downed.name} 进行救援`;
      $('rescue-fill').style.width = `${downed.rescue / 2.5 * 100}%`;
    }
  }

  updateSkill(id, cooldown, maximum) {
    const button = $(id);
    button.classList.toggle('ready', cooldown <= 0);
    button.querySelector('.cooldown').textContent = cooldown > 0 ? cooldown.toFixed(cooldown < 3 ? 1 : 0) : '';
    button.querySelector('.cooldown-mask').style.transform = `scaleY(${clamp(cooldown / maximum, 0, 1)})`;
  }

  showResult() {
    const snapshot = this.snapshot;
    $('result-title').textContent = snapshot.status === 'victory' ? '协同训练完成' : '协同训练失败';
    $('result-quote').textContent = snapshot.status === 'victory' ? '两份数据，均已回收。做得不错。' : '连接另一份数据，再试一次。';
    $('result-wave').textContent = String(snapshot.wave).padStart(2, '0');
    $('result-level').textContent = snapshot.level;
    $('result-kills').textContent = snapshot.kills;
    $('result-gold').textContent = snapshot.gold;
    $('restart-button').classList.toggle('hidden', this.slot !== 0);
    $('result-screen').classList.remove('hidden');
  }

  toast(message) {
    clearTimeout(this.toastTimer);
    $('toast').textContent = message;
    $('toast').classList.remove('hidden');
    $('toast').style.animation = 'none';
    void $('toast').offsetWidth;
    $('toast').style.animation = '';
    this.toastTimer = setTimeout(() => $('toast').classList.add('hidden'), 2400);
  }

  loop(time) {
    const dt = Math.max(0, Math.min((time - this.lastTime) / 1000, 0.05));
    this.lastTime = time;
    this.demoTime += dt;
    this.updateDisplays(dt);
    this.render();
    requestAnimationFrame((next) => this.loop(next));
  }

  updateDisplays(dt) {
    if (!this.snapshot) return;
    const entities = [...this.snapshot.players, ...this.snapshot.enemies];
    for (const entity of entities) {
      if (!this.displays.has(entity.id)) this.displays.set(entity.id, { x: entity.x, y: entity.y });
      const display = this.displays.get(entity.id);
      const smoothing = entity.id === this.playerId ? 24 : 14;
      display.x += (entity.x - display.x) * Math.min(1, dt * smoothing);
      display.y += (entity.y - display.y) * Math.min(1, dt * smoothing);
    }
    const localDisplay = this.displays.get(this.playerId);
    const local = this.localPlayer();
    if (localDisplay && local) {
      this.camera.x += (localDisplay.x - this.camera.x) * Math.min(1, dt * 7);
      this.camera.y += (localDisplay.y - this.camera.y) * Math.min(1, dt * 7);
    }
  }

  position(entity) { return this.displays.get(entity.id) || entity; }
  worldToScreen(x, y) { return { x: x - this.camera.x + WIDTH / 2, y: y - this.camera.y + HEIGHT / 2 }; }

  render() {
    const context = this.context;
    context.imageSmoothingEnabled = false;
    context.clearRect(0, 0, WIDTH, HEIGHT);
    if (!this.snapshot) {
      this.camera.x = 0; this.camera.y = 0;
      this.drawFloor();
      const fire = this.sprites.firebug.frame(this.demoTime * 0.3, 0);
      const water = this.sprites.waterbug.frame(-this.demoTime * 0.3, 0);
      context.save();
      context.globalAlpha = 0.65;
      context.shadowColor = '#72f1ef'; context.shadowBlur = 20;
      context.drawImage(fire, WIDTH * 0.43 - 36, HEIGHT * 0.57 - 78, 72, 102);
      context.shadowColor = '#ff5eba';
      context.drawImage(water, WIDTH * 0.54 - 36, HEIGHT * 0.59 - 78, 72, 102);
      context.restore();
      return;
    }
    this.drawFloor();
    this.drawGems();
    this.drawRings();
    const drawables = [
      ...this.snapshot.enemies.map((value) => ({ kind: 'enemy', value })),
      ...this.snapshot.players.map((value) => ({ kind: 'player', value }))
    ];
    drawables.sort((a, b) => this.position(a.value).y - this.position(b.value).y);
    for (const item of drawables) {
      if (item.kind === 'enemy') this.drawEnemy(item.value);
      else this.drawPlayer(item.value);
    }
    this.drawProjectiles();
    if (this.playing && this.mouse.active) this.drawCrosshair();
  }

  drawFloor() {
    const context = this.context;
    context.fillStyle = '#0a1218'; context.fillRect(0, 0, WIDTH, HEIGHT);
    const left = this.camera.x - WIDTH / 2;
    const top = this.camera.y - HEIGHT / 2;
    context.strokeStyle = '#14232b'; context.beginPath();
    for (let x = Math.floor(left / 64) * 64; x < left + WIDTH + 64; x += 64) {
      const point = this.worldToScreen(x, 0); context.moveTo(Math.round(point.x) + .5, 0); context.lineTo(Math.round(point.x) + .5, HEIGHT);
    }
    for (let y = Math.floor(top / 64) * 64; y < top + HEIGHT + 64; y += 64) {
      const point = this.worldToScreen(0, y); context.moveTo(0, Math.round(point.y) + .5); context.lineTo(WIDTH, Math.round(point.y) + .5);
    }
    context.stroke();
    for (const item of this.decor) {
      const point = this.worldToScreen(item.x, item.y);
      if (point.x < -30 || point.x > WIDTH + 30 || point.y < -30 || point.y > HEIGHT + 30) continue;
      context.strokeStyle = '#192b32'; context.strokeRect(Math.round(point.x), Math.round(point.y), item.size * 2, item.size);
    }
    const center = this.worldToScreen(0, 0);
    context.save(); context.translate(center.x, center.y); context.scale(1, .6);
    context.strokeStyle = 'rgba(201,255,82,.12)'; context.beginPath(); context.arc(0, 0, 72, 0, TAU); context.stroke(); context.restore();
    const light = context.createRadialGradient(WIDTH / 2, HEIGHT / 2, 30, WIDTH / 2, HEIGHT / 2, 260);
    light.addColorStop(0, 'rgba(71,123,132,.055)'); light.addColorStop(1, 'rgba(0,0,0,.16)');
    context.fillStyle = light; context.fillRect(0, 0, WIDTH, HEIGHT);
  }

  drawPlayer(player) {
    const position = this.position(player);
    const point = this.worldToScreen(position.x, position.y);
    const context = this.context;
    context.fillStyle = 'rgba(0,0,0,.38)'; context.beginPath(); context.ellipse(point.x, point.y + 3, 12, 4, 0, 0, TAU); context.fill();
    context.strokeStyle = player.id === this.playerId ? '#c9ff52' : '#ff5eba';
    context.beginPath(); context.ellipse(point.x, point.y + 3, 14, 5, 0, 0, TAU); context.stroke();
    const sprite = this.sprites[player.character].frame(player.facing, player.moving ? Math.floor(player.animationTime) % 4 : 0);
    context.save();
    if (player.downed || player.dead) context.globalAlpha = .4;
    if (player.overdrive > 0) { context.shadowColor = '#e6be72'; context.shadowBlur = 12; }
    if (player.downed) {
      context.translate(point.x, point.y); context.rotate(Math.PI / 2);
      context.drawImage(sprite, -24, -52);
    } else if (!player.dead) {
      context.drawImage(sprite, Math.round(point.x - 24), Math.round(point.y - 52));
    }
    context.restore();
    context.textAlign = 'center'; context.font = '7px "PingFang SC", sans-serif';
    context.fillStyle = player.id === this.playerId ? '#c9ff52' : '#f0a3c2';
    context.fillText(player.name, point.x, point.y - 48);
    if (player.downed) {
      context.fillStyle = '#ff557f'; context.font = '9px ui-monospace, monospace';
      context.fillText(`${player.bleedout.toFixed(1)}s`, point.x, point.y - 20);
    }
  }

  drawEnemy(enemy) {
    const position = this.position(enemy);
    const point = this.worldToScreen(position.x, position.y);
    if (point.x < -50 || point.x > WIDTH + 50 || point.y < -70 || point.y > HEIGHT + 40) return;
    const context = this.context;
    context.fillStyle = 'rgba(0,0,0,.35)'; context.beginPath(); context.ellipse(point.x, point.y + 3, enemy.type === 'elite' ? 15 : 9, 3, 0, 0, TAU); context.fill();
    context.save();
    if (enemy.hitFlash > 0) context.filter = `brightness(${1 + enemy.hitFlash * 2.5})`;
    if (enemy.type === 'elite') {
      const sprite = this.sprites.elite.frame(enemy.facing, Math.floor(enemy.animationTime) % 2);
      context.drawImage(sprite, Math.round(point.x - 24), Math.round(point.y - 52));
    } else {
      const sprite = this.crawlerFrames[Math.floor(enemy.animationTime) % 2];
      context.drawImage(sprite, Math.round(point.x - 12), Math.round(point.y - 23));
    }
    context.restore();
    context.fillStyle = ['#ef856d', '#b9a4f2', '#82dce8', '#89c979', '#f0d88a', '#9a78ba'][enemy.weak];
    context.fillRect(Math.round(point.x) - 1, Math.round(point.y) - (enemy.type === 'elite' ? 48 : 28), 3, 3);
  }

  drawProjectiles() {
    const context = this.context;
    for (const projectile of this.snapshot.projectiles) {
      const point = this.worldToScreen(projectile.x, projectile.y);
      context.shadowColor = projectile.color; context.shadowBlur = 7;
      context.strokeStyle = projectile.color; context.globalAlpha = .45;
      context.beginPath(); context.moveTo(point.x - projectile.vx * .025, point.y - projectile.vy * .025); context.lineTo(point.x, point.y); context.stroke();
      context.globalAlpha = 1; context.fillStyle = '#eafcfc'; context.fillRect(Math.round(point.x) - 1, Math.round(point.y) - 1, 3, 3);
    }
    context.shadowBlur = 0;
  }

  drawGems() {
    const context = this.context;
    for (const gem of this.snapshot.gems) {
      const point = this.worldToScreen(gem.x, gem.y);
      const bob = Math.sin(gem.time * 5) * 2;
      context.fillStyle = gem.value > 2 ? '#e4c17d' : '#c9ff52'; context.shadowColor = context.fillStyle; context.shadowBlur = 8;
      context.beginPath(); context.moveTo(point.x, point.y - 5 + bob); context.lineTo(point.x + 3, point.y + bob); context.lineTo(point.x, point.y + 5 + bob); context.lineTo(point.x - 3, point.y + bob); context.closePath(); context.fill();
    }
    context.shadowBlur = 0;
  }

  drawRings() {
    const context = this.context;
    for (const ring of this.snapshot.rings) {
      const point = this.worldToScreen(ring.x, ring.y);
      context.globalAlpha = clamp(ring.life * 1.8, 0, 1); context.strokeStyle = ring.color; context.lineWidth = 2;
      context.beginPath(); context.ellipse(point.x, point.y, ring.radius, ring.radius * .6, 0, 0, TAU); context.stroke();
    }
    context.globalAlpha = 1; context.lineWidth = 1;
  }

  drawCrosshair() {
    const context = this.context;
    const x = Math.round(this.mouse.x); const y = Math.round(this.mouse.y);
    context.strokeStyle = 'rgba(174,229,232,.75)'; context.beginPath();
    context.moveTo(x - 7, y); context.lineTo(x - 3, y); context.moveTo(x + 3, y); context.lineTo(x + 7, y);
    context.moveTo(x, y - 7); context.lineTo(x, y - 3); context.moveTo(x, y + 3); context.lineTo(x, y + 7); context.stroke();
  }
}

const game = new FirebugCoop();
if (new URLSearchParams(location.search).has('debug')) window.__coop = game;
