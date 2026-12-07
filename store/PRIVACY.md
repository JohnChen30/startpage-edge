# 隐私政策 / Privacy Policy

**扩展 / Extension:** JohnChen聚合搜索起始页
**最后更新 / Last updated:** 2026-12-07

---

## 中文

本扩展（以下简称「本扩展」）尊重并保护你的隐私。本政策说明本扩展如何处理数据。

### 1. 我们不收集的信息
- 不收集、不存储、不上传任何可识别个人身份的信息。
- 不收集浏览历史、搜索历史或书签内容。
- 无账号体系、无遥测、无广告、无第三方分析 SDK。

### 2. 仅存于本地的数据
- 设置、快捷方式、分区、主题偏好：保存在浏览器 `chrome.storage`（同步/本地）。
- 自定义图标与壁纸缓存：保存在浏览器 IndexedDB，仅存于本设备。
- 卸载本扩展即清除上述本地数据。

### 3. 网络请求（仅功能性）
- **必应每日壁纸**：向 `www.bing.com` / `cn.bing.com` 请求壁纸列表与图片。
- **搜索引擎图标**：绝大多数图标以 SVG 形式随扩展包分发；仅少数引擎（如 DeepSeek、千问）在需要原图时向 `a.favicon.im` 请求 Logo，仅发送引擎域名，不含任何用户数据。
- **从链接导入图标**：仅当你主动在快捷方式菜单中选择该项时，扩展会访问你填写的图片地址以检查并显示图标；该地址由你提供，不会被发送给第三方，也不会附带你的个人信息。
- **搜索**：当你在本扩展中输入并搜索时，查询词会直接发送到你选择的搜索引擎网站，由该网站按其自身隐私政策处理。
- 以上请求均不包含可识别你身份的信息，也不用于追踪或画像。

### 4. 权限用途
- `bookmarks`：只读展示书签，绝不修改、删除或上传。
- `storage`：保存你的本地设置。
- `favicon`：通过浏览器本地接口显示站点图标。
- 主机权限 `bing.com` / `cn.bing.com`：仅用于获取必应每日壁纸。

### 5. 第三方共享
除上述功能性请求外，本扩展不与任何第三方共享数据，不集成广告或分析服务。

### 6. 儿童隐私
本扩展不面向儿童收集任何数据。

### 7. 政策变更
本政策的更新会发布在本页面，并同步更新顶部日期。

### 8. 联系方式
如有疑问，请通过 GitHub Issues 联系：
<https://github.com/JohnChen30/startpage-edge/issues>

---

## English

This extension ("the Extension") respects and protects your privacy. This policy explains how the Extension handles data.

### 1. Information We Do Not Collect
- We do not collect, store, or upload any personally identifiable information.
- We do not collect browsing history, search history, or bookmark contents.
- There is no account system, no telemetry, no advertising, and no third-party analytics SDK.

### 2. Data Stored Locally Only
- Settings, shortcuts, sections, and theme preferences are stored in `chrome.storage` (sync/local).
- Custom icons and wallpaper caches are stored in IndexedDB on your device only.
- Uninstalling the Extension removes this local data.

### 3. Network Requests (Functional Only)
- **Bing daily wallpaper**: requests the wallpaper list and images from `www.bing.com` / `cn.bing.com`.
- **Search-engine icons**: most icons are bundled as inline SVGs; only a few engines (such as DeepSeek and Qwen) fall back to `a.favicon.im` for their original logo, sending only the engine domain — no user data.
- **Import icon from link**: only when you explicitly choose this option in a shortcut menu does the Extension visit the image URL you entered to check and display it. The URL is provided by you and is never sent to a third party or accompanied by personal information.
- **Search**: when you search from the Extension, your query is sent directly to the search engine you selected, and is handled under that site's own privacy policy.
- None of these requests contain information that identifies you, and none are used for tracking or profiling.

### 4. Permission Usage
- `bookmarks`: read-only display of bookmarks; never modified, deleted, or uploaded.
- `storage`: stores your local settings.
- `favicon`: displays site icons via the browser's local API.
- Host permissions `bing.com` / `cn.bing.com`: used only to fetch Bing daily wallpaper.

### 5. Third-Party Sharing
Other than the functional requests above, the Extension does not share data with any third party and integrates no advertising or analytics services.

### 6. Children's Privacy
The Extension does not collect any data from children.

### 7. Changes
Updates to this policy will be posted on this page with a revised date.

### 8. Contact
For questions, please open an issue:
<https://github.com/JohnChen30/startpage-edge/issues>
