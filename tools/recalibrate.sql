-- 星河音浪榜 · 数据库重校准（一次粘贴即可）
-- 适用：目标 D1 已存在旧版表结构（会报 no such column: period 等错误）。
-- 做法：先清空旧表，再全量重建，无需再单独跑 migrations/0001_init.sql。
-- ⚠️ 破坏性：会删除 tracks / votes / ip_bans / announcements / inbox /
--       birthdays / settings / access_logs 的全部数据。全新数据库请改用
--       migrations/0001_init.sql，不要用本文件。
-- 本文件由 reset_recalibrate.sql + 0001_init.sql 生成；0001 变更后请重新生成。

DROP TABLE IF EXISTS tracks;
DROP TABLE IF EXISTS votes;
DROP TABLE IF EXISTS ip_bans;
DROP TABLE IF EXISTS announcements;
DROP TABLE IF EXISTS inbox;
DROP TABLE IF EXISTS birthdays;
DROP TABLE IF EXISTS settings;
DROP TABLE IF EXISTS access_logs;
DROP TABLE IF EXISTS _wrangler_migrations;

-- 星河音浪榜 · 精简版 —— 全量初始结构（0001）
-- 每两周（双周周一 00:00 北京时间）重置一次周期
CREATE TABLE IF NOT EXISTS tracks (
  id            TEXT PRIMARY KEY,
  bv            TEXT NOT NULL,
  author        TEXT NOT NULL,
  title         TEXT NOT NULL,
  cover         TEXT,
  url           TEXT,
  owner_ip      TEXT,
  status        TEXT NOT NULL DEFAULT 'pending',
  reject_reason TEXT,
  score         INTEGER NOT NULL DEFAULT 0,
  likes         INTEGER NOT NULL DEFAULT 0,
  plays         INTEGER NOT NULL DEFAULT 0,
  period        TEXT NOT NULL,
  created_at    TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS votes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  track_id   TEXT NOT NULL,
  voter_ip   TEXT NOT NULL,
  vtype      TEXT NOT NULL,
  points     INTEGER NOT NULL DEFAULT 1,
  period     TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ip_bans (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  ip         TEXT NOT NULL,
  until      TEXT,
  reason     TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS announcements (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  content    TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS inbox (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  ip         TEXT NOT NULL,
  title      TEXT,
  body       TEXT,
  read       INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS birthdays (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  message    TEXT,
  style      TEXT NOT NULL DEFAULT 'classic',
  colors     TEXT,
  date       TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT
);
CREATE TABLE IF NOT EXISTS access_logs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  ip         TEXT,
  ua         TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tracks_period   ON tracks(period, status);
CREATE INDEX IF NOT EXISTS idx_tracks_status   ON tracks(status);
CREATE INDEX IF NOT EXISTS idx_tracks_owner_ip ON tracks(owner_ip, created_at);
CREATE INDEX IF NOT EXISTS idx_votes_track     ON votes(track_id, id);
CREATE INDEX IF NOT EXISTS idx_votes_period    ON votes(period, track_id);
CREATE INDEX IF NOT EXISTS idx_votes_ip        ON votes(period, voter_ip, vtype);
CREATE INDEX IF NOT EXISTS idx_inbox_ip        ON inbox(ip);
CREATE INDEX IF NOT EXISTS idx_ipbans_ip       ON ip_bans(ip);
CREATE INDEX IF NOT EXISTS idx_access_ip       ON access_logs(ip);
INSERT OR IGNORE INTO settings(key,value) VALUES('maintenance','0'),('vote_open','1'),('admin_qq','3943331485'),('contact_email','xinghe-ai@outlook.com');
