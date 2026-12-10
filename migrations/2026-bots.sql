-- ---------------------------------------------------------------------------
-- Bots de serveur : crees et publies par les utilisateurs, valides par un
-- administrateur, puis ajoutes a un serveur par ceux qui ont la permission
-- MANAGE_BOTS (1 << 15). Les membres les utilisent avec une commande
-- /<command> (permission USE_BOTS, 1 << 16).
--
-- Un bot = un code JavaScript (fonction `run(input, ctx)`) execute dans un
-- bac a sable (voir lib/botRunner.js), un type d'entree et un type de sortie.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS bot (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ownerId INT UNSIGNED NOT NULL,
  name VARCHAR(40) NOT NULL,
  command VARCHAR(24) NOT NULL,
  description VARCHAR(500) NOT NULL,
  inputType ENUM('text','url','number') NOT NULL DEFAULT 'text',
  outputType ENUM('text','image','audio','video','embed') NOT NULL DEFAULT 'text',
  code MEDIUMTEXT NOT NULL,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  reviewNote VARCHAR(300) DEFAULT NULL,
  reviewedBy INT UNSIGNED DEFAULT NULL,
  reviewedAt DATETIME DEFAULT NULL,
  ratingSum INT UNSIGNED NOT NULL DEFAULT 0,
  ratingCount INT UNSIGNED NOT NULL DEFAULT 0,
  installsCount INT UNSIGNED NOT NULL DEFAULT 0,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_bot_command (command),
  KEY idx_bot_owner (ownerId),
  KEY idx_bot_status (status, createdAt),
  CONSTRAINT fk_bot_owner FOREIGN KEY (ownerId) REFERENCES user(id) ON DELETE CASCADE,
  CONSTRAINT fk_bot_reviewer FOREIGN KEY (reviewedBy) REFERENCES user(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Notes (etoiles) laissees par les utilisateurs : une seule par personne et par bot.
CREATE TABLE IF NOT EXISTS botReview (
  botId INT UNSIGNED NOT NULL,
  userId INT UNSIGNED NOT NULL,
  stars TINYINT UNSIGNED NOT NULL,
  comment VARCHAR(300) DEFAULT NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (botId, userId),
  KEY idx_botReview_user (userId),
  CONSTRAINT fk_botReview_bot FOREIGN KEY (botId) REFERENCES bot(id) ON DELETE CASCADE,
  CONSTRAINT fk_botReview_user FOREIGN KEY (userId) REFERENCES user(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Bots integres a un serveur.
CREATE TABLE IF NOT EXISTS guildBot (
  guildId INT UNSIGNED NOT NULL,
  botId INT UNSIGNED NOT NULL,
  addedBy INT UNSIGNED DEFAULT NULL,
  addedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (guildId, botId),
  KEY idx_guildBot_bot (botId),
  CONSTRAINT fk_guildBot_guild FOREIGN KEY (guildId) REFERENCES guild(id) ON DELETE CASCADE,
  CONSTRAINT fk_guildBot_bot FOREIGN KEY (botId) REFERENCES bot(id) ON DELETE CASCADE,
  CONSTRAINT fk_guildBot_user FOREIGN KEY (addedBy) REFERENCES user(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Reponses de bot dans un salon textuel : `senderId` reste l'utilisateur qui a
-- lance la commande ; `botId` / `botOutput` (JSON : kind, url, title, botName)
-- indiquent que le message est affiche comme venant du bot.
ALTER TABLE guildMessage
  ADD COLUMN botId INT UNSIGNED DEFAULT NULL,
  ADD COLUMN botOutput TEXT DEFAULT NULL,
  ADD KEY idx_guildMessage_bot (botId),
  ADD CONSTRAINT fk_guildMessage_bot FOREIGN KEY (botId) REFERENCES bot(id) ON DELETE SET NULL;

-- Nouvelles permissions : USE_BOTS (1 << 16 = 65536) est accordee par defaut au
-- role @everyone des serveurs existants (les nouveaux serveurs l'ont deja).
-- MANAGE_BOTS (1 << 15) reste reservee aux roles qui la recoivent.
UPDATE guildRole SET permissions = permissions | 65536 WHERE isDefault = 1;
