# 火虫 / Firebug

2.5D 像素波次生存 Roguelite。十名角色、四张地图、专属构筑、长期档案与标本收集，支持单人及双人在线合作。

## 公开入口

- 单人训练：https://hosuke.github.io/Firebug/
- 双人联机：https://hosuke.github.io/Firebug/coop.html
- 完整设定集：https://hosuke.github.io/Firebug/design.html
- 502 张公共卡：https://hosuke.github.io/Firebug/design.html#cards
- 纳兹瑞安世界观：https://hosuke.github.io/Firebug/design.html#world
- 每日挑战：从单人主菜单接入，或分享 `https://hosuke.github.io/Firebug/?daily=YYYY-MM-DD`

## 当前版本 v0.10

- 单人十名角色，拥有独立技能、被动、专属卡与共鸣。
- 单人四张地图、十二种图鉴目标、三阶段 Boss 与温室变体。
- v0.10 地图升级：校准同步节点、避雷塔与导电积水、挡弹隔离力场、减速藤蔓带；四图拥有独立建筑线框、动态效果和与判定一致的预警边界。
- 双人火虫＋水虫共享全部新地图；地形由服务端权威结算，只同步必要状态，装饰在本地生成。
- 双人共享经验和等级，升级时双方独立三选一；22 张联机卡包含两张协同卡。
- 双人手机虚拟摇杆、多点触控、固定视口与服务端权威选卡暂停。
- 每日固定地图、两项协议与可复现的玩法随机序列。
- 340 条原始人物档案、八章纳兹瑞安世界观、12 种标本图鉴、14 项通用训练成就。
- 单人 502 张公共卡：普通 168／至臻 95／主动 125／被动 114，真实技能、永久收集与 R 主动技能栏。
- 每日连续归档、本地最佳成绩、PNG 战绩卡及 Web Share 分享。

人物档案、每日最佳和图鉴默认保存在当前浏览器的 localStorage，不是云账号。公开全球名次需要后续服务端成绩校验；双人房间已使用 Cloudflare Workers + Durable Objects 权威模拟。

双人正式节点为 `https://coop.rishudo.com`，健康检查路径为 `/health`。自定义域用于改善境内移动网络到默认 `workers.dev` 的可达性，不能替代各运营商实机验收。

## 本地运行

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

打开 `http://127.0.0.1:8000/`。调试参数 `?debug=1` 提供 `window.__training`，双人页提供 `window.__coop`。

## 主要数据与文档

- `GAME_DESIGN.md`：当前实装规则与数值基准，修改玩法时同步更新。
- `characters.js` / `character-rules.js`：人物配置与技能规则。
- `maps.js` / `game.js`：地图、敌人、波次、升级与存档。
- `archive-data.js`：原始 340 条人物档案，由 `tools/import_archive.py` 导入。
- `card-data.js` / `card-system.js`：502 张公共卡及抽卡、战斗、主动异能与被动效果。
- `world-data.js`：八章纳兹瑞安世界观，由 `tools/import_world.py` 导入。
- `live-data.js` / `live-systems.js`：图鉴、每日协议、种子与分享。
- `worker/index.js` / `shared/coop-core.js`：双人房间与权威战斗模拟。

前端通过 GitHub Pages 部署；仅修改单人或静态页面时无需重新部署 Cloudflare Worker。
