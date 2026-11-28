(() => {
  'use strict';

  window.FIREBUG_MAPS = {
    standard: {
      id: 'standard', name: '标准训练场', english: 'STANDARD PROGRAM', weather: 'none',
      description: '标准封闭训练空间。无环境干扰，专注于角色构筑与怪物波次。'
    },
    rain: {
      id: 'rain', name: '雨夜观测站', english: 'RAIN OBSERVATORY', weather: 'storm',
      description: '每 14 秒一次雷暴，落雷提前 1.25 秒标记。雷击同时伤害玩家与怪物，可用于反制怪群。'
    },
    ward: {
      id: 'ward', name: '零号病栋', english: 'WARD ZERO', weather: 'ward',
      description: '消毒灯区每 12 秒转移。灯区外积累污染，满值受到伤害；灯区内敌人移速降低。'
    },
    garden: {
      id: 'garden', name: '沉默温室', english: 'SILENT CONSERVATORY', weather: 'garden',
      description: '培养区每 12 秒轮换。活跃区内玩家持续回复，但普通怪物也会恢复并加速。'
    }
  };
})();
