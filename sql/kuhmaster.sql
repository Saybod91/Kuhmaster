-- Кухмастер. MySQL 8, utf8mb4.
-- Создай базу в панели и выполни этот файл в ней.
-- Колонка lead в кавычках: в MySQL 8 LEAD — имя оконной функции.

CREATE TABLE IF NOT EXISTS projects (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(80) NOT NULL,
  category VARCHAR(32) NOT NULL,
  title VARCHAR(160) NOT NULL,
  `lead` TEXT NOT NULL,
  cover VARCHAR(300) NOT NULL DEFAULT '',
  cover_alt VARCHAR(200) NOT NULL DEFAULT '',
  sort INT NOT NULL DEFAULT 0,
  published TINYINT(1) NOT NULL DEFAULT 0,
  placement VARCHAR(16) NOT NULL DEFAULT 'works',
  show_on_home TINYINT(1) NOT NULL DEFAULT 0,
  show_on_direction TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL DEFAULT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_projects_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS project_specs (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  project_id INT UNSIGNED NOT NULL,
  name VARCHAR(80) NOT NULL,
  value VARCHAR(500) NOT NULL,
  sort INT NOT NULL,
  PRIMARY KEY (id),
  KEY ix_project_specs_project (project_id, sort),
  CONSTRAINT fk_project_specs_project
    FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS project_photos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  project_id INT UNSIGNED NOT NULL,
  src VARCHAR(300) NOT NULL,
  alt VARCHAR(200) NOT NULL DEFAULT '',
  caption VARCHAR(200) NOT NULL DEFAULT '',
  sort INT NOT NULL,
  PRIMARY KEY (id),
  KEY ix_project_photos_project (project_id, sort),
  CONSTRAINT fk_project_photos_project
    FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS articles (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(80) NOT NULL,
  title VARCHAR(180) NOT NULL,
  `lead` TEXT NOT NULL,
  body MEDIUMTEXT NOT NULL,
  cover VARCHAR(300) NOT NULL DEFAULT '',
  cover_alt VARCHAR(200) NOT NULL DEFAULT '',
  published_on CHAR(10) NOT NULL DEFAULT '',
  published TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL DEFAULT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_articles_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
