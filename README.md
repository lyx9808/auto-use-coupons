# 链动小铺优惠券批量下单助手

一个本地运行的 Web 工具，用于在链动小铺商品页批量尝试优惠券并创建待支付订单。前端负责录入商品地址、优惠券池、联系方式和订单数量，后端通过 Playwright 调起本机 Chrome/Edge 执行自动化操作。

> 本项目只自动推进到待支付/收银台相关页面，不会自动支付，也不会绕过登录、验证码、安全验证或平台风控。

## 功能

- 输入链动小铺商品地址后自动打开商品页。
- 支持粘贴多行优惠券池，例如从表格复制出的“券码 / 未使用 / 否 / -”格式。
- 自动提取券码，并忽略 `未使用`、`否`、`-` 等状态列。
- 支持设置创建订单数，例如粘贴 20 张券，只创建 10 个订单。
- 一个订单只使用一张优惠券。
- 遇到优惠券已使用、无效、失效或不可用时，自动跳过并尝试下一张。
- 成功创建的订单停留在待支付页面，浏览器窗口保留给用户手动支付。
- 提供 Windows 一键启动脚本 `start.bat`。

## 环境要求

- Windows
- Node.js 18+，推荐 Node.js 22
- npm
- 本机已安装 Chrome 或 Edge

如果机器没有 Chrome/Edge，可以安装 Playwright 自带 Chromium：

```powershell
npx playwright install chromium
```

## 快速启动

### 方式一：双击启动

直接双击项目根目录下的：

```text
start.bat
```

脚本会自动：

- 检查 Node.js 和 npm
- 缺少 `node_modules` 时执行 `npm install`
- 启动本地服务
- 打开 `http://127.0.0.1:5173/`

### 方式二：命令行启动

```powershell
npm install
npm run dev
```

然后访问：

```text
http://127.0.0.1:5173/
```

## 使用方式

1. 填写链动小铺商品地址。
2. 勾选“使用优惠券”。
3. 将优惠券池粘贴到多行输入框。
4. 填写“创建订单数”，例如优惠券池有 20 张，但只需要 10 个订单，就填 `10`。
5. 填写联系方式，用于订单查询或接收卡密。
6. 填写购买数量。
7. 点击“开始下单”。
8. 浏览器会自动打开并逐张尝试优惠券，成功订单会保留在待支付页面。

## 默认配置

可以在本地配置默认联系方式和安全码，前端打开后会自动填入空表单字段。

复制或编辑：

```text
config/defaults.local.json
```

格式：

```json
{
  "contact": "your-email@example.com",
  "securityCode": "your-security-code"
}
```

`config/defaults.local.json` 已加入 `.gitignore`，不会提交到 GitHub。仓库中只保留空的 `config/defaults.example.json` 作为示例。

优惠券池示例：

```text
7913502501
未使用
否
-
8845931186
未使用
否
-
1425870913
未使用
否
-
```

系统会提取为：

```text
7913502501
8845931186
1425870913
```

## 可用脚本

```powershell
npm run dev
```

启动前端 Vite 服务和后端 Express 服务。

```powershell
npm run build
```

执行 TypeScript 检查并构建前端产物。

```powershell
npm test
```

运行 Vitest 测试。

```powershell
npm start
```

仅启动后端服务，通常开发时使用 `npm run dev`。

## 项目结构

```text
.
├── src
│   ├── client
│   │   ├── app.tsx
│   │   ├── app.css
│   │   └── main.tsx
│   ├── server
│   │   ├── automation-plan.ts
│   │   ├── automation-runner.ts
│   │   ├── browser-profile.ts
│   │   ├── index.ts
│   │   ├── order-job-store.ts
│   │   └── page-detection.ts
│   └── shared
│       ├── order-job.ts
│       └── order-request.ts
├── tests
├── start.bat
├── package.json
└── vite.config.ts
```

## 自动化边界

工具会停止在以下情况：

- 检测到登录、验证码、安全验证或人机验证。
- 成功进入待支付/收银台相关页面。
- 页面结构无法识别，需要人工检查。
- 优惠券池耗尽但未达到目标订单数。

工具不会执行：

- 自动支付。
- 绕过验证码、安全验证或平台风控。
- 保存账号密码。

## 数据和缓存

- `.browser-profile/` 用于保存本地浏览器 profile，已被 `.gitignore` 忽略。
- `node_modules/`、`dist/`、日志文件已被 `.gitignore` 忽略。
- 提交到 GitHub 前不应包含真实优惠券、账号、联系方式或浏览器缓存。

## 常见问题

### 浏览器无法启动

确认本机已安装 Chrome 或 Edge。也可以运行：

```powershell
npx playwright install chromium
```

### 页面停在等待人工

通常说明页面出现登录、验证码、安全验证，或当前页面结构没有被自动化识别。浏览器窗口会保留，方便手动处理或截图排查。

### 优惠券数量足够但订单数不够

可能部分优惠券已经使用、失效或不可用。工具会跳过这些券并继续尝试下一张，最终日志会显示创建数量和跳过数量。

## 开发验证

当前项目已有测试覆盖：

- 优惠券池解析
- 请求参数校验
- 批量自动化计划
- 浏览器 profile 路径
- 页面状态检测
- 任务状态存储

提交前建议运行：

```powershell
npm test
npm run build
npm audit --omit=dev
```
