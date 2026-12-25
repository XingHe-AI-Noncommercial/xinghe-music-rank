-- 在线库新增发布时间列（已部署的 D1 需执行；全新库 0001 已含该列）
ALTER TABLE tracks ADD COLUMN published_at TEXT;
