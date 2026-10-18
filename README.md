# Cloudflare 测速 IP 模糊 / Blur IP on Cloudflare Speed Test

自动模糊 [Cloudflare Speed Test](https://speed.cloudflare.com/) 上的 IPv4 和 IPv6 地址，支持动态页面更新，方便截图、录屏和直播时遮挡 IP。

Automatically blur IPv4 and IPv6 addresses on [Cloudflare Speed Test](https://speed.cloudflare.com/), including dynamically updated content. Useful for screenshots, screen recordings, and livestreams.

[中文说明](#中文说明) · [English](#english)

## 中文说明

### 安装

1. 在浏览器中安装 Tampermonkey。
2. 点击 **[安装脚本](https://raw.githubusercontent.com/Chen017/cloudflare-speedtest-blur-ip/main/cloudflare-speedtest-blur-ip.user.js)**，在 Tampermonkey 中确认安装。
3. 打开或刷新 `https://speed.cloudflare.com/`，右侧 `Your IP address` 的地址会自动模糊，无需配置。

如果浏览器仅显示代码，可以新建一个 Tampermonkey 脚本，用本仓库 `.user.js` 文件的全部内容替换默认代码，然后保存。

### 功能

- 支持 IPv4 和 IPv6，包括压缩 IPv6、IPv4-mapped IPv6 和带 zone ID 的 IPv6。
- 在页面加载早期（`document-start`）注入样式，直接匹配当前页面的 Cloudflare Radar IP 链接，不依赖生成的 CSS 类名。
- 自动处理新增节点、文本更新和元素替换，不重写 React 管理的文本节点。
- 只对含 IP 的直接文本父元素添加模糊，不因后代中存在 IP 而模糊整个结果面板。同一文本节点若同时含有标签和 IP，其父元素会整体模糊。
- 禁用模糊元素的鼠标交互和文本选择，没有悬停显示功能。编辑区、脚本和样式中的文本不会被扫描。
- 仅匹配 `https://speed.cloudflare.com/*`，不在 iframe 中运行。
- 无额外用户脚本权限或外部依赖，脚本本身不发送网络请求，不收集或上传数据。

### 隐私说明与限制

本脚本仅提供**视觉模糊**。IP 地址仍存在于页面 DOM、链接和站点请求中，可通过开发者工具读取。它不会改变真实网络 IP，也不会阻止 Cloudflare 获取 IP。

iframe、Shadow DOM、canvas 和被拆成多个元素的 IP 不在文本扫描范围内。网站布局变化可能需要脚本适配。

### 测试

需要 Node.js 和 Playwright：

```sh
npm install
npx playwright install chromium
npm test
npm run test:live
```

可通过环境变量 `PLAYWRIGHT_CHANNEL=msedge` 使用已安装的 Microsoft Edge。

`npm test` 使用模拟页面运行 11 项浏览器检查，包括当前 Radar 链接结构、IPv4 / IPv6、无效地址、动态替换、文本节点更新、编辑区排除、样式恢复、重复执行和 500 个节点的批量更新。

`npm run test:live` 另外在真实 Cloudflare 页面加载时注入同一脚本，验证 IP 链接的计算样式为 `blur(10px)`、鼠标交互关闭，以及刷新后仍保持模糊。2026-10-18 的验证共通过 13 项检查。

真实页面测试使用独立的临时浏览器环境进行脚本注入，并非 Tampermonkey 扩展安装测试。当时 Cloudflare 验证使 START 按钮暂时不可用，因此没有验证完整测速完成流程。测试不会自动处理验证，也不会主动运行带宽测速。

本地测试产物保存在被 Git 忽略的 `test-results/` 中；截图生成前会将 IP 替换为文档示例地址。不要上传真实 IP、原始页面快照或网络日志。

### 问题反馈

请通过 [GitHub Issues](https://github.com/Chen017/cloudflare-speedtest-blur-ip/issues) 反馈问题。附上截图或日志前，请先遮挡 IP 等个人信息。

## English

### Installation

1. Install Tampermonkey in your browser.
2. Click **[Install script](https://raw.githubusercontent.com/Chen017/cloudflare-speedtest-blur-ip/main/cloudflare-speedtest-blur-ip.user.js)** and confirm the installation in Tampermonkey.
3. Open or refresh `https://speed.cloudflare.com/`. The address beside `Your IP address` will be blurred automatically. No configuration is required.

If your browser only displays the source code, create a new Tampermonkey script, replace the default code with the complete contents of this repository's `.user.js` file, and save it.

### Features

- Supports IPv4 and IPv6, including compressed IPv6, IPv4-mapped IPv6, and IPv6 with zone IDs.
- Injects styles early during page loading (`document-start`) and directly targets the current site's Cloudflare Radar IP links without relying on generated CSS class names.
- Handles inserted nodes, text updates, and element replacements without rewriting text nodes managed by React.
- Blurs the direct parent of text containing an IP rather than an entire results panel merely because a descendant contains an IP. If a single text node contains both a label and an IP, its parent is blurred as a whole.
- Disables pointer interaction and text selection on blurred elements, with no hover-to-reveal behavior. Text inside editors, scripts, and styles is excluded from scanning.
- Runs only on `https://speed.cloudflare.com/*` and does not run inside iframes.
- No additional userscript permissions or external dependencies. The script itself makes no network requests and does not collect or upload data.

### Privacy and limitations

This script provides **visual blurring only**. IP addresses remain in the page DOM, links, and site requests and can be read through developer tools. It does not change your public IP address or prevent Cloudflare from obtaining it.

Text scanning does not cover iframes, Shadow DOM, canvas, or IP addresses split across multiple elements. Future website layout changes may require script updates.

### Testing

Requires Node.js and Playwright:

```sh
npm install
npx playwright install chromium
npm test
npm run test:live
```

Set the environment variable `PLAYWRIGHT_CHANNEL=msedge` to use an installed copy of Microsoft Edge.

`npm test` runs 11 browser checks against a fixture page, covering the current Radar link markup, IPv4 / IPv6, invalid addresses, element replacements, text updates, editor exclusions, stylesheet recovery, duplicate execution, and a batch of 500 inserted nodes.

`npm run test:live` also injects the same script when the real Cloudflare page loads. It verifies that the IP link's computed filter is `blur(10px)`, pointer interaction is disabled, and the blur persists after reloading. Verification on 2026-10-18 passed all 13 checks.

Live checks use script injection in a separate temporary browser environment, rather than testing installation through the Tampermonkey extension. Cloudflare verification temporarily disabled the START button during that run, so the complete speed test flow was not verified. Tests do not automatically solve verification challenges or start bandwidth measurements.

Local test artifacts are stored in the Git-ignored `test-results/` directory. Before screenshots are captured, IP addresses are replaced with documentation example addresses. Do not upload real IP addresses, raw page snapshots, or network logs.

### Feedback

Report problems through [GitHub Issues](https://github.com/Chen017/cloudflare-speedtest-blur-ip/issues). Redact IP addresses and other personal information before attaching screenshots or logs.

## 许可证 / License

[MIT](LICENSE)
