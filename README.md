# Blur IP on Cloudflare Speed Test

在 [Cloudflare Speed Test](https://speed.cloudflare.com/) 上自动模糊 IP 地址的油猴脚本，支持 IPv4、IPv6 和动态页面更新。

## 安装

1. 在浏览器中安装 Tampermonkey。
2. 点击 **[安装脚本](https://raw.githubusercontent.com/Chen017/cloudflare-speedtest-blur-ip/main/cloudflare-speedtest-blur-ip.user.js)**，在 Tampermonkey 中确认安装。
3. 打开或刷新 `https://speed.cloudflare.com/`，右侧 `Your IP address` 的地址会被模糊。

如果浏览器仅显示代码，可以新建一个 Tampermonkey 脚本，用本仓库 `.user.js` 文件的全部内容替换默认代码，然后保存。

## 行为

- 仅匹配 `https://speed.cloudflare.com/*`，不在 iframe 中运行，无额外用户脚本权限、外部依赖或网络请求。
- `document-start` 注入样式，直接匹配当前页面的 Cloudflare Radar IP 链接，不依赖生成的 CSS 类名。
- 对普通文本中的有效 IPv4 / IPv6 地址补充检测，覆盖压缩 IPv6、IPv4-mapped IPv6 和带 zone ID 的 IPv6。
- `MutationObserver` 处理新增节点、文本节点更新和元素替换；不重写 React 管理的文本节点。
- 只对含 IP 的直接文本父元素添加模糊，不因后代中存在 IP 而模糊整个结果面板；同一文本节点若同时含有标签和 IP，其父元素会整体模糊。
- 模糊元素禁用鼠标交互与文本选择，没有悬停显示功能。编辑区、脚本和样式中的文本不会被扫描。

这是一种**视觉遮挡**。IP 仍存在于页面 DOM、链接和站点请求中，开发者工具仍可读取。它不会隐藏浏览器的真实网络 IP，也不会阻止 Cloudflare 获取 IP。本站以外的 iframe、Shadow DOM、canvas 和被拆成多个元素的 IP 不在文本扫描范围内。

## 测试

需要 Node.js 和 Playwright：

```sh
npm install
npx playwright install chromium
npm test
npm run test:live
```

可通过环境变量 `PLAYWRIGHT_CHANNEL=msedge` 使用已安装的 Microsoft Edge。

`npm test` 使用模拟页面运行 11 项浏览器检查，包括当前 Radar 链接结构、IPv4 / IPv6、无效地址、动态替换、文本节点更新、编辑区排除、样式恢复、重复执行和 500 个节点的批量更新。

`npm run test:live` 另外在真实 Cloudflare 页面加载时注入同一脚本，验证 IP 链接的计算样式为 `blur(10px)`、鼠标交互关闭，以及刷新后仍保持模糊。首次测试于 2026-10-18 通过，共 13 项检查。

真实页面测试使用独立的临时浏览器环境进行脚本注入，并非 Tampermonkey 扩展安装测试。Cloudflare 验证使 START 按钮暂时不可用，本次没有验证完整测速完成流程。测试不会自动处理验证，也不会主动运行带宽测速。

本地测试产物保存在被 Git 忽略的 `test-results/` 中；截图生成前会将 IP 替换为文档示例地址。不要上传真实 IP、原始页面快照或网络日志。

## License

[MIT](LICENSE)
