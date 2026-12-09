CREATE DATABASE IF NOT EXISTS rezervari_pensiune
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE rezervari_pensiune;

CREATE TABLE IF NOT EXISTS rooms (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(1000) NULL,
  capacity TINYINT UNSIGNED NOT NULL,
  price_per_night DECIMAL(10, 2) NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT chk_rooms_capacity CHECK (capacity BETWEEN 1 AND 20),
  CONSTRAINT chk_rooms_price CHECK (price_per_night > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS availability_periods (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  room_id INT UNSIGNED NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  label VARCHAR(100) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_availability_id_room (id, room_id),
  KEY idx_availability_room_dates (room_id, start_date, end_date),
  CONSTRAINT fk_availability_room
    FOREIGN KEY (room_id) REFERENCES rooms (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT chk_availability_dates CHECK (end_date > start_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reservations (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  room_id INT UNSIGNED NOT NULL,
  availability_period_id INT UNSIGNED NOT NULL,
  guest_name VARCHAR(120) NOT NULL,
  email VARCHAR(254) NOT NULL,
  guest_count TINYINT UNSIGNED NOT NULL,
  check_in DATE NOT NULL,
  check_out DATE NOT NULL,
  status ENUM('confirmed', 'cancelled') NOT NULL DEFAULT 'confirmed',
  notes VARCHAR(1000) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_reservations_room_dates_status (room_id, status, check_in, check_out),
  KEY idx_reservations_period (availability_period_id),
  CONSTRAINT fk_reservations_room_period
    FOREIGN KEY (availability_period_id, room_id)
    REFERENCES availability_periods (id, room_id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT chk_reservations_guest_count CHECK (guest_count BETWEEN 1 AND 20),
  CONSTRAINT chk_reservations_dates CHECK (check_out > check_in)
) ENGINE=InnoDB;
