import { COOP_MAPS } from './shared/coop-core.js?v=0.10.0';
import './maps.js?v=0.10.0';

const WIDTH = 640;
const HEIGHT = 360;
const TAU = Math.PI * 2;
const $ = (id) => document.getElementById(id);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

class CoopAudio {
  constructor() { this.context = null; this.lastHit = 0; }
  unlock() {
    if (!this.context) this.context = new (window.AudioContext || window.webkitAudioContext)();
    if (this.context.state === 'suspended') this.context.resume();
  }
  tone(frequency, duration, volume, type = 'sine', slide = 0) {
    if (!this.context) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, frequency + slide), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain).connect(this.context.destination);
    oscillator.start(now); oscillator.stop(now + duration);
  }
  skill(water) { this.tone(water ? 140 : 190, 0.2, 0.035, 'sawtooth', water ? 180 : 360); }
  hit() {
    const now = performance.now();
    if (now - this.lastHit < 70) return;
    this.lastHit = now;
    this.tone(105, 0.06, 0.018, 'square', -45);
  }
}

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
    this.mapId = 'standard';
    this.draftLevel = 0;
    this.localDraftPick = null;
    this.connectionTimer = null;
    this.playing = false;
    this.keys = new Set();
    this.touchMove = { x: 0, y: 0 };
    this.joystickPointer = null;
    this.mouse = { x: WIDTH / 2, y: HEIGHT / 2, active: false };
    this.camera = { x: 0, y: 0 };
    this.displays = new Map();
    this.projectileDisplays = new Map();
    this.prediction = null;
    this.particles = [];
    this.damageTexts = [];
    this.hitFlashes = new Map();
    this.skillCooldowns = { dual: 0, flame: 0 };
    this.shake = 0;
    this.flash = 0;
    this.audio = new CoopAudio();
    this.lastTime = performance.now();
    this.demoTime = 0;
    this.ping = null;
    this.lastPingSent = 0;
    this.eventTimer = null;
    this.toastTimer = null;
    this.decor = this.createDecor();
    this.terrainRenderer = new FirebugTerrain(WIDTH, HEIGHT, 780);
    const override = new URLSearchParams(location.search).get('worker');
    this.workerBases = override ? [override] : this.defaultWorkerBases();
    this.workerBase = this.workerBases[0];
    $('connection-message').textContent = location.hostname === '127.0.0.1' || location.hostname === 'localhost'
      ? '本地联机服务器：127.0.0.1:8787'
      : '联机节点：自定义域＋备用域自动重试';
    $('player-name').value = localStorage.getItem('firebug-coop-name') || '训练者';
    this.bindEvents();
    this.bindJoystick();
    this.lockMobileViewport();
    setInterval(() => this.sendInput(), 50);
    setInterval(() => this.sendPing(), 2000);
    requestAnimationFrame((time) => this.loop(time));
  }

  defaultWorkerBases() {
    if (['127.0.0.1', 'localhost'].includes(location.hostname)) return ['ws://127.0.0.1:8787/api/coop'];
    return ['wss://coop.rishudo.com/api/coop', 'wss://firebug-coop.rishudo.workers.dev/api/coop'];
  }

  createDecor() {
    let seed = 32020310;
    const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    return Array.from({ length: 80 }, () => ({ x: (random() - 0.5) * 1500, y: (random() - 0.5) * 1500, size: 4 + random() * 12 }));
  }

  bindEvents() {
    $('create-button').addEventListener('click', () => this.connect(this.makeRoomCode()));
    $('connection-diagnostic').addEventListener('click', () => this.diagnoseConnection());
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
    for (const button of document.querySelectorAll('#coop-map-tabs button')) {
      button.addEventListener('click', () => {
        if (this.slot !== 0) return;
        this.selectMap(button.dataset.map);
        this.send({ type: 'map', mapId: button.dataset.map });
      });
    }
    $('restart-button').addEventListener('click', () => {
      $('result-screen').classList.add('hidden');
      this.send({ type: 'start' });
    });
    for (const id of ['leave-button', 'coop-leave-game', 'result-leave']) $(id).addEventListener('click', () => this.leave());
    $('skill-q').addEventListener('click', () => this.castSkill('dual'));
    $('skill-e').addEventListener('click', () => this.castSkill('flame'));
    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code) && this.playing) event.preventDefault();
      if (!this.playing) return;
      this.keys.add(event.code);
      if (event.repeat) return;
      if (this.snapshot?.status === 'upgrade' && ['Digit1', 'Digit2', 'Digit3'].includes(event.code)) {
        this.chooseUpgrade(Number(event.code.slice(-1)) - 1);
        return;
      }
      if (event.code === 'KeyQ' || event.code === 'Space') this.castSkill('dual');
      if (event.code === 'KeyE') this.castSkill('flame');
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
      if (!this.playing || event.pointerType !== 'mouse') return;
      if (event.button === 0) this.castSkill('dual');
      if (event.button === 2) this.castSkill('flame');
    });
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  bindJoystick() {
    const joystick = $('joystick');
    const nub = $('joystick-nub');
    const update = (event) => {
      const rect = joystick.getBoundingClientRect();
      const radius = rect.width * 0.34;
      let dx = event.clientX - (rect.left + rect.width / 2);
      let dy = event.clientY - (rect.top + rect.height / 2);
      const length = Math.hypot(dx, dy);
      if (length > radius) { dx = dx / length * radius; dy = dy / length * radius; }
      this.touchMove.x = dx / radius;
      this.touchMove.y = dy / radius;
      nub.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    const release = (event) => {
      if (event.pointerId !== this.joystickPointer) return;
      this.joystickPointer = null;
      this.touchMove.x = 0;
      this.touchMove.y = 0;
      nub.style.transform = '';
      this.sendInput();
    };
    joystick.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.joystickPointer = event.pointerId;
      joystick.setPointerCapture(event.pointerId);
      update(event);
      this.sendInput();
    });
    joystick.addEventListener('pointermove', (event) => {
      if (event.pointerId === this.joystickPointer) update(event);
    });
    joystick.addEventListener('pointerup', release);
    joystick.addEventListener('pointercancel', release);
  }

  lockMobileViewport() {
    const updateHeight = () => {
      const height = window.visualViewport?.height || window.innerHeight;
      document.documentElement.style.setProperty('--app-height', `${height}px`);
    };
    updateHeight();
    window.addEventListener('resize', updateHeight);
    window.addEventListener('orientationchange', updateHeight);
    window.visualViewport?.addEventListener('resize', updateHeight);
    if (!matchMedia('(pointer: coarse)').matches) return;
    const prevent = (event) => event.preventDefault();
    for (const type of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(type, prevent, { passive: false });
    document.addEventListener('dblclick', prevent, { passive: false });
    document.addEventListener('contextmenu', prevent);
    document.addEventListener('touchmove', (event) => {
      if (event.target.closest('.start-layout, .upgrade-cards, .result-card')) return;
      if (this.playing) event.preventDefault();
    }, { passive: false });
  }

  makeRoomCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const values = crypto.getRandomValues(new Uint8Array(6));
    return [...values].map((value) => alphabet[value % alphabet.length]).join('');
  }

  connect(room, attempt = 0) {
    this.audio.unlock();
    const name = $('player-name').value.trim().slice(0, 12) || '训练者';
    localStorage.setItem('firebug-coop-name', name);
    if (this.socket) this.socket.close();
    clearTimeout(this.connectionTimer);
    this.room = room;
    this.workerBase = this.workerBases[attempt];
    const host = new URL(this.workerBase).host;
    this.connectionError(`正在连接节点 ${attempt + 1}/${this.workerBases.length}：${host}`, false);
    const url = `${this.workerBase}/${room}?name=${encodeURIComponent(name)}`;
    let socket;
    try { socket = new WebSocket(url); }
    catch { this.connectionError('联机地址无效。'); return; }
    this.socket = socket;
    this.connectionTimer = setTimeout(() => {
      if (this.socket !== socket || socket.readyState !== WebSocket.CONNECTING) return;
      socket.close();
    }, 6000);
    socket.addEventListener('open', () => {
      if (this.socket !== socket) return;
      clearTimeout(this.connectionTimer);
      $('server-status').textContent = 'SERVER · CONNECTED';
      this.connectionError('节点已连接，正在分配训练位置…', false);
    });
    socket.addEventListener('message', (event) => {
      if (this.socket !== socket) return;
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      this.onMessage(message);
    });
    socket.addEventListener('error', () => {
      if (this.socket !== socket) return;
      const retry = attempt + 1 < this.workerBases.length;
      this.connectionError(retry ? `节点 ${host} 连接失败，正在尝试备用域…` : `两个节点均无法建立 WebSocket，请点击「连接诊断」查看结果。`);
    });
    socket.addEventListener('close', (event) => {
      if (this.socket !== socket) return;
      clearTimeout(this.connectionTimer);
      $('server-status').textContent = 'SERVER · OFFLINE';
      const wasConnected = this.playing || this.playerId !== null;
      if (wasConnected) {
        this.resetConnection();
        this.connectionError(`与房间的连接已断开（${event.code}），请重新加入。`);
      } else if (event.code !== 1000 && attempt + 1 < this.workerBases.length) {
        this.socket = null;
        this.connectionError(`节点 ${host} 未建立连接，正在尝试备用域…`, false);
        setTimeout(() => this.connect(room, attempt + 1), 300);
      } else if (event.code !== 1000) {
        this.connectionError(`连接未建立（${event.code}）。两个节点均失败，请点击「连接诊断」。`);
      }
    });
  }

  async diagnoseConnection() {
    const button = $('connection-diagnostic');
    button.disabled = true;
    this.connectionError('正在分别检查两个节点的 HTTPS 健康状态…', false);
    const results = [];
    for (const base of this.workerBases) {
      const url = new URL(base.replace(/^ws/, 'http'));
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const response = await fetch(`${url.origin}/health`, { cache: 'no-store', signal: controller.signal });
        const data = await response.json();
        results.push({ host: url.host, ok: response.ok && data.ok, detail: response.ok ? `HTTP ${response.status} · v${data.version}` : `HTTP ${response.status}` });
      } catch (error) {
        results.push({ host: url.host, ok: false, detail: error.name === 'AbortError' ? '健康检查超时' : '健康检查不可达' });
      } finally {
        clearTimeout(timer);
      }
    }
    const reachable = results.some((result) => result.ok);
    this.connectionError(`${results.map((result) => `${result.host}：${result.detail}`).join('\n')}\n${reachable ? 'HTTPS 可达；若仍无法创建，失败点在 WebSocket 握手或浏览器链路。' : '两个节点均不可达，需要更换网络或境内 WebSocket 中继。'}`, !reachable);
    button.disabled = false;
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
      this.selectMap(message.mapId || 'standard');
      this.updateLobby();
    } else if (message.type === 'started') {
      this.playing = true;
      this.draftLevel = 0;
      this.localDraftPick = null;
      $('upgrade-screen').classList.add('hidden');
      this.snapshot = null;
      this.displays.clear();
      this.projectileDisplays.clear();
      this.prediction = null;
      this.particles = [];
      this.damageTexts = [];
      $('lobby-screen').classList.add('hidden');
      $('result-screen').classList.add('hidden');
      $('hud').classList.remove('hidden');
    } else if (message.type === 'snapshot' || message.type === 'delta') {
      const previous = this.snapshot ? {
        status: this.snapshot.status,
        enemies: new Map(this.snapshot.enemies.map((enemy) => [enemy.id, { ...enemy }])),
        players: new Map(this.snapshot.players.map((player) => [player.id, { ...player }]))
      } : null;
      if (message.type === 'snapshot') {
        this.snapshot = message;
        for (const projectile of this.snapshot.projectiles) this.projectileDisplays.set(projectile.id, { x: projectile.x, y: projectile.y });
      } else this.applyDelta(message);
      if (!this.snapshot) return;
      this.mapId = this.snapshot.mapId || this.mapId;
      this.playing = ['playing', 'upgrade'].includes(this.snapshot.status);
      this.reconcilePrediction();
      this.processImpacts(previous);
      this.updateHUD();
      this.updateDraft();
      for (const event of this.snapshot.events) this.toast(event.text);
      if (!this.playing && ['playing', 'upgrade'].includes(previous?.status)) this.showResult();
    } else if (message.type === 'pong') {
      this.ping = Math.max(0, Math.round(performance.now() - this.lastPingSent));
    }
  }

  applyDelta(delta) {
    const state = this.snapshot;
    if (!state) return;
    for (const key of ['status', 'mapId', 'time', 'wave', 'waveTimer', 'level', 'xp', 'nextXp', 'kills', 'gold', 'ward', 'garden', 'relay', 'weatherFlash', 'draft']) state[key] = delta[key];
    const players = new Map(state.players.map((player) => [player.id, player]));
    for (const update of delta.players) {
      if (players.has(update.id)) Object.assign(players.get(update.id), update);
    }
    state.players = [...players.values()];
    const enemies = new Map(state.enemies.map((enemy) => [enemy.id, enemy]));
    for (const enemy of delta.enemiesAdded) enemies.set(enemy.id, enemy);
    for (const update of delta.enemiesUpdated) {
      if (enemies.has(update.id)) Object.assign(enemies.get(update.id), update);
    }
    for (const id of delta.enemiesRemoved) enemies.delete(id);
    state.enemies = [...enemies.values()];
    const projectiles = new Map(state.projectiles.map((projectile) => [projectile.id, projectile]));
    for (const projectile of delta.projectilesAdded) projectiles.set(projectile.id, projectile);
    for (const id of delta.projectilesRemoved) projectiles.delete(id);
    state.projectiles = [...projectiles.values()];
    state.gems = delta.gems.map((gem) => ({ ...gem, time: state.gems.find((before) => before.id === gem.id)?.time || 0 }));
    state.strikes = delta.strikes.map((strike) => ({ ...strike }));
    state.rings.push(...delta.ringsAdded);
    state.events = delta.events;
  }

  selectMap(mapId) {
    this.mapId = COOP_MAPS[mapId] ? mapId : 'standard';
    const map = COOP_MAPS[this.mapId];
    for (const button of document.querySelectorAll('#coop-map-tabs button')) {
      button.classList.toggle('active', button.dataset.map === this.mapId);
      button.disabled = this.slot !== 0;
    }
    $('coop-map-description').textContent = map.description;
    $('coop-map-name').textContent = map.name;
    $('map-permission').textContent = this.slot === 0 ? '由你选择' : '由火虫选择';
  }

  updateLobby() {
    this.selectMap(this.mapId);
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

  castSkill(skill) {
    const local = this.localPlayer();
    if (!this.playing || this.snapshot?.status !== 'playing' || !local || local.downed || local.dead || this.skillCooldowns[skill] > 0) return;
    const serverCooldown = skill === 'dual' ? local.dualCooldown : local.flameCooldown;
    if (serverCooldown > 0) return;
    const water = local.character === 'waterbug';
    const cooldown = (skill === 'dual' ? (water ? 11 : 10) : (water ? 8 : 9)) * (local.cooldownRate || 1);
    this.skillCooldowns[skill] = cooldown;
    const position = this.position(local);
    this.snapshot.rings.push({
      id: -Date.now(), x: position.x, y: position.y,
      radius: 8, maxRadius: skill === 'dual' ? 55 : water ? 76 : 94,
      life: 0.45, color: water ? '#b18ad2' : skill === 'dual' ? '#a9e8ed' : '#ef856d'
    });
    this.shake = skill === 'flame' ? 4 : 2;
    this.audio.skill(water);
    this.send({ type: 'skill', skill });
  }

  sendInput() {
    if (!this.playing || this.snapshot?.status !== 'playing' || !this.snapshot) return;
    const local = this.snapshot.players.find((player) => player.id === this.playerId);
    if (!local) return;
    const predicted = this.position(local);
    const screen = this.worldToScreen(predicted.x, predicted.y);
    const aim = this.mouse.active ? Math.atan2(this.mouse.y - screen.y, this.mouse.x - screen.x) : 0;
    const moveX = Number(this.keys.has('KeyD') || this.keys.has('ArrowRight')) - Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft')) + this.touchMove.x;
    const moveY = Number(this.keys.has('KeyS') || this.keys.has('ArrowDown')) - Number(this.keys.has('KeyW') || this.keys.has('ArrowUp')) + this.touchMove.y;
    this.send({ type: 'input', input: { moveX, moveY, aim } });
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
    this.prediction = null;
    this.playerId = null;
    this.slot = null;
    this.draftLevel = 0;
    this.localDraftPick = null;
    this.keys.clear();
    this.touchMove.x = 0;
    this.touchMove.y = 0;
    $('joystick-nub').style.transform = '';
    $('hud').classList.add('hidden');
    $('upgrade-screen').classList.add('hidden');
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

  chooseUpgrade(index) {
    const draft = this.snapshot?.draft;
    if (this.snapshot?.status !== 'upgrade' || !draft || this.localDraftPick || draft.picks[this.playerId]) return;
    const choices = draft.choices[this.playerId] || [];
    if (!choices[index]) return;
    this.localDraftPick = choices[index].id;
    for (const button of $('upgrade-cards').querySelectorAll('button')) button.disabled = true;
    $('upgrade-status').textContent = `已选择「${choices[index].name}」· 等待队友确认`;
    $('upgrade-status').classList.add('waiting');
    this.send({ type: 'choose', index });
  }

  updateDraft() {
    const draft = this.snapshot?.draft;
    const screen = $('upgrade-screen');
    if (!draft) {
      screen.classList.add('hidden');
      this.draftLevel = 0;
      this.localDraftPick = null;
      return;
    }
    const choices = draft.choices[this.playerId] || [];
    if (this.draftLevel !== draft.level) {
      this.draftLevel = draft.level;
      this.localDraftPick = null;
      const container = $('upgrade-cards');
      container.replaceChildren();
      choices.forEach((upgrade, index) => {
        const button = document.createElement('button');
        button.className = 'upgrade-card';
        button.innerHTML = `<span class="number">0${index + 1} / DATA CARD</span><div class="upgrade-glyph"><span>${upgrade.glyph}</span></div><h3>${upgrade.name}</h3><p>${upgrade.description}</p><small>${upgrade.tag}</small>`;
        button.addEventListener('click', () => this.chooseUpgrade(index));
        container.appendChild(button);
      });
    }
    const picked = draft.picks[this.playerId] || this.localDraftPick;
    const partner = this.snapshot.players.find((player) => player.id !== this.playerId && !player.dead);
    const waiting = partner && !draft.picks[partner.id];
    $('upgrade-status').textContent = picked
      ? waiting ? `已写入「${choices.find((choice) => choice.id === picked)?.name || '数据卡'}」· 等待队友确认` : '构筑确认完成，正在恢复连接…'
      : `LV.${draft.level} · 双方各选一张，全部确认后继续战斗`;
    $('upgrade-status').classList.toggle('waiting', Boolean(picked));
    for (const button of $('upgrade-cards').querySelectorAll('button')) button.disabled = Boolean(picked);
    screen.classList.remove('hidden');
  }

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
    $('health-value').textContent = `${Math.ceil(Math.max(0, local.hp))} / ${local.maxHp}${local.barrier > 0 ? ` +${Math.ceil(local.barrier)}` : ''}`;
    $('health-fill').style.width = `${clamp(local.hp / local.maxHp * 100, 0, 100)}%`;
    const water = local.character === 'waterbug';
    $('local-name').textContent = local.name;
    $('local-character').textContent = water ? '水虫 · 夜行水影' : '火虫 · 原初训练者';
    $('dual-name').textContent = water ? '飞镖' : '双枪';
    $('flame-name').textContent = water ? '暗噬' : '焰爆';
    $('local-portrait').style.filter = water ? 'hue-rotate(210deg) brightness(.75)' : '';
    this.skillCooldowns.dual = Math.max(this.skillCooldowns.dual, local.dualCooldown);
    this.skillCooldowns.flame = Math.max(this.skillCooldowns.flame, local.flameCooldown);
    this.updateSkill('skill-q', this.skillCooldowns.dual, (water ? 11 : 10) * (local.cooldownRate || 1));
    this.updateSkill('skill-e', this.skillCooldowns.flame, (water ? 8 : 9) * (local.cooldownRate || 1));
    $('coop-build-count').textContent = `${local.upgradeCount || 0} 张数据卡`;
    $('coop-build-latest').textContent = local.upgradeNames?.length ? local.upgradeNames.slice(-2).join(' · ') : '升级时双方各选一张';
    $('coop-map-name').textContent = COOP_MAPS[this.mapId]?.name || '双人协同训练';
    const boss = snapshot.enemies.find((enemy) => enemy.type === 'boss');
    $('coop-boss-hud').classList.toggle('hidden', !boss);
    if (boss) {
      $('coop-boss-name').textContent = `${boss.variant === 'cultivator' ? '主培育体 · 茧心' : '零号畸变体'} · 阶段 ${boss.phase}`;
      $('coop-boss-fill').style.width = `${clamp(boss.hp / boss.maxHp * 100, 0, 100)}%`;
    }
    const mapStatus = $('coop-map-status');
    mapStatus.className = `coop-map-status ${this.mapId}`;
    if (this.mapId === 'rain') mapStatus.textContent = this.inRainPylon(local) ? '避雷塔保护中 · 免疫落雷' : snapshot.strikes.some((strike) => !strike.resolved) ? `落雷预警 · ${snapshot.strikes.filter((strike) => !strike.resolved).length} 个标记` : '雷暴充能中 · 积水可导电';
    else if (this.mapId === 'ward') mapStatus.textContent = `污染 ${Math.round(local.pollution || 0)}% · 力场挡弹不挡人`;
    else if (this.mapId === 'garden') mapStatus.textContent = snapshot.garden.active ? '培养区活跃 · 回复 4/s · 藤蔓减速' : `培养区休眠 · ${Math.ceil(12 - snapshot.garden.time)}s`;
    else mapStatus.textContent = local.relayGuard > 0 ? `同步防护 ${local.relayGuard.toFixed(1)}s` : `节点 0${(snapshot.relay?.index || 0) + 1} · 充能 ${Math.round((snapshot.relay?.charge?.[this.slot] || 0) / 1.2 * 100)}%`;
    mapStatus.classList.remove('hidden');
    $('network-readout').textContent = `20 HZ SIM · 10 HZ DELTA · ${snapshot.enemies.length} HOSTILES · ${this.ping === null ? '--' : this.ping + ' MS'}`;
    $('player-panels').innerHTML = snapshot.players.map((player) => `
      <div class="coop-player-panel ${player.character === 'waterbug' ? 'water' : ''} ${player.downed ? 'downed' : ''}">
        <div><strong>${player.name}${player.id === this.playerId ? ' / 你' : ''}</strong><small>${Math.ceil(Math.max(0, player.hp))} HP${player.barrier > 0 ? ` +${Math.ceil(player.barrier)}` : ''}</small></div>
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
    $('upgrade-screen').classList.add('hidden');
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
    this.updatePrediction(dt);
    this.updateDisplays(dt);
    this.render();
    requestAnimationFrame((next) => this.loop(next));
  }

  reconcilePrediction() {
    const local = this.localPlayer();
    if (!local) return;
    if (!this.prediction || local.downed || local.dead) {
      this.prediction = { x: local.x, y: local.y };
      return;
    }
    const dx = local.x - this.prediction.x;
    const dy = local.y - this.prediction.y;
    if (Math.hypot(dx, dy) > 64) {
      this.prediction.x = local.x;
      this.prediction.y = local.y;
    } else {
      this.prediction.x += dx * 0.18;
      this.prediction.y += dy * 0.18;
    }
  }

  updatePrediction(dt) {
    this.skillCooldowns.dual = Math.max(0, this.skillCooldowns.dual - dt);
    this.skillCooldowns.flame = Math.max(0, this.skillCooldowns.flame - dt);
    this.shake = Math.max(0, this.shake - dt * 20);
    this.flash = Math.max(0, this.flash - dt * 2.5);
    for (const [id, value] of this.hitFlashes) {
      const next = Math.max(0, value - dt * 8);
      if (next === 0) this.hitFlashes.delete(id); else this.hitFlashes.set(id, next);
    }
    for (const particle of this.particles) {
      particle.x += particle.vx * dt; particle.y += particle.vy * dt;
      particle.vx *= 0.94; particle.vy *= 0.94; particle.life -= dt;
    }
    for (const text of this.damageTexts) { text.y -= 22 * dt; text.life -= dt; }
    this.particles = this.particles.filter((particle) => particle.life > 0).slice(-350);
    this.damageTexts = this.damageTexts.filter((text) => text.life > 0);
    if (!this.snapshot) return;

    for (const enemy of this.snapshot.enemies) enemy.animationTime += dt * (enemy.type === 'elite' ? 4 : 7);
    for (const player of this.snapshot.players) if (player.moving) player.animationTime += dt * 9;
    for (const gem of this.snapshot.gems) gem.time += dt;
    for (const ring of this.snapshot.rings) {
      ring.life -= dt;
      ring.radius += (ring.maxRadius - ring.radius) * dt * 9;
    }
    this.snapshot.rings = this.snapshot.rings.filter((ring) => ring.life > 0);
    const currentProjectiles = new Set();
    for (const projectile of this.snapshot.projectiles) {
      currentProjectiles.add(projectile.id);
      if (!this.projectileDisplays.has(projectile.id)) this.projectileDisplays.set(projectile.id, { x: projectile.x, y: projectile.y });
      const display = this.projectileDisplays.get(projectile.id);
      display.x += projectile.vx * dt;
      display.y += projectile.vy * dt;
    }
    for (const id of this.projectileDisplays.keys()) if (!currentProjectiles.has(id)) this.projectileDisplays.delete(id);

    const local = this.localPlayer();
    if (!this.playing || this.snapshot.status !== 'playing' || !local || local.downed || local.dead) return;
    if (!this.prediction) this.reconcilePrediction();
    const dx = Number(this.keys.has('KeyD') || this.keys.has('ArrowRight')) - Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft')) + this.touchMove.x;
    const dy = Number(this.keys.has('KeyS') || this.keys.has('ArrowDown')) - Number(this.keys.has('KeyW') || this.keys.has('ArrowUp')) + this.touchMove.y;
    if (!dx && !dy) return;
    const length = Math.hypot(dx, dy);
    const magnitude = Math.min(1, length);
    const speed = (local.speed || (local.character === 'waterbug' ? 103 : 92)) * (local.relayGuard > 0 ? 1.15 : this.inGardenVines(local) ? 0.88 : 1);
    this.prediction.x = clamp(this.prediction.x + dx / length * speed * magnitude * dt, -780, 780);
    this.prediction.y = clamp(this.prediction.y + dy / length * speed * magnitude * dt, -780, 780);
  }

  processImpacts(previous) {
    if (!previous || !this.snapshot) return;
    const currentEnemyIds = new Set(this.snapshot.enemies.map((enemy) => enemy.id));
    for (const enemy of this.snapshot.enemies) {
      const before = previous.enemies.get(enemy.id);
      if (!before || enemy.hp >= before.hp) continue;
      const damage = Math.ceil(before.hp - enemy.hp);
      this.hitFlashes.set(enemy.id, 1);
      this.damageTexts.push({ x: enemy.x, y: enemy.y - 17, value: damage, life: 0.6, color: '#e9f5ef' });
      this.spawnParticles(enemy.x, enemy.y - 4, '#d9a1bc', 4, 65);
      this.audio.hit();
    }
    for (const enemy of previous.enemies.values()) {
      if (currentEnemyIds.has(enemy.id)) continue;
      const heavy = enemy.type === 'elite' || enemy.type === 'boss';
      this.spawnParticles(enemy.x, enemy.y - 4, enemy.variant === 'cultivator' ? '#89c979' : '#ff6b9f', enemy.type === 'boss' ? 36 : heavy ? 24 : 10, 95);
      if (heavy) this.shake = enemy.type === 'boss' ? 8 : 5;
    }
    const local = this.localPlayer();
    const beforeLocal = previous.players.get(this.playerId);
    if (local && beforeLocal && local.hp < beforeLocal.hp) {
      this.shake = 4;
      this.flash = 0.45;
      this.audio.tone(85, 0.09, 0.03, 'sawtooth', -35);
    }
  }

  spawnParticles(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * TAU;
      const velocity = speed * (0.35 + Math.random() * 0.65);
      this.particles.push({ x, y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity, life: 0.25 + Math.random() * 0.35, maxLife: 0.6, color, size: 1 + Math.random() * 2 });
    }
  }

  updateDisplays(dt) {
    if (!this.snapshot) return;
    const entities = [...this.snapshot.players.filter((player) => player.id !== this.playerId), ...this.snapshot.enemies];
    for (const entity of entities) {
      if (!this.displays.has(entity.id)) this.displays.set(entity.id, { x: entity.x, y: entity.y });
      const display = this.displays.get(entity.id);
      display.x += (entity.x - display.x) * Math.min(1, dt * 14);
      display.y += (entity.y - display.y) * Math.min(1, dt * 14);
    }
    if (this.prediction) {
      this.camera.x += (this.prediction.x - this.camera.x) * Math.min(1, dt * 9);
      this.camera.y += (this.prediction.y - this.camera.y) * Math.min(1, dt * 9);
    }
  }

  position(entity) {
    if (entity.id === this.playerId && this.prediction) return this.prediction;
    return this.displays.get(entity.id) || entity;
  }
  worldToScreen(x, y) { return { x: x - this.camera.x + WIDTH / 2, y: y - this.camera.y + HEIGHT / 2 }; }

  inRainPylon(player) {
    return this.mapId === 'rain' && FIREBUG_MAPS.rain.pylons.some((pylon) => Math.hypot(player.x - pylon.x, player.y - pylon.y) <= 46);
  }

  inGardenVines(player) {
    return this.mapId === 'garden' && FIREBUG_MAPS.garden.vines.some((patch) => Math.hypot(player.x - patch.x, player.y - patch.y) <= patch.radius);
  }

  render() {
    const context = this.context;
    context.imageSmoothingEnabled = false;
    context.clearRect(0, 0, WIDTH, HEIGHT);
    if (!this.snapshot) {
      this.camera.x = 0; this.camera.y = 0;
      this.drawFloor();
      this.terrainRenderer.drawDynamics(this.context, this.mapId, this.camera, this.demoTime, {});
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
    context.save();
    if (this.shake > 0) context.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    this.drawFloor();
    this.terrainRenderer.drawDynamics(this.context, this.mapId, this.camera, this.demoTime, this.snapshot);
    this.drawEnvironment();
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
    this.terrainRenderer.drawOutlines(this.context, this.mapId, this.camera, this.demoTime, this.snapshot);
    this.drawProjectiles();
    this.drawCombatEffects();
    context.restore();
    if (this.flash > 0) {
      context.fillStyle = `rgba(190,35,55,${this.flash * 0.22})`;
      context.fillRect(0, 0, WIDTH, HEIGHT);
    }
    if (this.snapshot.weatherFlash > 0) {
      context.fillStyle = `rgba(210,235,255,${this.snapshot.weatherFlash * 0.18})`;
      context.fillRect(0, 0, WIDTH, HEIGHT);
    }
    if (this.playing && this.mouse.active) this.drawCrosshair();
  }

  drawFloor() {
    this.terrainRenderer.drawFloor(this.context, this.mapId, this.camera, this.demoTime);
  }

  drawEnvironment() {
    const context = this.context;
    if (this.mapId === 'garden') {
      const garden = this.snapshot.garden;
      const zones = [-150, 150];
      for (const x of zones) {
        const active = garden.active && (garden.cycle % 2 === 0 ? x === -150 : x === 150);
        const warning = garden.time >= 10 && ((garden.cycle + 1) % 2 === 0 ? x === -150 : x === 150);
        const point = this.worldToScreen(x, 0);
        context.save();
        context.fillStyle = active ? 'rgba(92,170,105,.12)' : 'rgba(52,91,66,.035)';
        context.strokeStyle = active ? '#89c979' : warning ? '#f0d88a' : '#294738';
        context.lineWidth = active ? 2 : 1;
        context.beginPath(); context.arc(point.x, point.y, 65, 0, TAU); context.fill(); context.stroke();
        context.restore();
      }
    } else if (this.mapId === 'ward') {
      const ward = this.snapshot.ward;
      const point = this.worldToScreen(ward.x, ward.y);
      const light = context.createRadialGradient(point.x, point.y, 8, point.x, point.y, 105);
      light.addColorStop(0, 'rgba(130,220,232,.12)'); light.addColorStop(1, 'rgba(130,220,232,0)');
      context.fillStyle = light; context.fillRect(point.x - 110, point.y - 110, 220, 220);
      context.save();
      context.strokeStyle = '#82dce8'; context.setLineDash([5, 5]); context.beginPath(); context.arc(point.x, point.y, 100, 0, TAU); context.stroke();
      context.restore(); context.setLineDash([]);
      if (ward.time >= 9.5) {
        const next = this.worldToScreen(ward.nextX, ward.nextY);
        context.strokeStyle = '#f0d88a'; context.beginPath(); context.arc(next.x, next.y, 100, 0, TAU); context.stroke();
      }
    } else if (this.mapId === 'rain') {
      context.strokeStyle = 'rgba(150,180,220,.13)';
      context.beginPath();
      for (let index = 0; index < 45; index += 1) {
        const x = (index * 83 + this.demoTime * 115) % (WIDTH + 60) - 30;
        const y = (index * 47 + this.demoTime * 180) % (HEIGHT + 40) - 20;
        context.moveTo(x, y); context.lineTo(x - 5, y + 13);
      }
      context.stroke();
      for (const strike of this.snapshot.strikes) {
        const point = this.worldToScreen(strike.x, strike.y);
        if (strike.resolved) {
          context.save();
          context.strokeStyle = '#f4e7a9'; context.shadowColor = '#d9f7ff'; context.shadowBlur = 12; context.lineWidth = 3;
          context.beginPath(); context.moveTo(point.x - 8, point.y - 145); context.lineTo(point.x + 5, point.y - 92); context.lineTo(point.x - 4, point.y - 47); context.lineTo(point.x, point.y); context.stroke();
          for (const arc of strike.arcs || []) {
            const pool = this.worldToScreen(arc.x, arc.y);
            context.strokeStyle = '#b9a4f2'; context.lineWidth = 2; context.beginPath(); context.moveTo(point.x, point.y); context.lineTo((point.x + pool.x) / 2 + 8, (point.y + pool.y) / 2 - 10); context.lineTo(pool.x, pool.y); context.stroke();
          }
          context.restore();
          continue;
        }
        const pulse = 0.55 + Math.sin(this.demoTime * 18) * 0.25;
        context.fillStyle = `rgba(255,110,150,${0.08 + pulse * 0.08})`;
        context.strokeStyle = '#ff8bad'; context.lineWidth = 1.5;
        context.beginPath(); context.arc(point.x, point.y, strike.radius, 0, TAU); context.fill(); context.stroke();
        context.beginPath(); context.moveTo(point.x - 7, point.y); context.lineTo(point.x + 7, point.y); context.moveTo(point.x, point.y - 7); context.lineTo(point.x, point.y + 7); context.stroke();
      }
      context.lineWidth = 1;
    }
  }

  drawPlayer(player) {
    const position = this.position(player);
    const point = this.worldToScreen(position.x, position.y);
    const context = this.context;
    context.fillStyle = 'rgba(0,0,0,.38)'; context.beginPath(); context.ellipse(point.x, point.y + 3, 12, 4, 0, 0, TAU); context.fill();
    context.strokeStyle = player.id === this.playerId ? '#c9ff52' : '#ff5eba';
    context.beginPath(); context.ellipse(point.x, point.y + 3, 14, 5, 0, 0, TAU); context.stroke();
    if (player.barrier > 0) {
      context.strokeStyle = 'rgba(130,220,232,.65)';
      context.beginPath(); context.ellipse(point.x, point.y - 17, 18, 25, 0, 0, TAU); context.stroke();
    }
    const facing = player.id === this.playerId && this.mouse.active
      ? Math.atan2(this.mouse.y - point.y, this.mouse.x - point.x) - Math.PI / 2
      : player.facing;
    const sprite = this.sprites[player.character].frame(facing, player.moving ? Math.floor(player.animationTime) % 4 : 0);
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
    if (point.x < -70 || point.x > WIDTH + 70 || point.y < -90 || point.y > HEIGHT + 50) return;
    const context = this.context;
    const heavy = enemy.type === 'elite' || enemy.type === 'boss';
    if (enemy.telegraph > 0) {
      const target = this.worldToScreen(enemy.targetX, enemy.targetY);
      context.save();
      context.strokeStyle = enemy.type === 'sniper' ? '#ffb07c' : '#ff557f';
      context.globalAlpha = 0.45 + Math.sin(this.demoTime * 20) * 0.2;
      if (enemy.type === 'sniper' || enemy.type === 'elite') {
        context.setLineDash([5, 4]); context.beginPath(); context.moveTo(point.x, point.y - 4); context.lineTo(target.x, target.y); context.stroke(); context.setLineDash([]);
      }
      if (enemy.type === 'bomber') {
        context.beginPath(); context.ellipse(point.x, point.y, 42, 27, 0, 0, TAU); context.stroke();
      }
      context.restore();
    }
    if (enemy.healWindup > 0) {
      context.strokeStyle = '#89c979'; context.beginPath(); context.ellipse(point.x, point.y, 28, 15, 0, 0, TAU); context.stroke();
    }
    context.fillStyle = 'rgba(0,0,0,.35)'; context.beginPath(); context.ellipse(point.x, point.y + 3, heavy ? 15 : 9, 3, 0, 0, TAU); context.fill();
    context.save();
    const hitFlash = Math.max(enemy.hitFlash, this.hitFlashes.get(enemy.id) || 0);
    let filter = hitFlash > 0 ? `brightness(${1 + hitFlash * 2.5})` : '';
    if (enemy.type === 'healer') filter += ' hue-rotate(65deg) saturate(1.5)';
    if (enemy.type === 'membrane') filter += ' hue-rotate(150deg) saturate(1.3)';
    if (enemy.type === 'bomber') filter += ' hue-rotate(310deg) saturate(1.7)';
    if (enemy.type === 'sniper') filter += ' hue-rotate(145deg) saturate(1.8)';
    if (enemy.type === 'splitter' || enemy.type === 'mite' || enemy.variant === 'cultivator') filter += ' hue-rotate(85deg) saturate(1.6)';
    context.filter = filter.trim() || 'none';
    if (heavy) {
      const sprite = this.sprites.elite.frame(enemy.facing, Math.floor(enemy.animationTime) % 2);
      const scale = enemy.type === 'boss' ? 1.45 : 1;
      context.drawImage(sprite, Math.round(point.x - 24 * scale), Math.round(point.y - 52 * scale), 48 * scale, 68 * scale);
    } else {
      const sprite = this.crawlerFrames[Math.floor(enemy.animationTime) % 2];
      const scale = enemy.type === 'splitter' ? 1.35 : enemy.type === 'bomber' ? 1.25 : enemy.type === 'membrane' ? 1.2 : enemy.type === 'strider' ? 0.8 : enemy.type === 'healer' ? 1.05 : enemy.type === 'sniper' ? 0.95 : enemy.type === 'mite' ? 0.55 : 1;
      context.drawImage(sprite, Math.round(point.x - 12 * scale), Math.round(point.y - 23 * scale), 24 * scale, 24 * scale);
    }
    context.restore();
    if (enemy.shielded) {
      context.strokeStyle = '#82dce8'; context.beginPath(); context.ellipse(point.x, point.y - 9, 15, 17, 0, 0, TAU); context.stroke();
    }
    const top = point.y - (enemy.type === 'boss' ? 80 : enemy.type === 'elite' ? 53 : 29);
    context.fillStyle = ['#ef856d', '#b9a4f2', '#82dce8', '#89c979', '#f0d88a', '#9a78ba'][enemy.weak];
    context.fillRect(Math.round(point.x) - 1, Math.round(top), 3, 3);
    if (heavy) {
      context.fillStyle = '#251a27'; context.fillRect(point.x - 20, top - 7, 40, 3);
      context.fillStyle = enemy.variant === 'cultivator' ? '#89c979' : '#ff557f'; context.fillRect(point.x - 20, top - 7, 40 * clamp(enemy.hp / enemy.maxHp, 0, 1), 3);
    }
  }

  drawProjectiles() {
    const context = this.context;
    for (const projectile of this.snapshot.projectiles) {
      const position = this.projectileDisplays.get(projectile.id) || projectile;
      const point = this.worldToScreen(position.x, position.y);
      context.shadowColor = projectile.color; context.shadowBlur = projectile.hostile ? 10 : 7;
      context.strokeStyle = projectile.color; context.globalAlpha = projectile.hostile ? .65 : .45;
      context.beginPath(); context.moveTo(point.x - projectile.vx * .025, point.y - projectile.vy * .025); context.lineTo(point.x, point.y); context.stroke();
      context.globalAlpha = 1; context.fillStyle = projectile.hostile ? projectile.color : '#eafcfc';
      if (projectile.hostile) {
        context.beginPath(); context.moveTo(point.x, point.y - 3); context.lineTo(point.x + 3, point.y); context.lineTo(point.x, point.y + 3); context.lineTo(point.x - 3, point.y); context.closePath(); context.fill();
      } else context.fillRect(Math.round(point.x) - 1, Math.round(point.y) - 1, 3, 3);
    }
    context.shadowBlur = 0;
  }

  drawCombatEffects() {
    const context = this.context;
    for (const particle of this.particles) {
      const point = this.worldToScreen(particle.x, particle.y);
      context.globalAlpha = clamp(particle.life / particle.maxLife, 0, 1);
      context.fillStyle = particle.color;
      context.fillRect(Math.round(point.x), Math.round(point.y), particle.size, particle.size);
    }
    context.textAlign = 'center';
    context.font = '7px ui-monospace, monospace';
    for (const text of this.damageTexts) {
      const point = this.worldToScreen(text.x, text.y);
      context.globalAlpha = clamp(text.life * 2, 0, 1);
      context.fillStyle = text.color;
      context.fillText(text.value, point.x, point.y);
    }
    context.globalAlpha = 1;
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
