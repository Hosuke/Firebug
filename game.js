(() => {
  'use strict';

  const WIDTH = 640;
  const HEIGHT = 360;
  const ARENA = 780;
  const WAVE_DURATION = 18;
  const FINAL_WAVE = 6;
  const TAU = Math.PI * 2;
  const ELEMENTS = [
    { name: '火', color: '#ef856d' },
    { name: '雷', color: '#b9a4f2' },
    { name: '冰', color: '#82dce8' },
    { name: '毒', color: '#89c979' },
    { name: '光', color: '#f0d88a' },
    { name: '暗', color: '#9a78ba' },
    { name: '土', color: '#c1a176' },
    { name: '风', color: '#a9e8ed' }
  ];
  const $ = (id) => document.getElementById(id);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const random = (min, max) => min + Math.random() * (max - min);

  class AudioBus {
    constructor() {
      this.context = null;
      this.enabled = true;
      this.lastShot = 0;
    }

    unlock() {
      if (!this.enabled) return;
      if (!this.context) this.context = new (window.AudioContext || window.webkitAudioContext)();
      if (this.context.state === 'suspended') this.context.resume();
    }

    tone(frequency, duration, volume = 0.025, type = 'sine', slide = 0) {
      if (!this.enabled || !this.context) return;
      const now = this.context.currentTime;
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, now);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, frequency + slide), now + duration);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      oscillator.connect(gain).connect(this.context.destination);
      oscillator.start(now);
      oscillator.stop(now + duration);
    }

    shot() {
      const now = performance.now();
      if (now - this.lastShot < 80) return;
      this.lastShot = now;
      this.tone(240, 0.055, 0.018, 'square', -120);
    }

    hit() { this.tone(100, 0.08, 0.025, 'sawtooth', -45); }
    level() { this.tone(440, 0.3, 0.035, 'sine', 440); }
    skill() { this.tone(180, 0.22, 0.04, 'sawtooth', 360); }
    death() { this.tone(170, 0.65, 0.045, 'triangle', -120); }
  }

  class TrainingGame {
    constructor() {
      this.canvas = $('game');
      this.context = this.canvas.getContext('2d');
      this.context.imageSmoothingEnabled = false;
      this.fireSprite = StackFactory.createFire();
      this.waterSprite = null;
      this.characterSprites = new Map();
      this.eliteSprite = StackFactory.createElite();
      this.crawlerFrames = StackFactory.createCrawler();
      this.audio = new AudioBus();
      this.keys = new Set();
      this.mouse = { x: WIDTH / 2, y: HEIGHT / 2, active: false };
      this.touchMove = { x: 0, y: 0 };
      this.joystickPointer = null;
      this.mode = 'start';
      this.demoTime = 0;
      this.lastTime = performance.now();
      this.fpsTime = 0;
      this.fpsFrames = 0;
      this.fps = 60;
      this.decor = this.createDecor();
      this.terrainRenderer = new FirebugTerrain(WIDTH, HEIGHT, ARENA);
      this.meta = this.loadMeta();
      const requestedDaily = new URLSearchParams(window.location.search).get('daily');
      this.dailyActive = FirebugLive.validDailyKey(requestedDaily);
      this.dailyInfo = FirebugLive.dailyInfo(this.dailyActive ? requestedDaily : undefined);
      const savedCharacter = localStorage.getItem('firebug-selected-character');
      this.selectedCharacter = FIREBUG_CHARACTERS[savedCharacter] ? savedCharacter : 'firebug';
      const savedMap = localStorage.getItem('firebug-selected-map');
      this.selectedMap = this.dailyActive ? this.dailyInfo.map : FIREBUG_MAPS[savedMap] ? savedMap : 'standard';
      this.archiveCharacter = this.selectedCharacter;
      this.archiveSection = 'records';
      this.toastTimer = null;
      this.bannerTimer = null;
      this.resetRun();
      this.bindEvents();
      this.lockMobileViewport();
      this.updateArchive();
      this.updateCharacterSelect();
      this.updateMapSelect();
      this.updateDailyPanel();
      this.setMode('start');
      requestAnimationFrame((time) => this.loop(time));
    }

    createDecor() {
      let seed = 32020310;
      const seeded = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      return Array.from({ length: 95 }, () => ({
        x: (seeded() - 0.5) * ARENA * 2,
        y: (seeded() - 0.5) * ARENA * 2,
        size: 4 + Math.floor(seeded() * 14),
        type: Math.floor(seeded() * 3)
      }));
    }

    loadMeta() {
      try {
        const saved = localStorage.getItem('firebug-prototype-v1') || localStorage.getItem('changluo-prototype-v1');
        const meta = Object.assign({ runs: 0, kills: 0, bestWave: 0, characters: {} }, JSON.parse(saved || '{}'));
        if (!meta.characters || typeof meta.characters !== 'object') meta.characters = {};
        if (!meta.global || typeof meta.global !== 'object') meta.global = {};
        return meta;
      } catch {
        return { runs: 0, kills: 0, bestWave: 0, characters: {}, global: {} };
      }
    }

    saveMeta() {
      try { localStorage.setItem('firebug-prototype-v1', JSON.stringify(this.meta)); } catch { /* Storage is optional. */ }
    }

    globalStats() {
      return Object.assign(this.meta.global, {
        victories: this.meta.global.victories || 0,
        mapsCompleted: this.meta.global.mapsCompleted || [],
        upgradeChoices: this.meta.global.upgradeChoices || 0,
        resonanceCharacters: this.meta.global.resonanceCharacters || [],
        cleanWardClears: this.meta.global.cleanWardClears || 0,
        eliteKills: this.meta.global.eliteKills || 0,
        stormKills: this.meta.global.stormKills || 0,
        bestWave: this.meta.global.bestWave || 0,
        bestiary: this.meta.global.bestiary || {},
        daily: this.meta.global.daily || { runs: 0, clears: 0, bestWave: 0, clearedDays: [], currentStreak: 0, maxStreak: 0, lastClearKey: '', bestByDay: {} },
        noHitClears: this.meta.global.noHitClears || 0,
        blastKills: this.meta.global.blastKills || 0,
        activeCasts: this.meta.global.activeCasts || 0,
        achievements: this.meta.global.achievements || [],
        cardCollection: this.meta.global.cardCollection || {}
      });
    }

    characterStats(id) {
      if (!this.meta.characters[id]) {
        this.meta.characters[id] = {
          runs: 0, unlocked: 0, kills: 0, revives: 0, bestWave: 0, bestLevel: 0, lastLevel: 0,
          goldSpent: 0, healing: 0, wave22Runs: 0, wave25Runs: 0, wave28Runs: 0,
          achievements: [], egg: false, passiveRevives: 0
        };
      }
      const stats = this.meta.characters[id];
      if (id === 'firebug') {
        stats.runs = Math.max(stats.runs, this.meta.runs);
        stats.unlocked = Math.max(stats.unlocked, Math.min(31, this.meta.runs));
      }
      return stats;
    }

    character() { return FIREBUG_CHARACTERS[this.selectedCharacter]; }
    map() { return FIREBUG_MAPS[this.selectedMap]; }
    random() { return this.runRandom ? this.runRandom() : Math.random(); }
    randomRange(min, max) { return min + this.random() * (max - min); }

    discoveredCount() {
      return FIREBUG_BESTIARY.filter((entry) => (this.globalStats().bestiary[entry.id]?.seen || 0) > 0).length;
    }

    toggleDaily() {
      if (this.mode !== 'start') return;
      this.dailyActive = !this.dailyActive;
      if (this.dailyActive) {
        this.dailyInfo = FirebugLive.dailyInfo();
        this.selectedMap = this.dailyInfo.map;
      }
      const url = new URL(window.location.href);
      if (this.dailyActive) url.searchParams.set('daily', this.dailyInfo.key);
      else url.searchParams.delete('daily');
      history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
      this.resetRun();
      this.updateMapSelect();
      this.updateDailyPanel();
    }

    updateDailyPanel() {
      const info = this.dailyInfo;
      const daily = this.globalStats().daily;
      $('daily-strip').classList.toggle('active', this.dailyActive);
      $('daily-key').textContent = info.key;
      $('daily-modifiers').textContent = `${this.map().name} · ${info.modifiers.map((entry) => entry.name).join('＋')}`;
      $('daily-status').textContent = this.dailyActive ? `已接入 · 连续归档 ${daily.currentStreak || 0} 天 · 点击退出` : `固定地图与两项协议 · 已完成 ${daily.clears || 0} 次`;
      $('daily-button').querySelector('span').textContent = this.dailyActive ? '退出每日' : '每日挑战';
      $('start-button').querySelector('span').textContent = this.dailyActive ? '开始每日挑战' : '开始训练';
      $('wave-label').textContent = this.dailyActive ? '每日挑战波次' : '当前波次';
      document.querySelectorAll('[data-map]').forEach((button) => button.setAttribute('aria-disabled', String(this.dailyActive)));
    }

    applyDailyModifiers() {
      if (!this.dailyActive) return;
      const player = this.player;
      for (const modifier of this.dailyInfo.modifiers) {
        if (modifier.id === 'rapid') player.attackInterval *= 0.85;
        if (modifier.id === 'dense') player.xpRate *= 1.3;
        if (modifier.id === 'glass') { player.attack *= 1.25; player.damageTaken *= 1.15; }
        if (modifier.id === 'magnet') player.pickupRange += 45;
        if (modifier.id === 'reserve') { player.maxHp += 30; player.hp += 30; }
        if (modifier.id === 'bounty') player.dailyGoldRate = 1.5;
      }
    }

    selectMap(id) {
      if (this.mode !== 'start' || !FIREBUG_MAPS[id]) return;
      if (this.dailyActive) {
        this.toast('每日挑战地图已由当日协议固定');
        return;
      }
      this.selectedMap = id;
      localStorage.setItem('firebug-selected-map', id);
      this.resetRun();
      this.updateMapSelect();
    }

    updateMapSelect() {
      const map = this.map();
      document.querySelectorAll('[data-map]').forEach((button) => button.classList.toggle('active', button.dataset.map === map.id));
      $('map-description').textContent = map.description;
      $('facility-name').textContent = map.name;
    }

    playerSprite() {
      if (this.selectedCharacter === 'waterbug') {
        if (!this.waterSprite) this.waterSprite = StackFactory.createWater();
        return this.waterSprite;
      }
      if (this.selectedCharacter === 'firebug') return this.fireSprite;
      if (!this.characterSprites.has(this.selectedCharacter)) this.characterSprites.set(this.selectedCharacter, StackFactory.createCharacter(this.selectedCharacter));
      return this.characterSprites.get(this.selectedCharacter);
    }

    selectCharacter(id) {
      if (this.mode !== 'start' || !FIREBUG_CHARACTERS[id]) return;
      this.selectedCharacter = id;
      localStorage.setItem('firebug-selected-character', id);
      this.resetRun();
      this.updateCharacterSelect();
    }

    updateCharacterSelect() {
      const character = this.character();
      document.querySelectorAll('[data-character]').forEach((button) => button.classList.toggle('active', button.dataset.character === character.id));
      $('operator-title').textContent = character.title;
      $('operator-name').textContent = character.name;
      $('operator-real').textContent = `${character.realName} · ${character.element}`;
      const elementLabels = { firebug: 'ALL', waterbug: 'DARK', chinanyou: 'LIGHT', luoluo: 'FIRE', kuiwu: 'EARTH', nannan: 'VOLT', baiyue: 'LIGHT', aoyin: 'ALL', shili: 'ICE', shumo: 'TOXIN' };
      $('operator-element').textContent = elementLabels[character.id];
      $('operator-hp').textContent = character.hp;
      $('operator-attack').textContent = character.attack;
      $('operator-description').textContent = character.roleDescription;
      $('operator-passive').textContent = character.passive;
      $('operator-passive-description').textContent = character.passiveDescription;
    }

    resetRun() {
      this.runRandom = this.dailyActive ? FirebugLive.seededRandom(this.dailyInfo.seed) : null;
      const character = this.character();
      this.touchMove.x = 0;
      this.touchMove.y = 0;
      this.player = {
        character: character.id, x: 0, y: 0, radius: 7,
        hp: character.hp, maxHp: character.hp, attack: character.attack, speed: character.speed,
        level: 1, xp: 0, nextXp: 13,
        gold: 0, kills: 0, revives: 0, goldSpent: 0, healing: 0,
        upgradeChoices: 0, roleCardCount: 0, resonance: false, baseClear: false,
        pollutionHits: 0, stormKills: 0, eliteKills: 0, damageHits: 0, blastKills: 0,
        barrier: 0, barrierMax: 0, eliteDamage: 1, killBlast: 0, novaLevel: 0, novaTimer: 6, goldBonus: 1, dailyGoldRate: 1,
        shootTimer: 0.2, pierceTimer: character.autoCooldown,
        attackInterval: character.interval, cooldownRate: 1, pickupRange: 55,
        multishot: 1, lifesteal: 0,
        dualCount: character.id === 'firebug' ? 18 : 12, dualPierce: 2,
        pierceDamage: 1.8, pierceCount: 5,
        flameRadius: character.id === 'firebug' ? 94 : 76, burnDuration: 4,
        lowDamageCap: 0.6, reviveChance: 0.5, upgrades: {},
        dualCooldown: 0, flameCooldown: 0,
        invulnerable: 0, passiveUsed: false, overdrive: 0, relayGuard: 0,
        facing: 0, animationTime: 0, moving: false
      };
      CharacterRules.prepare(this);
      CardSystem.prepare(this);
      this.applyDailyModifiers();
      this.camera = { x: 0, y: 0 };
      this.enemies = [];
      this.projectiles = [];
      this.gems = [];
      this.particles = [];
      this.damageTexts = [];
      this.rings = [];
      this.areas = [];
      this.pendingSpawns = [];
      this.strikes = [];
      this.weatherTimer = 8;
      this.weatherFlash = 0;
      this.wardZone = { x: 0, y: 0, nextX: 240, nextY: 0, time: 0, pollution: 0, grace: 0 };
      this.garden = { time: 0, cycle: 0, active: false, pulse: 0 };
      this.relay = { time: 0, index: 0, charge: [0], claimed: [false] };
      this.runBestiary = {};
      this.wave = 1;
      this.waveTimer = 0;
      this.spawnTimer = 0.4;
      this.runTime = 0;
      this.runRecorded = false;
      this.endless = false;
      this.shake = 0;
      this.flash = 0;
      this.hitStop = 0;
      this.processingBlast = false;
      this.nextEnemyId = 1;
      this.hudTimer = 0;
      this.updateHUD();
    }

    bindEvents() {
      window.addEventListener('keydown', (event) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
        this.keys.add(event.code);
        if (event.repeat) return;
        if (this.mode === 'start' && event.code === 'Enter') this.start();
        else if (event.code === 'Escape') {
          if (this.mode === 'playing') this.pause();
          else if (this.mode === 'paused') this.resume();
          else if (this.mode === 'archive') this.closeArchive();
        } else if (this.mode === 'playing' && (event.code === 'KeyQ' || event.code === 'Space')) this.castDual();
        else if (this.mode === 'playing' && event.code === 'KeyE') this.castFlame();
        else if (this.mode === 'playing' && event.code === 'KeyR') CardSystem.castActive(this);
        else if (this.mode === 'levelup' && ['Digit1', 'Digit2', 'Digit3'].includes(event.code)) {
          const index = Number(event.code.slice(-1)) - 1;
          const button = $('upgrade-cards').children[index];
          if (button) button.click();
        }
      });
      window.addEventListener('keyup', (event) => this.keys.delete(event.code));
      window.addEventListener('blur', () => {
        this.keys.clear();
        if (this.mode === 'playing') this.pause();
      });
      this.canvas.addEventListener('pointermove', (event) => {
        if (event.pointerType !== 'mouse') return;
        const rect = this.canvas.getBoundingClientRect();
        const portraitTouch = matchMedia('(pointer: coarse)').matches && rect.height > rect.width;
        const scale = portraitTouch ? Math.min(rect.width / WIDTH, rect.height / HEIGHT) : Math.max(rect.width / WIDTH, rect.height / HEIGHT);
        const offsetX = (rect.width - WIDTH * scale) / 2;
        const offsetY = (rect.height - HEIGHT * scale) / 2;
        this.mouse.x = (event.clientX - rect.left - offsetX) / scale;
        this.mouse.y = (event.clientY - rect.top - offsetY) / scale;
        this.mouse.active = true;
      });
      this.canvas.addEventListener('pointerdown', (event) => {
        if (event.pointerType !== 'mouse' || this.mode !== 'playing') return;
        if (event.button === 0) this.castDual();
        if (event.button === 2) this.castFlame();
      });
      this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
      $('start-button').addEventListener('click', () => this.start());
      $('daily-button').addEventListener('click', () => this.toggleDaily());
      $('share-daily-button').addEventListener('click', async () => {
        $('share-daily-button').disabled = true;
        try { this.toast(await FirebugLive.shareDaily(this.dailyInfo)); }
        finally { $('share-daily-button').disabled = false; }
      });
      $('share-run-button').addEventListener('click', async () => {
        const button = $('share-run-button');
        button.disabled = true;
        try { this.toast(await FirebugLive.shareRun(this)); }
        catch (error) { this.toast(`分享失败：${error.message}`); }
        finally { button.disabled = false; }
      });
      document.querySelectorAll('[data-character]').forEach((button) => button.addEventListener('click', () => this.selectCharacter(button.dataset.character)));
      document.querySelectorAll('[data-map]').forEach((button) => button.addEventListener('click', () => this.selectMap(button.dataset.map)));
      $('pause-button').addEventListener('click', () => this.pause());
      $('resume-button').addEventListener('click', () => this.resume());
      $('quit-button').addEventListener('click', () => this.finishRun(false, true));
      $('skill-q').addEventListener('click', () => this.castDual());
      $('skill-e').addEventListener('click', () => this.castFlame());
      $('skill-r').addEventListener('click', () => CardSystem.castActive(this));
      $('reroll-button').addEventListener('click', () => this.rerollDraft());
      for (const [id, cast] of [['skill-q', () => this.castDual()], ['skill-e', () => this.castFlame()], ['skill-r', () => CardSystem.castActive(this)]]) {
        $(id).addEventListener('pointerdown', (event) => {
          if (event.pointerType === 'mouse') return;
          event.preventDefault();
          event.stopPropagation();
          cast();
        });
      }
      $('revive-button').addEventListener('click', () => this.revive());
      $('end-button').addEventListener('click', () => this.returnToStart());
      $('continue-button').addEventListener('click', () => this.continueEndless());
      $('archive-button').addEventListener('click', () => this.openArchive());
      $('archive-close').addEventListener('click', () => this.closeArchive());
      document.querySelectorAll('[data-archive-character]').forEach((button) => button.addEventListener('click', () => {
        this.archiveCharacter = button.dataset.archiveCharacter;
        this.updateArchive();
      }));
      document.querySelectorAll('[data-archive-section]').forEach((button) => button.addEventListener('click', () => {
        this.archiveSection = button.dataset.archiveSection;
        this.updateArchive();
      }));
      $('sound-button').addEventListener('click', () => {
        this.audio.enabled = !this.audio.enabled;
        $('sound-button').textContent = `声音：${this.audio.enabled ? '开' : '关'}`;
        if (this.audio.enabled) this.audio.unlock();
      });
      this.bindJoystick();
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
      };
      joystick.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        this.joystickPointer = event.pointerId;
        joystick.setPointerCapture(event.pointerId);
        update(event);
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
      for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
        document.addEventListener(type, prevent, { passive: false });
      }
      document.addEventListener('dblclick', prevent, { passive: false });
      document.addEventListener('contextmenu', prevent);
      document.addEventListener('touchmove', (event) => {
        if (event.target.closest('.archive-panel, .upgrade-cards, .result-card, .pause-card')) return;
        if (this.mode !== 'start' && this.mode !== 'archive') event.preventDefault();
      }, { passive: false });
    }

    setMode(mode) {
      this.mode = mode;
      document.body.dataset.mode = mode;
      $('start-screen').classList.toggle('hidden', mode !== 'start');
      $('hud').classList.toggle('hidden', !['playing', 'paused', 'levelup', 'dead', 'victory'].includes(mode));
      $('pause-screen').classList.toggle('hidden', mode !== 'paused');
      $('levelup-screen').classList.toggle('hidden', mode !== 'levelup');
      $('death-screen').classList.toggle('hidden', !['dead', 'victory'].includes(mode));
      $('archive-screen').classList.toggle('hidden', mode !== 'archive');
    }

    start() {
      this.audio.unlock();
      if (this.dailyActive) this.selectedMap = this.dailyInfo.map;
      this.resetRun();
      this.player.barrier = this.player.barrierMax;
      this.setMode('playing');
      this.updateMapSelect();
      this.showWaveBanner();
      if (this.dailyActive) this.toast(`${this.dailyInfo.key} · ${this.dailyInfo.modifiers.map((entry) => entry.description).join(' ')}`);
      for (let i = 0; i < 3; i += 1) this.spawnEnemy('normal');
    }

    pause() {
      if (this.mode !== 'playing') return;
      this.setMode('paused');
    }

    resume() {
      if (this.mode !== 'paused') return;
      this.setMode('playing');
    }

    loop(time) {
      const dt = Math.max(0, Math.min((time - this.lastTime) / 1000, 0.05));
      this.lastTime = time;
      this.demoTime += dt;
      if (this.mode === 'playing') this.update(dt);
      this.render();
      this.fpsTime += dt;
      this.fpsFrames += 1;
      if (this.fpsTime >= 0.5) {
        this.fps = Math.round(this.fpsFrames / this.fpsTime);
        this.fpsTime = 0;
        this.fpsFrames = 0;
        $('performance').textContent = `2D CANVAS · ${this.fps} FPS · ${this.fireSprite.cache.size} STACK FRAMES`;
      }
      requestAnimationFrame((nextTime) => this.loop(nextTime));
    }

    update(dt) {
      if (this.hitStop > 0) {
        this.hitStop = Math.max(0, this.hitStop - dt);
        this.updateEffects(dt * 0.2);
        return;
      }
      this.runTime += dt;
      this.waveTimer += dt;
      this.player.invulnerable = Math.max(0, this.player.invulnerable - dt);
      this.player.overdrive = Math.max(0, this.player.overdrive - dt);
      this.player.dualCooldown = Math.max(0, this.player.dualCooldown - dt);
      this.player.flameCooldown = Math.max(0, this.player.flameCooldown - dt);
      this.player.pierceTimer -= dt;
      this.player.shootTimer -= dt;
      this.shake = Math.max(0, this.shake - dt * 18);
      this.flash = Math.max(0, this.flash - dt * 2.5);

      this.updatePlayer(dt);
      this.updateSpawning(dt);
      this.updateEnemies(dt);
      this.updateProjectiles(dt);
      this.updateGems(dt);
      this.updateEffects(dt);
      this.updateWeather(dt);
      this.updateWard(dt);
      this.updateGarden(dt);
      this.updateTerrain(dt);
      this.updateNova(dt);

      this.camera.x += (this.player.x - this.camera.x) * Math.min(1, dt * 7);
      this.camera.y += (this.player.y - this.camera.y) * Math.min(1, dt * 7);

      if (this.waveTimer >= WAVE_DURATION) {
        if (this.wave >= FINAL_WAVE && !this.endless) {
          const bossAlive = this.enemies.some((enemy) => enemy.type === 'boss' && !enemy.dead);
          if (!bossAlive) this.finishRun(true);
          else this.waveTimer = WAVE_DURATION;
        } else {
          this.wave += 1;
          this.waveTimer = 0;
          this.player.barrier = this.player.barrierMax;
          this.showWaveBanner();
          if (this.wave === 2) {
            for (let i = 0; i < 3; i += 1) this.spawnEnemy('spitter');
            this.spawnEnemy('strider');
          }
          if (this.wave === 3) this.spawnEnemy('healer');
          if (this.wave === 4) { this.spawnEnemy('membrane'); this.spawnEnemy('sniper'); }
          if (this.wave === 5) { this.spawnEnemy('bomber'); this.spawnEnemy('splitter'); }
          if (this.wave % 3 === 0) this.spawnEnemy('elite');
          if (this.wave === 6 || (this.wave > 6 && this.wave % 5 === 0)) this.spawnEnemy('boss');
        }
      }
      this.hudTimer -= dt;
      if (this.hudTimer <= 0) {
        this.hudTimer = 0.1;
        this.updateHUD();
      }
    }

    updatePlayer(dt) {
      let dx = 0;
      let dy = 0;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;
      dx += this.touchMove.x;
      dy += this.touchMove.y;
      this.player.moving = dx !== 0 || dy !== 0;
      if (this.player.moving) {
        const length = Math.hypot(dx, dy);
        const magnitude = Math.min(1, length);
        const terrainSpeed = this.player.relayGuard > 0 ? 1.15 : this.inGardenVines(this.player) ? 0.88 : 1;
        const moveSpeed = this.player.speed * CharacterRules.moveMultiplier(this) * CardSystem.moveMultiplier(this) * terrainSpeed;
        this.player.x = clamp(this.player.x + dx / length * moveSpeed * magnitude * dt, -ARENA, ARENA);
        this.player.y = clamp(this.player.y + dy / length * moveSpeed * magnitude * dt, -ARENA, ARENA);
        this.player.animationTime += dt * 9;
      }
      CharacterRules.update(this, dt);
      CardSystem.update(this, dt);

      const target = this.nearestEnemy(430);
      if (this.mouse.active) {
        const screen = this.worldToScreen(this.player.x, this.player.y);
        this.player.facing = Math.atan2(this.mouse.y - screen.y, this.mouse.x - screen.x) - Math.PI / 2;
      } else if (target) {
        this.player.facing = Math.atan2(target.y - this.player.y, target.x - this.player.x) - Math.PI / 2;
      }

      if (target && this.player.shootTimer <= 0) {
        this.fireAt(target, false);
        this.player.shootTimer = this.player.attackInterval / (CharacterRules.actionSpeed(this) * CardSystem.actionSpeed(this));
      }
      if (target && this.player.pierceTimer <= 0) {
        this.fireAt(target, true);
        this.player.pierceTimer = CardSystem.cooldown(this, this.character().autoCooldown);
        this.toast(`${this.character().auto} · ${this.character().autoElement}属性贯穿`);
      }
    }

    nearestEnemy(range) {
      let nearest = null;
      let nearestDistance = range;
      for (const enemy of this.enemies) {
        if (enemy.dead) continue;
        const current = distance(this.player, enemy);
        if (current < nearestDistance) {
          nearest = enemy;
          nearestDistance = current;
        }
      }
      return nearest;
    }

    fireAt(target, piercing) {
      if (CharacterRules.fireAt(this, target, piercing)) return;
      const baseAngle = Math.atan2(target.y - this.player.y, target.x - this.player.x);
      const count = piercing ? 1 : this.player.multishot;
      const water = this.player.character === 'waterbug';
      const element = water ? 5 : piercing ? 1 : target.weak;
      for (let i = 0; i < count; i += 1) {
        const spread = (i - (count - 1) / 2) * 0.12;
        this.projectiles.push({
          x: this.player.x, y: this.player.y - 6,
          vx: Math.cos(baseAngle + spread) * (piercing ? 430 : 340),
          vy: Math.sin(baseAngle + spread) * (piercing ? 430 : 340),
          radius: piercing ? 3 : 2,
          damage: piercing ? this.player.attack * this.player.pierceDamage : this.player.attack,
          element,
          life: piercing ? 1.2 : 1.35,
          piercing: piercing ? this.player.pierceCount : 1,
          hit: new Set(), color: water ? '#b18ad2' : ELEMENTS[element].color
        });
      }
      this.player.facing = baseAngle - Math.PI / 2;
      this.audio.shot();
      this.muzzleParticles(baseAngle);
    }

    castDual() {
      if (CharacterRules.castDual(this)) return;
      if (this.mode !== 'playing' || this.player.dualCooldown > 0) return;
      const water = this.player.character === 'waterbug';
      const target = this.nearestEnemy(500);
      const baseAngle = target ? Math.atan2(target.y - this.player.y, target.x - this.player.x) : this.player.facing + Math.PI / 2;
      const count = this.player.dualCount;
      for (let i = 0; i < count; i += 1) {
        const fanCount = water ? count : 12;
        const ringCount = count - fanCount;
        const angle = water ? i / count * TAU : i >= fanCount ? (i - fanCount) / ringCount * TAU : baseAngle + (i / (fanCount - 1) - 0.5) * 1.8;
        const element = water ? 5 : i % ELEMENTS.length;
        this.projectiles.push({
          x: this.player.x, y: this.player.y - 5,
          vx: Math.cos(angle) * 310, vy: Math.sin(angle) * 310,
          radius: 2.4, damage: this.player.attack * 1.45, element,
          life: 1.35, piercing: this.player.dualPierce, hit: new Set(), color: ELEMENTS[element].color
        });
      }
      this.player.dualCooldown = CardSystem.cooldown(this, water ? 11 : 10);
      this.rings.push({ x: this.player.x, y: this.player.y, radius: 8, maxRadius: 55, life: 0.35, color: water ? '#b18ad2' : '#a9e8ed' });
      this.shake = 3;
      this.audio.skill();
    }

    castFlame() {
      if (CharacterRules.castFlame(this)) return;
      if (this.mode !== 'playing' || this.player.flameCooldown > 0) return;
      const water = this.player.character === 'waterbug';
      this.player.flameCooldown = CardSystem.cooldown(this, water ? 8 : 9);
      const radius = this.player.flameRadius;
      this.rings.push({ x: this.player.x, y: this.player.y, radius: 10, maxRadius: radius, life: 0.55, color: water ? '#9a78ba' : '#ef856d' });
      let healing = 0;
      const healingCap = this.player.maxHp * 0.3;
      for (const enemy of this.enemies) {
        if (!enemy.dead && distance(this.player, enemy) <= radius + enemy.radius) {
          this.damageEnemy(enemy, this.player.attack * (water ? 2.4 : 3.1), water ? 5 : 0);
          if (water) healing += this.player.attack * 0.8;
          else {
            enemy.burn = this.player.burnDuration * this.player.statusDuration;
            enemy.burnTick = 0.5;
          }
        }
      }
      if (water && healing > 0) {
        const actual = Math.min(healing, healingCap);
        const beforeHeal = this.player.hp;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + actual);
        this.player.healing += Math.max(0, this.player.hp - beforeHeal);
        this.damageTexts.push({ x: this.player.x, y: this.player.y - 25, value: `+${Math.round(actual)}`, life: 0.8, color: '#b9a4f2' });
      }
      for (let i = 0; i < 45; i += 1) {
        const angle = this.random() * TAU;
        const speed = random(35, 150);
        this.particles.push({ x: this.player.x, y: this.player.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: random(0.25, 0.7), maxLife: 0.7, color: water ? i % 2 ? '#9a78ba' : '#e0b8ed' : i % 2 ? '#ef856d' : '#f5c282', size: random(1, 3) });
      }
      this.shake = 5;
      this.audio.skill();
    }

    muzzleParticles(angle) {
      for (let i = 0; i < 3; i += 1) {
        this.particles.push({
          x: this.player.x + Math.cos(angle) * 10, y: this.player.y - 5 + Math.sin(angle) * 10,
          vx: Math.cos(angle + random(-0.4, 0.4)) * random(25, 60),
          vy: Math.sin(angle + random(-0.4, 0.4)) * random(25, 60),
          life: 0.12, maxLife: 0.12, color: this.player.character === 'waterbug' ? '#d7a6e8' : '#c5f5f3', size: 1.5
        });
      }
    }

    updateSpawning(dt) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.enemies.length < 130) {
        this.spawnEnemy(this.randomEnemyType());
        this.spawnTimer = Math.max(0.28, 1.12 - this.wave * 0.11) * this.randomRange(0.75, 1.25);
      }
    }

    randomEnemyType() {
      const roll = this.random();
      if (this.wave >= 5 && roll < 0.06) return 'bomber';
      if (this.wave >= 5 && roll < 0.12) return 'splitter';
      if (this.wave >= 4 && roll < 0.18) return 'sniper';
      if (this.wave >= 4 && roll < 0.25) return 'membrane';
      if (this.wave >= 3 && roll < 0.31 && this.enemies.filter((enemy) => enemy.type === 'healer' && !enemy.dead).length < 2) return 'healer';
      if (this.wave >= 2 && roll < 0.40) return 'strider';
      return this.wave >= 2 && this.random() < 0.24 ? 'spitter' : 'normal';
    }

    spawnEnemy(type, position = null) {
      const angle = this.random() * TAU;
      const spawnDistance = this.randomRange(245, 340);
      const scale = this.wave >= 30 ? 1.45 : this.wave >= 20 ? 1.25 : this.wave >= 10 ? 1.1 : 1;
      const damageScale = this.wave >= 30 ? 1.35 : this.wave >= 20 ? 1.2 : this.wave >= 10 ? 1.08 : 1;
      const boss = type === 'boss';
      const elite = type === 'elite' || boss;
      const spitter = type === 'spitter';
      let hp = boss ? 950 * scale : elite ? 260 * scale : spitter ? (22 + this.wave * 4) * scale : (26 + this.wave * 5) * scale;
      if (type === 'strider') hp *= 0.75;
      if (type === 'membrane') hp *= 1.5;
      if (type === 'bomber') hp *= 0.8;
      if (type === 'sniper') hp *= 0.9;
      if (type === 'splitter') hp *= 1.35;
      if (type === 'mite') hp *= 0.32;
      const enemy = {
        id: this.nextEnemyId++, type,
        variant: boss && this.selectedMap === 'garden' ? 'cultivator' : 'zero',
        x: position ? position.x : clamp(this.player.x + Math.cos(angle) * spawnDistance, -ARENA, ARENA),
        y: position ? position.y : clamp(this.player.y + Math.sin(angle) * spawnDistance, -ARENA, ARENA),
        radius: boss ? 16 : elite ? 12 : type === 'splitter' ? 10 : type === 'bomber' || type === 'membrane' ? 9 : type === 'mite' ? 5 : 7,
        hp, maxHp: hp,
        speed: (boss ? 24 : elite ? 27 : spitter ? 31 : this.randomRange(34, 43) + this.wave * 1.2) * (!elite && this.wave === 5 ? 1.15 : 1) * (type === 'strider' ? 1.4 : type === 'membrane' ? 0.7 : type === 'bomber' ? 0.85 : type === 'healer' ? 0.75 : type === 'sniper' ? 0.8 : type === 'splitter' ? 0.65 : type === 'mite' ? 1.55 : 1),
        damage: (boss ? 22 : elite ? 18 : 7 + this.wave) * damageScale,
        attackTimer: spitter ? 1.2 : random(0, 0.5),
        shotCount: 0,
        phase: 1, attackCount: 0,
        chargeCooldown: elite ? 2.2 : type === 'sniper' ? 1.8 : 0,
        telegraph: 0, chargeTime: 0, chargeDX: 0, chargeDY: 0,
        targetX: 0, targetY: 0,
        age: 0, shielded: false, strafeTimer: 0, strafeSign: this.random() < 0.5 ? -1 : 1,
        healTimer: 4, healWindup: 0, healPulse: 0, healTargets: [],
        weak: Math.floor(this.random() * ELEMENTS.length),
        animationTime: this.random() * 10,
        facing: 0, hitFlash: 0, burn: 0, burnTick: 0,
        spirit: type === 'normal' && this.wave >= 4 && this.random() < 0.12,
        shield: boss ? hp * 0.25 : 0, maxShield: boss ? hp * 0.25 : 0,
        dead: false
      };
      this.enemies.push(enemy);
      this.recordSpecimen(enemy, false);
      if (boss) this.toast(enemy.variant === 'cultivator' ? '最终反应：主培育体 · 茧心苏醒' : '最终反应：零号畸变体进入训练场');
      else if (elite) this.toast('警告：精英反应进入训练场');
    }

    recordSpecimen(enemy, killed) {
      const id = enemy.type === 'boss' ? `boss-${enemy.variant}` : enemy.type;
      if (!FIREBUG_BESTIARY.some((entry) => entry.id === id)) return;
      if (!this.runBestiary[id]) this.runBestiary[id] = { seen: 0, kills: 0 };
      this.runBestiary[id].seen += 1;
      if (killed) this.runBestiary[id].kills += 1;
    }

    updateBossPhase(enemy) {
      const ratio = enemy.hp / enemy.maxHp;
      const phase = ratio <= 0.34 ? 3 : ratio <= 0.67 ? 2 : 1;
      if (phase <= enemy.phase) return;
      enemy.phase = phase;
      enemy.maxShield = enemy.maxHp * 0.15;
      enemy.shield = enemy.maxShield;
      enemy.chargeCooldown = Math.min(enemy.chargeCooldown, 0.65);
      this.rings.push({ x: enemy.x, y: enemy.y, radius: 15, maxRadius: 125, life: 0.8, color: phase === 3 ? '#ff557f' : '#b9a4f2' });
      this.shake = 7;
      this.toast(enemy.variant === 'cultivator'
        ? phase === 2 ? '茧心 · 第二阶段：护理链与孢子弹幕' : '茧心 · 最终阶段：多层旋转孢子'
        : phase === 2 ? '零号畸变体 · 第二阶段：扇形压制与样本增殖' : '零号畸变体 · 最终阶段：旋转弹幕');
      if (phase === 2) {
        if (enemy.variant === 'cultivator') this.pendingSpawns.push('healer', 'strider', 'strider');
        else for (let i = 0; i < 3; i += 1) this.pendingSpawns.push('normal');
      }
    }

    updateEnemies(dt) {
      for (const enemy of this.enemies) {
        if (enemy.dead) continue;
        const heavy = enemy.type === 'elite' || enemy.type === 'boss';
        const inWardZone = this.selectedMap === 'ward' && distance(enemy, this.wardZone) < 100;
        const gardenZone = this.activeGardenZone();
        const inGardenZone = !heavy && gardenZone && distance(enemy, gardenZone) < 65;
        const inVines = !heavy && this.inGardenVines(enemy);
        enemy.terrainSlow = Math.max(0, (enemy.terrainSlow || 0) - dt);
        const enemySpeed = enemy.speed * (enemy.slowed > 0 ? 0.55 : 1) * (enemy.terrainSlow > 0 ? 0.55 : 1) * (inWardZone ? 0.85 : 1) * (inGardenZone ? 1.25 : 1) * (inVines ? 0.62 : 1);
        if (inGardenZone) enemy.hp = Math.min(enemy.maxHp, enemy.hp + enemy.maxHp * 0.015 * dt);
        enemy.animationTime += dt * (heavy ? 4 : 7);
        enemy.attackTimer -= dt;
        enemy.chargeCooldown -= dt;
        enemy.hitFlash = Math.max(0, enemy.hitFlash - dt * 8);
        if (enemy.burn > 0) {
          enemy.burn -= dt;
          enemy.burnTick -= dt;
          if (enemy.burnTick <= 0) {
            enemy.burnTick = 0.5;
            this.damageEnemy(enemy, this.player.attack * 0.35 * this.player.statusDamage, 0, false);
          }
        }
        if (enemy.dead) continue;
        if (CharacterRules.updateEnemy(this, enemy, dt) || enemy.dead) continue;
        if (this.player.stealth > 0) continue;
        if (enemy.type === 'boss') this.updateBossPhase(enemy);
        const dx = this.player.x - enemy.x;
        const dy = this.player.y - enemy.y;
        const length = Math.max(0.001, Math.hypot(dx, dy));
        enemy.facing = Math.atan2(dy, dx) - Math.PI / 2;
        enemy.age += dt;
        enemy.healPulse = Math.max(0, enemy.healPulse - dt);
        if (enemy.type === 'membrane') enemy.shielded = enemy.age % 3.8 >= 2.4;

        if (enemy.type === 'sniper') {
          if (enemy.telegraph > 0) {
            enemy.telegraph -= dt;
            if (enemy.telegraph <= 0) {
              this.fireHostile(enemy, Math.atan2(enemy.targetY - enemy.y, enemy.targetX - enemy.x), 260, enemy.damage * 1.4);
              this.shake = Math.max(this.shake, 2);
            }
            continue;
          }
          if (enemy.chargeCooldown <= 0 && length < 380) {
            enemy.telegraph = 1.1;
            enemy.chargeCooldown = 4;
            enemy.targetX = this.player.x;
            enemy.targetY = this.player.y;
            continue;
          }
          if (length < 210) {
            enemy.x -= dx / length * enemySpeed * dt;
            enemy.y -= dy / length * enemySpeed * dt;
          } else if (length > 290) {
            enemy.x += dx / length * enemySpeed * dt;
            enemy.y += dy / length * enemySpeed * dt;
          }
          continue;
        }
        if (enemy.type === 'bomber' && enemy.telegraph > 0) {
          enemy.telegraph -= dt;
          if (enemy.telegraph <= 0) {
            if (distance(enemy, this.player) <= 42 + this.player.radius) this.hurtPlayer(enemy.damage * 1.5, null, enemy);
            this.killEnemy(enemy);
          }
          continue;
        }
        if (enemy.type === 'bomber' && length <= 52 && enemy.chargeCooldown <= 0) {
          enemy.telegraph = 1.05;
          enemy.chargeCooldown = 999;
          enemy.targetX = enemy.x;
          enemy.targetY = enemy.y;
          continue;
        }
        if (enemy.type === 'healer') {
          if (enemy.healWindup > 0) {
            enemy.healWindup -= dt;
            if (enemy.healWindup <= 0) {
              for (const target of enemy.healTargets) {
                if (target.dead || target.hp >= target.maxHp) continue;
                target.hp = Math.min(target.maxHp, target.hp + target.maxHp * 0.06);
              }
              enemy.healPulse = 0.5;
            }
            continue;
          }
          enemy.healTimer -= dt;
          if (enemy.healTimer <= 0 && length < 240) {
            enemy.healTimer = 5;
            enemy.healWindup = 0.9;
            enemy.healTargets = this.enemies.filter((candidate) => candidate !== enemy && !candidate.dead && !['healer', 'elite', 'boss'].includes(candidate.type) && candidate.hp < candidate.maxHp && distance(enemy, candidate) <= 110).slice(0, 3);
            continue;
          }
          if (length < 140) {
            enemy.x -= dx / length * enemySpeed * dt;
            enemy.y -= dy / length * enemySpeed * dt;
          } else if (length > 190) {
            enemy.x += dx / length * enemySpeed * dt;
            enemy.y += dy / length * enemySpeed * dt;
          }
          continue;
        }
        if (enemy.type === 'strider') {
          enemy.strafeTimer -= dt;
          if (enemy.strafeTimer <= 0) { enemy.strafeTimer = 1.6; enemy.strafeSign *= -1; }
          if (length < 190 && length > this.player.radius + enemy.radius + 1) {
            const side = enemy.strafeSign;
            enemy.x += (-dy / length * side) * enemySpeed * dt;
            enemy.y += (dx / length * side) * enemySpeed * dt;
          } else if (length > this.player.radius + enemy.radius + 1) {
            enemy.x += dx / length * enemySpeed * dt;
            enemy.y += dy / length * enemySpeed * dt;
          } else if (enemy.attackTimer <= 0) {
            enemy.attackTimer = 0.85;
            this.hurtPlayer(enemy.damage, null, enemy);
          }
          continue;
        }

        if (enemy.telegraph > 0) {
          enemy.telegraph -= dt;
          if (enemy.telegraph <= 0) {
            if (enemy.type === 'boss') {
              enemy.attackCount += 1;
              if (enemy.variant === 'cultivator') {
                const base = Math.atan2(this.player.y - enemy.y, this.player.x - enemy.x);
                if (enemy.phase < 3 && enemy.attackCount % 2 === 1) {
                  for (let i = 0; i < 5; i += 1) this.fireHostile(enemy, base + (i - 2) * 0.2, 155, 14);
                } else {
                  const arms = enemy.phase === 3 ? 4 : 3;
                  const layers = enemy.phase === 3 ? 3 : 2;
                  for (let arm = 0; arm < arms; arm += 1) {
                    for (let layer = 0; layer < layers; layer += 1) {
                      const angle = arm / arms * TAU + enemy.attackCount * 0.16 + (layer - 1) * 0.11;
                      this.fireHostile(enemy, angle, 135 + layer * 18, 14);
                    }
                  }
                }
              } else if (enemy.phase === 2 && enemy.attackCount % 2 === 1) {
                const base = Math.atan2(this.player.y - enemy.y, this.player.x - enemy.x);
                for (let i = 0; i < 5; i += 1) this.fireHostile(enemy, base + (i - 2) * 0.17, 170, 14);
              } else {
                const count = enemy.phase === 3 ? 20 : 16;
                const offset = enemy.phase === 3 ? enemy.attackCount * 0.14 : 0;
                for (let i = 0; i < count; i += 1) this.fireHostile(enemy, offset + i / count * TAU, enemy.phase === 3 ? 165 : 145, 14);
              }
              this.shake = 4;
            } else {
              const chargeLength = Math.max(1, Math.hypot(enemy.targetX - enemy.x, enemy.targetY - enemy.y));
              enemy.chargeDX = (enemy.targetX - enemy.x) / chargeLength;
              enemy.chargeDY = (enemy.targetY - enemy.y) / chargeLength;
              enemy.chargeTime = 0.42;
            }
          }
          continue;
        }
        if (enemy.chargeTime > 0) {
          enemy.chargeTime -= dt;
          enemy.x = clamp(enemy.x + enemy.chargeDX * 245 * dt, -ARENA, ARENA);
          enemy.y = clamp(enemy.y + enemy.chargeDY * 245 * dt, -ARENA, ARENA);
          if (distance(enemy, this.player) < enemy.radius + this.player.radius + 3) {
          this.hurtPlayer(enemy.damage * 1.35, null, enemy);
            enemy.chargeTime = 0;
          }
          continue;
        }
        if (heavy && enemy.chargeCooldown <= 0 && length < 285) {
          enemy.telegraph = enemy.type === 'boss' ? [0, 1.05, 0.95, 0.85][enemy.phase] : 0.78;
          enemy.chargeCooldown = enemy.type === 'boss' ? [0, 4.4, 3.8, 3.2][enemy.phase] : 4.8;
          enemy.targetX = this.player.x;
          enemy.targetY = this.player.y;
          this.rings.push({ x: enemy.x, y: enemy.y, radius: 8, maxRadius: enemy.type === 'boss' ? 82 : 38, life: enemy.telegraph, color: '#ff557f' });
          continue;
        }

        if (enemy.type === 'spitter') {
          if (length < 115) {
            enemy.x -= dx / length * enemySpeed * dt;
            enemy.y -= dy / length * enemySpeed * dt;
          } else if (length > 215) {
            enemy.x += dx / length * enemySpeed * dt;
            enemy.y += dy / length * enemySpeed * dt;
          }
          if (enemy.attackTimer <= 0 && length < 310) {
            enemy.attackTimer = 2.35;
            this.fireHostile(enemy, Math.atan2(dy, dx), 150, enemy.damage);
          }
        } else if (length > this.player.radius + enemy.radius + 1) {
          enemy.x += dx / length * enemySpeed * dt;
          enemy.y += dy / length * enemySpeed * dt;
        }
        if (length <= this.player.radius + enemy.radius + 1 && enemy.attackTimer <= 0) {
          enemy.attackTimer = heavy ? 1.05 : 0.85;
          this.hurtPlayer(enemy.damage, null, enemy);
        }
      }

      if (this.pendingSpawns.length) {
        for (const spawn of this.pendingSpawns) {
          if (this.enemies.filter((enemy) => !enemy.dead).length >= 130) continue;
          if (typeof spawn === 'string') this.spawnEnemy(spawn);
          else this.spawnEnemy(spawn.type, spawn);
        }
        this.pendingSpawns = [];
      }
      for (let i = 0; i < this.enemies.length; i += 1) {
        const a = this.enemies[i];
        if (a.dead) continue;
        for (let j = i + 1; j < Math.min(this.enemies.length, i + 9); j += 1) {
          const b = this.enemies[j];
          if (b.dead) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const length = Math.hypot(dx, dy);
          const minimum = (a.radius + b.radius) * 0.72;
          if (length > 0 && length < minimum) {
            const push = (minimum - length) * 0.08;
            a.x -= dx / length * push;
            a.y -= dy / length * push;
            b.x += dx / length * push;
            b.y += dy / length * push;
          }
        }
      }
      this.enemies = this.enemies.filter((enemy) => !enemy.dead);
    }

    fireHostile(enemy, angle, speed, damage) {
      let element = null;
      let color = enemy.variant === 'cultivator' ? '#89c979' : enemy.type === 'sniper' ? '#ffb07c' : '#ff6b9f';
      if (this.wave >= 4 && enemy.type === 'spitter') {
        enemy.shotCount += 1;
        element = enemy.shotCount % 2 === 0 ? 4 : 5;
        color = ELEMENTS[element].color;
      }
      this.projectiles.push({
        hostile: true, x: enemy.x, y: enemy.y - 4,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        radius: 3, damage, element, sourceId: enemy.id, sourceX: enemy.x, sourceY: enemy.y, life: 3, color, hit: new Set()
      });
    }

    updateProjectiles(dt) {
      for (const projectile of this.projectiles) {
        projectile.x += projectile.vx * dt;
        projectile.y += projectile.vy * dt;
        projectile.life -= dt;
        if (projectile.life <= 0) continue;
        if (projectile.hostile) {
          if (this.inWardCover(projectile)) {
            projectile.life = 0;
            this.rings.push({ x: projectile.x, y: projectile.y, radius: 3, maxRadius: 18, life: 0.22, color: '#82dce8' });
            continue;
          }
          if (distance(projectile, this.player) <= projectile.radius + this.player.radius) {
            const attacker = this.enemies.find((enemy) => enemy.id === projectile.sourceId) || { x: projectile.sourceX, y: projectile.sourceY };
            this.hurtPlayer(projectile.damage, projectile.element, attacker);
            projectile.life = 0;
          }
          continue;
        }
        for (const enemy of this.enemies) {
          if (enemy.dead || projectile.hit.has(enemy.id)) continue;
          if (distance(projectile, enemy) <= projectile.radius + enemy.radius) {
            projectile.hit.add(enemy.id);
            this.damageEnemy(enemy, projectile.damage, projectile.element);
            CharacterRules.onHit(this, enemy);
            CardSystem.onHit(this, enemy);
            projectile.piercing -= 1;
            if (projectile.piercing <= 0) {
              projectile.life = 0;
              break;
            }
          }
        }
      }
      this.projectiles = this.projectiles.filter((projectile) => projectile.life > 0);
    }

    damageEnemy(enemy, amount, element, showText = true) {
      if (enemy.dead) return;
      const weakness = element === enemy.weak ? 1.35 : 1;
      const overdrive = this.player.overdrive > 0 ? 7 : 1;
      const bloodlust = this.player.character === 'waterbug' ? 1 + this.player.lowDamageCap * (1 - Math.max(0, this.player.hp) / this.player.maxHp) : 1;
      this.enemyElement = enemy.weak;
      const custom = CharacterRules.outgoing(this, element) * CardSystem.outgoing(this, enemy, element) * (enemy.analyzed > 0 ? 1.35 : 1) * (enemy.type === 'membrane' && enemy.shielded ? 0.5 : 1) * (['elite', 'boss'].includes(enemy.type) ? this.player.eliteDamage : 1);
      const critical = CardSystem.crit(this);
      const damage = Math.max(1, Math.round(amount * weakness * overdrive * bloodlust * custom * (critical ? this.player.critDamage : 1)));
      let hpDamage = damage;
      if (enemy.shield > 0) {
        const beforeShield = enemy.shield;
        const shieldDamage = damage * this.player.shieldBreak;
        enemy.shield = Math.max(0, enemy.shield - shieldDamage);
        hpDamage = enemy.shield > 0 ? 0 : Math.max(0, Math.round(damage * (1 - beforeShield / shieldDamage)));
      }
      enemy.hp -= hpDamage;
      enemy.hitFlash = 1;
      if (showText) {
        this.damageTexts.push({ x: enemy.x + random(-4, 4), y: enemy.y - 15, value: critical ? `暴击 ${damage}` : damage, life: 0.65, color: critical ? '#ffb07c' : weakness > 1 ? '#f2d58b' : '#d9e5e6' });
      }
      for (let i = 0; i < 3; i += 1) {
        this.particles.push({ x: enemy.x, y: enemy.y - 4, vx: random(-35, 35), vy: random(-45, 10), life: 0.3, maxLife: 0.3, color: ELEMENTS[element]?.color || '#87b978', size: 1.5 });
      }
      const hpBefore = this.player.hp;
      if (this.player.lifesteal > 0) this.player.hp = Math.min(this.player.maxHp, this.player.hp + damage * this.player.lifesteal);
      this.player.healing += Math.max(0, this.player.hp - hpBefore);
      CharacterRules.afterDamage(this, enemy, damage, this.player.hp > hpBefore);
      if (enemy.hp <= 0) this.killEnemy(enemy);
    }

    killEnemy(enemy, source = 'combat') {
      if (enemy.dead) return;
      enemy.dead = true;
      this.player.kills += 1;
      this.recordSpecimen(enemy, true);
      const boss = enemy.type === 'boss';
      const elite = enemy.type === 'elite' || boss;
      if (elite) this.player.eliteKills += 1;
      if (source === 'storm') this.player.stormKills += 1;
      if (this.processingBlast) this.player.blastKills += 1;
      if (enemy.type === 'splitter') {
        this.pendingSpawns.push({ type: 'mite', x: enemy.x - 8, y: enemy.y }, { type: 'mite', x: enemy.x + 8, y: enemy.y });
      }
      this.player.gold += Math.round((boss ? 200 : elite ? 45 : this.wave === 5 ? 6 : 4) * CharacterRules.goldMultiplier(this) * this.player.goldBonus * this.player.dailyGoldRate);
      CharacterRules.onKill(this, enemy);
      CardSystem.onKill(this, enemy);
      this.gems.push({ x: enemy.x, y: enemy.y, value: boss ? 25 : elite ? 10 : 2, radius: 3, time: 0 });
      for (let i = 0; i < (elite ? 28 : 9); i += 1) {
        this.particles.push({ x: enemy.x, y: enemy.y - 4, vx: random(-75, 75), vy: random(-85, 45), life: random(0.25, 0.7), maxLife: 0.7, color: i % 3 ? '#765477' : '#e26673', size: random(1, 3) });
      }
      if (elite) {
        this.shake = 7;
        this.hitStop = boss ? 0.09 : 0.055;
        this.rings.push({ x: enemy.x, y: enemy.y, radius: 12, maxRadius: boss ? 150 : 70, life: 0.75, color: boss ? '#c9ff52' : '#f0d88a' });
        this.toast(boss ? `${enemy.variant === 'cultivator' ? '主培育体 · 茧心' : '零号畸变体'}已清除 · 等待训练结算` : '精英样本已清除 · 金币 +45');
      }
      if (this.player.killBlast > 0 && !elite && !this.processingBlast && source === 'combat') {
        this.processingBlast = true;
        this.rings.push({ x: enemy.x, y: enemy.y, radius: 5, maxRadius: 45, life: 0.35, color: '#ef856d' });
        for (const target of this.enemies) {
          if (!target.dead && target !== enemy && distance(enemy, target) <= 45 + target.radius) {
            this.damageEnemy(target, this.player.attack * 0.35 * this.player.killBlast, 0, false);
          }
        }
        this.processingBlast = false;
      }
    }

    hurtPlayer(amount, element = null, attacker = null, ignoreInvulnerable = false) {
      if ((!ignoreInvulnerable && this.player.invulnerable > 0) || this.mode !== 'playing') return;
      if (this.player.character === 'waterbug' && element === 5) amount *= 1.05;
      if (this.player.character === 'waterbug' && element === 4) amount *= 1.1;
      if (this.player.relayGuard > 0) amount *= 0.8;
      amount = CardSystem.incoming(this, CharacterRules.incoming(this, amount, element, attacker) * CharacterRules.defenseMultiplier(this), element);
      if (this.player.barrier > 0 && amount > 0) {
        const absorbed = Math.min(this.player.barrier, amount);
        this.player.barrier -= absorbed;
        amount -= absorbed;
        this.damageTexts.push({ x: this.player.x, y: this.player.y - 25, value: `盾 -${Math.round(absorbed)}`, life: 0.7, color: '#82dce8' });
        this.rings.push({ x: this.player.x, y: this.player.y, radius: 10, maxRadius: 30, life: 0.25, color: '#82dce8' });
        if (amount <= 0) {
          if (!ignoreInvulnerable) this.player.invulnerable = 0.2;
          this.audio.tone(520, 0.08, 0.018, 'triangle', -120);
          return;
        }
      }
      this.player.hp -= amount;
      if (!ignoreInvulnerable) this.player.damageHits += 1;
      if (!ignoreInvulnerable) this.player.invulnerable = 0.35;
      this.shake = 4;
      this.flash = 0.45;
      this.audio.hit();
      this.damageTexts.push({ x: this.player.x, y: this.player.y - 25, value: `-${Math.round(amount)}`, life: 0.7, color: '#f27a86' });
      if (!ignoreInvulnerable) {
        CharacterRules.onHurt(this, attacker, amount);
        CardSystem.onHurt(this, attacker, amount);
      }
      if (this.player.hp <= 0) {
        if (this.player.character === 'waterbug' && this.random() < this.player.reviveChance) this.triggerPassive();
        else if (this.player.character === 'firebug' && !this.player.passiveUsed) this.triggerPassive();
        else if (CardSystem.revive(this)) return;
        else this.die();
      }
    }

    triggerPassive() {
      const water = this.player.character === 'waterbug';
      this.player.passiveUsed = true;
      this.player.hp = this.player.maxHp * 0.5;
      this.player.invulnerable = 2;
      if (water) {
        this.player.revives += 1;
        this.player.passiveRevives = (this.player.passiveRevives || 0) + 1;
        this.player.reviveChance = Math.max(0, this.player.reviveChance - 0.05);
        this.toast(`肉毁魂生 · 下次成功率 ${Math.round(this.player.reviveChance * 100)}%`);
      } else {
        this.player.overdrive = 20;
        this.toast('掌握之中 · 濒死保护已触发');
      }
      this.rings.push({ x: this.player.x, y: this.player.y, radius: 10, maxRadius: 150, life: 1, color: water ? '#b18ad2' : '#e4c17d' });
      this.audio.level();
    }

    die() {
      this.player.hp = 0;
      this.audio.death();
      this.setMode('dead');
      this.showResult(false);
    }

    reviveCost() { return Math.round(120 * (this.player.revives + 1) * CharacterRules.reviveMultiplier(this)); }

    revive() {
      if (this.mode !== 'dead') return;
      const cost = this.reviveCost();
      if (this.player.gold < cost) return;
      this.player.gold -= cost;
      this.player.goldSpent += cost;
      this.player.revives += 1;
      this.player.hp = this.player.maxHp * 0.6;
      this.player.invulnerable = 3;
      for (const enemy of this.enemies) {
        const angle = Math.atan2(enemy.y - this.player.y, enemy.x - this.player.x);
        enemy.x += Math.cos(angle) * 90;
        enemy.y += Math.sin(angle) * 90;
      }
      this.rings.push({ x: this.player.x, y: this.player.y, radius: 15, maxRadius: 120, life: 0.8, color: '#8edbe2' });
      this.setMode('playing');
      this.toast('数据重构完成 · 训练继续');
    }

    finishRun(victory, quit = false) {
      if (!['playing', 'paused'].includes(this.mode)) return;
      if (victory) this.player.baseClear = true;
      if (!victory) this.recordRun();
      this.setMode(victory ? 'victory' : 'dead');
      this.showResult(victory, quit);
    }

    continueEndless() {
      if (this.mode !== 'victory') return;
      this.endless = true;
      this.wave = 7;
      this.waveTimer = 0;
      this.spawnTimer = 0.5;
      this.player.invulnerable = 2;
      this.player.barrier = this.player.barrierMax;
      this.setMode('playing');
      this.showWaveBanner();
    }

    showResult(victory, quit = false) {
      $('result-kicker').textContent = this.dailyActive ? `DAILY ${this.dailyInfo.key}` : victory ? 'TRAINING COMPLETE' : 'TRAINING TERMINATED';
      $('result-title').textContent = victory ? '本次训练完成' : quit ? '训练主动中止' : '数据采集中止';
      const level = this.player.level;
      const character = this.character();
      const archive = FIREBUG_ARCHIVE[character.id];
      const deathLine = archive.death.find((entry) => {
        const threshold = entry.tag.match(/Lv\s*≥\s*(\d+)/);
        return threshold && level >= Number(threshold[1]);
      }) || archive.death[archive.death.length - 1];
      $('death-quote').textContent = victory ? character.victoryQuote : deathLine.text;
      $('result-wave').textContent = String(this.wave).padStart(2, '0');
      $('result-level').textContent = level;
      $('result-kills').textContent = this.player.kills;
      $('result-gold').textContent = this.player.gold;
      $('run-build-summary').textContent = `升级 ${this.player.upgradeChoices} 次 · 专属卡 ${this.player.roleCardCount}/3 · ${this.player.resonance ? '共鸣已激活' : '共鸣未激活'}${this.dailyActive ? ` · 当日最佳 ${this.globalStats().daily.bestByDay?.[this.dailyInfo.key]?.wave || this.wave} 波` : ''}`;
      $('share-run-button').querySelector('small').textContent = this.dailyActive ? 'SHARE DAILY' : 'SHARE';
      $('continue-button').classList.toggle('hidden', !victory);
      const cost = this.reviveCost();
      $('revive-cost').textContent = cost;
      $('revive-button').classList.toggle('hidden', victory || quit);
      $('revive-note').classList.toggle('hidden', victory || quit);
      $('revive-button').disabled = this.player.gold < cost;
      const reviveTemplate = this.player.gold >= cost ? archive.revive.enough : archive.revive.insufficient;
      $('revive-note').textContent = reviveTemplate.replaceAll('{c}', cost).replaceAll('{g}', Math.max(0, cost - this.player.gold));
    }

    recordRun() {
      if (this.runRecorded) return;
      this.runRecorded = true;
      const id = this.player.character;
      const stats = this.characterStats(id);
      stats.runs += 1;
      stats.unlocked = Math.min(31, stats.runs);
      stats.kills += this.player.kills;
      stats.revives += this.player.revives;
      stats.passiveRevives = (stats.passiveRevives || 0) + (this.player.passiveRevives || 0);
      stats.goldSpent += this.player.goldSpent;
      stats.healing += this.player.healing;
      stats.bestWave = Math.max(stats.bestWave, this.wave);
      stats.bestLevel = Math.max(stats.bestLevel, this.player.level);
      stats.lastLevel = this.player.level;
      if (this.wave >= 22) stats.wave22Runs += 1;
      if (this.wave >= 25) stats.wave25Runs += 1;
      if (this.wave >= 28) stats.wave28Runs += 1;
      if (id === 'firebug') this.meta.runs += 1;
      else if (id === 'waterbug') this.meta.waterRuns = (this.meta.waterRuns || 0) + 1;
      else this.meta.otherRuns = (this.meta.otherRuns || 0) + 1;
      this.meta.kills += this.player.kills;
      this.meta.bestWave = Math.max(this.meta.bestWave, this.wave);
      const unlockedAchievements = [];
      FIREBUG_ARCHIVE[id].achievements.forEach((achievement, index) => {
        if (this.achievementUnlocked(id, index, stats) && !stats.achievements.includes(index)) {
          stats.achievements.push(index);
          unlockedAchievements.push(achievement.name);
        }
      });
      if (!stats.egg && this.easterEggUnlocked(id, stats)) {
        stats.egg = true;
        unlockedAchievements.push(FIREBUG_ARCHIVE[id].easterEgg.name);
      }
      const global = this.globalStats();
      if (this.player.baseClear) {
        global.victories += 1;
        if (!global.mapsCompleted.includes(this.selectedMap)) global.mapsCompleted.push(this.selectedMap);
        if (this.selectedMap === 'ward' && this.player.pollutionHits === 0) global.cleanWardClears += 1;
      }
      global.upgradeChoices += this.player.upgradeChoices;
      global.cardCollection ||= {};
      for (const cardId of this.player.cardHistory) global.cardCollection[cardId] = (global.cardCollection[cardId] || 0) + 1;
      if (this.player.resonance && !global.resonanceCharacters.includes(id)) global.resonanceCharacters.push(id);
      global.eliteKills += this.player.eliteKills;
      global.stormKills += this.player.stormKills;
      global.blastKills += this.player.blastKills;
      global.activeCasts = (global.activeCasts || 0) + (this.player.activeCasts || 0);
      if (this.player.baseClear && this.player.damageHits === 0) global.noHitClears += 1;
      for (const [specimenId, record] of Object.entries(this.runBestiary)) {
        if (!global.bestiary[specimenId]) global.bestiary[specimenId] = { seen: 0, kills: 0 };
        global.bestiary[specimenId].seen += record.seen;
        global.bestiary[specimenId].kills += record.kills;
      }
      if (this.dailyActive) {
        const daily = global.daily;
        daily.runs = (daily.runs || 0) + 1;
        daily.bestWave = Math.max(daily.bestWave || 0, this.wave);
        daily.clearedDays ||= [];
        daily.bestByDay ||= {};
        const previous = daily.bestByDay[this.dailyInfo.key] || { wave: 0, kills: 0, level: 0 };
        daily.bestByDay[this.dailyInfo.key] = {
          wave: Math.max(previous.wave, this.wave), kills: Math.max(previous.kills, this.player.kills), level: Math.max(previous.level, this.player.level)
        };
        if (this.player.baseClear && !daily.clearedDays.includes(this.dailyInfo.key)) {
          daily.clearedDays.push(this.dailyInfo.key);
          daily.clears = daily.clearedDays.length;
          if (!daily.lastClearKey || this.dailyInfo.key > daily.lastClearKey) {
            daily.currentStreak = FirebugLive.dayDistance(daily.lastClearKey, this.dailyInfo.key) === 1 ? (daily.currentStreak || 0) + 1 : 1;
            daily.maxStreak = Math.max(daily.maxStreak || 0, daily.currentStreak);
            daily.lastClearKey = this.dailyInfo.key;
          }
        }
      }
      global.bestWave = Math.max(global.bestWave, this.wave);
      const unlockedTraining = [];
      for (const achievement of FIREBUG_TRAINING_ACHIEVEMENTS) {
        if (this.trainingAchievementProgress(achievement.id) >= achievement.target && !global.achievements.includes(achievement.id)) {
          global.achievements.push(achievement.id);
          unlockedTraining.push(achievement.name);
        }
      }
      this.saveMeta();
      this.updateArchive();
      if (unlockedAchievements.length) this.toast(`新档案解锁 · ${unlockedAchievements.join('、')}`);
      if (unlockedTraining.length) this.toast(`通用训练成就达成 · ${unlockedTraining.join('、')}`);
    }

    trainingAchievementProgress(id) {
      const global = this.globalStats();
      const values = {
        'first-clear': global.victories,
        'three-maps': global.mapsCompleted.length,
        'data-write': global.upgradeChoices,
        'resonance': global.resonanceCharacters.length > 0 ? 1 : 0,
        'all-resonance': global.resonanceCharacters.length,
        'clean-ward': global.cleanWardClears,
        'elite-hunter': global.eliteKills,
        'storm-hunter': global.stormKills,
        'daily-first': global.daily.clears || 0,
        'daily-streak': global.daily.maxStreak || 0,
        'four-maps': global.mapsCompleted.length,
        'specimen-complete': this.discoveredCount(),
        'no-hit': global.noHitClears,
        'chain-reaction': global.activeCasts
      };
      return values[id] || 0;
    }

    achievementUnlocked(id, index, stats) {
      const conditions = {
        firebug: [stats.bestWave >= 25, stats.kills >= 1200],
        waterbug: [stats.revives >= 8, stats.kills >= 900],
        chinanyou: [stats.bestWave >= 28, stats.kills >= 900],
        luoluo: [stats.healing >= 2500, stats.revives >= 8],
        kuiwu: [stats.kills >= 1200, stats.bestWave >= 25],
        nannan: [stats.kills >= 1200, stats.wave22Runs >= 7],
        baiyue: [stats.kills >= 900, stats.bestWave >= 25],
        aoyin: [stats.kills >= 1200, stats.bestWave >= 25],
        shili: [stats.revives >= 20, stats.goldSpent >= 20000000],
        shumo: [stats.kills >= 2000, stats.revives >= 25]
      };
      return conditions[id][index];
    }

    easterEggUnlocked(id, stats) {
      if (id === 'firebug') return stats.lastLevel >= 80 && stats.lastLevel <= 89;
      if (id === 'waterbug') return (stats.passiveRevives || 0) >= 5;
      if (id === 'chinanyou') return stats.runs >= 10 && stats.lastLevel <= 50;
      if (id === 'luoluo') return stats.runs >= 10 && stats.revives >= 4 && stats.lastLevel < 30;
      if (id === 'kuiwu') return stats.bestWave >= 28 && stats.kills >= 2000;
      return stats.runs >= 10 && stats.bestWave >= 25;
    }

    returnToStart() {
      if (!this.runRecorded) this.recordRun();
      this.setMode('start');
      this.updateArchive();
      this.updateDailyPanel();
    }

    updateGems(dt) {
      for (const gem of this.gems) {
        gem.time += dt;
        const currentDistance = distance(gem, this.player);
        if (currentDistance < this.player.pickupRange) {
          const speed = 100 + (this.player.pickupRange - currentDistance) * 5;
          gem.x += (this.player.x - gem.x) / Math.max(1, currentDistance) * speed * dt;
          gem.y += (this.player.y - gem.y) / Math.max(1, currentDistance) * speed * dt;
        }
        if (currentDistance < 10) {
          gem.collected = true;
          this.player.xp += Math.max(1, Math.round(gem.value * CharacterRules.xpMultiplier(this)));
          this.audio.tone(620, 0.05, 0.01, 'sine', 100);
        }
      }
      this.gems = this.gems.filter((gem) => !gem.collected);
      if (this.player.xp >= this.player.nextXp && this.mode === 'playing') this.levelUp();
    }

    levelUp() {
      this.player.xp -= this.player.nextXp;
      this.player.level += 1;
      this.player.nextXp = Math.floor(10 + this.player.level * 5.5);
      if (this.player.levelHeal > 0) CardSystem.heal(this, this.player.maxHp * this.player.levelHeal);
      this.audio.level();
      this.player.rerollReady = this.player.rerollUnlocked;
      this.presentUpgrades();
      this.setMode('levelup');
    }

    presentUpgrades() {
      const upgrades = this.shuffledUpgrades().slice(0, 3);
      const container = $('upgrade-cards');
      container.replaceChildren();
      upgrades.forEach((upgrade, index) => {
        const button = document.createElement('button');
        button.className = `upgrade-card ${upgrade.rarity || 'role'}`;
        button.innerHTML = `<span class="number">0${index + 1} / DATA CARD</span><div class="upgrade-glyph"><span>${upgrade.glyph}</span></div><h3>${upgrade.name}</h3><p>${upgrade.description}</p><small>${upgrade.tag}</small>`;
        button.addEventListener('click', () => {
          if (this.mode !== 'levelup') return;
          container.querySelectorAll('button').forEach((card) => { card.disabled = true; });
          upgrade.apply(this.player);
          this.player.upgradeChoices += 1;
          this.player.rerollReady = false;
          if (upgrade.role) {
            this.player.roleCardCount += 1;
            if (this.player.roleCardCount === 3) this.triggerResonance();
          }
          this.setMode('playing');
          this.toast(`数据写入完成 · ${upgrade.name}`);
          this.updateHUD();
        });
        container.appendChild(button);
      });
      $('reroll-button').classList.toggle('hidden', !this.player.rerollReady);
      $('reroll-button').disabled = !this.player.rerollReady;
    }

    rerollDraft() {
      if (this.mode !== 'levelup' || !this.player.rerollReady) return;
      this.player.rerollReady = false;
      this.presentUpgrades();
      this.toast('候选已重掷 · 本次不可再次重抽');
    }

    triggerResonance() {
      const player = this.player;
      if (player.resonance) return;
      player.resonance = true;
      if (player.character === 'firebug') { player.dualCount += 4; player.burnDuration += 1; }
      if (player.character === 'waterbug') { player.lowDamageCap = 1; player.flameRadius += 8; }
      if (player.character === 'chinanyou') { player.analyzeDuration += 1; player.stunDuration += 0.5; }
      if (player.character === 'luoluo') { player.damageGrowth += 0.05; player.flameRadius += 10; }
      if (player.character === 'kuiwu') { player.stunDuration += 0.5; player.reflectChance += 0.03; }
      if (player.character === 'nannan') { player.killGrowthRate += 0.0002; player.qCooldownRate *= 0.95; }
      if (player.character === 'baiyue') { player.drainAmount = Math.max(0.5, player.drainAmount - 0.5); player.faithPower += 0.15; }
      if (player.character === 'aoyin') { player.inkDuration += 1; player.rewindSeconds = Math.min(5, player.rewindSeconds + 0.5); }
      if (player.character === 'shili') { player.weaknessDuration += 1; player.rangedDefense -= 0.03; }
      if (player.character === 'shumo') { player.poisonDuration += 1; player.blackFireInterval -= 0.5; }
      this.rings.push({ x: player.x, y: player.y, radius: 10, maxRadius: 120, life: 0.8, color: '#c9ff52' });
      this.toast(`${this.character().name} · 专属共鸣已激活`);
    }

    shuffledUpgrades() {
      const upgrades = [
        { role: 'firebug', unique: 'prism', name: '棱镜弹仓', glyph: '24', tag: '火虫专属', description: '双枪由 18 发增至 24 发，扩大六属覆盖。', apply: (p) => { p.dualCount = 24; p.upgrades.prism = true; } },
        { role: 'firebug', unique: 'fuel', name: '助燃剂', glyph: '6S', tag: '火虫专属', description: '焰爆燃烧由 4 秒延长至 6 秒。', apply: (p) => { p.burnDuration = 6; p.upgrades.fuel = true; } },
        { role: 'firebug', unique: 'thunder', name: '雷痕', glyph: '×8', tag: '火虫专属', description: '刺入伤害提高，贯穿目标由 5 个增至 8 个。', apply: (p) => { p.pierceDamage = 2.2; p.pierceCount = 8; p.upgrades.thunder = true; } },
        { role: 'waterbug', unique: 'soul', name: '残魂锋刃', glyph: '90', tag: '水虫专属', description: '低血增伤上限由 60% 提高至 90%。', apply: (p) => { p.lowDamageCap = 0.9; p.upgrades.soul = true; } },
        { role: 'waterbug', unique: 'boomerang', name: '回旋镖幕', glyph: '16', tag: '水虫专属', description: '飞镖增至 16 枚，每枚贯穿 3 个目标。', apply: (p) => { p.dualCount = 16; p.dualPierce = 3; p.upgrades.boomerang = true; } },
        { role: 'waterbug', unique: 'appetite', name: '深暗胃口', glyph: 'AOE', tag: '水虫专属', description: '暗噬范围由 76 扩大至 94，回血上限不变。', apply: (p) => { p.flameRadius = 94; p.upgrades.appetite = true; } },
        { role: 'chinanyou', unique: 'records', name: '深度病历', glyph: '+3S', tag: '迟难佑专属', description: '解析持续时间由 6 秒提高至 9 秒。', apply: (p) => { p.analyzeDuration = 9; p.upgrades.records = true; } },
        { role: 'chinanyou', unique: 'sedation', name: '强制镇静', glyph: 'STUN', tag: '迟难佑专属', description: '强控与缠绕类控制时间额外增加 1.5 秒。', apply: (p) => { p.stunDuration = 4.5; p.upgrades.sedation = true; } },
        { role: 'chinanyou', unique: 'dependence', name: '依赖关系', glyph: '+4%', tag: '迟难佑专属', description: '斯德哥尔摩触发概率由 8% 提高至 12%。', apply: (p) => { p.charmChance = 0.12; p.upgrades.dependence = true; } },
        { role: 'luoluo', unique: 'bloodbank', name: '血库扩容', glyph: '+8%', tag: '落落专属', description: '吸血额外提高 8 个百分点。', apply: (p) => { p.lifesteal += 0.08; p.upgrades.bloodbank = true; } },
        { role: 'luoluo', unique: 'painmemory', name: '痛觉残留', glyph: '+10', tag: '落落专属', description: '血引永久叠伤初始获得 10% 加成。', apply: (p) => { p.damageGrowth += 0.1; p.upgrades.painmemory = true; } },
        { role: 'luoluo', unique: 'silvercage', name: '银丝牢笼', glyph: 'AOE', tag: '落落专属', description: '血引范围由 100 扩大至 120。', apply: (p) => { p.flameRadius = 120; p.upgrades.silvercage = true; } },
        { role: 'kuiwu', unique: 'daisy', name: '白菊本色', glyph: 'SELF', tag: '魁梧专属', description: '受到光属性伤害的额外倍率由 15% 降至 5%。', apply: (p) => { p.lightDamageMultiplier = 1.05; p.upgrades.daisy = true; } },
        { role: 'kuiwu', unique: 'roots', name: '盘根错节', glyph: '+1.5', tag: '魁梧专属', description: '缠绕控制时间额外增加 1.5 秒。', apply: (p) => { p.stunDuration = 4.5; p.upgrades.roots = true; } },
        { role: 'kuiwu', unique: 'feedback', name: '反哺', glyph: '+10', tag: '魁梧专属', description: '反伤触发概率由 15% 提高至 25%。', apply: (p) => { p.reflectChance = 0.25; p.upgrades.feedback = true; } },
        { role: 'nannan', unique: 'safezone', name: '安全区', glyph: '-8%', tag: '楠楠专属', description: '受到的伤害额外降低 8%。', apply: (p) => { p.damageTaken *= 0.92; p.upgrades.safezone = true; } },
        { role: 'nannan', unique: 'overflow', name: '数据溢出', glyph: 'OVER', tag: '楠楠专属', description: '每次击杀的成长数值额外提高 0.05 个百分点。', apply: (p) => { p.killGrowthRate = 0.00135; p.upgrades.overflow = true; } },
        { role: 'nannan', unique: 'secondescape', name: '二次逃避', glyph: '-2S', tag: '楠楠专属', description: '逃避冷却时间缩短 20%。', apply: (p) => { p.qCooldownRate = 0.8; p.upgrades.secondescape = true; } },
        { role: 'baiyue', unique: 'firstfaith', name: '初信', glyph: '+2%', tag: '白月专属', description: '立即获得 2% 吸血，使信仰可以开始累积。', apply: (p) => { p.lifesteal += 0.02; p.upgrades.firstfaith = true; } },
        { role: 'baiyue', unique: 'wings', name: '共生羽翼', glyph: '-1', tag: '白月专属', description: '孤独造成的每秒失血由 3 点降至 2 点。', apply: (p) => { p.drainAmount = 2; p.upgrades.wings = true; } },
        { role: 'baiyue', unique: 'stigma', name: '圣痕', glyph: '×1.5', tag: '白月专属', description: '信仰提供的伤害成长提高 50%。', apply: (p) => { p.faithPower = 1.5; p.upgrades.stigma = true; } },
        { role: 'aoyin', unique: 'revision', name: '删改', glyph: '+1S', tag: '拗音专属', description: '涂改可回溯的记录由 3 秒前改为 4 秒前。', apply: (p) => { p.rewindSeconds = 4; p.upgrades.revision = true; } },
        { role: 'aoyin', unique: 'inkstain', name: '墨渍', glyph: '+2S', tag: '拗音专属', description: '落笔墨池持续时间由 5 秒提高至 7 秒。', apply: (p) => { p.inkDuration = 7; p.upgrades.inkstain = true; } },
        { role: 'aoyin', unique: 'confidence', name: '自我肯定', glyph: 'OK', tag: '拗音专属', description: '受到的伤害额外降低 5%。', apply: (p) => { p.damageTaken *= 0.95; p.upgrades.confidence = true; } },
        { role: 'shili', unique: 'palette', name: '调色盘', glyph: '+3S', tag: '诗礼专属', description: '染色重写弱点的时间由 6 秒提高至 9 秒。', apply: (p) => { p.weaknessDuration = 9; p.upgrades.palette = true; } },
        { role: 'shili', unique: 'negative', name: '留白', glyph: 'FAR', tag: '诗礼专属', description: '远距离受到伤害的减伤倍率由 20% 提高至 30%。', apply: (p) => { p.rangedDefense = 0.7; p.upgrades.negative = true; } },
        { role: 'shili', unique: 'fleshpaint', name: '血肉颜料', glyph: 'DOT', tag: '诗礼专属', description: '描痕持续伤害由 0.25 倍提高至 0.4 倍攻击。', apply: (p) => { p.markDamage = 0.4; p.upgrades.fleshpaint = true; } },
        { role: 'shumo', unique: 'clouds', name: '黑云密布', glyph: '+2S', tag: '书墨专属', description: '黑云毒伤持续时间由 4 秒提高至 6 秒。', apply: (p) => { p.poisonDuration = 6; p.upgrades.clouds = true; } },
        { role: 'shumo', unique: 'fun', name: '恶趣味', glyph: '+2S', tag: '书墨专属', description: '引诱倒戈持续时间由 6 秒提高至 8 秒。', apply: (p) => { p.charmDuration = 8; p.upgrades.fun = true; } },
        { role: 'shumo', unique: 'fireworks', name: '烟火大会', glyph: '-3S', tag: '书墨专属', description: '黑色烟火的触发间隔由 10 秒缩短至 7 秒。', apply: (p) => { p.blackFireInterval = 7; p.upgrades.fireworks = true; } }
      ];
      const roleCards = upgrades.filter((upgrade) => upgrade.role === this.player.character && !this.player.upgrades[upgrade.unique]);
      return CardSystem.draft(this, roleCards);
    }

    shuffle(items) {
      const result = [...items];
      for (let i = result.length - 1; i > 0; i -= 1) {
        const j = Math.floor(this.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
      }
      return result;
    }

    activeGardenZone() {
      if (this.selectedMap !== 'garden' || !this.garden.active) return null;
      return { x: this.garden.cycle % 2 === 0 ? -150 : 150, y: 0, radius: 65 };
    }

    updateGarden(dt) {
      if (this.selectedMap !== 'garden') return;
      const garden = this.garden;
      garden.time += dt;
      if (garden.time >= 12) {
        garden.time -= 12;
        garden.cycle += 1;
      }
      garden.active = garden.time < 5;
      const zone = this.activeGardenZone();
      if (zone && distance(this.player, zone) <= zone.radius && this.player.hp > 0 && this.player.hp < this.player.maxHp) {
        const before = this.player.hp;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 4 * dt);
        this.player.healing += this.player.hp - before;
      }
      if (zone && Math.random() < dt * 8) {
        this.particles.push({ x: zone.x + random(-45, 45), y: zone.y + random(-25, 25), vx: random(-5, 5), vy: random(-22, -8), life: 0.7, maxLife: 0.7, color: '#89c979', size: 1.5 });
      }
    }

    inGardenVines(entity) {
      return this.selectedMap === 'garden' && this.map().vines.some((patch) => distance(entity, patch) <= patch.radius);
    }

    inWardCover(entity) {
      return this.selectedMap === 'ward' && this.map().covers.some((cover) => distance(entity, cover) <= 28);
    }

    inRainPylon(entity) {
      return this.selectedMap === 'rain' && this.map().pylons.some((pylon) => distance(entity, pylon) <= 46);
    }

    updateTerrain(dt) {
      this.player.relayGuard = Math.max(0, this.player.relayGuard - dt);
      if (this.selectedMap !== 'standard') return;
      const relay = this.relay;
      relay.time += dt;
      if (relay.time >= 12) {
        relay.time -= 12;
        relay.index = (relay.index + 1) % this.map().relays.length;
        relay.charge[0] = 0;
        relay.claimed[0] = false;
        this.toast(`同步节点 0${relay.index + 1} 已上线`);
      }
      if (relay.claimed[0]) return;
      const node = this.map().relays[relay.index];
      relay.charge[0] = clamp(relay.charge[0] + (distance(this.player, node) <= 34 ? dt : -dt * 0.65), 0, 1.2);
      if (relay.charge[0] < 1.2) return;
      relay.claimed[0] = true;
      this.player.relayGuard = 6;
      this.rings.push({ x: node.x, y: node.y, radius: 12, maxRadius: 95, life: 0.65, color: '#c9ff52' });
      for (const enemy of this.enemies) {
        if (enemy.dead || distance(enemy, node) > 95 + enemy.radius) continue;
        enemy.hp -= 24;
        enemy.hitFlash = 1;
        this.damageTexts.push({ x: enemy.x, y: enemy.y - 15, value: 24, life: 0.65, color: '#c9ff52' });
        if (enemy.hp <= 0) this.killEnemy(enemy, 'terrain');
      }
      this.shake = Math.max(this.shake, 3);
      this.audio.tone(260, 0.24, 0.03, 'triangle', 360);
      this.toast('同步完成 · 6 秒减伤 20% / 移速 +15%');
    }

    updateNova(dt) {
      if (this.player.novaLevel <= 0) return;
      this.player.novaTimer -= dt;
      if (this.player.novaTimer > 0) return;
      this.player.novaTimer = 6;
      this.rings.push({ x: this.player.x, y: this.player.y, radius: 10, maxRadius: 85, life: 0.6, color: '#b9a4f2' });
      for (const enemy of this.enemies) {
        if (!enemy.dead && distance(this.player, enemy) <= 85 + enemy.radius) this.damageEnemy(enemy, this.player.attack * 0.8 * this.player.novaLevel, 1);
      }
      this.audio.tone(170, 0.2, 0.025, 'sawtooth', 260);
      this.shake = Math.max(this.shake, 2);
    }

    updateWard(dt) {
      if (this.selectedMap !== 'ward') return;
      const zone = this.wardZone;
      zone.time += dt;
      zone.grace = Math.max(0, zone.grace - dt);
      if (zone.time >= 12) {
        zone.time = 0;
        zone.x = zone.nextX;
        zone.y = zone.nextY;
        this.chooseWardNext();
      }
      const inside = distance(this.player, zone) <= 100;
      zone.pollution = clamp(zone.pollution + (inside ? -50 : 20) * dt, 0, 100);
      if (zone.pollution >= 100 && zone.grace <= 0) {
        zone.pollution = 25;
        zone.grace = 1.25;
        this.player.pollutionHits += 1;
        this.hurtPlayer(10, null, null, true);
      }
    }

    chooseWardNext() {
      const zone = this.wardZone;
      const stations = [-240, 0, 240];
      const xIndex = stations.indexOf(zone.x);
      const yIndex = stations.indexOf(zone.y);
      const candidates = [[xIndex - 1, yIndex], [xIndex + 1, yIndex], [xIndex, yIndex - 1], [xIndex, yIndex + 1]].filter(([x, y]) => stations[x] !== undefined && stations[y] !== undefined);
      const [nextX, nextY] = candidates[Math.floor(this.random() * candidates.length)];
      zone.nextX = stations[nextX];
      zone.nextY = stations[nextY];
    }

    conductRain(strike) {
      strike.arcs = [];
      for (const pool of this.map().pools) {
        if (distance(strike, pool) > strike.radius + pool.radius) continue;
        strike.arcs.push({ x: pool.x, y: pool.y });
        for (const enemy of this.enemies) {
          if (enemy.dead || distance(pool, enemy) > pool.radius + enemy.radius) continue;
          enemy.hp -= 18;
          enemy.terrainSlow = 1.5;
          enemy.hitFlash = 1;
          this.damageTexts.push({ x: enemy.x, y: enemy.y - 15, value: '短路 18', life: 0.65, color: '#b9a4f2' });
          if (enemy.hp <= 0) this.killEnemy(enemy, 'storm');
        }
      }
    }

    updateWeather(dt) {
      this.weatherFlash = Math.max(0, this.weatherFlash - dt * 1.8);
      if (this.map().weather !== 'storm') return;
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        this.weatherTimer = 14;
        for (let i = 0; i < 3; i += 1) {
          this.strikes.push({
            x: clamp(this.player.x + this.randomRange(-155, 155), -ARENA + 40, ARENA - 40),
            y: clamp(this.player.y + this.randomRange(-105, 105), -ARENA + 40, ARENA - 40),
            radius: 34, warning: 1.25, duration: 1.25, life: 0.28, struck: false
          });
        }
      }
      for (const strike of this.strikes) {
        if (!strike.struck) {
          strike.warning -= dt;
          if (strike.warning > 0) continue;
          strike.struck = true;
          this.weatherFlash = 0.65;
          this.shake = Math.max(this.shake, 3);
          if (!this.inRainPylon(this.player) && distance(strike, this.player) <= strike.radius + this.player.radius) this.hurtPlayer(12, 1);
          else if (this.inRainPylon(this.player) && distance(strike, this.player) <= strike.radius + this.player.radius) this.damageTexts.push({ x: this.player.x, y: this.player.y - 25, value: '避雷', life: 0.7, color: '#f0d88a' });
          for (const enemy of this.enemies) {
            if (enemy.dead || distance(strike, enemy) > strike.radius + enemy.radius) continue;
            enemy.hp -= 35;
            enemy.hitFlash = 1;
            this.damageTexts.push({ x: enemy.x, y: enemy.y - 15, value: 35, life: 0.65, color: '#f0d88a' });
            if (enemy.hp <= 0) this.killEnemy(enemy, 'storm');
          }
          this.conductRain(strike);
          for (let i = 0; i < 18; i += 1) {
            this.particles.push({ x: strike.x + random(-8, 8), y: strike.y + random(-8, 8), vx: random(-70, 70), vy: random(-100, 20), life: random(0.2, 0.45), maxLife: 0.45, color: i % 2 ? '#f0d88a' : '#d9f7ff', size: random(1, 2.5) });
          }
        } else {
          strike.life -= dt;
        }
      }
      this.strikes = this.strikes.filter((strike) => !strike.struck || strike.life > 0);
    }

    updateEffects(dt) {
      for (const particle of this.particles) {
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.vx *= 0.96;
        particle.vy *= 0.96;
        particle.life -= dt;
      }
      for (const text of this.damageTexts) { text.y -= 20 * dt; text.life -= dt; }
      for (const ring of this.rings) {
        ring.radius += (ring.maxRadius - ring.radius) * dt * 9;
        ring.life -= dt;
      }
      this.particles = this.particles.filter((particle) => particle.life > 0).slice(-450);
      this.damageTexts = this.damageTexts.filter((text) => text.life > 0);
      this.rings = this.rings.filter((ring) => ring.life > 0);
    }

    updateHUD() {
      if (!this.player) return;
      $('wave-value').textContent = String(this.wave).padStart(2, '0');
      document.querySelector('.wave-readout strong span:last-child').textContent = this.endless ? '∞' : '06';
      $('wave-progress').style.width = `${clamp(this.waveTimer / WAVE_DURATION * 100, 0, 100)}%`;
      $('kill-value').textContent = this.player.kills;
      $('gold-value').textContent = this.player.gold;
      $('ward-hud').classList.toggle('hidden', this.selectedMap !== 'ward');
      $('garden-hud').classList.toggle('hidden', this.selectedMap !== 'garden');
      $('terrain-hud').classList.toggle('hidden', !['standard', 'rain'].includes(this.selectedMap));
      $('terrain-hud').classList.toggle('rain', this.selectedMap === 'rain');
      if (this.selectedMap === 'standard') {
        $('terrain-title').textContent = `同步节点 0${this.relay.index + 1}`;
        $('terrain-status').textContent = this.player.relayGuard > 0 ? `防护 ${this.player.relayGuard.toFixed(1)}s` : this.relay.claimed[0] ? `已同步 · ${Math.ceil(12 - this.relay.time)}s 后轮换` : `充能 ${Math.round(this.relay.charge[0] / 1.2 * 100)}%`;
        $('terrain-note').textContent = '进入高亮环停留 · 完成后减伤与加速';
      } else if (this.selectedMap === 'rain') {
        $('terrain-title').textContent = this.inRainPylon(this.player) ? '避雷塔保护中' : '雷暴导电网络';
        $('terrain-status').textContent = this.strikes.some((strike) => !strike.struck) ? '落雷预警 · 立即脱离或进塔' : `下轮雷暴 ${Math.ceil(this.weatherTimer)}s`;
        $('terrain-note').textContent = '积水受击会传导伤害并短路怪物';
      }
      if (this.selectedMap === 'garden') {
        $('garden-status').textContent = this.garden.active ? '活跃 · 回复 4/s' : this.garden.time >= 10 ? '即将轮换' : `休眠 · ${Math.ceil(12 - this.garden.time)}s`;
      }
      if (this.selectedMap === 'ward') {
        $('pollution-value').textContent = `${Math.round(this.wardZone.pollution)}%`;
        $('pollution-fill').style.width = `${this.wardZone.pollution}%`;
      }
      $('level-value').textContent = this.player.level;
      $('health-value').textContent = `${Math.ceil(Math.max(0, this.player.hp))} / ${this.player.maxHp}${this.player.barrier > 0 ? ` +${Math.ceil(this.player.barrier)}盾` : ''}`;
      $('health-value').classList.toggle('barrier-readout', this.player.barrier > 0);
      $('health-fill').style.width = `${clamp(this.player.hp / this.player.maxHp * 100, 0, 100)}%`;
      $('xp-value').textContent = `${this.player.xp} / ${this.player.nextXp}`;
      $('xp-fill').style.width = `${clamp(this.player.xp / this.player.nextXp * 100, 0, 100)}%`;
      const character = this.character();
      $('hud-character-name').textContent = character.name;
      $('hud-character-real').textContent = character.realName;
      $('hud-character-title').textContent = `${character.title} · ${character.element}`;
      $('resonance-status').textContent = this.player.resonance ? '专属 3/3 · 共鸣已激活' : `专属 ${this.player.roleCardCount}/3`;
      $('mini-portrait').style.filter = character.id === 'waterbug' ? 'hue-rotate(210deg) brightness(.75)' : '';
      $('dual-name').textContent = character.dual;
      $('flame-name').textContent = character.flame;
      $('auto-skill-name').textContent = character.auto;
      $('pierce-cooldown').textContent = this.player.pierceTimer > 0 ? `${character.autoElement} · ${this.player.pierceTimer.toFixed(1)}s` : `${character.autoElement} · 就绪`;
      this.updateSkillHUD('dual', this.player.dualCooldown, CardSystem.cooldown(this, character.qCooldown));
      this.updateSkillHUD('flame', this.player.flameCooldown, CardSystem.cooldown(this, character.eCooldown));
      const active = CardSystem.activeCard(this);
      $('skill-r').classList.toggle('hidden', !active);
      if (active) {
        $('ability-name').textContent = active.name;
        $('skill-r').setAttribute('aria-label', `释放主动异能：${active.name}`);
        $('skill-r').classList.toggle('ready', this.player.activeCooldown <= 0);
        $('skill-r').querySelector('.cooldown').textContent = this.player.activeCooldown > 0 ? this.player.activeCooldown.toFixed(this.player.activeCooldown < 3 ? 1 : 0) : '';
        $('skill-r').querySelector('.cooldown-mask').style.transform = `scaleY(${clamp(this.player.activeCooldown / CardSystem.cooldown(this, active.cooldown), 0, 1)})`;
      }
      $('passive-banner').classList.toggle('hidden', this.player.overdrive <= 0);
      $('overdrive-time').textContent = this.player.overdrive.toFixed(1);
      const elite = this.enemies.find((enemy) => enemy.type === 'boss' && !enemy.dead) || this.enemies.find((enemy) => enemy.type === 'elite' && !enemy.dead);
      $('elite-hud').classList.toggle('hidden', !elite);
      if (elite) {
        $('elite-name').textContent = `${elite.type === 'boss' ? `${elite.variant === 'cultivator' ? '主培育体 · 茧心' : '零号畸变体'} / PHASE ${elite.phase}` : '畸变监视者'}${elite.shield > 0 ? ` · 护盾 ${Math.ceil(elite.shield)}` : ''}`;
        $('elite-health').style.width = `${Math.max(0, elite.hp / elite.maxHp * 100)}%`;
      }
    }

    updateSkillHUD(skill, cooldown, maximum) {
      const button = $(skill === 'dual' ? 'skill-q' : 'skill-e');
      button.classList.toggle('ready', cooldown <= 0);
      button.querySelector('.cooldown').textContent = cooldown > 0 ? cooldown.toFixed(cooldown < 3 ? 1 : 0) : '';
      button.querySelector('.cooldown-mask').style.transform = `scaleY(${clamp(cooldown / maximum, 0, 1)})`;
    }

    showWaveBanner() {
      clearTimeout(this.bannerTimer);
      $('wave-banner-value').textContent = `WAVE ${String(this.wave).padStart(2, '0')}`;
      const notices = {
        2: '远程压制：额外远程样本进入',
        3: '检测到高强度精英反应',
        4: '光暗污染 · 准星标本开始远程锁定',
        5: '赏金狂热 · 裂殖培养体进入',
        6: this.selectedMap === 'garden' ? '最终反应：击败主培育体 · 茧心' : '最终反应：击败零号畸变体'
      };
      $('wave-banner-note').textContent = notices[this.wave] || (this.wave > 6 ? '无尽训练 · 数据持续采集中' : '训练数据记录中');
      const banner = $('wave-banner');
      banner.classList.remove('hidden');
      banner.style.animation = 'none';
      void banner.offsetWidth;
      banner.style.animation = '';
      this.bannerTimer = setTimeout(() => banner.classList.add('hidden'), 2400);
    }

    toast(message) {
      clearTimeout(this.toastTimer);
      const toast = $('toast');
      toast.textContent = message;
      toast.classList.remove('hidden');
      toast.style.animation = 'none';
      void toast.offsetWidth;
      toast.style.animation = '';
      this.toastTimer = setTimeout(() => toast.classList.add('hidden'), 2400);
    }

    openArchive() {
      this.archiveCharacter = this.selectedCharacter;
      this.updateArchive();
      this.setMode('archive');
    }

    closeArchive() { this.setMode('start'); }

    updateArchive() {
      const id = this.archiveCharacter || this.selectedCharacter;
      const data = FIREBUG_ARCHIVE[id];
      const stats = this.characterStats(id);
      const unlocked = stats.unlocked;
      const total = Object.keys(FIREBUG_ARCHIVE).reduce((sum, characterId) => {
        const current = this.characterStats(characterId);
        return sum + current.unlocked + current.achievements.length + (current.egg ? 1 : 0);
      }, 0);
      const characterTotal = unlocked + stats.achievements.length + (stats.egg ? 1 : 0);
      $('archive-count').textContent = `${total} / 340`;
      $('archive-progress').textContent = `${characterTotal} / 34`;
      $('archive-number').textContent = String(Object.keys(FIREBUG_ARCHIVE).indexOf(id) + 1).padStart(2, '0');
      $('archive-character-name').textContent = `${data.name} / ${data.realName}`;
      $('archive-character-stats').textContent = `训练 ${stats.runs} 局 · 击杀 ${stats.kills} · 最佳波次 ${stats.bestWave} · 复活 ${stats.revives}`;
      document.querySelectorAll('[data-archive-character]').forEach((button) => button.classList.toggle('active', button.dataset.archiveCharacter === id));
      document.querySelectorAll('[data-archive-section]').forEach((button) => button.classList.toggle('active', button.dataset.archiveSection === this.archiveSection));
      if (this.archiveSection === 'specimens') {
        const bestiary = this.globalStats().bestiary;
        const kills = Object.values(bestiary).reduce((sum, record) => sum + (record.kills || 0), 0);
        $('archive-number').textContent = 'Σ';
        $('archive-character-name').textContent = '全球标本图鉴 / SPECIMEN';
        $('archive-character-stats').textContent = `永久保存 · 已遭遇 ${this.discoveredCount()} 种 · 累计清除 ${kills}`;
        $('archive-progress').textContent = `${this.discoveredCount()} / ${FIREBUG_BESTIARY.length}`;
      }
      if (this.archiveSection === 'cards') {
        const collected = Object.keys(this.globalStats().cardCollection).length;
        $('archive-number').textContent = 'Σ';
        $('archive-character-name').textContent = '公共卡牌收集 / CARD ARCHIVE';
        $('archive-character-stats').textContent = `普通 168 · 至臻 95 · 主动 125 · 被动 114`;
        $('archive-progress').textContent = `${collected} / ${FIREBUG_CARDS.length}`;
      }
      if (this.archiveSection === 'world') {
        $('archive-number').textContent = 'N';
        $('archive-character-name').textContent = '纳兹瑞安 / WORLD ARCHIVE';
        $('archive-character-stats').textContent = '训练场外部世界、主脑、狂潮、货币与考核';
        $('archive-progress').textContent = `${FIREBUG_WORLD.length} 章`;
      }

      if (this.archiveSection === 'specimens') {
        const bestiary = this.globalStats().bestiary;
        $('archive-list').innerHTML = FIREBUG_BESTIARY.map((entry, index) => {
          const record = bestiary[entry.id] || { seen: 0, kills: 0 };
          const discovered = record.seen > 0;
          return `<article class="archive-entry specimen-entry ${discovered ? '' : 'locked'}"><span class="specimen-index">${String(index + 1).padStart(2, '0')}</span><div><small>${entry.family} / SPECIMEN</small><h3>${discovered ? entry.name : '未识别样本'}</h3><p>${discovered ? entry.description : '在训练中遭遇该样本后收录详细资料。'}</p></div><span class="specimen-kills">${discovered ? `遭遇 ${record.seen} · 清除 ${record.kills}` : '未收录'}</span></article>`;
        }).join('');
      } else if (this.archiveSection === 'cards') {
        const collection = this.globalStats().cardCollection;
        $('archive-list').innerHTML = FIREBUG_CARDS.map((card) => {
          const count = collection[card.id] || 0;
          const category = CardSystem.CATEGORY[card.category];
          return `<article class="archive-entry card-${category.className} ${count ? '' : 'locked'}"><small>${category.tag} / ${card.id}</small><h3>${count ? `${card.icon} ${card.name}` : '未发现卡牌'}</h3><p>${count ? card.description : '在升级三选一中获得后收录卡面与效果。'}</p><span class="card-meta">${count ? `累计获得 ${count} 次${card.cooldown ? ` · CD ${card.cooldown}s` : ''}` : '未收录'}</span></article>`;
        }).join('');
      } else if (this.archiveSection === 'world') {
        $('archive-list').innerHTML = FIREBUG_WORLD.map((entry, index) => `<article class="archive-entry world-entry"><small>WORLD ${String(index + 1).padStart(2, '0')}</small><h3>${entry.title}</h3>${entry.paragraphs.map((paragraph) => `<p class="entry-text">${paragraph}</p>`).join('')}</article>`).join('');
      } else if (this.archiveSection === 'training') {
        $('archive-list').innerHTML = FIREBUG_TRAINING_ACHIEVEMENTS.map((entry) => {
          const progress = this.trainingAchievementProgress(entry.id);
          const unlockedTraining = this.globalStats().achievements.includes(entry.id);
          return `<article class="archive-entry achievement ${unlockedTraining ? '' : 'locked'}"><small>TRAINING ACHIEVEMENT</small><h3>${entry.name}</h3><p>${entry.description}</p><span class="req">${unlockedTraining ? '已达成' : `${Math.min(progress, entry.target)} / ${entry.target}`}</span><div class="training-progress"><span style="width:${clamp(progress / entry.target * 100, 0, 100)}%"></span></div></article>`;
        }).join('');
      } else if (this.archiveSection === 'records') {
        const details = data.details.map((entry, index) => ({ ...entry, unlocked: index < unlocked, requirement: `完成第 ${index + 1} 局解锁` }));
        const profile = data.profile.map((entry, index) => ({ title: entry.label, text: entry.value, unlocked: index + 3 < unlocked, requirement: `完成第 ${index + 4} 局解锁` }));
        $('archive-list').innerHTML = [...details, ...profile].map((entry, index) => entry.unlocked
          ? `<article class="archive-entry"><small>ARCHIVE ${String(index + 1).padStart(2, '0')}</small><h3>${entry.type ? `${entry.type} · ${entry.title}` : entry.title}</h3><p class="entry-text">${entry.text}</p></article>`
          : `<article class="archive-entry locked"><small>ARCHIVE ${String(index + 1).padStart(2, '0')}</small><span class="lock-label">${entry.requirement}</span><h3>数据未收录</h3><p>■■■■■■■■■■■■■■■■■■■■■■■■</p></article>`
        ).join('');
      } else if (this.archiveSection === 'achievements') {
        $('archive-list').innerHTML = data.achievements.map((entry, index) => {
          const unlockedAchievement = stats.achievements.includes(index);
          return `<article class="archive-entry achievement ${unlockedAchievement ? '' : 'locked'}"><small>ACHIEVEMENT 0${index + 1}</small><h3>${entry.icon} ${entry.name}</h3><p>${entry.description}</p><span class="req">${unlockedAchievement ? '已达成' : entry.requirement}</span></article>`;
        }).join('');
      } else {
        $('archive-list').innerHTML = stats.egg
          ? `<article class="archive-entry egg-unlocked"><small>SECRET ARCHIVE</small><h3>${data.easterEgg.name}</h3><p class="entry-text">${data.easterEgg.text}</p><span class="req">已解锁</span></article>`
          : '<article class="archive-entry locked"><small>SECRET ARCHIVE</small><h3>专属彩蛋尚未触发</h3><p>这份记录仍藏在训练数据的缝隙里。</p></article>';
      }
    }

    worldToScreen(x, y) {
      return { x: x - this.camera.x + WIDTH / 2, y: y - this.camera.y + HEIGHT / 2 };
    }

    render() {
      const context = this.context;
      context.imageSmoothingEnabled = false;
      context.clearRect(0, 0, WIDTH, HEIGHT);
      if (this.mode === 'start' || this.mode === 'archive') {
        this.camera.x = 0;
        this.camera.y = 0;
        this.drawFloor();
        this.terrainRenderer.drawDynamics(this.context, this.selectedMap, this.camera, this.demoTime, this);
        const frame = Math.floor(this.demoTime * 2) % 4;
        const sprite = this.playerSprite().frame(this.demoTime * 0.32, frame);
        context.save();
        context.globalAlpha = 0.88;
        context.shadowColor = '#72f1ef';
        context.shadowBlur = 22;
        context.drawImage(sprite, WIDTH * 0.49 - 48, HEIGHT * 0.58 - 104, 96, 136);
        context.restore();
        return;
      }

      context.save();
      if (this.shake > 0) context.translate(random(-this.shake, this.shake), random(-this.shake, this.shake));
      this.drawFloor();
      this.terrainRenderer.drawDynamics(this.context, this.selectedMap, this.camera, this.demoTime, this);
      this.drawGems();
      this.drawRings();
      this.drawAreas();
      this.drawGardenZones();
      this.drawWardZone();
      this.drawStrikes();

      const drawables = this.enemies.map((enemy) => ({ y: enemy.y, type: 'enemy', value: enemy }));
      drawables.push({ y: this.player.y, type: 'player', value: this.player });
      drawables.sort((a, b) => a.y - b.y);
      for (const drawable of drawables) {
        if (drawable.type === 'player') this.drawPlayer();
        else this.drawEnemy(drawable.value);
      }
      this.terrainRenderer.drawOutlines(this.context, this.selectedMap, this.camera, this.demoTime, this);
      this.drawProjectiles();
      this.drawParticles();
      this.drawDamageTexts();
      context.restore();

      if (this.weatherFlash > 0) {
        context.fillStyle = `rgba(210, 235, 255, ${this.weatherFlash * 0.18})`;
        context.fillRect(0, 0, WIDTH, HEIGHT);
      }
      if (this.player.character === 'waterbug') {
        const night = context.createRadialGradient(WIDTH / 2, HEIGHT / 2, 90, WIDTH / 2, HEIGHT / 2, 330);
        night.addColorStop(0, 'rgba(12, 4, 24, 0)');
        night.addColorStop(1, 'rgba(7, 2, 18, 0.2)');
        context.fillStyle = night;
        context.fillRect(0, 0, WIDTH, HEIGHT);
      }
      if (this.flash > 0) {
        context.fillStyle = `rgba(190, 35, 55, ${this.flash * 0.22})`;
        context.fillRect(0, 0, WIDTH, HEIGHT);
      }
      if (this.mode === 'playing' && this.mouse.active) this.drawCrosshair();
    }

    drawFloor() {
      this.terrainRenderer.drawFloor(this.context, this.selectedMap, this.camera, this.demoTime);
    }

    drawShadow(x, y, radiusX, radiusY) {
      const point = this.worldToScreen(x, y);
      const context = this.context;
      context.fillStyle = 'rgba(0, 0, 0, 0.38)';
      context.beginPath();
      context.ellipse(Math.round(point.x), Math.round(point.y) + 3, radiusX, radiusY, 0, 0, TAU);
      context.fill();
    }

    drawPlayer() {
      const point = this.worldToScreen(this.player.x, this.player.y);
      const context = this.context;
      this.drawShadow(this.player.x, this.player.y, 12, 4);
      const animationFrame = this.player.moving ? Math.floor(this.player.animationTime) % 4 : 0;
      const sprite = this.playerSprite().frame(this.player.facing, animationFrame);
      context.save();
      if (this.player.invulnerable > 0 && Math.floor(this.player.invulnerable * 12) % 2 === 0) context.globalAlpha = 0.48;
      if (this.player.stealth > 0) context.globalAlpha = 0.28;
      if (this.player.overdrive > 0) {
        context.shadowColor = '#e6be72';
        context.shadowBlur = 12;
      }
      context.drawImage(sprite, Math.round(point.x - 24), Math.round(point.y - 52));
      context.restore();
      if (this.player.overdrive > 0) {
        context.strokeStyle = 'rgba(230, 190, 114, 0.5)';
        context.beginPath();
        context.ellipse(point.x, point.y + 3, 15 + Math.sin(this.demoTime * 6) * 2, 5, 0, 0, TAU);
        context.stroke();
      }
      if (this.player.barrier > 0) {
        context.strokeStyle = `rgba(130, 220, 232, ${0.45 + Math.sin(this.demoTime * 5) * 0.15})`;
        context.beginPath();
        context.ellipse(point.x, point.y - 18, 18, 27, 0, 0, TAU);
        context.stroke();
      }
      if (this.player.orbitTime > 0) {
        context.fillStyle = '#d5b7ef';
        for (let index = 0; index < this.player.orbitCount; index += 1) {
          const angle = this.player.orbitAngle + index / this.player.orbitCount * TAU;
          const x = point.x + Math.cos(angle) * 31;
          const y = point.y - 13 + Math.sin(angle) * 18;
          context.save(); context.translate(x, y); context.rotate(angle); context.fillRect(-1, -5, 3, 10); context.restore();
        }
      }
    }

    drawEnemy(enemy) {
      const point = this.worldToScreen(enemy.x, enemy.y);
      if (point.x < -50 || point.x > WIDTH + 50 || point.y < -70 || point.y > HEIGHT + 40) return;
      const context = this.context;
      const boss = enemy.type === 'boss';
      const heavy = enemy.type === 'elite' || boss;
      this.drawShadow(enemy.x, enemy.y, boss ? 21 : heavy ? 15 : 9, boss ? 7 : heavy ? 5 : 3);
      if (enemy.telegraph > 0) {
        const target = this.worldToScreen(enemy.targetX, enemy.targetY);
        context.save();
        context.strokeStyle = `rgba(255, 85, 127, ${0.45 + Math.sin(this.demoTime * 22) * 0.25})`;
        context.lineWidth = 2;
        context.setLineDash([5, 4]);
        context.beginPath();
        context.moveTo(point.x, point.y);
        context.lineTo(target.x, target.y);
        context.stroke();
        context.setLineDash([]);
        context.beginPath();
        context.ellipse(point.x, point.y, boss ? 70 : enemy.type === 'bomber' ? 42 : 27, boss ? 42 : enemy.type === 'bomber' ? 25 : 16, 0, 0, TAU);
        context.stroke();
        context.restore();
      }
      context.save();
      if (enemy.spirit) context.globalAlpha = 0.55;
      if (enemy.hitFlash > 0 || ['spitter', 'sniper', 'splitter', 'mite'].includes(enemy.type) || (boss && (enemy.phase === 3 || enemy.variant === 'cultivator'))) {
        const brightness = `brightness(${1 + enemy.hitFlash * 2.5})`;
        context.filter = brightness;
        if (enemy.type === 'spitter') context.filter += ' hue-rotate(65deg) saturate(1.7)';
        if (enemy.type === 'sniper') context.filter += ' hue-rotate(145deg) saturate(1.8)';
        if (enemy.type === 'splitter' || enemy.type === 'mite' || (boss && enemy.variant === 'cultivator')) context.filter += ' hue-rotate(85deg) saturate(1.6)';
        if (boss && enemy.phase === 3) context.filter += ' hue-rotate(25deg) saturate(1.5)';
      }
      if (heavy) {
        const sprite = this.eliteSprite.frame(enemy.facing, Math.floor(enemy.animationTime) % 2);
        const scale = boss ? 1.4 : 1;
        context.drawImage(sprite, Math.round(point.x - 24 * scale), Math.round(point.y - 52 * scale), 48 * scale, 68 * scale);
      } else {
        const sprite = this.crawlerFrames[Math.floor(enemy.animationTime) % 2];
        const scale = enemy.type === 'splitter' ? 1.35 : enemy.type === 'bomber' ? 1.25 : enemy.type === 'membrane' ? 1.2 : enemy.type === 'strider' ? 0.8 : enemy.type === 'healer' ? 1.05 : enemy.type === 'sniper' ? 0.95 : enemy.type === 'mite' ? 0.55 : 1;
        context.translate(Math.round(point.x), Math.round(point.y - 18));
        if (enemy.type === 'strider') context.rotate(enemy.strafeSign * 0.18);
        if (enemy.x > this.player.x) context.scale(-1, 1);
        context.drawImage(sprite, -12 * scale, -5 * scale, 24 * scale, 24 * scale);
      }
      context.restore();
      if (enemy.shield > 0) {
        context.strokeStyle = 'rgba(130,220,232,.75)';
        context.beginPath(); context.ellipse(point.x, point.y - 20, boss ? 29 : 20, boss ? 37 : 26, 0, 0, TAU); context.stroke();
      }
      if (!CharacterRules.weakHidden(this)) {
        context.fillStyle = ELEMENTS[enemy.weak].color;
        context.fillRect(Math.round(point.x) - 1, Math.round(point.y) - (boss ? 68 : heavy ? 48 : 28), 3, 3);
      }
      if (enemy.type === 'sniper') {
        context.strokeStyle = '#ffb07c';
        context.beginPath();
        context.arc(point.x, point.y - 29, 5, 0, TAU);
        context.moveTo(point.x - 8, point.y - 29); context.lineTo(point.x - 3, point.y - 29);
        context.moveTo(point.x + 3, point.y - 29); context.lineTo(point.x + 8, point.y - 29);
        context.stroke();
      }
      if (enemy.type === 'splitter') {
        context.fillStyle = '#a9e691';
        context.fillRect(point.x - 6, point.y - 31, 5, 5);
        context.fillRect(point.x + 2, point.y - 31, 5, 5);
      }
      if (enemy.type === 'healer') {
        context.strokeStyle = '#89c979';
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(point.x - 5, point.y - 29); context.lineTo(point.x + 5, point.y - 29);
        context.moveTo(point.x, point.y - 34); context.lineTo(point.x, point.y - 24);
        context.stroke();
        if (enemy.healWindup > 0 || enemy.healPulse > 0) {
          context.globalAlpha = 0.55;
          for (const target of enemy.healTargets) {
            const healed = this.worldToScreen(target.x, target.y);
            context.beginPath(); context.moveTo(point.x, point.y - 12); context.lineTo(healed.x, healed.y - 8); context.stroke();
          }
          context.globalAlpha = 1;
        }
      }
      if (enemy.type === 'membrane' && enemy.shielded) {
        context.strokeStyle = '#82dce8';
        context.beginPath();
        context.ellipse(point.x, point.y - 7, 14, 18, 0, 0, TAU);
        context.stroke();
      }
      if (enemy.analyzed > 0 || enemy.stunned > 0 || enemy.charmed > 0) {
        context.strokeStyle = enemy.charmed > 0 ? '#89c979' : enemy.stunned > 0 ? '#82dce8' : '#f0d88a';
        context.beginPath();
        context.ellipse(point.x, point.y + 2, enemy.radius + 4, (enemy.radius + 4) * 0.55, 0, 0, TAU);
        context.stroke();
      }
      if (enemy.burn > 0) {
        context.fillStyle = '#ef856d';
        context.fillRect(Math.round(point.x) - 5, Math.round(point.y) - 12, 2, 3);
        context.fillRect(Math.round(point.x) + 4, Math.round(point.y) - 16, 2, 3);
      }
    }

    drawAreas() {
      const context = this.context;
      for (const area of this.areas) {
        const point = this.worldToScreen(area.x, area.y);
        context.fillStyle = 'rgba(64, 57, 96, 0.2)';
        context.strokeStyle = 'rgba(154, 167, 199, 0.65)';
        context.beginPath();
        context.ellipse(point.x, point.y, area.radius, area.radius * 0.6, 0, 0, TAU);
        context.fill();
        context.stroke();
      }
    }

    drawGardenZones() {
      if (this.selectedMap !== 'garden') return;
      const context = this.context;
      const activeZone = this.activeGardenZone();
      for (const x of [-150, 150]) {
        const point = this.worldToScreen(x, 0);
        const active = activeZone && activeZone.x === x;
        const warning = this.garden.time >= 10 && ((this.garden.cycle + 1) % 2 === 0 ? x === -150 : x === 150);
        context.save();
        context.fillStyle = active ? 'rgba(137, 201, 121, .12)' : 'rgba(70, 96, 77, .045)';
        context.strokeStyle = active ? 'rgba(169, 230, 145, .75)' : warning ? 'rgba(240, 216, 138, .65)' : 'rgba(96, 128, 103, .25)';
        if (warning) context.setLineDash([4, 4]);
        context.beginPath();
        context.arc(point.x, point.y, 65, 0, TAU);
        context.fill();
        context.stroke();
        context.setLineDash([]);
        context.strokeStyle = active ? '#a9e691' : '#43614d';
        for (let leaf = 0; leaf < 6; leaf += 1) {
          const angle = leaf / 6 * TAU + this.demoTime * (active ? 0.35 : 0.08);
          const lx = point.x + Math.cos(angle) * 24;
          const ly = point.y + Math.sin(angle) * 14;
          context.beginPath();
          context.moveTo(point.x, point.y);
          context.lineTo(lx, ly);
          context.stroke();
          context.fillStyle = active ? '#a9e691' : '#43614d';
          context.fillRect(lx - 2, ly - 2, 4, 4);
        }
        context.restore();
      }
    }

    drawWardZone() {
      if (this.selectedMap !== 'ward') return;
      const context = this.context;
      const zone = this.wardZone;
      const point = this.worldToScreen(zone.x, zone.y);
      context.fillStyle = 'rgba(201, 255, 82, 0.035)';
      context.strokeStyle = 'rgba(201, 255, 82, 0.48)';
      context.beginPath();
      context.arc(point.x, point.y, 100, 0, TAU);
      context.fill();
      context.stroke();
      context.beginPath();
      context.moveTo(point.x - 6, point.y); context.lineTo(point.x + 6, point.y);
      context.moveTo(point.x, point.y - 6); context.lineTo(point.x, point.y + 6);
      context.stroke();
      if (zone.time >= 9.5) {
        const next = this.worldToScreen(zone.nextX, zone.nextY);
        context.strokeStyle = 'rgba(126, 213, 223, 0.55)';
        context.setLineDash([4, 4]);
        context.beginPath();
        context.arc(next.x, next.y, 100, 0, TAU);
        context.stroke();
        context.beginPath();
        context.moveTo(point.x, point.y); context.lineTo(next.x, next.y);
        context.stroke();
        context.setLineDash([]);
      }
    }

    drawStrikes() {
      if (this.map().weather !== 'storm') return;
      const context = this.context;
      for (const strike of this.strikes) {
        const point = this.worldToScreen(strike.x, strike.y);
        context.save();
        if (!strike.struck) {
          const pulse = 0.45 + Math.sin(this.demoTime * 20) * 0.2;
          context.fillStyle = `rgba(240, 216, 138, ${pulse * 0.12})`;
          context.strokeStyle = `rgba(240, 216, 138, ${pulse + 0.25})`;
          context.lineWidth = 1.5;
          context.beginPath();
          context.arc(point.x, point.y, strike.radius, 0, TAU);
          context.fill();
          context.stroke();
          context.beginPath();
          context.ellipse(point.x, point.y, 5, 3, 0, 0, TAU);
          context.stroke();
        } else {
          context.strokeStyle = '#f4e7a9';
          context.shadowColor = '#d9f7ff';
          context.shadowBlur = 14;
          context.lineWidth = 3;
          context.beginPath();
          context.moveTo(point.x - 8, point.y - 145);
          context.lineTo(point.x + 5, point.y - 92);
          context.lineTo(point.x - 4, point.y - 47);
          context.lineTo(point.x, point.y);
          context.stroke();
          for (const arc of strike.arcs || []) {
            const pool = this.worldToScreen(arc.x, arc.y);
            context.strokeStyle = '#b9a4f2';
            context.lineWidth = 2;
            context.beginPath();
            context.moveTo(point.x, point.y);
            context.lineTo((point.x + pool.x) / 2 + 8, (point.y + pool.y) / 2 - 10);
            context.lineTo(pool.x, pool.y);
            context.stroke();
          }
        }
        context.restore();
      }
    }

    drawProjectiles() {
      const context = this.context;
      for (const projectile of this.projectiles) {
        const point = this.worldToScreen(projectile.x, projectile.y);
        context.shadowColor = projectile.color;
        context.shadowBlur = 7;
        context.strokeStyle = projectile.color;
        context.globalAlpha = 0.45;
        context.beginPath();
        context.moveTo(point.x - projectile.vx * 0.025, point.y - projectile.vy * 0.025);
        context.lineTo(point.x, point.y);
        context.stroke();
        context.globalAlpha = 1;
        context.fillStyle = '#eafcfc';
        context.fillRect(Math.round(point.x) - 1, Math.round(point.y) - 1, 3, 3);
        context.fillStyle = projectile.color;
        context.fillRect(Math.round(point.x) - 2, Math.round(point.y), 5, 1);
      }
      context.shadowBlur = 0;
    }

    drawGems() {
      const context = this.context;
      for (const gem of this.gems) {
        const point = this.worldToScreen(gem.x, gem.y);
        const bob = Math.sin(gem.time * 5) * 2;
        context.fillStyle = gem.value > 2 ? '#e4c17d' : '#c9ff52';
        context.shadowColor = context.fillStyle;
        context.shadowBlur = 8;
        context.beginPath();
        context.moveTo(point.x, point.y - 5 + bob);
        context.lineTo(point.x + 3, point.y + bob);
        context.lineTo(point.x, point.y + 5 + bob);
        context.lineTo(point.x - 3, point.y + bob);
        context.closePath();
        context.fill();
      }
      context.shadowBlur = 0;
    }

    drawParticles() {
      const context = this.context;
      for (const particle of this.particles) {
        const point = this.worldToScreen(particle.x, particle.y);
        context.globalAlpha = clamp(particle.life / particle.maxLife, 0, 1);
        context.fillStyle = particle.color;
        context.fillRect(Math.round(point.x), Math.round(point.y), particle.size, particle.size);
      }
      context.globalAlpha = 1;
    }

    drawDamageTexts() {
      const context = this.context;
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

    drawRings() {
      const context = this.context;
      for (const ring of this.rings) {
        const point = this.worldToScreen(ring.x, ring.y);
        context.globalAlpha = clamp(ring.life * 1.8, 0, 1);
        context.strokeStyle = ring.color;
        context.lineWidth = 2;
        context.beginPath();
        context.ellipse(point.x, point.y, ring.radius, ring.radius * 0.6, 0, 0, TAU);
        context.stroke();
      }
      context.globalAlpha = 1;
      context.lineWidth = 1;
    }

    drawCrosshair() {
      const context = this.context;
      const x = Math.round(this.mouse.x);
      const y = Math.round(this.mouse.y);
      context.strokeStyle = 'rgba(174, 229, 232, 0.75)';
      context.beginPath();
      context.moveTo(x - 7, y); context.lineTo(x - 3, y);
      context.moveTo(x + 3, y); context.lineTo(x + 7, y);
      context.moveTo(x, y - 7); context.lineTo(x, y - 3);
      context.moveTo(x, y + 3); context.lineTo(x, y + 7);
      context.stroke();
    }
  }

  const game = new TrainingGame();
  if (new URLSearchParams(window.location.search).has('debug')) {
    window.__training = game;
  }
})();
