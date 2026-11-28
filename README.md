# 火虫 / Firebug

2.5D 像素波次生存 Roguelite。十名角色、四张地图、专属构筑、长期档案与标本收集，支持单人及双人在线合作。

## 公开入口

- 单人训练：https://hosuke.github.io/Firebug/
- 双人联机：https://hosuke.github.io/Firebug/coop.html
- 完整设定集：https://hosuke.github.io/Firebug/design.html
- 每日挑战：从单人主菜单接入，或分享 `https://hosuke.github.io/Firebug/?daily=YYYY-MM-DD`

## 当前版本 v0.7

- 十名拥有独立技能、被动、专属卡与共鸣的可选角色。
- 四张地图、十二种图鉴目标、三阶段 Boss 与温室变体。
- 每日固定地图、两项协议与可复现的玩法随机序列。
- 300 条原始人物档案、12 种标本图鉴、14 项通用训练成就。
- 每日连续归档、本地最佳成绩、PNG 战绩卡及 Web Share 分享。
- 手机固定视口、多点触控、桌面键鼠操作。

人物档案、每日最佳和图鉴默认保存在当前浏览器的 localStorage，不是云账号。公开全球名次需要后续服务端成绩校验；双人房间已使用 Cloudflare Workers + Durable Objects 权威模拟。

## 本地运行

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

打开 `http://127.0.0.1:8000/`。调试参数 `?debug=1` 提供 `window.__training`，双人页提供 `window.__coop`。

## 主要数据与文档

- `GAME_DESIGN.md`：当前实装规则与数值基准，修改玩法时同步更新。
- `characters.js` / `character-rules.js`：人物配置与技能规则。
- `maps.js` / `game.js`：地图、敌人、波次、升级与存档。
- `archive-data.js`：原始 300 条人物档案，由 `tools/import_archive.py` 导入。
- `live-data.js` / `live-systems.js`：图鉴、每日协议、种子与分享。
- `worker/index.js` / `shared/coop-core.js`：双人房间与权威战斗模拟。

前端通过 GitHub Pages 部署；仅修改单人或静态页面时无需重新部署 Cloudflare Worker。
