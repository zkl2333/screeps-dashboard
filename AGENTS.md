# Screeps Dashboard 协作规则

本仓库是通用、只读、自托管的 Screeps API 看板，不依赖任何特定 Bot 或 Memory schema。

## 安全边界

- Screeps Token 只允许存在于被忽略的 `.screeps.yml` 或容器只读挂载中。
- 浏览器 API 不得返回 Token、密码或完整私有 Memory。
- `ScreepsApiClient` 只允许 GET；禁止添加 Console、Memory/Segment 写入、Intent、市场写入或代码上传接口。
- `.screeps.yml`、`data/`、`dist/`、`artifacts/` 不得提交。

## 前端

- 使用 React + Vite + Tailwind CSS + shadcn/ui 风格本地组件。
- UI 必须组件化；禁止把页面写成巨型 HTML/JSX 文件。
- `components/ui/` 只放基础组件；业务组件放 `components/`，数据状态放 `hooks/`，API/格式化放 `lib/`。
- 本项目是 Monitor surface：优先数据密度、可扫读性和标准后台交互，避免营销 Hero、装饰性渐变、玻璃拟态和无意义大数字。
- 修改关键交互后运行 `npm run test:browser`，检查桌面、移动、详情与任意房查询。

## 后端

- 保持 config / Screeps API client / dashboard service / room summary / snapshot store / sampler / HTTP server 分层。
- 通用数据来自官方账号、Shard、room objects、room overview 等 API，不读取特定 Bot Memory。
- 新行为遵循 TDD，先写失败测试，再实现。

## 验证

```bash
npm run check
npm run test:browser
docker compose build
docker compose up -d
curl http://127.0.0.1:3100/api/health
```
