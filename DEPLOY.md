# 部署（Cloudflare Pages + D1）

1. 新建 Cloudflare Pages 项目，连接本仓库。
2. 构建设置：Framework `None`，Build command 留空，Build output `public`。
3. 新建 D1 数据库，绑定到 Pages 项目，绑定变量名 `DB`。
4. 首次建库：在 D1 Console 执行 `migrations/0001_init.sql`（全量结构 + 索引 + 默认设置）。
5. 无需任何环境变量/Secrets：管理员密码在**首次登录 `/dev.html` 时自动写入数据库**
   （`settings.__admin_password`），会话签名密钥首次登录自动生成（`settings.__session_secret`）。
6. 部署后访问 `https://<project>.pages.dev`；开发者后台 `/dev.html` 首次登录即设置管理员密码。

# 迁移
- `0001_init.sql`：全量初始结构（8 张表 + 8 个索引 + 默认设置），**本项目的当前最新结构**。
  全新数据库只需执行这一个文件。
- 后续版本若改结构，再新增 `0002_xxx.sql`、`0003_xxx.sql` 按序号依次执行。

# 重新校准数据库（可选）
若目标 D1 数据库来自旧版部署，表结构与本仓库不一致（`CREATE TABLE IF NOT EXISTS` 不会改动已有表，
通常报 `no such column: period`），请在 D1 Console 执行 **`tools/recalibrate.sql`**（一次粘贴即可：
先清空旧表再全量重建）。若只想清空、稍后再单独跑 `0001`，可用 `tools/reset_recalibrate.sql`。
⚠️ 两者都会删除全部业务数据（投稿、投票、封禁、公告、收件箱、生日、设置、访问日志）。
全新数据库不需要这一步，直接用 `0001`。

# 常用运维
- 维护模式：`/dev.html` → 站点工具 → 维护开关。开启后游客访问任意页面返回 403，
  仅管理员会话可继续操作（便于后台关闭维护）。
- 封禁/解封：`/dev.html` → IP 封禁。「时效」选「永久」为永久封禁；「解封」会删除该 IP 的全部封禁记录。
- 榜单重置：无需人工干预，每两周周一 00:00（北京时间）自动进入新周期。
