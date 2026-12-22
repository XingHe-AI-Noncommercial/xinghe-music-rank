-- 星河音浪榜 · 数据库重校准（可选、破坏性）
-- 用途：若目标 D1 数据库来自旧版/已删除的部署，表结构不一致，`0001_init.sql` 的
--       CREATE TABLE IF NOT EXISTS 不会改动已有表，可能导致列缺失。请先执行本脚本
--       清空旧表，再重新执行 `migrations/0001_init.sql` 即可得到全新校准后的库。
-- ⚠️ 本脚本会删除全部业务数据（tracks / votes / ip_bans / announcements / inbox /
--       birthdays / settings / access_logs），仅在你确定要「重新校准」时执行。
DROP TABLE IF EXISTS tracks;
DROP TABLE IF EXISTS votes;
DROP TABLE IF EXISTS ip_bans;
DROP TABLE IF EXISTS announcements;
DROP TABLE IF EXISTS inbox;
DROP TABLE IF EXISTS birthdays;
DROP TABLE IF EXISTS settings;
DROP TABLE IF EXISTS access_logs;
-- 清掉 wrangler 的迁移记录，让 0001 可以重新从头应用（可选，若用 d1 migrations apply）
DROP TABLE IF EXISTS _wrangler_migrations;
