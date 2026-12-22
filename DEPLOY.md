# 部署（Cloudflare Pages + D1）

1. 新建 Cloudflare Pages 项目，连接本仓库。
2. 构建设置：Framework `None`，Build command 留空，Build output `public`。
3. 新建 D1 数据库，绑定到 Pages 项目，绑定变量名 `DB`。
4. Secrets 配置：
   - `ADMIN_PASSWORD`：开发者后台登录密码
   - `ADMIN_SESSION_SECRET`：会话签名密钥（任意长随机串）
5. 首次建库：在 D1 Console 执行 `migrations/0001_init.sql`（全量结构）。
6. 部署后访问 `https://<project>.pages.dev` 即可。

# 迁移
- 0001：全量初始结构（表 + 索引 + 默认设置），新库直接跑它。
- 后续版本新增迁移文件按 0002、0003… 顺序执行。
