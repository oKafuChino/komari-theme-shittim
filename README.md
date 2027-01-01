# komari-theme-shittim

面向 [Komari](https://github.com/komari-monitor/komari) 探针监控系统的自定义主题仓库。

参考文档：[Komari 主题开发指南](https://www.komari.wiki/dev/theme)

## 目录结构

```text
komari-theme-shittim/
├── .github/workflows/       # CI 检查与 Release 自动打包工作流
├── scripts/
│   ├── validate-theme.mjs   # 校验 komari-theme.json 与 dist/ 结构
│   └── pack.mjs             # 跨平台打包主题 ZIP 并生成 SHA-256
├── src/
│   ├── api/                 # Komari REST / RPC2 / WebSocket 客户端与 Mock 数据
│   ├── components/          # UI 组件
│   ├── hooks/               # 数据拉取与实时订阅 Hook
│   ├── types/               # TypeScript 类型定义
│   ├── utils/               # 字节、速率、运行时长等格式化工具
│   ├── App.tsx              # 主题入口组件（支持网格/表格视图）
│   └── main.tsx
├── komari-theme.json        # Komari 主题清单与后台托管配置
├── vite.config.ts           # Vite 构建与 Komari Origin 代理配置
└── .env.example             # 本地联调环境变量示例
```

## 本地开发

1. 安装依赖：

   ```bash
   npm install
   ```

2. （可选）配置本地/测试 Komari 实例地址：

   ```bash
   cp .env.example .env
   # 编辑 .env 中的 KOMARI_ORIGIN=http://你的Komari地址:25774
   ```

   > Vite 代理已自动重写 HTTP 与 WebSocket 请求的 `Origin` 请求头，以兼容 Komari 后端的 `OriginMatchesHost` 校验。

3. 启动开发服务器：

   ```bash
   npm run dev
   ```

   如果未连接 Komari 后端，开发模式下会自动回退到内置 Mock 节点数据以便预览界面；也可以在 `.env` 中设置 `VITE_USE_MOCK=true` 强制使用 Mock 数据。

## 本地真实 Komari 预览（含 24 个仿真节点与 3 个测速点）

本项目已支持在本地运行真实 `komari` 1.7.1 服务端（存放于被 `.gitignore` 忽略的 `.local/komari/`）并配合 `scripts/sim-nodes.mjs`（Agent v2 JSON-RPC 2.0 协议）模拟 20 台在线节点、4 台离线节点与 3 个 Ping 测速点（`上海电信` / `北京联通` / `广州移动`）：

```bash
# 启动 Komari 服务端（端口 25774）
cd .local/komari && ./komari.exe server -l 127.0.0.1:25774 -d ./data/komari.db

# 另开终端：启动仿真节点（自动响应 agent.ping 测速任务）
npm run sim:nodes

# 可选：模拟某个节点离线
node scripts/sim-nodes.mjs --offline=Frankfurt-Storage-01
```

## 校验与打包

```bash
npm run typecheck   # TypeScript 类型检查
npm run build       # 构建静态资源到 dist/
npm run validate    # 校验 komari-theme.json 与构建产物
npm run pack        # 执行 build + validate 并输出 ZIP 到 release/
```

生成的 ZIP 包结构符合 Komari 安装规范：

```text
komari-theme-shittim-v0.1.0.zip
├── komari-theme.json
├── preview.png          # 若已配置本地 preview 图片
└── dist/
    ├── index.html
    └── assets/...
```

## 安装与发布

- **手动安装**：在 Komari 后台「主题」管理页面上传 `release/` 中生成的 `.zip` 包。
- **自动发布**：同步更新 `package.json` 与 `komari-theme.json` 的 `version`，推送 `vX.Y.Z` 标签即可触发 GitHub Actions 自动构建、打包、计算 SHA-256 并创建 Release。
- **上架主题市场**：添加 `preview.png` 并在 `komari-theme.json` 中补全 `url` 与 `preview` 字段后，可向 `komari-monitor/theme-market` 提交收录。

## License

[MIT](./LICENSE)
