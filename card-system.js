(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const CATEGORY = {
    normal: { name: '普通', tag: '普通强化', className: 'normal', weight: 50 },
    premium: { name: '至臻', tag: '至臻卡', className: 'premium', weight: 28 },
    active: { name: '主动', tag: '主动异能 · R 技能', className: 'active', weight: 13 },
    passive: { name: '被动', tag: '被动异能 · 常驻', className: 'passive', weight: 9 }
  };
  const FULL_CHARACTERS = new Set(['firebug', 'aoyin']);
  const STEALTH = new Set('ruying niying genshen hunmao chuanbi cangying duannian x2_yin x3_qianying'.split(' '));
  const ORBIT = new Set('guodu juxiang x_fengren x2_feng x2_huan x3_fengjuan x3_huanren'.split(' '));
  const AREA = new Set('bumie_xueshi jinshi jinshi_yongquan jinshi_dimo yaoyin duyin kongdu yutong huanxiangxiang yindu a_lava a_frostfield a_stormfield a4_firerain a4_burningfield a4_icefield a4_quakefield a4_lightfield a4_windfield x_fengren x_huoyu x2_yanyu x2_jin x3_leichi x3_yandian x3_jinzhu'.split(' '));
  const HEAL = new Set('bumie_daishu tongjue yutong jingxue a4_infusion x_huxi x2_gui x3_xianji'.split(' '));
  const SHIELD = new Set('yingning a_icemirror a4_bulwark shi_er_de x2_tiebi x3_huqiang'.split(' '));
  const BUFF = new Set('deyushi wugan x_xueji x2_kuang x3_xuenu x2_shixi x3_shilao x3_jingyu'.split(' '));
  const ECONOMY = new Set('shiheng dengjia tanlan tanqu qiangduo kongxiang haoduo'.split(' '));
  const ids = (value) => new Set(value.split(' '));

  function prepare(game) {
    const player = game.player;
    Object.assign(player, {
      critChance: 0, critDamage: 1.5, damageBonus: 0, attackSpeedBonus: 0,
      regen: 0, outCombatRegen: 0, outCombatTime: 99, thorns: 0,
      elementDamage: Array(8).fill(1), elementBonus: 0, elementResist: 0, allDamage: 0,
      statusDamage: 1, statusDuration: 1, shieldBreak: 1, spiritDamage: 1, markDamageBonus: 0,
      killGrowthCards: 0, killGrowthCardRate: 0, killGrowthCardCap: 0,
      killHeal: 0, killGold: 0, killXp: 0, lowDamage: 0, lowGuard: 0,
      levelHeal: 0, goldTrickle: 0, goldTrickleProgress: 0, poisonXp: 0,
      cooldownFlat: 0, selfDrain: 0, drainProgress: 0,
      shieldRegenInterval: 0, shieldRegenTimer: 12, shieldRegenRate: 0,
      rerollUnlocked: false, rerollReady: false, freeRevives: [],
      activeCard: null, activeCooldown: 0, cardHistory: [],
      cardFlags: {}, cardBuffTime: 0, cardBuffDamage: 1, cardDefenseTime: 0, cardDefenseMultiplier: 1,
      cardVulnerableTime: 0, cardCritTime: 0, cardCritBonus: 0, cardSpeedTime: 0, cardSpeedBonus: 0,
      stealth: 0, convertDamageTime: 0, cardReflectTime: 0, deferredDamage: 0,
      orbitTime: 0, orbitCount: 0, orbitTick: 0, orbitAngle: 0, burnAuraTick: 0,
      elementAura: false, mageBias: 0
    });
  }

  function heal(game, amount) {
    const player = game.player;
    const before = player.hp;
    player.hp = Math.min(player.maxHp, player.hp + Math.max(0, amount));
    player.healing += Math.max(0, player.hp - before);
  }

  function applyStatDescription(game, card) {
    const player = game.player;
    const text = card.description;
    let applied = 0;
    const match = (pattern) => text.match(pattern);
    const percent = (pattern) => {
      const found = match(pattern);
      if (!found) return 0;
      applied += 1;
      return Number(found[1]) / 100;
    };
    const number = (pattern) => {
      const found = match(pattern);
      if (!found) return 0;
      applied += 1;
      return Number(found[1]);
    };
    const flag = (pattern, key, value = true) => {
      if (!pattern.test(text)) return;
      player.cardFlags[key] = value;
      applied += 1;
    };
    let value = 0;

    if ((value = percent(/(?:基础伤害|普攻与技能基础伤害) \+([\d.]+)%/))) { player.attack *= 1 + value; }
    if ((value = number(/基础伤害 \+([\d.]+)(?!%)/))) { player.attack += value; }
    if ((value = percent(/伤害加成 \+([\d.]+)%/)) || (value = percent(/(?:^|：)伤害 \+([\d.]+)%/))) { player.damageBonus += value; }
    if ((value = percent(/攻击速度 \+([\d.]+)%/))) { player.attackSpeedBonus += value; }
    if ((value = percent(/移动速度 \+([\d.]+)%/))) { player.speed *= 1 + value; }
    if ((value = percent(/受到伤害 -([\d.]+)%/)) || (value = percent(/受到的伤害 -([\d.]+)%/))) { player.damageTaken *= 1 - value; }
    if ((value = percent(/受到伤害 \+([\d.]+)%/))) { player.damageTaken *= 1 + value; }
    if ((value = number(/(?:基础血量上限|血量上限|生命上限) \+([\d.]+)/))) {
      player.maxHp += value;
      player.hp = /回满/.test(text) ? player.maxHp : Math.min(player.maxHp, player.hp + value);
    }
    if ((value = percent(/生命上限 -([\d.]+)%/))) {
      player.maxHp = Math.max(1, player.maxHp * (1 - value));
      player.hp = Math.min(player.hp, player.maxHp);
    }
    if (/回满生命/.test(text)) { player.hp = player.maxHp; applied += 1; }
    if ((value = percent(/暴击率 \+([\d.]+)%/))) { player.critChance += value; }
    if ((value = percent(/暴击伤害 \+([\d.]+)%/))) { player.critDamage += value; }
    if ((value = percent(/(?:吸血|生命虹吸) \+([\d.]+)%/)) || (value = percent(/攻击造成伤害的 ([\d.]+)% 转为生命回复/))) { player.lifesteal += value; }
    if ((value = number(/(?:每秒生命回复|每秒回复|回复) \+([\d.]+)(?:\/s|。|$)/)) || (value = number(/每秒回复 \+([\d.]+)/))) { player.regen += value; }
    if ((value = number(/反伤(?:\+| )([\d.]+) 点/)) || (value = number(/反伤 (\d+) 点/))) { player.thorns += value; }
    if ((value = percent(/金币获取 \+([\d.]+)%/)) || (value = percent(/金币 \+([\d.]+)%/))) { player.goldRate += value; }
    if ((value = percent(/金币获取 -([\d.]+)%/))) { player.goldRate = Math.max(0, player.goldRate - value); }
    if ((value = percent(/经验获取 \+([\d.]+)%/)) || (value = percent(/经验 \+([\d.]+)%/))) { player.xpRate += value; }
    if ((value = percent(/经验获取 -([\d.]+)%/))) { player.xpRate = Math.max(0.1, player.xpRate - value); }
    if ((value = number(/每次击杀回复 ([\d.]+) 点生命/)) || (value = number(/每次击杀，残存的血液回流：回复 ([\d.]+) 点生命/))) { player.killHeal += value; }
    if ((value = number(/每次击杀额外(?:获得| \+)([\d.]+) 金币/)) || (value = number(/每次击杀额外获得 ([\d.]+) 金币/))) { player.killGold += value; }
    if ((value = number(/每次击杀额外获得 ([\d.]+) 经验/)) || (value = number(/每次击杀额外 \+([\d.]+) 经验/))) { player.killXp += value; }
    if ((value = number(/每秒 \+([\d.]+)金币/) )) { player.goldTrickle += value; }
    if ((value = number(/每秒 \+([\d.]+) 金币/) )) { player.goldTrickle += value; }
    if ((value = percent(/(?:生命|血量)低于 40% 时[，,]?(?:造成伤害|伤害) \+([\d.]+)%/)) || (value = percent(/低血时伤害 \+([\d.]+)%/))) { player.lowDamage += value; }
    if ((value = percent(/生命低于 40% 时受到伤害 -([\d.]+)%/)) || (value = percent(/低血时受到伤害 -([\d.]+)%/))) { player.lowGuard += value; }
    if ((value = percent(/对精英与 BOSS 伤害 \+([\d.]+)%/)) || (value = percent(/对异种、精英与 BOSS 的伤害 \+([\d.]+)%/))) { player.eliteDamage += value; }
    if ((value = percent(/对幽魂[、与]?灵体类?敌人伤害 \+([\d.]+)%/)) || (value = percent(/对幽魂类与灵体敌人伤害 \+([\d.]+)%/))) { player.spiritDamage += value; }
    if ((value = percent(/对被标记(?:（易伤）)?目标的伤害 \+([\d.]+)%/)) || (value = percent(/对标记目标额外 \+([\d.]+)% 伤害/))) { player.markDamageBonus += value; }
    if ((value = percent(/克制伤害 \+([\d.]+)%/)) || (value = percent(/克制属性造成的伤害 \+([\d.]+)%/))) { player.elementBonus += value; }
    if ((value = percent(/(?:被克制伤害减免|被克减免|被克制时受到的伤害减免) \+?([\d.]+)%/))) { player.elementResist += value; }
    if ((value = percent(/全属性(?:攻击)?伤害 \+([\d.]+)%/))) { player.allDamage += value; }
    if ((value = percent(/护盾击破效率 \+([\d.]+)%/)) || (value = percent(/击破 BOSS 护盾效率 \+([\d.]+)%/)) || (value = percent(/对 BOSS 属性护盾的伤害 \+([\d.]+)%/))) { player.shieldBreak += value; }
    if ((value = percent(/(?:持续伤害|状态每秒伤害|灼烧每秒伤害|灼烧与流血的每秒伤害) \+([\d.]+)%/)) || (value = percent(/所有持续伤害（灼烧\/流血）\+([\d.]+)%/))) { player.statusDamage += value; }
    if ((value = percent(/(?:元素状态时长|所有元素状态持续时间|冻结时长|麻痹时长) \+([\d.]+)%/))) { player.statusDuration += value; }
    if ((value = percent(/升级时(?:额外)?回复 ([\d.]+)% 生命/))) { player.levelHeal += value; }

    const elements = [['火', 0], ['雷', 1], ['冰', 2], ['毒', 3], ['光', 4], ['暗', 5], ['土', 6], ['风', 7]];
    for (const [name, element] of elements) {
      if ((value = percent(new RegExp(`${name}属性(?:攻击)?伤害 \\+([\\d.]+)%`)))) player.elementDamage[element] += value;
    }
    if ((value = number(/获得 ([\d.]+) 点护盾/)) || (value = number(/凝出 ([\d.]+) 点护盾/))) {
      player.barrier += value;
      player.barrierMax = Math.max(player.barrierMax, player.barrier);
    }
    if ((value = number(/护盾上限 \+([\d.]+)/)) || (value = number(/提升护盾上限(?:至)? ([\d.]+)/))) {
      player.barrierMax += value;
      player.barrier = Math.min(player.barrierMax, player.barrier + value);
    }
    if ((value = number(/技能冷却(?:缩减| -) ?([\d.]+) 秒/)) || (value = number(/冷却缩减 ([\d.]+) 秒/)) || (value = number(/冷却 -([\d.]+) 秒/))) { player.cooldownFlat += value; }
    if ((value = number(/每秒流失 ([\d.]+) 点生命/))) { player.selfDrain += value; }
    if ((value = percent(/每击杀一只怪物[，,]?伤害 \+([\d.]+)%/))) {
      player.killGrowthCardRate += value;
      player.killGrowthCardCap = Math.max(player.killGrowthCardCap, 0.4);
    }
    if ((value = percent(/击杀叠伤上限提升至 \+([\d.]+)%/))) {
      player.killGrowthCardRate = Math.max(0.02, player.killGrowthCardRate);
      player.killGrowthCardCap = Math.max(player.killGrowthCardCap, value);
    }
    if ((value = percent(/每击杀一只怪物伤害 \+([\d.]+)%/))) {
      player.killGrowthCardRate += value;
      player.killGrowthCardCap = Math.max(player.killGrowthCardCap, 0.4);
    }

    flag(/重抽一次/, 'reroll');
    if (player.cardFlags.reroll) player.rerollUnlocked = true;
    flag(/免疫毒素、灼烧/, 'statusImmune');
    flag(/攻击附带轻微流血|攻击使敌人流血|攻击附加流血/, 'bleed');
    flag(/攻击附带毒素|攻击附加毒素|攻击使敌人中毒|攻击附带 2 秒灼烧/, 'poison');
    flag(/中毒敌人死亡时额外掉落经验/, 'poisonXp');
    if (player.cardFlags.poisonXp) player.poisonXp = 2;
    flag(/脱战额外回血/, 'outCombat');
    if (player.cardFlags.outCombat) player.outCombatRegen += 3;
    flag(/隐身或灵体状态下每秒回复 3 点生命/, 'shadowRegen');
    flag(/护盾缓慢再生/, 'shieldRegen');
    if (player.cardFlags.shieldRegen) player.shieldRegenRate += 2;
    flag(/每 12 秒自动回满护盾/, 'shieldCycle');
    if (player.cardFlags.shieldCycle) player.shieldRegenInterval = 12;
    flag(/持续对近身敌人造成灼烧伤害/, 'burnAura');
    flag(/无死角覆盖全部属性弱点/, 'elementAura');
    if (player.cardFlags.elementAura) player.elementAura = true;
    flag(/法师型能力更易出现/, 'mageBias');
    if (player.cardFlags.mageBias) player.mageBias = 0.12;

    if (/致命伤害时免死一次|受到致命伤害时免死一次/.test(text)) {
      player.freeRevives.push(0.3);
      applied += 1;
    } else if (/致命伤害时以 15% 生命复活一次/.test(text)) {
      player.freeRevives.push(0.15);
      applied += 1;
    }
    return applied;
  }

  function draw(game, count = 3) {
    const player = game.player;
    const result = [];
    while (result.length < count) {
      const categories = Object.entries(CATEGORY);
      const total = categories.reduce((sum, [id, config]) => {
        const available = FIREBUG_CARDS.some((card) => card.category === id && !player.upgrades[card.id]);
        return sum + (available ? config.weight + (id === 'active' ? player.mageBias * 100 : 0) : 0);
      }, 0);
      if (total <= 0) break;
      let roll = game.random() * total;
      let category = 'normal';
      for (const [id, config] of categories) {
        const available = FIREBUG_CARDS.some((card) => card.category === id && !player.upgrades[card.id]);
        if (!available) continue;
        roll -= config.weight + (id === 'active' ? player.mageBias * 100 : 0);
        if (roll <= 0) { category = id; break; }
      }
      const pool = FIREBUG_CARDS.filter((card) => card.category === category && !player.upgrades[card.id] && !result.some((picked) => picked.id === card.id));
      if (!pool.length) continue;
      result.push(pool[Math.floor(game.random() * pool.length)]);
    }
    return result.map((card) => ({
      cardId: card.id, name: card.name, glyph: card.icon, tag: CATEGORY[card.category].tag,
      rarity: CATEGORY[card.category].className, description: card.description,
      apply: (player) => apply(game, card)
    }));
  }

  function draft(game, roleCards) {
    const picks = [];
    if (roleCards.length) picks.push(roleCards[Math.floor(game.random() * roleCards.length)]);
    picks.push(...draw(game, 3 - picks.length));
    for (let index = picks.length - 1; index > 0; index -= 1) {
      const other = Math.floor(game.random() * (index + 1));
      [picks[index], picks[other]] = [picks[other], picks[index]];
    }
    return picks;
  }

  function apply(game, card) {
    const player = game.player;
    if (card.category === 'active') {
      if (player.activeCard) delete player.upgrades[player.activeCard];
      player.activeCard = card.id;
      player.activeCooldown = 0;
    } else {
      const effects = applyStatDescription(game, card);
      if (!effects) console.warn(`Card has no mapped effect: ${card.id}`, card.description);
    }
    player.upgrades[card.id] = true;
    player.cardHistory.push(card.id);
    game.toast(`${CATEGORY[card.category].name} · ${card.name}`);
  }

  function cooldown(game, base) {
    const player = game.player;
    return Math.max(0.5, base * player.cooldownRate / (1 + player.attackSpeedBonus) - player.cooldownFlat);
  }

  function activeCard(game) { return FIREBUG_CARDS.find((card) => card.id === game.player.activeCard); }

  function castActive(game) {
    const player = game.player;
    const card = activeCard(game);
    if (!card || game.mode !== 'playing' || player.activeCooldown > 0) return false;
    const enemies = game.enemies.filter((enemy) => !enemy.dead);
    const nearest = game.nearestEnemy(500);
    const center = nearest || player;
    const id = card.id;
    const firstMultiplier = Number(card.description.match(/([\d.]+) 倍/)?.[1] || (['lingchi'].includes(id) ? 1.2 : 0));
    const range = Number(card.description.match(/([\d.]+) (?:范围|半径)/)?.[1] || 280);
    const element = elementFor(id);
    const stun = (enemy, seconds) => { enemy.stunned = Math.max(enemy.stunned || 0, seconds * (enemy.type === 'boss' ? 0.5 : 1) * player.statusDuration); };
    const hit = (enemy, multiplier = firstMultiplier, el = element) => game.damageEnemy(enemy, player.attack * multiplier, el);
    const area = (radius, life, damage = 0.35, el = element, slow = 0.2) => {
      game.areas.push({ type: 'card-area', x: player.x, y: player.y, radius, life, tick: 0, damage, element: el, slow });
      game.rings.push({ x: player.x, y: player.y, radius: 10, maxRadius: radius, life: 0.7, color: colorFor(el) });
    };
    player.activeCooldown = cooldown(game, card.cooldown);
    player.activeCasts = (player.activeCasts || 0) + 1;

    if (STEALTH.has(id)) {
      const duration = Number(card.description.match(/([\d.]+) 秒/)?.[1] || 3);
      player.stealth = duration;
      if (['genshen', 'chuanbi', 'duannian'].includes(id)) player.invulnerable = Math.max(player.invulnerable, duration);
      if (id === 'cangying') heal(game, player.maxHp * 0.15);
      if (id === 'x2_yin') heal(game, player.maxHp * 0.15);
      if (/移动速度/.test(card.description)) { player.cardSpeedTime = duration; player.cardSpeedBonus = 0.3; }
      game.rings.push({ x: player.x, y: player.y, radius: 8, maxRadius: 55, life: 0.5, color: '#9a78ba' });
    } else if (ORBIT.has(id)) {
      player.orbitTime = Number(card.description.match(/持续(?:环绕自身)? ?([\d.]+) 秒|环绕自身 ([\d.]+) 秒|环绕自己 ([\d.]+) 秒|环绕 ([\d.]+) 秒/)?.slice(1).find(Boolean) || 6);
      player.orbitCount = Number(card.description.match(/(\d+) 枚/)?.[1] || (id === 'guodu' ? 5 : 3));
      player.orbitTick = 0;
    } else if (SHIELD.has(id)) {
      let amount = Number(card.description.match(/(?:获得|凝出) (\d+) 点护盾/)?.[1] || 80);
      if (id === 'shi_er_de') {
        const spend = Math.floor(player.gold * 0.3);
        player.gold -= spend;
        player.goldSpent += spend;
        amount = Math.min(120, spend);
      }
      player.barrierMax = Math.max(player.barrierMax, amount);
      player.barrier = Math.min(player.barrierMax, player.barrier + amount);
      if (id === 'a_icemirror') for (const enemy of enemies) if (distance(player, enemy) < 200) stun(enemy, 1.5);
      if (id === 'a4_bulwark') for (const enemy of enemies) if (distance(player, enemy) < 240) hit(enemy, 1.7, 6);
      game.rings.push({ x: player.x, y: player.y, radius: 10, maxRadius: 75, life: 0.65, color: '#82dce8' });
    } else if (HEAL.has(id)) {
      const ratio = Number(card.description.match(/回复 ([\d.]+)% 生命/)?.[1] || 25) / 100;
      heal(game, player.maxHp * ratio);
      if (id === 'bumie_daishu') player.cardVulnerableTime = 6;
      if (id === 'tongjue' || id === 'x_huxi') player.convertDamageTime = 3;
      if (id === 'yutong') area(150, 4, 0.3, 5);
      if (id === 'a4_infusion') for (const enemy of enemies) if (distance(player, enemy) < 300) hit(enemy, 1.5, 4);
      if (id === 'x3_xianji') { player.cardBuffTime = 8; player.cardBuffDamage = 1.35; }
      game.rings.push({ x: player.x, y: player.y, radius: 10, maxRadius: 85, life: 0.7, color: '#89c979' });
    } else if (BUFF.has(id)) {
      player.cardBuffTime = Number(card.description.match(/([\d.]+) 秒内伤害|伤害 ×[\d.]+.*?([\d.]+) 秒/)?.[1] || (id === 'wugan' ? 3 : id === 'x2_kuang' || id === 'x3_xuenu' ? 4 : 5));
      player.cardBuffDamage = id === 'wugan' || id === 'x2_kuang' || id === 'x3_xuenu' ? 1.6 : 1.35;
      if (id === 'x2_kuang' || id === 'x3_xuenu') { player.cardDefenseTime = 4; player.cardDefenseMultiplier = 0.7; }
      if (id === 'x3_xuenu') heal(game, player.maxHp * 0.2);
      if (id === 'deyushi') for (const enemy of enemies) stun(enemy, 1.2);
      if (id === 'x2_shixi' || id === 'x3_shilao') for (const enemy of enemies) stun(enemy, id === 'x2_shixi' ? 1.6 : 2.2);
      if (id === 'x3_jingyu') {
        for (const enemy of enemies) enemy.slowed = Math.max(enemy.slowed || 0, 5);
        player.cardSpeedTime = 5; player.cardSpeedBonus = 0.25;
      }
      if (id === 'x_xueji') player.hp = Math.max(1, player.hp * 0.85);
    } else if (ECONOMY.has(id)) {
      if (id === 'dengjia') {
        const spend = Math.floor(player.gold * 0.1);
        player.gold -= spend; player.goldSpent += spend;
        player.damageBonus += Math.min(1, spend * 0.01);
      } else if (id === 'kongxiang') {
        player.gold += 12; player.xp += 3;
      } else if (id === 'qiangduo') {
        if (game.random() < 0.5 && nearest) hit(nearest, 3.5);
        else player.hp = Math.max(1, player.hp * 0.92);
      } else {
        let count = 0;
        for (const enemy of enemies) if (distance(player, enemy) < range) {
          if (id === 'tanlan' && game.random() < 0.5) continue;
          if (!['tanqu', 'shiheng'].includes(id)) hit(enemy, 1.2);
          enemy.slowed = Math.max(enemy.slowed || 0, 3);
          count += 1;
        }
        const perEnemy = id === 'tanqu' ? 4 : id === 'shiheng' ? 2 : 3;
        player.gold += count * perEnemy;
        if (id === 'tanlan' || id === 'tanqu') player.xp += count * 2;
      }
      game.rings.push({ x: player.x, y: player.y, radius: 10, maxRadius: range, life: 0.65, color: '#f0d88a' });
    } else if (AREA.has(id)) {
      const life = Number(card.description.match(/持续(?:腐蚀|灼烧|伤害|流血)? ?([\d.]+) 秒|脚下.*?([\d.]+) 秒/)?.slice(1).find(Boolean) || (id === 'a_lava' ? 20 : 5));
      area(Math.min(range, 300), life, id === 'a_lava' ? 0.45 : 0.35, element);
      if (['kongdu', 'yindu'].includes(id)) for (const enemy of enemies) { enemy.poison = 4 * player.statusDuration; enemy.slowed = Math.max(enemy.slowed || 0, 4); }
    } else if (id === 'yingxiang') {
      const angle = player.facing + Math.PI / 2;
      const old = { x: player.x, y: player.y };
      player.x = clamp(player.x + Math.cos(angle) * 145, -780, 780);
      player.y = clamp(player.y + Math.sin(angle) * 145, -780, 780);
      for (const enemy of enemies) if (distance(old, enemy) < 160 || distance(player, enemy) < 80) hit(enemy, 1.8, 5);
      game.rings.push({ x: player.x, y: player.y, radius: 8, maxRadius: 55, life: 0.4, color: '#9a78ba' });
    } else if (id === 'tongren') {
      const base = player.facing + Math.PI / 2;
      for (let index = 0; index < 5; index += 1) {
        const angle = base + (index - 2) * 0.09;
        game.projectiles.push({ x: player.x, y: player.y, vx: Math.cos(angle) * 430, vy: Math.sin(angle) * 430, radius: 3, damage: player.attack * 1.4, element: 5, life: 1.4, piercing: 6, hit: new Set(), color: '#b18ad2' });
      }
    } else if (id === 'lingshi') {
      for (const enemy of enemies) enemy.analyzed = 6;
      player.cardCritTime = 8; player.cardCritBonus = 0.2;
    } else if (['lingchi', 'a_gale', 'a4_gust', 'a4_windguard'].includes(id)) {
      for (const enemy of enemies) if (distance(player, enemy) < range) {
        const angle = Math.atan2(enemy.y - player.y, enemy.x - player.x) + (id === 'a4_gust' ? Math.PI : 0);
        enemy.x += Math.cos(angle) * 85; enemy.y += Math.sin(angle) * 85;
        if (firstMultiplier > 0) hit(enemy, firstMultiplier, 7);
      }
      if (id === 'a4_windguard') { player.cardSpeedTime = 4; player.cardSpeedBonus = 0.5; }
    } else if (['a_bolt', 'a_hammer', 'a_shieldbreak', 'a_judgment', 'a4_core', 'a4_thunderlance', 'a4_shieldbash', 'a4_holyspear', 'shenpan_mingzheng', 'shenpan_zhongyan'].includes(id)) {
      if (nearest) {
        if (id === 'shenpan_mingzheng') { nearest.analyzed = 6; stun(nearest, 2.5); }
        if (firstMultiplier > 0) hit(nearest, firstMultiplier);
        if (/麻痹|眩目/.test(card.description)) stun(nearest, 1.4);
      }
    } else if (id === 'x3_fanjia') {
      player.cardReflectTime = 6;
    } else if (id === 'a4_bloodrite') {
      player.hp = Math.max(1, player.hp * 0.9);
      for (const enemy of enemies) if (distance(player, enemy) < 300) hit(enemy, 3.2, 5);
      game.rings.push({ x: player.x, y: player.y, radius: 10, maxRadius: 300, life: 0.75, color: '#9a78ba' });
    } else {
      const global = /全场|全屏|所有敌人/.test(card.description);
      for (const enemy of enemies) if (global || distance(center, enemy) < range) {
        if (firstMultiplier > 0) {
          if (id === 'a_trio') for (const el of [0, 2, 1]) hit(enemy, 1.4, el);
          else if (id === 'a4_chaos') for (let index = 0; index < 3; index += 1) hit(enemy, 1.3, Math.floor(game.random() * 8));
          else if (id === 'a4_unity') for (let el = 0; el < 6; el += 1) hit(enemy, 0.9, el);
          else hit(enemy, firstMultiplier);
        }
        if (/冻结|冰封|麻痹|定身|束缚|眩目|致盲|停滞|时停|时间凝固|时光凝滞/.test(card.description)) {
          const duration = Number(card.description.match(/([\d.]+) 秒/)?.[1] || 1.5);
          stun(enemy, Math.min(2.5, duration));
        }
        if (/减速/.test(card.description)) enemy.slowed = Math.max(enemy.slowed || 0, 3);
        if (/点燃|灼烧/.test(card.description)) { enemy.burn = Math.max(enemy.burn, 4 * player.statusDuration); enemy.burnTick = 0.5; }
        if (/标记|易伤/.test(card.description)) enemy.analyzed = Math.max(enemy.analyzed || 0, 6);
      }
      game.rings.push({ x: center.x, y: center.y, radius: 10, maxRadius: Math.min(range, 360), life: 0.75, color: colorFor(element) });
      if (id === '天平交易') player.damageBonus = Math.max(0, player.damageBonus - 0.1);
    }
    game.audio.skill();
    game.shake = 5;
    return true;
  }

  function elementFor(id) {
    if (/frost|ice|bing|han|shuang/.test(id)) return 2;
    if (/thunder|volt|lei/.test(id)) return 1;
    if (/quake|earth|stone|bengta|x2_lie|yunshi/.test(id)) return 6;
    if (/gale|wind|feng/.test(id)) return 7;
    if (/light|holy|yaoguang|shengcai|shenpan|verdict|zhui/.test(id)) return 4;
    if (/du|poison/.test(id)) return 3;
    if (/blood|xue|yin|ying/.test(id)) return 5;
    return 0;
  }

  function colorFor(element) { return ['#ef856d', '#b9a4f2', '#82dce8', '#89c979', '#f0d88a', '#9a78ba', '#c1a176', '#a9e8ed'][element] || '#e9f5ef'; }

  function update(game, dt) {
    const player = game.player;
    player.activeCooldown = Math.max(0, player.activeCooldown - dt);
    player.outCombatTime += dt;
    player.cardBuffTime = Math.max(0, player.cardBuffTime - dt);
    player.cardDefenseTime = Math.max(0, player.cardDefenseTime - dt);
    player.cardVulnerableTime = Math.max(0, player.cardVulnerableTime - dt);
    player.cardCritTime = Math.max(0, player.cardCritTime - dt);
    player.cardSpeedTime = Math.max(0, player.cardSpeedTime - dt);
    player.stealth = Math.max(0, player.stealth - dt);
    player.convertDamageTime = Math.max(0, player.convertDamageTime - dt);
    player.cardReflectTime = Math.max(0, player.cardReflectTime - dt);
    if (player.regen > 0) heal(game, player.regen * dt);
    if (player.outCombatRegen > 0 && player.outCombatTime >= 5) heal(game, player.outCombatRegen * dt);
    if (player.stealth > 0 && player.cardFlags.shadowRegen) heal(game, 3 * dt);
    if (player.goldTrickle > 0) {
      player.goldTrickleProgress += player.goldTrickle * dt;
      const amount = Math.floor(player.goldTrickleProgress);
      if (amount > 0) { player.gold += amount; player.goldTrickleProgress -= amount; }
    }
    if (player.selfDrain > 0) {
      player.drainProgress += player.selfDrain * dt;
      if (player.drainProgress >= 1) {
        const amount = Math.floor(player.drainProgress);
        player.drainProgress -= amount;
        game.hurtPlayer(amount, null, null, true);
      }
    }
    if (player.shieldRegenRate > 0 && player.barrierMax > 0) player.barrier = Math.min(player.barrierMax, player.barrier + player.shieldRegenRate * dt);
    if (player.shieldRegenInterval > 0) {
      player.shieldRegenTimer -= dt;
      if (player.shieldRegenTimer <= 0) { player.shieldRegenTimer = player.shieldRegenInterval; player.barrier = player.barrierMax; }
    }
    if (player.cardFlags.burnAura) {
      player.burnAuraTick -= dt;
      if (player.burnAuraTick <= 0) {
        player.burnAuraTick = 0.5;
        for (const enemy of game.enemies) if (!enemy.dead && distance(player, enemy) < 65) game.damageEnemy(enemy, player.attack * 0.22 * player.statusDamage, 0, false);
      }
    }
    if (player.orbitTime > 0) {
      player.orbitTime -= dt;
      player.orbitTick -= dt;
      player.orbitAngle += dt * 3.5;
      if (player.orbitTick <= 0) {
        player.orbitTick = 0.22;
        for (const enemy of game.enemies) if (!enemy.dead && distance(player, enemy) < 78) {
          game.damageEnemy(enemy, player.attack * 0.32, enemy.weak, false);
          enemy.slowed = Math.max(enemy.slowed || 0, 0.3);
        }
      }
    }
    for (const area of game.areas) {
      if (area.type !== 'card-area') continue;
      for (const enemy of game.enemies) if (!enemy.dead && distance(area, enemy) < area.radius + enemy.radius) {
        if (area.slow) enemy.slowed = Math.max(enemy.slowed || 0, area.slow);
        if (area.tick <= 0) game.damageEnemy(enemy, player.attack * area.damage * player.statusDamage, area.element, false);
      }
    }
  }

  function outgoing(game, enemy, element) {
    const player = game.player;
    let multiplier = 1 + player.damageBonus + player.killGrowthCards;
    if (player.cardBuffTime > 0) multiplier *= player.cardBuffDamage;
    if (player.hp / player.maxHp < 0.4) multiplier *= 1 + player.lowDamage;
    if (element !== null && player.elementDamage[element]) multiplier *= player.elementDamage[element];
    if (FULL_CHARACTERS.has(player.character)) multiplier *= 1 + player.allDamage;
    if (element === enemy.weak) multiplier *= 1 + player.elementBonus;
    if (enemy.spirit) multiplier *= player.spiritDamage;
    if (enemy.analyzed > 0 || enemy.marked > 0) multiplier *= 1 + player.markDamageBonus;
    return multiplier;
  }

  function incoming(game, amount, element) {
    const player = game.player;
    if (element !== null) amount *= Math.max(0.1, 1 - player.elementResist);
    if (player.hp / player.maxHp < 0.4) amount *= Math.max(0.1, 1 - player.lowGuard);
    if (player.cardDefenseTime > 0) amount *= player.cardDefenseMultiplier;
    if (player.cardVulnerableTime > 0) amount *= 1.15;
    if (player.convertDamageTime > 0) amount *= 0.7;
    return amount;
  }

  function onHurt(game, attacker, amount) {
    const player = game.player;
    player.outCombatTime = 0;
    if (player.cardBuffDamage > 1 && player.cardBuffTime > 0) player.deferredDamage += amount * 0.15;
    if (player.convertDamageTime > 0) heal(game, amount * 0.5);
    if (player.thorns > 0) {
      for (const enemy of game.enemies) if (!enemy.dead && distance(player, enemy) < 85) {
        enemy.hp -= player.thorns;
        enemy.hitFlash = 1;
        if (enemy.hp <= 0) game.killEnemy(enemy);
      }
    }
    if (player.cardReflectTime > 0 && attacker && !attacker.dead) {
      attacker.hp -= amount * 0.7;
      attacker.hitFlash = 1;
      if (attacker.hp <= 0) game.killEnemy(attacker);
    }
  }

  function onHit(game, enemy) {
    const player = game.player;
    if (player.cardFlags.bleed) { enemy.marked = Math.max(enemy.marked || 0, 3 * player.statusDuration); enemy.markTick = 0.5; }
    if (player.cardFlags.poison) { enemy.poison = Math.max(enemy.poison || 0, 4 * player.statusDuration); enemy.poisonTick = 0.5; }
  }

  function onKill(game, enemy) {
    const player = game.player;
    player.killGrowthCards = Math.min(player.killGrowthCardCap, player.killGrowthCards + player.killGrowthCardRate);
    if (player.killHeal > 0) heal(game, player.killHeal);
    player.gold += player.killGold;
    player.xp += player.killXp;
    if (player.poisonXp > 0 && enemy.poison > 0) player.xp += player.poisonXp;
  }

  function revive(game) {
    const player = game.player;
    if (!player.freeRevives.length) return false;
    const ratio = player.freeRevives.shift();
    player.hp = player.maxHp * ratio;
    player.invulnerable = 2;
    player.revives += 1;
    game.rings.push({ x: player.x, y: player.y, radius: 10, maxRadius: 100, life: 0.8, color: '#f0d88a' });
    game.toast('被动异能 · 免死已触发');
    return true;
  }

  window.CardSystem = {
    CATEGORY, prepare, draft, apply, castActive, activeCard, cooldown, update,
    outgoing, incoming, onHurt, onHit, onKill, revive, heal,
    statusDamage: (game) => game.player.statusDamage,
    actionSpeed: (game) => 1 + game.player.attackSpeedBonus,
    moveMultiplier: (game) => game.player.cardSpeedTime > 0 ? 1 + game.player.cardSpeedBonus : 1,
    crit: (game) => game.random() < game.player.critChance + (game.player.cardCritTime > 0 ? game.player.cardCritBonus : 0),
    applyStatDescription
  };
})();
