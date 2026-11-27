(() => {
  'use strict';

  window.FIREBUG_CHARACTERS = {
    firebug: {
      id: 'firebug', name: '火虫', realName: '许烛', title: '原初训练者', element: '全属性',
      hp: 150, attack: 12, speed: 92, interval: 0.48,
      dual: '双枪', flame: '焰爆', auto: '刺入', autoElement: '雷', autoCooldown: 2.6, qCooldown: 10, eCooldown: 9,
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
      dual: '飞镖', flame: '暗噬', auto: '影袭', autoElement: '暗', autoCooldown: 3.5, qCooldown: 11, eCooldown: 8,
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
    },
    chinanyou: {
      id: 'chinanyou', name: '迟难佑', realName: '池南佑', title: '病栋观察者', element: '光属性',
      hp: 200, attack: 13, speed: 88, interval: 0.5,
      dual: '解析', flame: '强控', auto: '幻痛', autoElement: '光', autoCooldown: 2, qCooldown: 10, eCooldown: 12,
      passive: '斯德哥尔摩', passiveDescription: '受击时有 8% 概率使攻击者倒戈；倒戈者伤害提高 20%。',
      trait: '认知扭曲 · 不可见敌方属性 · 克制伤害减免', roleDescription: '高生命控场型。解析增伤、强控全场，并周期性展开反击；通过倒戈把怪物变成临时同伴。',
      deathQuotes: [{ level: 10, text: '把所有人都看透了，唯独没看透自己撑不住。' }, { level: 0, text: '解析得再清楚也没用，你只是把失败看得更明白了。' }],
      victoryQuote: '病例记录结束。池南佑，这次你终于参与了，而不是只在一旁观察。'
    },
    luoluo: {
      id: 'luoluo', name: '落落', realName: '余长洛', title: '血之兵器', element: '火属性',
      hp: 250, attack: 16, speed: 86, interval: 0.62,
      dual: '嗜血', flame: '血引', auto: '血刃', autoElement: '火', autoCooldown: 7, qCooldown: 18, eCooldown: 15,
      passive: '身为兵器', passiveDescription: '初始吸血 17%，生命越低伤害越高，击杀与命中持续积累嗜血成长。',
      trait: '不知冷暖 · 克制攻守双向放大', roleDescription: '厚血近战型。以血引维持生命，嗜血提高频率，并在战斗中永久叠加伤害。',
      deathQuotes: [{ level: 10, text: '余长洛，我只要我想看的结果，多余的，不必摆在我眼前。' }, { level: 0, text: '这么快就结束了么？身为兵器居然如此废物……是想被销毁吗？' }],
      victoryQuote: '兵器也会想活下去。余长洛，这次的数据还算像样。'
    },
    kuiwu: {
      id: 'kuiwu', name: '魁梧', realName: '巫隗', title: '样样精通', element: '土属性',
      hp: 150, attack: 20, speed: 90, interval: 0.58,
      dual: '缠绕', flame: '藤甲', auto: '甩藤', autoElement: '藤', autoCooldown: 1.1, qCooldown: 9, eCooldown: 14,
      passive: '学以致用', passiveDescription: '受击时有 15% 概率把同样的伤害返还给攻击者。',
      trait: '鱼龙混杂 · 光伤 +15% · 其余属性伤害 -7%', roleDescription: '高频藤蔓控场型。缠绕固定怪群，藤甲减伤，并把受到的伤害返还给攻击者。',
      deathQuotes: [{ level: 10, text: '学得太好，所以每一种解法都想试。试到最后，一条路都没走成。' }, { level: 0, text: '就这么笨手笨脚地死了？那「极强的学习能力」，大概只写在档案里。' }],
      victoryQuote: '样样精通，也包括活着离开。巫隗，这次解法很干净。'
    },
    nannan: {
      id: 'nannan', name: '楠楠', realName: '林南一', title: '实验体 3202-0310', element: '雷属性',
      hp: 122, attack: 15, speed: 115, interval: 0.45,
      dual: '逃避', flame: '过载', auto: '数据刃', autoElement: '雷', autoCooldown: 1.3, qCooldown: 9, eCooldown: 10,
      passive: '实验体优势', passiveDescription: '攻击附带吸血；每次击杀都会继续提高伤害与防御。',
      trait: '致命缺陷 · 受到伤害 +12%', roleDescription: '低血高速成长型。逃避穿过危险，过载压缩冷却，并用连续击杀滚起数据优势。',
      deathQuotes: [{ level: 10, text: '林南一，跑得够快，可惜训练场里没有「不存在的地方」。' }, { level: 0, text: '第一次出门就被拆开了？记录到此为止。' }],
      victoryQuote: '数据没有否认你。林南一，这次你面对了，而且活着回来了。'
    },
    baiyue: {
      id: 'baiyue', name: '白月', realName: '林月白', title: '另类天使', element: '光属性',
      hp: 200, attack: 14, speed: 90, interval: 0.55,
      dual: '归纳', flame: '圣羽护幕', auto: '羽刃', autoElement: '光', autoCooldown: 1.4, qCooldown: 18, eCooldown: 16,
      passive: '信仰', passiveDescription: '从新的怪物身上吸取生命后，永久提高本局移速、伤害与克制系数。',
      trait: '孤独 · 每秒失去 3 点生命 · 初始无吸血', roleDescription: '光环与羽翼的构筑型天使。初始持续失血，必须先取得吸血，再把每次汲取转化为信仰成长。',
      deathQuotes: [{ level: 10, text: '信仰把你想要的一切都给了你，可你最后把握住了吗？' }, { level: 0, text: '一个人上场的羽翼，连风都托不住。你会让你的同伴失望的。' }],
      victoryQuote: '恭喜获得还算不错的成绩，林月白。结束后，和同伴好好相拥吧。'
    },
    aoyin: {
      id: 'aoyin', name: '拗音', realName: '萧隐', title: '天马行空者', element: '全属性',
      hp: 120, attack: 19, speed: 88, interval: 0.45,
      dual: '落笔', flame: '涂改', auto: '判决', autoElement: '全', autoCooldown: 0.9, qCooldown: 10, eCooldown: 12,
      passive: '天马行空', passiveDescription: '攻击必定按弱点结算，克制伤害额外提高，复活所需金币减少 10%。',
      trait: '自怜自艾 · 受到伤害 +10%', roleDescription: '全属性作家。落笔形成减速墨池，涂改回溯自身位置与生命，用过去的记录改写败局。',
      deathQuotes: [{ level: 10, text: '萧隐，你的天马行空只飞到了半空，就掉了下来。' }, { level: 0, text: '想法很多，力气没有。你连这一页都翻不过去。' }],
      victoryQuote: '萧隐，这一页写完了。不是完结，是下一章。'
    },
    shili: {
      id: 'shili', name: '诗礼', realName: '时黎', title: '纨绔画家', element: '冰属性',
      hp: 200, attack: 15, speed: 92, interval: 0.45,
      dual: '染色', flame: '落款', auto: '描痕', autoElement: '冰', autoCooldown: 1, qCooldown: 15, eCooldown: 14,
      passive: '棋盘', passiveDescription: '克制伤害 +40%，初始防御 +30%，金币获取 +20%。',
      trait: '观棋不语 · 近伤 +15% · 远伤 -20%', roleDescription: '远程弱点经营型。描痕施加持续伤害，染色重写怪物弱点，落款完成高额收笔。',
      deathQuotes: [{ level: 10, text: '算无遗策，唯独漏算了——训练场从来不讲道理。' }, { level: 0, text: '画布还没铺开就被卷走了。这幅画，你连起稿都不算。' }],
      victoryQuote: '这一笔很好看。时黎，至少这幅画，值得留下。'
    },
    shumo: {
      id: 'shumo', name: '书墨', realName: '林墨书', title: '另类恶魔', element: '毒属性',
      hp: 200, attack: 15, speed: 90, interval: 0.45,
      dual: '引诱', flame: '回音', auto: '黑云', autoElement: '毒', autoCooldown: 1.1, qCooldown: 20, eCooldown: 16,
      passive: '恶魔之眼', passiveDescription: '克制伤害 +25%，复活价格 -20%，黑色烟火周期性灼烧周围怪物。',
      trait: '欢声笑语 · 受伤 +15% · 经验 -20%', roleDescription: '毒系范围与倒戈型恶魔。黑云持续侵蚀，引诱怪物内斗，回音重复此前的毒伤。',
      deathQuotes: [{ level: 10, text: '林墨书，你的恶魔之眼看得见别人，看不见自己的孤单。' }, { level: 0, text: '黑云还没飘过来，你自己先散了。' }],
      victoryQuote: '感谢参与。林墨书，这次烟火照亮的是回来的路。'
    }
  };
})();
