(() => {
  'use strict';

  window.FIREBUG_BESTIARY = [
    { id: 'normal', name: '普通追击样本', family: '样本', description: '持续逼近的基础实验样本。观察其弱点色条，建立攻击与走位节奏。' },
    { id: 'spitter', name: '远程样本', family: '样本', description: '保持距离并发射弹丸，第四波后交替附着光与暗属性。' },
    { id: 'strider', name: '侧行标本', family: '变异', description: '定期改变侧行方向，以高速弧线压缩安全空间。' },
    { id: 'healer', name: '缝合护理体', family: '变异', description: '施法治疗附近普通样本。优先中断护理链，避免无效输出。' },
    { id: 'membrane', name: '膜壁标本', family: '变异', description: '周期形成薄膜，减免玩家攻击；环境伤害与倒戈直伤不受影响。' },
    { id: 'bomber', name: '胀裂培养囊', family: '变异', description: '近身后显示自毁预警。及时撤离，或在引爆前将其清除。' },
    { id: 'sniper', name: '准星标本', family: '狙击', description: '在远距离锁定一条射击线，预警结束后发射高速弹丸。横向移动即可规避。' },
    { id: 'splitter', name: '裂殖培养体', family: '培养', description: '死亡后分裂为两只幼体。分裂不会重复结算本体金币与经验。' },
    { id: 'mite', name: '裂殖幼体', family: '培养', description: '生命较低、移动迅速的幼体，会沿着玩家当前方位继续追击。' },
    { id: 'elite', name: '畸变监视者', family: '精英', description: '显示冲锋路线后高速突进，是训练场中的首批高强度样本。' },
    { id: 'boss-zero', name: '零号畸变体', family: 'BOSS', description: '随生命降低进入三个阶段，使用环形、扇形与旋转弹幕。' },
    { id: 'boss-cultivator', name: '主培育体 · 茧心', family: 'BOSS', description: '沉默温室的主培育核心。召唤护理与侧行样本，最终阶段释放多层旋转孢子弹。' }
  ];

  window.FIREBUG_DAILY_MODIFIERS = [
    { id: 'rapid', name: '加速校准', description: '本局普攻间隔 ×0.85。' },
    { id: 'dense', name: '高密度数据', description: '本局经验获取 ×1.30。' },
    { id: 'glass', name: '危险超频', description: '基础攻击 ×1.25，受到伤害 ×1.15。' },
    { id: 'magnet', name: '广域磁场', description: '初始拾取范围 +45。' },
    { id: 'reserve', name: '备用培养舱', description: '最大生命 +30，并回复等量生命。' },
    { id: 'bounty', name: '赏金协议', description: '击杀金币 ×1.50。' }
  ];
})();
