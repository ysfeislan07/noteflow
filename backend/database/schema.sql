CREATE DATABASE IF NOT EXISTS noteflow_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE noteflow_db;

CREATE TABLE IF NOT EXISTS notes (
  id VARCHAR(64) PRIMARY KEY,
  workspace_key VARCHAR(64) NOT NULL,
  folder VARCHAR(255) NOT NULL DEFAULT '',
  is_pinned TINYINT(1) NOT NULL DEFAULT 0,
  title VARCHAR(255) NOT NULL DEFAULT '',
  content LONGTEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_notes_workspace_key (workspace_key),
  INDEX idx_notes_workspace_folder (workspace_key, folder)
);
