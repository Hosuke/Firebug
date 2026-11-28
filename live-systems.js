(() => {
  'use strict';

  function hash(text) {
    let value = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      value ^= text.charCodeAt(index);
      value = Math.imul(value, 16777619);
    }
    return value >>> 0;
  }

  function seededRandom(seed) {
    let value = seed >>> 0;
    return () => {
      value += 0x6D2B79F5;
      let result = value;
      result = Math.imul(result ^ result >>> 15, result | 1);
      result ^= result + Math.imul(result ^ result >>> 7, result | 61);
      return ((result ^ result >>> 14) >>> 0) / 4294967296;
    };
  }

  function dailyKey(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
  }

  function validDailyKey(key) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key || '')) return false;
    const date = new Date(`${key}T00:00:00+08:00`);
    return !Number.isNaN(date.getTime()) && dailyKey(date) === key;
  }

  function dailyInfo(key = dailyKey()) {
    const normalized = validDailyKey(key) ? key : dailyKey();
    const seed = hash(`firebug-daily:${normalized}`);
    const random = seededRandom(seed);
    const maps = Object.keys(window.FIREBUG_MAPS);
    const map = maps[Math.floor(random() * maps.length)];
    const modifiers = [...window.FIREBUG_DAILY_MODIFIERS];
    for (let index = modifiers.length - 1; index > 0; index -= 1) {
      const target = Math.floor(random() * (index + 1));
      [modifiers[index], modifiers[target]] = [modifiers[target], modifiers[index]];
    }
    return { key: normalized, seed, map, modifiers: modifiers.slice(0, 2) };
  }

  function dayDistance(from, to) {
    return Math.round((new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) / 86400000);
  }

  function gameURL() {
    return `${location.origin}${location.pathname}`;
  }

  function challengeURL(key) {
    return `${gameURL()}?daily=${encodeURIComponent(key)}`;
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const input = document.createElement('textarea');
      input.value = text;
      input.style.position = 'fixed';
      input.style.opacity = '0';
      document.body.appendChild(input);
      input.select();
      const copied = document.execCommand('copy');
      input.remove();
      return copied;
    }
  }

  async function shareDaily(info) {
    const url = challengeURL(info.key);
    const text = `《火虫 Firebug》${info.key} 每日挑战：${FIREBUG_MAPS[info.map].name}／${info.modifiers.map((entry) => entry.name).join('＋')}。今天用同一组训练参数，看看谁能走得更远。`;
    if (navigator.share) {
      try {
        await navigator.share({ title: '火虫 Firebug · 每日挑战', text, url });
        return '每日挑战已分享';
      } catch (error) {
        if (error.name === 'AbortError') return '已取消分享';
      }
    }
    const copied = await copyText(`${text}\n${url}`);
    return copied ? '每日挑战链接与规则已复制' : '复制失败，请复制浏览器地址分享';
  }

  function runShareText(game) {
    const player = game.player;
    const character = game.character();
    const result = player.baseClear ? '完成基础训练' : `抵达第 ${game.wave} 波`;
    const challenge = game.dailyActive ? `\n每日挑战 ${game.dailyInfo.key} · ${game.dailyInfo.modifiers.map((entry) => entry.name).join('＋')}` : '';
    return `《火虫 Firebug》${character.name} · ${game.map().name}\n${result} · LV.${player.level} · 击杀 ${player.kills} · 升级 ${player.upgradeChoices} 次${challenge}\n${player.resonance ? '专属共鸣已激活' : `专属卡 ${player.roleCardCount}/3`} · 标本图鉴 ${game.discoveredCount()}/${FIREBUG_BESTIARY.length}`;
  }

  function createRunCard(game) {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const context = canvas.getContext('2d');
    const player = game.player;
    const character = game.character();
    context.fillStyle = '#080d12';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = '#142932';
    context.lineWidth = 1;
    for (let x = 0; x <= canvas.width; x += 48) {
      context.beginPath(); context.moveTo(x, 0); context.lineTo(x, canvas.height); context.stroke();
    }
    for (let y = 0; y <= canvas.height; y += 48) {
      context.beginPath(); context.moveTo(0, y); context.lineTo(canvas.width, y); context.stroke();
    }
    const glow = context.createRadialGradient(910, 290, 20, 910, 290, 290);
    glow.addColorStop(0, 'rgba(126,213,223,.19)');
    glow.addColorStop(1, 'rgba(126,213,223,0)');
    context.fillStyle = glow;
    context.fillRect(600, 0, 600, 630);
    context.fillStyle = '#c9ff52';
    context.fillRect(52, 48, 8, 44);
    context.font = '700 28px ui-monospace, monospace';
    context.fillText('FIREBUG / 火虫', 82, 80);
    context.fillStyle = '#6f8790';
    context.font = '16px ui-monospace, monospace';
    context.fillText(game.dailyActive ? `DAILY PROGRAM / ${game.dailyInfo.key}` : 'TRAINING REPORT / LOCAL ARCHIVE', 54, 126);
    context.fillStyle = '#e6eef0';
    context.font = '500 58px "PingFang SC", "Microsoft YaHei", sans-serif';
    context.fillText(player.baseClear ? '训练完成' : `抵达第 ${game.wave} 波`, 52, 215);
    context.fillStyle = '#83dce3';
    context.font = '28px "PingFang SC", "Microsoft YaHei", sans-serif';
    context.fillText(`${character.name} · ${character.realName} / ${game.map().name}`, 54, 265);

    const stats = [
      ['训练等级', `LV.${player.level}`],
      ['样本击杀', String(player.kills)],
      ['数据升级', String(player.upgradeChoices)],
      ['专属共鸣', player.resonance ? '已激活' : `${player.roleCardCount}/3`]
    ];
    stats.forEach(([label, value], index) => {
      const x = 54 + (index % 2) * 260;
      const y = 326 + Math.floor(index / 2) * 105;
      context.fillStyle = '#101e26';
      context.fillRect(x, y, 238, 86);
      context.strokeStyle = '#2b4650';
      context.strokeRect(x + 0.5, y + 0.5, 237, 85);
      context.fillStyle = '#718a94';
      context.font = '16px "PingFang SC", sans-serif';
      context.fillText(label, x + 17, y + 27);
      context.fillStyle = index === 3 && player.resonance ? '#c9ff52' : '#e6eef0';
      context.font = '28px ui-monospace, "PingFang SC", sans-serif';
      context.fillText(value, x + 17, y + 64);
    });

    const sprite = game.playerSprite().frame(0, 0);
    context.imageSmoothingEnabled = false;
    context.drawImage(sprite, 775, 130, 240, 340);
    context.strokeStyle = 'rgba(201,255,82,.4)';
    context.beginPath();
    context.ellipse(895, 490, 135, 34, 0, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = '#ff6cba';
    context.font = '16px ui-monospace, monospace';
    context.fillText(`SPECIMEN ${game.discoveredCount()}/${FIREBUG_BESTIARY.length}`, 790, 555);
    context.fillStyle = '#627b85';
    context.font = '15px ui-monospace, monospace';
    context.fillText('hosuke.github.io/Firebug/', 54, 590);
    context.fillStyle = '#304953';
    context.fillRect(1130, 44, 18, 18);
    context.fillStyle = '#c9ff52';
    context.fillRect(1135, 49, 8, 8);
    return canvas;
  }

  async function shareRun(game) {
    game.recordRun();
    const text = runShareText(game);
    const url = game.dailyActive ? challengeURL(game.dailyInfo.key) : gameURL();
    const canvas = createRunCard(game);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('无法生成战绩卡');
    const file = new File([blob], `firebug-${game.player.character}-wave-${game.wave}.png`, { type: 'image/png' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ title: '火虫 Firebug · 训练战绩', text, url, files: [file] });
        return '战绩卡已分享';
      } catch (error) {
        if (error.name === 'AbortError') return '已取消分享';
      }
    }
    const download = document.createElement('a');
    const objectURL = URL.createObjectURL(blob);
    download.href = objectURL;
    download.download = file.name;
    download.click();
    setTimeout(() => URL.revokeObjectURL(objectURL), 1000);
    const copied = await copyText(`${text}\n${url}`);
    return copied ? '战绩卡已保存，分享文案与链接已复制' : '战绩卡已保存，可随游戏链接分享';
  }

  window.FirebugLive = { hash, seededRandom, dailyKey, validDailyKey, dailyInfo, dayDistance, challengeURL, shareDaily, shareRun };
})();
