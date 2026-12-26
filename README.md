# 钥册 Keyfolio

面向 **Windows 桌面端**的本地优先账号与 AI 订阅管理应用，基于 **Tauri 2.0（React 19 + TypeScript + Rust）** 构建，聚焦轻量、离线零知识加密与清晰精致的桌面交互体验（当前币种：CNY）。

## 原型预览

- `images/钥册订阅管理总览-3.png` — 总览页（月度预算进度、近半年支出趋势、即将续费、常用账号脱敏）
- `images/钥册账号库与订阅详情-1.png` — 账号库与详情（多账号管理、分类筛选、一键复制、关联订阅）
- `images/AI订阅管理面板-2.png` — AI 订阅面板（顶部汇总、自动/手动续费筛选、编辑表单）

## 技术栈

- **桌面端容器**：Tauri 2.0（Windows WebView2）
- **前端**：React 19 + TypeScript + Vite + Tailwind CSS v4 + Zustand + Lucide Icons
- **后端**：Rust + SQLite（`rusqlite` bundled）
- **本地加密**：`Argon2id`（密钥派生）+ `AES-256-GCM`（字段/DEK 认证加密）+ `zeroize`（内存自动清零）

## 当前进度

- [x] **阶段一：工程底座与本地加密引擎**（已完成并验证桌面端 Release 运行）
  - Tauri 2.0 + React 项目骨架与 Design Tokens 主界面框架
  - SQLite 表结构迁移与 `Argon2id + AES-256-GCM` 加密引擎（含单元测试）
  - 首次初始化主密码、解锁与一键锁屏闭环
- [ ] **阶段二：账号库与 AI 订阅模块**
- [ ] **阶段三：总览看板、续费日历、费用分析与原生提醒**
- [ ] **阶段四：设置页、`.keyfolio` 加密备份导入与安装包构建**

## 开发与构建

```bash
# 安装前端依赖
npm install

# 仅在浏览器预览 UI（使用临时模拟状态）
npm run dev

# 启动 Tauri 桌面端开发模式（需本地安装 Rust 工具链）
npx tauri dev

# 运行 Rust 加密引擎单元测试
cd src-tauri && cargo test --lib

# 构建独立 Release 可执行文件
npx tauri build --no-bundle
```

> **Windows 编译提示**：若项目所在目录包含中文字符且使用 MinGW（`x86_64-pc-windows-gnu`）工具链，`ld.exe` / `windres.exe` 可能无法解析非 ASCII 路径。建议在英文路径下构建，或通过 `src-tauri/.cargo/config.toml` 将 `target-dir` 指向纯英文路径。

## 安全说明

- 所有敏感凭证与加密密钥均仅在本地处理，锁定保险库后 Rust 端立即调用 `zeroize` 擦除内存中的 DEK。
- 仓库 `.gitignore` 已排除本地 SQLite 数据库（`*.db`）、加密备份包（`*.keyfolio`）、快捷方式（`*.lnk`）与本机 `.cargo/config.toml`。

## 文档

详见 [docs/开发方案.md](docs/开发方案.md)。
