(() => {
  'use strict';

  window.FIREBUG_CHARACTERS = {
    firebug: {
      id: 'firebug', name: '火虫', realName: '许烛', title: '原初训练者', element: '全属性',
      hp: 150, attack: 12, speed: 92, interval: 0.48,
      dual: '双枪', flame: '焰爆', auto: '刺入', autoElement: '雷', autoCooldown: 2.6,
      passive: '掌握之中',
      passiveDescription: '每局一次，濒死时回复半数生命，并获得 600% 全能增伤 20 秒。',
      trait: '无额外限制 · 完整享受属性增益',
      roleDescription: '攻守均衡。全属性普攻自动判定弱点，以六属轮射与范围火焰压制怪群。',
      deathQuotes: [
        { level: 10, text: '许烛，你离「掌握」只差一步，也差那一步。' },
        { level: 5, text: '是失误，还是实力仅限于此？别让我觉得高估了你。' },
        { level: 0, text: '刺进得太浅了，连刮痧都困难。就这样还想站在前面？' }
      ],
      victoryQuote: '不愧是我们的世界反派，数据还算漂亮。档案室已经收到本次记录。'
    },
    waterbug: {
      id: 'waterbug', name: '水虫', realName: '许浊', title: '夜行水影', element: '暗属性',
      hp: 125, attack: 16, speed: 103, interval: 0.62,
      dual: '飞镖', flame: '暗噬', auto: '影袭', autoElement: '暗', autoCooldown: 3.5,
      passive: '肉毁魂生',
      passiveDescription: '受到致命伤害时有概率以半数生命复活。初始 50%，每次成功后递减 5%。',
      trait: '夜盲 · 暗伤 +5% · 光伤 +10%',
      roleDescription: '低血高爆发的暗系刺客。生命值越低伤害越高，以飞镖突围、暗噬回血，并把命交给概率。',
      deathQuotes: [
        { level: 10, text: '……许浊，你终于不怕黑了，可惜，还是怕死。' },
        { level: 5, text: '影袭很漂亮，可惜只学会了逃。着实狼狈。' },
        { level: 0, text: '连怕黑都没克服就来？胆子和脑子，你一件都没带。' }
      ],
      victoryQuote: '黑暗里走出来了。许浊，这一次，你没有被落下。'
    }
  };
})();
