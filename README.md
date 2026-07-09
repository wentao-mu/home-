# 车辆检测线流水管理系统

一个面向真实内部使用的流水管理网页：

- 员工手机端快速录入小车、黄牌、摩托车、三轮车检测收入
- 综检作为 350 元附加收入，勾选后必须填写社会运营车辆号码
- 支出单独记录，管理员后台查看理论现金余额、每日/月度变化、检测数量和分类支出
- 独立桌面版使用 SQLite 本地数据库，不依赖 Docker
- 统一按 `Asia/Shanghai` 统计日期

## 技术栈

- Next.js App Router
- TypeScript
- Tailwind CSS
- Electron
- SQLite
- Supabase PostgreSQL 开发/旧本地模式

## 独立安装包

已生成 macOS arm64 安装包：

```text
release/车辆检测线流水-0.1.0-arm64.dmg
release/mac-arm64/车辆检测线流水.app
```

已生成 Windows x64 安装包：

```text
release/车辆检测线流水 Setup 0.1.0.exe
release/车辆检测线流水-Windows-x64.zip
release/win-unpacked/车辆检测线流水.exe
```

使用方式：

1. 双击 `release/车辆检测线流水-0.1.0-arm64.dmg`。
2. 把 `车辆检测线流水.app` 拖到 Applications。
3. 第一次打开如果被 macOS 拦截，就右键 App，再点“打开”。

独立版不需要 Docker，不需要 Supabase 本地服务。数据保存在 macOS 应用数据目录：

```text
~/Library/Application Support/车辆检测线流水/
```

Windows 独立版数据保存在：

```text
%APPDATA%\车辆检测线流水\
```

默认管理员账号：

```text
邮箱：admin@example.com
密码：Admin123456!
```

重新生成安装包：

```bash
npm run desktop:dmg
```

重新生成 Windows 安装包：

```bash
npm run desktop:win
```

生成可直接运行的 `.app` 目录：

```bash
npm run desktop:pack
```

## 开发模式

```bash
npm install
cp .env.example .env.local
npm run dev
```

`.env.local` 需要填写：

```bash
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
```

当前本机已经配置了本地 Supabase：

```bash
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
```

本地管理员账号：

```text
邮箱：admin@example.com
密码：Admin123456!
```

本地 Supabase Studio：

```text
http://127.0.0.1:54323
```

如果以后重启电脑，需要先启动 Docker Desktop，然后运行：

```bash
npx supabase start
npm run dev -- --port 3000
```

## 数据库初始化

1. 在 Supabase 项目中执行 `supabase/migrations/001_initial_schema.sql`。
2. 在 Supabase Auth 中创建用户。
3. 在 SQL Editor 中给第一个管理员创建 profile：

```sql
insert into public.profiles (id, full_name, role, active)
values ('这里填写 auth.users.id', '管理员姓名', 'admin', true);
```

后续管理员可以直接维护 profiles 表中的角色。

## 关键业务规则

- 理论现金余额 = 期初现金 + 累计现金收入 - 累计现金支出。
- 小车 400、黄牌 600、摩托车 150、三轮车 180 会生成检测记录和对应收入流水。
- 勾选综检会额外生成一条 350 元综检收入流水。
- 综检必须填写社会运营车辆号码，号码会记录在流水备注里。
- 支出不混在首页录入，统一从支出页记录。

## 设计基准

设计概念图保存在 `docs/design-concept.png`，实现以手机录入和桌面后台两个核心表面为基准。
