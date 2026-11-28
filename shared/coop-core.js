export const COOP_CONSTANTS = Object.freeze({
  arena: 780,
  waveDuration: 18,
  finalWave: 6,
  tickRate: 20,
  maxEnemies: 130,
  maxProjectiles: 420
});

export const COOP_MAPS = Object.freeze({
  standard: { id: 'standard', name: '标准训练场', english: 'STANDARD PROGRAM', description: '高亮节点停留 1.2 秒完成同步，获得 6 秒减伤与加速；双方独立充能。', color: '#82dce8' },
  rain: { id: 'rain', name: '雨夜观测站', english: 'RAIN OBSERVATORY', description: '避雷塔免疫落雷；积水导电追加伤害并短路怪物。', color: '#b9a4f2' },
  ward: { id: 'ward', name: '零号病栋', english: 'WARD ZERO', description: '跟随消毒灯区；隔离力场挡弹不挡人，可用于断开远程火力。', color: '#82dce8' },
  garden: { id: 'garden', name: '沉默温室', english: 'SILENT CONSERVATORY', description: '培养区回复双方也强化怪物；藤蔓带减速普通怪，玩家略微减速。', color: '#89c979' }
});

const TAU = Math.PI * 2;
const ELEMENT_COLORS = ['#ef856d', '#b9a4f2', '#82dce8', '#89c979', '#f0d88a', '#9a78ba'];
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const activeStatus = (status) => status === 'playing' || status === 'upgrade';
const RELAY_NODES = [{ x: -220, y: -80 }, { x: 220, y: -80 }, { x: 0, y: 190 }];
const RAIN_PYLONS = [{ x: -270, y: -150 }, { x: 270, y: -150 }, { x: 0, y: 245 }];
const RAIN_POOLS = [{ x: -170, y: 80, radius: 64 }, { x: 170, y: 80, radius: 64 }, { x: 0, y: -215, radius: 58 }];
const WARD_COVERS = [{ x: -230, y: -120 }, { x: 230, y: -120 }, { x: -230, y: 155 }, { x: 230, y: 155 }];
const GARDEN_VINES = [{ x: 0, y: -145, radius: 92 }, { x: 0, y: 150, radius: 92 }];

const CHARACTER_STATS = {
  firebug: { name: '火虫', title: '原初训练者', hp: 150, attack: 12, speed: 92, interval: 0.48, element: 0, dual: '双枪', flame: '焰爆', dualCooldown: 10, flameCooldown: 9, flameRadius: 94 },
  waterbug: { name: '水虫', title: '夜行水影', hp: 125, attack: 16, speed: 103, interval: 0.62, element: 5, dual: '飞镖', flame: '暗噬', dualCooldown: 11, flameCooldown: 8, flameRadius: 76 }
};

export class CoopSimulation {
  constructor(playerInfos, seed = 32020310, mapId = 'standard') {
    this.seed = seed >>> 0;
    this.mapId = COOP_MAPS[mapId] ? mapId : 'standard';
    this.status = 'playing';
    this.time = 0;
    this.wave = 1;
    this.waveTimer = 0;
    this.level = 1;
    this.xp = 0;
    this.nextXp = 24;
    this.kills = 0;
    this.gold = 0;
    this.spawnTimer = 0.3;
    this.nextId = 1;
    this.enemies = [];
    this.projectiles = [];
    this.gems = [];
    this.rings = [];
    this.strikes = [];
    this.pendingSpawns = [];
    this.events = [{ type: 'wave', wave: 1, text: `${COOP_MAPS[this.mapId].name} · 协同训练开始` }];
    this.players = playerInfos.slice(0, 2).map((info, index) => this.createPlayer(info, index));
    this.draft = null;
    this.draftDefinitions = new Map();
    this.processingBlast = false;
    this.weatherTimer = 8;
    this.weatherFlash = 0;
    this.ward = { x: 0, y: 0, nextX: 240, nextY: 0, time: 0 };
    this.garden = { time: 0, cycle: 0, active: true };
    this.relay = { time: 0, index: 0, charge: [0, 0], claimed: [false, false] };
    this.spawnEnemy('normal');
    this.spawnEnemy('normal');
  }

  createPlayer(info, index) {
    const character = info.character === 'waterbug' || index === 1 ? 'waterbug' : 'firebug';
    const stats = CHARACTER_STATS[character];
    return {
      id: info.id,
      name: String(info.name || stats.name).slice(0, 12),
      slot: index,
      character,
      x: index === 0 ? -28 : 28,
      y: 0,
      radius: 7,
      hp: stats.hp,
      maxHp: stats.hp,
      attack: stats.attack,
      speed: stats.speed,
      interval: stats.interval,
      cooldownRate: 1,
      multishot: 1,
      pickupRange: 70,
      lifesteal: 0,
      eliteDamage: 1,
      killBlast: 0,
      novaLevel: 0,
      novaTimer: 6,
      barrierMax: 0,
      barrier: 0,
      goldBonus: 1,
      xpRate: 1,
      rescueRate: 1,
      bondLevel: 0,
      dualCount: 12,
      dualPierce: 2,
      pierceDamage: 1.8,
      pierceCount: 5,
      flameRadius: stats.flameRadius,
      burnDuration: 4,
      lowDamageCap: 0.6,
      level: 1,
      facing: 0,
      moving: false,
      animationTime: 0,
      shootTimer: 0.2,
      pierceTimer: character === 'firebug' ? 2.6 : 3.5,
      dualCooldown: 0,
      flameCooldown: 0,
      queuedDual: false,
      queuedFlame: false,
      invulnerable: 0,
      overdrive: 0,
      relayGuard: 0,
      passiveUsed: false,
      reviveChance: 0.5,
      downed: false,
      dead: false,
      bleedout: 20,
      rescue: 0,
      pollution: 0,
      pollutionGrace: 0,
      kills: 0,
      upgradeCount: 0,
      upgradeNames: [],
      upgrades: {},
      input: { up: false, down: false, left: false, right: false, moveX: 0, moveY: 0, aim: 0 }
    };
  }

  random() {
    this.seed = (this.seed + 0x6D2B79F5) >>> 0;
    let value = this.seed;
    value = Math.imul(value ^ value >>> 15, value | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  }

  range(min, max) { return min + this.random() * (max - min); }

  shuffle(items) {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index -= 1) {
      const other = Math.floor(this.random() * (index + 1));
      [result[index], result[other]] = [result[other], result[index]];
    }
    return result;
  }

  player(id) { return this.players.find((player) => player.id === id); }

  setInput(id, input) {
    const player = this.player(id);
    if (!player || !input || typeof input !== 'object') return;
    for (const key of ['up', 'down', 'left', 'right']) player.input[key] = input[key] === true;
    if (Number.isFinite(input.moveX)) player.input.moveX = clamp(input.moveX, -1, 1);
    if (Number.isFinite(input.moveY)) player.input.moveY = clamp(input.moveY, -1, 1);
    if (Number.isFinite(input.aim)) player.input.aim = clamp(input.aim, -TAU, TAU);
  }

  queueSkill(id, skill) {
    const player = this.player(id);
    if (!player || this.status !== 'playing' || player.downed || player.dead) return;
    if (skill === 'dual') player.queuedDual = true;
    if (skill === 'flame') player.queuedFlame = true;
  }

  disconnect(id) {
    const player = this.player(id);
    if (!player) return;
    player.input = { up: false, down: false, left: false, right: false, moveX: 0, moveY: 0, aim: 0 };
    if (activeStatus(this.status)) {
      player.dead = true;
      player.downed = false;
      player.hp = 0;
      this.events.push({ type: 'disconnect', text: `${player.name} 已断开连接` });
    }
    if (this.draft && !this.draft.picks[id]) this.applyDraftChoice(player, 0);
  }

  step(dt) {
    if (this.status !== 'playing') return;
    dt = clamp(dt, 0, 0.05);
    this.time += dt;
    this.waveTimer += dt;
    this.weatherFlash = Math.max(0, this.weatherFlash - dt * 1.8);
    this.updatePlayers(dt);
    this.updateSpawning(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateGems(dt);
    this.updateEnvironment(dt);
    this.rings = this.rings.filter((ring) => {
      ring.life -= dt;
      ring.radius += (ring.maxRadius - ring.radius) * dt * 9;
      return ring.life > 0;
    });
    this.enemies = this.enemies.filter((enemy) => !enemy.dead);
    this.projectiles = this.projectiles.filter((projectile) => projectile.life > 0);
    this.gems = this.gems.filter((gem) => !gem.collected);

    if (this.players.every((player) => player.downed || player.dead)) {
      this.status = 'defeat';
      this.draft = null;
      this.events.push({ type: 'result', text: '协同训练失败' });
    } else if (this.status === 'playing' && this.waveTimer >= COOP_CONSTANTS.waveDuration) {
      this.advanceWave();
    }
  }

  advanceWave() {
    if (this.wave >= COOP_CONSTANTS.finalWave) {
      const bossAlive = this.enemies.some((enemy) => enemy.type === 'boss' && !enemy.dead);
      if (!bossAlive) {
        this.status = 'victory';
        this.events.push({ type: 'result', text: '协同训练完成' });
      } else {
        this.waveTimer = COOP_CONSTANTS.waveDuration;
      }
      return;
    }
    this.wave += 1;
    this.waveTimer = 0;
    for (const player of this.players) player.barrier = player.barrierMax;
    this.events.push({ type: 'wave', wave: this.wave, text: `第 ${this.wave} 波 · 屏障已充能` });
    if (this.wave === 2) {
      for (let index = 0; index < 3; index += 1) this.spawnEnemy('spitter');
      this.spawnEnemy('strider');
    }
    if (this.wave === 3) this.spawnEnemy('healer');
    if (this.wave === 4) { this.spawnEnemy('membrane'); this.spawnEnemy('sniper'); }
    if (this.wave === 5) { this.spawnEnemy('bomber'); this.spawnEnemy('splitter'); }
    if (this.wave === 3 || this.wave === 6) this.spawnEnemy('elite');
    if (this.wave === 6) this.spawnEnemy('boss');
  }

  updatePlayers(dt) {
    for (const player of this.players) {
      player.invulnerable = Math.max(0, player.invulnerable - dt);
      player.overdrive = Math.max(0, player.overdrive - dt);
      player.relayGuard = Math.max(0, player.relayGuard - dt);
      player.dualCooldown = Math.max(0, player.dualCooldown - dt);
      player.flameCooldown = Math.max(0, player.flameCooldown - dt);
      player.pollutionGrace = Math.max(0, player.pollutionGrace - dt);
      player.shootTimer -= dt;
      player.pierceTimer -= dt;
      player.novaTimer -= dt;

      if (player.dead) continue;
      if (player.downed) {
        this.updateRescue(player, dt);
        continue;
      }

      let dx = Number(player.input.right) - Number(player.input.left) + player.input.moveX;
      let dy = Number(player.input.down) - Number(player.input.up) + player.input.moveY;
      player.moving = dx !== 0 || dy !== 0;
      if (player.moving) {
        const length = Math.hypot(dx, dy);
        const magnitude = Math.min(1, length);
        const terrainSpeed = player.relayGuard > 0 ? 1.15 : this.inGardenVines(player) ? 0.88 : 1;
        player.x = clamp(player.x + dx / length * player.speed * terrainSpeed * magnitude * dt, -COOP_CONSTANTS.arena, COOP_CONSTANTS.arena);
        player.y = clamp(player.y + dy / length * player.speed * terrainSpeed * magnitude * dt, -COOP_CONSTANTS.arena, COOP_CONSTANTS.arena);
        player.animationTime += dt * 9;
      }
      player.facing = player.input.aim - Math.PI / 2;

      const target = this.nearestEnemy(player, 430);
      if (target) {
        if (!player.moving || Math.abs(player.input.aim) < 0.001) {
          player.facing = Math.atan2(target.y - player.y, target.x - player.x) - Math.PI / 2;
        }
        if (player.shootTimer <= 0) {
          this.fireAt(player, target, false);
          player.shootTimer = player.interval;
        }
        if (player.pierceTimer <= 0) {
          this.fireAt(player, target, true);
          player.pierceTimer = player.character === 'firebug' ? 2.6 : 3.5;
        }
      }
      if (player.queuedDual) {
        player.queuedDual = false;
        this.castDual(player);
      }
      if (player.queuedFlame) {
        player.queuedFlame = false;
        this.castFlame(player);
      }
      if (player.novaLevel > 0 && player.novaTimer <= 0) {
        player.novaTimer = 6;
        this.rings.push({ id: this.nextId++, x: player.x, y: player.y, radius: 6, maxRadius: 85, life: 0.55, color: '#82dce8' });
        for (const enemy of this.enemies) {
          if (!enemy.dead && distance(player, enemy) <= 85 + enemy.radius) this.damageEnemy(enemy, player.attack * 0.8 * player.novaLevel, 1, player);
        }
      }
    }
  }

  updateRescue(player, dt) {
    player.moving = false;
    player.bleedout -= dt;
    const partner = this.players.find((candidate) => candidate.id !== player.id && !candidate.downed && !candidate.dead);
    if (partner && distance(player, partner) <= 34) {
      player.rescue += dt * partner.rescueRate;
      if (player.rescue >= 2.5) {
        player.downed = false;
        player.hp = player.maxHp * (0.4 + (partner.upgrades.rescue || 0) * 0.1);
        player.invulnerable = 2;
        player.bleedout = 20;
        player.rescue = 0;
        this.events.push({ type: 'rescue', playerId: player.id, text: `${player.name} 已被救援` });
        this.rings.push({ id: this.nextId++, x: player.x, y: player.y, radius: 8, maxRadius: 70, life: 0.8, color: '#c9ff52' });
      }
    } else {
      player.rescue = Math.max(0, player.rescue - dt * 1.5);
    }
    if (player.bleedout <= 0) {
      player.dead = true;
      player.downed = false;
      player.hp = 0;
      this.events.push({ type: 'death', playerId: player.id, text: `${player.name} 的数据已丢失` });
    }
  }

  nearestEnemy(player, range) {
    let result = null;
    let best = range;
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      const current = distance(player, enemy);
      if (current < best) { best = current; result = enemy; }
    }
    return result;
  }

  nearestPlayer(enemy) {
    let result = null;
    let best = Infinity;
    for (const player of this.players) {
      if (player.downed || player.dead) continue;
      const current = distance(enemy, player);
      if (current < best) { best = current; result = player; }
    }
    return result;
  }

  addProjectile(projectile) {
    if (this.projectiles.length >= COOP_CONSTANTS.maxProjectiles) this.projectiles.shift();
    this.projectiles.push({ id: this.nextId++, hit: [], ...projectile });
  }

  fireAt(player, target, piercing) {
    const base = Math.atan2(target.y - player.y, target.x - player.x);
    const water = player.character === 'waterbug';
    const count = piercing ? 1 : player.multishot;
    for (let index = 0; index < count; index += 1) {
      const angle = base + (index - (count - 1) / 2) * 0.11;
      const element = water ? 5 : piercing ? 1 : target.weak;
      this.addProjectile({
        ownerId: player.id, hostile: false,
        x: player.x, y: player.y - 5,
        vx: Math.cos(angle) * (piercing ? 430 : 340),
        vy: Math.sin(angle) * (piercing ? 430 : 340),
        radius: piercing ? 3 : 2,
        damage: player.attack * (piercing ? player.pierceDamage : 1),
        element,
        color: water ? '#b18ad2' : piercing ? '#b9a4f2' : '#82dce8',
        life: 1.3, piercing: piercing ? player.pierceCount : 1
      });
    }
  }

  castDual(player) {
    if (player.dualCooldown > 0) return;
    const water = player.character === 'waterbug';
    player.dualCooldown = (water ? 11 : 10) * player.cooldownRate;
    const target = this.nearestEnemy(player, 500);
    const base = target ? Math.atan2(target.y - player.y, target.x - player.x) : player.input.aim;
    for (let index = 0; index < player.dualCount; index += 1) {
      const angle = base + (index / Math.max(1, player.dualCount - 1) - 0.5) * (water ? TAU : 2.2);
      this.addProjectile({
        ownerId: player.id, hostile: false, x: player.x, y: player.y - 5,
        vx: Math.cos(angle) * 310, vy: Math.sin(angle) * 310,
        radius: 2.4, damage: player.attack * 1.45,
        element: water ? 5 : index % 6, color: water ? '#bd8bdd' : ELEMENT_COLORS[index % 6],
        life: 1.35, piercing: player.dualPierce
      });
    }
    this.rings.push({ id: this.nextId++, x: player.x, y: player.y, radius: 8, maxRadius: 55, life: 0.35, color: water ? '#b18ad2' : '#a9e8ed' });
  }

  castFlame(player) {
    if (player.flameCooldown > 0) return;
    const water = player.character === 'waterbug';
    player.flameCooldown = (water ? 8 : 9) * player.cooldownRate;
    let healing = 0;
    for (const enemy of this.enemies) {
      if (!enemy.dead && distance(player, enemy) <= player.flameRadius + enemy.radius) {
        this.damageEnemy(enemy, player.attack * (water ? 2.4 : 3.1), water ? 5 : 0, player);
        if (!water) {
          enemy.burn = player.burnDuration;
          enemy.burnTick = 0.5;
          enemy.burnOwnerId = player.id;
        } else if (healing < player.maxHp * 0.3) {
          const amount = Math.min(player.attack * 0.8, player.maxHp * 0.3 - healing);
          player.hp = Math.min(player.maxHp, player.hp + amount);
          healing += amount;
        }
      }
    }
    this.rings.push({ id: this.nextId++, x: player.x, y: player.y, radius: 10, maxRadius: player.flameRadius, life: 0.55, color: water ? '#9a78ba' : '#ef856d' });
  }

  updateSpawning(dt) {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.enemies.length < COOP_CONSTANTS.maxEnemies) {
      this.spawnEnemy(this.randomEnemyType());
      this.spawnTimer = Math.max(0.28, 1.12 - this.wave * 0.11) * this.range(0.75, 1.25);
    }
  }

  randomEnemyType() {
    const roll = this.random();
    if (this.wave >= 5 && roll < 0.06) return 'bomber';
    if (this.wave >= 5 && roll < 0.12) return 'splitter';
    if (this.wave >= 4 && roll < 0.18) return 'sniper';
    if (this.wave >= 4 && roll < 0.25) return 'membrane';
    if (this.wave >= 3 && roll < 0.31 && this.enemies.filter((enemy) => enemy.type === 'healer' && !enemy.dead).length < 2) return 'healer';
    if (this.wave >= 2 && roll < 0.4) return 'strider';
    return this.wave >= 2 && this.random() < 0.24 ? 'spitter' : 'normal';
  }

  spawnEnemy(type, position = null) {
    const living = this.players.filter((player) => !player.dead);
    const anchor = living[Math.floor(this.random() * living.length)] || { x: 0, y: 0 };
    const angle = this.random() * TAU;
    const spawnDistance = this.range(245, 340);
    const boss = type === 'boss';
    const heavy = type === 'elite' || boss;
    const spitter = type === 'spitter';
    const scale = 1 + (this.wave - 1) * 0.1;
    let hp = (boss ? 1050 : type === 'elite' ? 300 : spitter ? 22 + this.wave * 4 : 26 + this.wave * 5) * scale * 1.2;
    if (type === 'strider') hp *= 0.75;
    if (type === 'membrane') hp *= 1.5;
    if (type === 'bomber') hp *= 0.8;
    if (type === 'sniper') hp *= 0.9;
    if (type === 'splitter') hp *= 1.35;
    if (type === 'mite') hp *= 0.32;
    const speedFactor = type === 'strider' ? 1.4 : type === 'membrane' ? 0.7 : type === 'bomber' ? 0.85 : type === 'healer' ? 0.75 : type === 'sniper' ? 0.8 : type === 'splitter' ? 0.65 : type === 'mite' ? 1.55 : 1;
    const enemy = {
      id: this.nextId++, type,
      variant: boss && this.mapId === 'garden' ? 'cultivator' : 'zero',
      x: position ? position.x : clamp(anchor.x + Math.cos(angle) * spawnDistance, -COOP_CONSTANTS.arena, COOP_CONSTANTS.arena),
      y: position ? position.y : clamp(anchor.y + Math.sin(angle) * spawnDistance, -COOP_CONSTANTS.arena, COOP_CONSTANTS.arena),
      radius: boss ? 16 : type === 'elite' ? 12 : type === 'splitter' ? 10 : type === 'bomber' || type === 'membrane' ? 9 : type === 'mite' ? 5 : 7,
      hp, maxHp: hp,
      speed: (boss ? 24 : type === 'elite' ? 27 : spitter ? 31 : this.range(34, 43) + this.wave) * speedFactor,
      damage: boss ? 22 : type === 'elite' ? 18 : 7 + this.wave,
      attackTimer: spitter ? 1.2 : this.range(0, 0.5),
      shotCount: 0,
      phase: 1,
      attackCount: 0,
      chargeCooldown: heavy ? 2.2 : type === 'sniper' ? 1.8 : 0,
      telegraph: 0,
      maxTelegraph: 0,
      chargeTime: 0,
      chargeDX: 0,
      chargeDY: 0,
      targetX: 0,
      targetY: 0,
      age: 0,
      shielded: false,
      strafeTimer: 0,
      strafeSign: this.random() < 0.5 ? -1 : 1,
      healTimer: 4,
      healWindup: 0,
      healPulse: 0,
      healTargets: [],
      burn: 0,
      burnTick: 0,
      burnOwnerId: null,
      weak: Math.floor(this.random() * 6),
      facing: 0,
      animationTime: this.range(0, 10),
      hitFlash: 0,
      dead: false
    };
    this.enemies.push(enemy);
    if (boss) this.events.push({ type: 'boss', text: enemy.variant === 'cultivator' ? '最终反应：主培育体 · 茧心苏醒' : '最终反应：零号畸变体进入训练场' });
    else if (type === 'elite') this.events.push({ type: 'elite', text: '精英反应进入训练场' });
    return enemy;
  }

  updateBossPhase(enemy) {
    const ratio = enemy.hp / enemy.maxHp;
    const phase = ratio <= 0.34 ? 3 : ratio <= 0.67 ? 2 : 1;
    if (phase <= enemy.phase) return;
    enemy.phase = phase;
    enemy.chargeCooldown = Math.min(enemy.chargeCooldown, 0.65);
    this.rings.push({ id: this.nextId++, x: enemy.x, y: enemy.y, radius: 15, maxRadius: 125, life: 0.8, color: phase === 3 ? '#ff557f' : '#b9a4f2' });
    this.events.push({ type: 'phase', text: enemy.variant === 'cultivator' ? `茧心 · 第 ${phase} 阶段` : `零号畸变体 · 第 ${phase} 阶段` });
    if (phase === 2) {
      if (enemy.variant === 'cultivator') this.pendingSpawns.push('healer', 'strider', 'strider');
      else this.pendingSpawns.push('normal', 'normal', 'normal');
    }
  }

  updateEnemies(dt) {
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      const heavy = enemy.type === 'elite' || enemy.type === 'boss';
      const gardenZone = this.activeGardenZone();
      const inGardenZone = !heavy && gardenZone && distance(enemy, gardenZone) < gardenZone.radius;
      const inWardZone = this.mapId === 'ward' && distance(enemy, this.ward) < 100;
      const inVines = !heavy && this.inGardenVines(enemy);
      enemy.terrainSlow = Math.max(0, (enemy.terrainSlow || 0) - dt);
      const enemySpeed = enemy.speed * (enemy.terrainSlow > 0 ? 0.55 : 1) * (inWardZone ? 0.85 : 1) * (inGardenZone ? 1.25 : 1) * (inVines ? 0.62 : 1);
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
          const owner = this.player(enemy.burnOwnerId);
          if (owner) this.damageEnemy(enemy, owner.attack * 0.35, 0, owner);
        }
      }
      if (enemy.dead) continue;
      if (enemy.type === 'boss') this.updateBossPhase(enemy);
      const target = this.nearestPlayer(enemy);
      if (!target) continue;
      const dx = target.x - enemy.x;
      const dy = target.y - enemy.y;
      const length = Math.max(0.001, Math.hypot(dx, dy));
      enemy.facing = Math.atan2(dy, dx) - Math.PI / 2;
      enemy.age += dt;
      enemy.healPulse = Math.max(0, enemy.healPulse - dt);
      if (enemy.type === 'membrane') enemy.shielded = enemy.age % 3.8 >= 2.4;

      if (enemy.type === 'sniper') {
        if (enemy.telegraph > 0) {
          enemy.telegraph -= dt;
          if (enemy.telegraph <= 0) this.fireHostile(enemy, Math.atan2(enemy.targetY - enemy.y, enemy.targetX - enemy.x), 260, enemy.damage * 1.4);
          continue;
        }
        if (enemy.chargeCooldown <= 0 && length < 380) {
          enemy.telegraph = 1.1;
          enemy.maxTelegraph = 1.1;
          enemy.chargeCooldown = 4;
          enemy.targetX = target.x;
          enemy.targetY = target.y;
          continue;
        }
        if (length < 210) this.moveEnemy(enemy, -dx / length, -dy / length, enemySpeed, dt);
        else if (length > 290) this.moveEnemy(enemy, dx / length, dy / length, enemySpeed, dt);
        continue;
      }
      if (enemy.type === 'bomber' && enemy.telegraph > 0) {
        enemy.telegraph -= dt;
        if (enemy.telegraph <= 0) {
          for (const player of this.players) if (!player.dead && !player.downed && distance(enemy, player) <= 42 + player.radius) this.hurtPlayer(player, enemy.damage * 1.5);
          this.killEnemy(enemy, null, 'environment');
        }
        continue;
      }
      if (enemy.type === 'bomber' && length <= 52 && enemy.chargeCooldown <= 0) {
        enemy.telegraph = 1.05;
        enemy.maxTelegraph = 1.05;
        enemy.chargeCooldown = 999;
        enemy.targetX = enemy.x;
        enemy.targetY = enemy.y;
        continue;
      }
      if (enemy.type === 'healer') {
        if (enemy.healWindup > 0) {
          enemy.healWindup -= dt;
          if (enemy.healWindup <= 0) {
            for (const id of enemy.healTargets) {
              const patient = this.enemies.find((candidate) => candidate.id === id);
              if (patient && !patient.dead) patient.hp = Math.min(patient.maxHp, patient.hp + patient.maxHp * 0.06);
            }
            enemy.healPulse = 0.5;
          }
          continue;
        }
        enemy.healTimer -= dt;
        if (enemy.healTimer <= 0 && length < 240) {
          enemy.healTimer = 5;
          enemy.healWindup = 0.9;
          enemy.healTargets = this.enemies.filter((candidate) => candidate !== enemy && !candidate.dead && !['healer', 'elite', 'boss'].includes(candidate.type) && candidate.hp < candidate.maxHp && distance(enemy, candidate) <= 110).slice(0, 3).map((candidate) => candidate.id);
          continue;
        }
        if (length < 140) this.moveEnemy(enemy, -dx / length, -dy / length, enemySpeed, dt);
        else if (length > 190) this.moveEnemy(enemy, dx / length, dy / length, enemySpeed, dt);
        continue;
      }
      if (enemy.type === 'strider') {
        enemy.strafeTimer -= dt;
        if (enemy.strafeTimer <= 0) { enemy.strafeTimer = 1.6; enemy.strafeSign *= -1; }
        if (length < 190 && length > target.radius + enemy.radius + 1) {
          this.moveEnemy(enemy, -dy / length * enemy.strafeSign, dx / length * enemy.strafeSign, enemySpeed, dt);
        } else if (length > target.radius + enemy.radius + 1) {
          this.moveEnemy(enemy, dx / length, dy / length, enemySpeed, dt);
        } else if (enemy.attackTimer <= 0) {
          enemy.attackTimer = 0.85;
          this.hurtPlayer(target, enemy.damage);
        }
        continue;
      }

      if (enemy.telegraph > 0) {
        enemy.telegraph -= dt;
        if (enemy.telegraph <= 0) {
          if (enemy.type === 'boss') {
            enemy.attackCount += 1;
            const base = Math.atan2(target.y - enemy.y, target.x - enemy.x);
            if (enemy.variant === 'cultivator') {
              if (enemy.phase < 3 && enemy.attackCount % 2 === 1) {
                for (let index = 0; index < 5; index += 1) this.fireHostile(enemy, base + (index - 2) * 0.2, 155, 14);
              } else {
                const arms = enemy.phase === 3 ? 4 : 3;
                const layers = enemy.phase === 3 ? 3 : 2;
                for (let arm = 0; arm < arms; arm += 1) {
                  for (let layer = 0; layer < layers; layer += 1) {
                    this.fireHostile(enemy, arm / arms * TAU + enemy.attackCount * 0.16 + (layer - 1) * 0.11, 135 + layer * 18, 14);
                  }
                }
              }
            } else if (enemy.phase === 2 && enemy.attackCount % 2 === 1) {
              for (let index = 0; index < 5; index += 1) this.fireHostile(enemy, base + (index - 2) * 0.17, 170, 14);
            } else {
              const count = enemy.phase === 3 ? 20 : 16;
              const offset = enemy.phase === 3 ? enemy.attackCount * 0.14 : 0;
              for (let index = 0; index < count; index += 1) this.fireHostile(enemy, offset + index / count * TAU, enemy.phase === 3 ? 165 : 145, 14);
            }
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
        this.moveEnemy(enemy, enemy.chargeDX, enemy.chargeDY, 245, dt);
        for (const player of this.players) {
          if (!player.dead && !player.downed && distance(enemy, player) < enemy.radius + player.radius + 3) {
            this.hurtPlayer(player, enemy.damage * 1.35);
            enemy.chargeTime = 0;
          }
        }
        continue;
      }
      if (heavy && enemy.chargeCooldown <= 0 && length < 285) {
        enemy.telegraph = enemy.type === 'boss' ? [0, 1.05, 0.95, 0.85][enemy.phase] : 0.78;
        enemy.maxTelegraph = enemy.telegraph;
        enemy.chargeCooldown = enemy.type === 'boss' ? [0, 4.4, 3.8, 3.2][enemy.phase] : 4.8;
        enemy.targetX = target.x;
        enemy.targetY = target.y;
        this.rings.push({ id: this.nextId++, x: enemy.x, y: enemy.y, radius: 8, maxRadius: enemy.type === 'boss' ? 82 : 38, life: enemy.telegraph, color: '#ff557f' });
        continue;
      }

      if (enemy.type === 'spitter') {
        if (length < 115) this.moveEnemy(enemy, -dx / length, -dy / length, enemySpeed, dt);
        else if (length > 215) this.moveEnemy(enemy, dx / length, dy / length, enemySpeed, dt);
        if (enemy.attackTimer <= 0 && length < 310) {
          enemy.attackTimer = 2.35;
          this.fireHostile(enemy, Math.atan2(dy, dx), 150, enemy.damage);
        }
      } else if (length > target.radius + enemy.radius + 1) {
        this.moveEnemy(enemy, dx / length, dy / length, enemySpeed, dt);
      }
      if (length <= target.radius + enemy.radius + 1 && enemy.attackTimer <= 0) {
        enemy.attackTimer = heavy ? 1.05 : 0.85;
        this.hurtPlayer(target, enemy.damage);
      }
    }

    if (this.pendingSpawns.length) {
      for (const spawn of this.pendingSpawns) {
        if (this.enemies.filter((enemy) => !enemy.dead).length >= COOP_CONSTANTS.maxEnemies) continue;
        if (typeof spawn === 'string') this.spawnEnemy(spawn);
        else this.spawnEnemy(spawn.type, spawn);
      }
      this.pendingSpawns = [];
    }
    for (let index = 0; index < this.enemies.length; index += 1) {
      const a = this.enemies[index];
      if (a.dead) continue;
      for (let other = index + 1; other < Math.min(this.enemies.length, index + 9); other += 1) {
        const b = this.enemies[other];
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
  }

  moveEnemy(enemy, dx, dy, speed, dt) {
    enemy.x = clamp(enemy.x + dx * speed * dt, -COOP_CONSTANTS.arena, COOP_CONSTANTS.arena);
    enemy.y = clamp(enemy.y + dy * speed * dt, -COOP_CONSTANTS.arena, COOP_CONSTANTS.arena);
  }

  fireHostile(enemy, angle, speed, damage) {
    let element = null;
    let color = enemy.variant === 'cultivator' ? '#89c979' : enemy.type === 'sniper' ? '#ffb07c' : '#ff6b9f';
    if (this.wave >= 4 && enemy.type === 'spitter') {
      enemy.shotCount += 1;
      element = enemy.shotCount % 2 === 0 ? 4 : 5;
      color = ELEMENT_COLORS[element];
    }
    this.addProjectile({
      ownerId: null, hostile: true, sourceId: enemy.id,
      x: enemy.x, y: enemy.y - 4,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      radius: 3, damage, element, life: 3, color, piercing: 1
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
          this.rings.push({ id: this.nextId++, x: projectile.x, y: projectile.y, radius: 3, maxRadius: 18, life: 0.22, color: '#82dce8' });
          continue;
        }
        for (const player of this.players) {
          if (player.dead || player.downed || projectile.hit.includes(player.id)) continue;
          if (distance(projectile, player) <= projectile.radius + player.radius) {
            projectile.hit.push(player.id);
            this.hurtPlayer(player, projectile.damage, projectile.element);
            projectile.life = 0;
            break;
          }
        }
        continue;
      }
      const owner = this.player(projectile.ownerId);
      for (const enemy of this.enemies) {
        if (enemy.dead || projectile.hit.includes(enemy.id)) continue;
        if (distance(projectile, enemy) <= projectile.radius + enemy.radius) {
          projectile.hit.push(enemy.id);
          this.damageEnemy(enemy, projectile.damage, projectile.element, owner);
          projectile.piercing -= 1;
          if (projectile.piercing <= 0) { projectile.life = 0; break; }
        }
      }
    }
  }

  damageEnemy(enemy, amount, element, player, source = 'combat') {
    if (enemy.dead) return;
    const weakness = element === enemy.weak ? 1.35 : 1;
    const overdrive = player && player.overdrive > 0 ? 7 : 1;
    const bloodlust = player?.character === 'waterbug' ? 1 + player.lowDamageCap * (1 - Math.max(0, player.hp) / player.maxHp) : 1;
    const elite = player && ['elite', 'boss'].includes(enemy.type) ? player.eliteDamage : 1;
    const membrane = enemy.type === 'membrane' && enemy.shielded && source === 'combat' ? 0.5 : 1;
    const damage = Math.max(1, Math.round(amount * weakness * overdrive * bloodlust * elite * membrane));
    enemy.hp -= damage;
    enemy.hitFlash = 1;
    if (player && player.lifesteal > 0 && source === 'combat') player.hp = Math.min(player.maxHp, player.hp + damage * player.lifesteal);
    if (enemy.hp <= 0) this.killEnemy(enemy, player, source);
  }

  killEnemy(enemy, player, source = 'combat') {
    if (enemy.dead) return;
    enemy.dead = true;
    this.kills += 1;
    if (player) player.kills += 1;
    const boss = enemy.type === 'boss';
    const elite = enemy.type === 'elite' || boss;
    if (enemy.type === 'splitter') this.pendingSpawns.push({ type: 'mite', x: enemy.x - 8, y: enemy.y }, { type: 'mite', x: enemy.x + 8, y: enemy.y });
    this.gold += Math.round((boss ? 200 : elite ? 45 : this.wave === 5 ? 6 : 4) * (player?.goldBonus || 1));
    this.gems.push({ id: this.nextId++, x: enemy.x, y: enemy.y, value: boss ? 25 : elite ? 10 : 2, time: 0, collected: false });
    if (elite) {
      this.rings.push({ id: this.nextId++, x: enemy.x, y: enemy.y, radius: 12, maxRadius: boss ? 150 : 70, life: 0.75, color: boss ? '#c9ff52' : '#f0d88a' });
      this.events.push({ type: 'kill', text: boss ? `${enemy.variant === 'cultivator' ? '主培育体 · 茧心' : '零号畸变体'}已清除` : '精英样本已清除' });
    }
    if (player && player.killBlast > 0 && !elite && !this.processingBlast && source === 'combat') {
      this.processingBlast = true;
      this.rings.push({ id: this.nextId++, x: enemy.x, y: enemy.y, radius: 5, maxRadius: 45, life: 0.35, color: '#ef856d' });
      for (const target of this.enemies) {
        if (!target.dead && target !== enemy && distance(enemy, target) <= 45 + target.radius) this.damageEnemy(target, player.attack * 0.35 * player.killBlast, 0, player);
      }
      this.processingBlast = false;
    }
  }

  hurtPlayer(player, amount, element = null) {
    if (player.invulnerable > 0 || player.downed || player.dead) return;
    const partner = this.players.find((candidate) => candidate.id !== player.id && !candidate.dead && !candidate.downed);
    const bond = partner && distance(player, partner) <= 90 ? Math.min(0.24, player.bondLevel * 0.08) : 0;
    let damage = Math.max(1, Math.round(amount * (1 - bond) * (player.relayGuard > 0 ? 0.8 : 1)));
    if (player.barrier > 0) {
      const absorbed = Math.min(player.barrier, damage);
      player.barrier -= absorbed;
      damage -= absorbed;
      this.rings.push({ id: this.nextId++, x: player.x, y: player.y, radius: 10, maxRadius: 24, life: 0.25, color: '#82dce8' });
    }
    if (damage <= 0) {
      player.invulnerable = 0.15;
      return;
    }
    player.hp -= damage;
    player.invulnerable = 0.35;
    if (player.hp > 0) return;

    if (player.character === 'firebug' && !player.passiveUsed) {
      player.passiveUsed = true;
      player.hp = player.maxHp * 0.5;
      player.invulnerable = 2;
      player.overdrive = 20;
      this.events.push({ type: 'passive', playerId: player.id, text: `${player.name} 触发「掌握之中」` });
      return;
    }
    if (player.character === 'waterbug' && this.random() < player.reviveChance) {
      player.reviveChance = Math.max(0, player.reviveChance - 0.05);
      player.hp = player.maxHp * 0.5;
      player.invulnerable = 2;
      this.events.push({ type: 'passive', playerId: player.id, text: `${player.name} 触发「肉毁魂生」` });
      return;
    }
    player.hp = 0;
    player.downed = true;
    player.bleedout = 20;
    player.rescue = 0;
    this.events.push({ type: 'downed', playerId: player.id, text: `${player.name} 倒地，靠近救援` });
  }

  updateGems(dt) {
    for (const gem of this.gems) {
      gem.time += dt;
      let target = null;
      let best = Infinity;
      for (const player of this.players) {
        if (player.downed || player.dead) continue;
        const current = distance(gem, player);
        if (current < player.pickupRange && current < best) { best = current; target = player; }
      }
      if (target) {
        const speed = 100 + Math.max(0, target.pickupRange - best) * 5;
        gem.x += (target.x - gem.x) / Math.max(1, best) * speed * dt;
        gem.y += (target.y - gem.y) / Math.max(1, best) * speed * dt;
        if (best < 10) {
          gem.collected = true;
          this.xp += Math.max(1, Math.round(gem.value * target.xpRate));
        }
      }
    }
    if (this.xp >= this.nextXp && this.status === 'playing') this.beginDraft();
  }

  beginDraft() {
    this.xp -= this.nextXp;
    this.level += 1;
    this.nextXp = Math.floor(18 + this.level * 8);
    const choices = {};
    this.draftDefinitions.clear();
    for (const player of this.players) {
      if (player.dead) continue;
      const definitions = this.draftOptions(player);
      this.draftDefinitions.set(player.id, definitions);
      choices[player.id] = definitions.map(({ id, name, glyph, tag, description }) => ({ id, name, glyph, tag, description }));
    }
    this.draft = { level: this.level, choices, picks: {} };
    this.status = 'upgrade';
    this.events.push({ type: 'level', text: `协同等级 ${this.level} · 双方各选一张数据卡` });
  }

  draftOptions(player) {
    const eligible = this.upgradePool(player).filter((upgrade) => (!upgrade.unique || !player.upgrades[upgrade.unique]) && (!upgrade.available || upgrade.available(player)));
    const character = eligible.filter((upgrade) => upgrade.role);
    const general = eligible.filter((upgrade) => !upgrade.role);
    const attackNames = ['attack', 'speed', 'cooldown', 'multishot', 'elite', 'blast', 'nova'];
    const supportNames = ['health', 'move', 'magnet', 'lifesteal', 'barrier', 'gold', 'xp', 'rescue', 'bond'];
    const attack = general.filter((upgrade) => attackNames.includes(upgrade.id));
    const support = general.filter((upgrade) => supportNames.includes(upgrade.id));
    const picks = [];
    if (character.length) picks.push(character[Math.floor(this.random() * character.length)]);
    for (const pool of [attack, support]) if (pool.length) picks.push(pool[Math.floor(this.random() * pool.length)]);
    picks.push(...this.shuffle(general.filter((upgrade) => !picks.includes(upgrade))).slice(0, 3 - picks.length));
    return this.shuffle(picks).slice(0, 3);
  }

  chooseUpgrade(id, choiceIndex) {
    if (this.status !== 'upgrade' || !this.draft) return false;
    const player = this.player(id);
    if (!player || player.dead || this.draft.picks[id]) return false;
    return this.applyDraftChoice(player, choiceIndex);
  }

  applyDraftChoice(player, choiceIndex) {
    const definitions = this.draftDefinitions.get(player.id);
    const upgrade = definitions?.[choiceIndex];
    if (!upgrade || this.draft?.picks[player.id]) return false;
    upgrade.apply(player);
    player.upgradeCount += 1;
    player.upgradeNames.push(upgrade.name);
    player.level = this.level;
    this.draft.picks[player.id] = upgrade.id;
    this.events.push({ type: 'upgrade', playerId: player.id, text: `${player.name} · ${upgrade.name}` });
    const waiting = this.players.some((candidate) => !candidate.dead && !this.draft.picks[candidate.id]);
    if (!waiting) {
      this.draft = null;
      this.draftDefinitions.clear();
      this.status = 'playing';
      this.events.push({ type: 'resume', text: '构筑写入完成 · 继续协同训练' });
    }
    return true;
  }

  upgradePool(player) {
    return [
      { id: 'attack', name: '枪口校准', glyph: 'ATK', tag: '攻击强化', description: '普攻与技能基础伤害提高 20%。', apply: (p) => { p.attack *= 1.2; } },
      { id: 'speed', name: '快速装填', glyph: 'SPD', tag: '频率强化', description: '自动普攻间隔缩短 12%。', available: (p) => p.interval > 0.2, apply: (p) => { p.interval = Math.max(0.2, p.interval * 0.88); } },
      { id: 'cooldown', name: '高能电池', glyph: 'CD', tag: '技能强化', description: '技能冷却时间缩短 10%。', available: (p) => p.cooldownRate > 0.65, apply: (p) => { p.cooldownRate = Math.max(0.65, p.cooldownRate * 0.9); } },
      { id: 'move', name: '轻装上阵', glyph: 'MOV', tag: '机动强化', description: '移动速度提高 12%。', available: (p) => p.speed < 170, apply: (p) => { p.speed = Math.min(170, p.speed * 1.12); } },
      { id: 'health', name: '生命维持', glyph: 'HP', tag: '生存强化', description: '最大生命增加 25，并立即回复 25。', apply: (p) => { p.maxHp += 25; p.hp = Math.min(p.maxHp, p.hp + 25); } },
      { id: 'magnet', name: '数据磁场', glyph: 'MAG', tag: '拾取强化', description: '经验拾取范围增加 28。', apply: (p) => { p.pickupRange += 28; } },
      { id: 'multishot', name: '交叉火力', glyph: '+1', tag: '稀有强化', description: '每次自动普攻额外发射一枚弹道。', available: (p) => p.multishot < 5, apply: (p) => { p.multishot += 1; } },
      { id: 'lifesteal', name: '血样回收', glyph: 'VAM', tag: '稀有强化', description: '获得 2% 伤害吸血，最多 4 层。', available: (p) => (p.upgrades.lifesteal || 0) < 4, apply: (p) => { p.lifesteal += 0.02; p.upgrades.lifesteal = (p.upgrades.lifesteal || 0) + 1; } },
      { id: 'elite', name: '处决协议', glyph: 'EXE', tag: '猎杀强化', description: '对精英与 Boss 的伤害提高 20%，最多 3 层。', available: (p) => (p.upgrades.elite || 0) < 3, apply: (p) => { p.eliteDamage += 0.2; p.upgrades.elite = (p.upgrades.elite || 0) + 1; } },
      { id: 'blast', name: '余烬扩散', glyph: 'AOE', tag: '连锁强化', description: '普通怪被战斗击杀时扩散火焰，最多 3 层。', available: (p) => p.killBlast < 3, apply: (p) => { p.killBlast += 1; } },
      { id: 'nova', name: '磁场脉冲', glyph: 'NOVA', tag: '自动强化', description: '每 6 秒释放范围脉冲，最多 3 层。', available: (p) => p.novaLevel < 3, apply: (p) => { p.novaLevel += 1; p.novaTimer = Math.min(p.novaTimer, 1); } },
      { id: 'barrier', name: '相位屏障', glyph: 'SHD', tag: '防护强化', description: '每波获得 15 点屏障，选卡立即充能，最多 3 层。', available: (p) => (p.upgrades.barrier || 0) < 3, apply: (p) => { p.barrierMax += 15; p.barrier = p.barrierMax; p.upgrades.barrier = (p.upgrades.barrier || 0) + 1; } },
      { id: 'gold', name: '赏金猎人', glyph: 'G+', tag: '经济强化', description: '你造成的击杀金币提高 25%，最多 3 层。', available: (p) => (p.upgrades.gold || 0) < 3, apply: (p) => { p.goldBonus += 0.25; p.upgrades.gold = (p.upgrades.gold || 0) + 1; } },
      { id: 'xp', name: '经验合约', glyph: 'XP', tag: '成长强化', description: '你拾取的经验提高 15%，最多 3 层。', available: (p) => (p.upgrades.xp || 0) < 3, apply: (p) => { p.xpRate *= 1.15; p.upgrades.xp = (p.upgrades.xp || 0) + 1; } },
      { id: 'rescue', name: '并肩协议', glyph: 'SOS', tag: '协同专属', description: '救援速度提高 25%，被救者额外回复 10% 生命，最多 3 层。', available: (p) => (p.upgrades.rescue || 0) < 3, apply: (p) => { p.rescueRate += 0.25; p.upgrades.rescue = (p.upgrades.rescue || 0) + 1; } },
      { id: 'bond', name: '链接护盾', glyph: 'LINK', tag: '协同专属', description: '靠近队友 90 以内时受伤降低 8%，最多 3 层。', available: (p) => p.bondLevel < 3, apply: (p) => { p.bondLevel += 1; } },
      { id: 'prism', role: 'firebug', unique: 'prism', name: '棱镜弹仓', glyph: '18', tag: '火虫专属', description: '双枪由 12 发增至 18 发，扩大六属覆盖。', apply: (p) => { p.dualCount = 18; p.upgrades.prism = true; } },
      { id: 'fuel', role: 'firebug', unique: 'fuel', name: '助燃剂', glyph: '6S', tag: '火虫专属', description: '焰爆燃烧由 4 秒延长至 6 秒。', apply: (p) => { p.burnDuration = 6; p.upgrades.fuel = true; } },
      { id: 'thunder', role: 'firebug', unique: 'thunder', name: '雷痕', glyph: '×8', tag: '火虫专属', description: '刺入伤害提高，贯穿目标由 5 个增至 8 个。', apply: (p) => { p.pierceDamage = 2.2; p.pierceCount = 8; p.upgrades.thunder = true; } },
      { id: 'soul', role: 'waterbug', unique: 'soul', name: '残魂锋刃', glyph: '90', tag: '水虫专属', description: '低血增伤上限由 60% 提高至 90%。', apply: (p) => { p.lowDamageCap = 0.9; p.upgrades.soul = true; } },
      { id: 'boomerang', role: 'waterbug', unique: 'boomerang', name: '回旋镖幕', glyph: '16', tag: '水虫专属', description: '飞镖增至 16 枚，每枚贯穿 3 个目标。', apply: (p) => { p.dualCount = 16; p.dualPierce = 3; p.upgrades.boomerang = true; } },
      { id: 'appetite', role: 'waterbug', unique: 'appetite', name: '深暗胃口', glyph: 'AOE', tag: '水虫专属', description: '暗噬范围由 76 扩大至 94。', apply: (p) => { p.flameRadius = 94; p.upgrades.appetite = true; } }
    ];
  }

  inGardenVines(entity) {
    return this.mapId === 'garden' && GARDEN_VINES.some((patch) => distance(entity, patch) <= patch.radius);
  }

  inWardCover(entity) {
    return this.mapId === 'ward' && WARD_COVERS.some((cover) => distance(entity, cover) <= 28);
  }

  inRainPylon(entity) {
    return this.mapId === 'rain' && RAIN_PYLONS.some((pylon) => distance(entity, pylon) <= 46);
  }

  activeGardenZone() {
    if (this.mapId !== 'garden' || !this.garden.active) return null;
    return { x: this.garden.cycle % 2 === 0 ? -150 : 150, y: 0, radius: 65 };
  }

  updateEnvironment(dt) {
    if (this.mapId === 'standard') {
      this.relay.time += dt;
      if (this.relay.time >= 12) {
        this.relay.time -= 12;
        this.relay.index = (this.relay.index + 1) % RELAY_NODES.length;
        this.relay.charge = [0, 0];
        this.relay.claimed = [false, false];
        this.events.push({ type: 'terrain', text: `同步节点 0${this.relay.index + 1} 已上线` });
      }
      const node = RELAY_NODES[this.relay.index];
      this.players.forEach((player, index) => {
        if (player.dead || player.downed || this.relay.claimed[index]) return;
        this.relay.charge[index] = clamp(this.relay.charge[index] + (distance(player, node) <= 34 ? dt : -dt * 0.65), 0, 1.2);
        if (this.relay.charge[index] < 1.2) return;
        this.relay.claimed[index] = true;
        player.relayGuard = 6;
        this.rings.push({ id: this.nextId++, x: node.x, y: node.y, radius: 12, maxRadius: 95, life: 0.65, color: '#c9ff52' });
        for (const enemy of this.enemies) if (!enemy.dead && distance(enemy, node) <= 95 + enemy.radius) this.damageEnemy(enemy, 60, null, null, 'environment');
        this.events.push({ type: 'terrain', text: `${player.name} 完成同步 · 6 秒防护` });
      });
    }
    if (this.mapId === 'garden') {
      this.garden.time += dt;
      if (this.garden.time >= 12) {
        this.garden.time -= 12;
        this.garden.cycle += 1;
      }
      this.garden.active = this.garden.time < 5;
      const zone = this.activeGardenZone();
      if (zone) {
        for (const player of this.players) {
          if (!player.dead && !player.downed && distance(player, zone) <= zone.radius) player.hp = Math.min(player.maxHp, player.hp + 4 * dt);
        }
      }
    }
    if (this.mapId === 'ward') {
      this.ward.time += dt;
      if (this.ward.time >= 12) {
        this.ward.time = 0;
        this.ward.x = this.ward.nextX;
        this.ward.y = this.ward.nextY;
        const stations = [-240, 0, 240];
        const xIndex = stations.indexOf(this.ward.x);
        const yIndex = stations.indexOf(this.ward.y);
        const candidates = [[xIndex - 1, yIndex], [xIndex + 1, yIndex], [xIndex, yIndex - 1], [xIndex, yIndex + 1]].filter(([x, y]) => stations[x] !== undefined && stations[y] !== undefined);
        const [nextX, nextY] = candidates[Math.floor(this.random() * candidates.length)];
        this.ward.nextX = stations[nextX];
        this.ward.nextY = stations[nextY];
      }
      for (const player of this.players) {
        if (player.dead || player.downed) continue;
        const inside = distance(player, this.ward) <= 100;
        player.pollution = clamp(player.pollution + (inside ? -50 : 20) * dt, 0, 100);
        if (player.pollution >= 100 && player.pollutionGrace <= 0) {
          player.pollution = 25;
          player.pollutionGrace = 1.25;
          this.hurtPlayer(player, 18);
        }
      }
    }
    if (this.mapId !== 'rain') return;
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weatherTimer = 14;
      const living = this.players.filter((player) => !player.dead && !player.downed);
      for (let index = 0; index < 3; index += 1) {
        const anchor = living[index % Math.max(1, living.length)] || { x: 0, y: 0 };
        this.strikes.push({ id: this.nextId++, x: clamp(anchor.x + this.range(-85, 85), -COOP_CONSTANTS.arena, COOP_CONSTANTS.arena), y: clamp(anchor.y + this.range(-65, 65), -COOP_CONSTANTS.arena, COOP_CONSTANTS.arena), radius: 48, time: 1.25 + index * 0.25, duration: 1.25 + index * 0.25 });
      }
    }
    for (const strike of this.strikes) {
      if (strike.resolved) {
        strike.life -= dt;
        continue;
      }
      strike.time -= dt;
      if (strike.time > 0) continue;
      strike.resolved = true;
      strike.life = 0.24;
      strike.arcs = [];
      this.weatherFlash = 0.65;
      this.rings.push({ id: this.nextId++, x: strike.x, y: strike.y, radius: 8, maxRadius: 65, life: 0.5, color: '#d7e8ff' });
      for (const player of this.players) if (!player.dead && !player.downed && !this.inRainPylon(player) && distance(player, strike) <= strike.radius + player.radius) this.hurtPlayer(player, 24);
      for (const enemy of this.enemies) if (!enemy.dead && distance(enemy, strike) <= strike.radius + enemy.radius) this.damageEnemy(enemy, 90, null, null, 'environment');
      for (const pool of RAIN_POOLS) {
        if (distance(strike, pool) > strike.radius + pool.radius) continue;
        strike.arcs.push({ x: pool.x, y: pool.y });
        for (const enemy of this.enemies) {
          if (enemy.dead || distance(enemy, pool) > pool.radius + enemy.radius) continue;
          enemy.terrainSlow = 1.5;
          this.damageEnemy(enemy, 45, null, null, 'environment');
        }
      }
    }
    this.strikes = this.strikes.filter((strike) => !strike.resolved || strike.life > 0);
  }

  snapshot() {
    return {
      type: 'snapshot',
      status: this.status,
      mapId: this.mapId,
      time: this.time,
      wave: this.wave,
      waveTimer: this.waveTimer,
      waveDuration: COOP_CONSTANTS.waveDuration,
      finalWave: COOP_CONSTANTS.finalWave,
      level: this.level,
      xp: this.xp,
      nextXp: this.nextXp,
      kills: this.kills,
      gold: this.gold,
      players: this.players.map((player) => ({
        id: player.id, name: player.name, slot: player.slot, character: player.character,
        x: player.x, y: player.y, hp: player.hp, maxHp: player.maxHp, speed: player.speed,
        barrier: player.barrier, barrierMax: player.barrierMax, pollution: player.pollution,
        cooldownRate: player.cooldownRate, upgradeCount: player.upgradeCount, upgradeNames: [...player.upgradeNames],
        facing: player.facing, moving: player.moving, animationTime: player.animationTime,
        downed: player.downed, dead: player.dead, bleedout: player.bleedout, rescue: player.rescue,
        overdrive: player.overdrive, relayGuard: player.relayGuard, dualCooldown: player.dualCooldown, flameCooldown: player.flameCooldown,
        kills: player.kills
      })),
      enemies: this.enemies.filter((enemy) => !enemy.dead).map((enemy) => ({
        id: enemy.id, type: enemy.type, variant: enemy.variant, x: enemy.x, y: enemy.y, hp: enemy.hp, maxHp: enemy.maxHp,
        weak: enemy.weak, facing: enemy.facing, animationTime: enemy.animationTime, hitFlash: enemy.hitFlash,
        telegraph: Math.max(0, enemy.telegraph), maxTelegraph: enemy.maxTelegraph, targetX: enemy.targetX, targetY: enemy.targetY,
        phase: enemy.phase, shielded: enemy.shielded, healWindup: enemy.healWindup
      })),
      projectiles: this.projectiles.map((projectile) => ({
        id: projectile.id, x: projectile.x, y: projectile.y, vx: projectile.vx, vy: projectile.vy,
        radius: projectile.radius, color: projectile.color, hostile: projectile.hostile
      })),
      gems: this.gems.map((gem) => ({ id: gem.id, x: gem.x, y: gem.y, value: gem.value, time: gem.time })),
      rings: this.rings.map((ring) => ({ ...ring })),
      strikes: this.strikes.map((strike) => ({ ...strike })),
      ward: { ...this.ward },
      garden: { ...this.garden },
      relay: { ...this.relay, charge: [...this.relay.charge], claimed: [...this.relay.claimed] },
      weatherFlash: this.weatherFlash,
      draft: this.draft ? { level: this.draft.level, choices: this.draft.choices, picks: { ...this.draft.picks } } : null,
      events: this.events.splice(0)
    };
  }
}
