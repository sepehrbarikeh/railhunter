package postgres

import (
	"log"
	"os"
	"time"

	"railhunter/internal/config"
	"railhunter/internal/model"

	pgdriver "gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

// New opens PostgreSQL. cfg.URL is a DSN such as
// postgres://user:pass@host:5432/dbname?sslmode=disable
func New(cfg config.DatabaseConfig) (*gorm.DB, error) {
	db, err := gorm.Open(pgdriver.Open(cfg.URL), &gorm.Config{
		Logger: logger.New(
			log.New(os.Stdout, "\r\n", log.LstdFlags),
			logger.Config{
				SlowThreshold:             500 * time.Millisecond,
				LogLevel:                  logger.Warn,
				IgnoreRecordNotFoundError: true,
			},
		),
	})
	if err != nil {
		return nil, err
	}

	sqlDB, err := db.DB()
	if err != nil {
		return nil, err
	}

	open, idle := cfg.MaxOpenConns, cfg.MaxIdleConns
	if open <= 0 {
		open = 20
	}
	if idle <= 0 {
		idle = 5
	}
	if idle > open {
		idle = open
	}
	life, idleTime := cfg.ConnMaxLifetime, cfg.ConnMaxIdleTime
	if life <= 0 {
		life = 30 * time.Minute
	}
	if idleTime <= 0 {
		idleTime = 5 * time.Minute
	}
	sqlDB.SetMaxOpenConns(open)
	sqlDB.SetMaxIdleConns(idle)
	sqlDB.SetConnMaxLifetime(life)
	sqlDB.SetConnMaxIdleTime(idleTime)

	if err := sqlDB.Ping(); err != nil {
		return nil, err
	}
	return db, nil
}

func Migrate(db *gorm.DB) error {
	if err := db.AutoMigrate(
		&model.User{},
		&model.Company{},
		&model.Target{},
		&model.TargetPassenger{},
		&model.TargetCompany{},
		&model.RajaAccount{},
		&model.Notification{},
		&model.SavedPassenger{},
		&model.Station{},
	); err != nil {
		return err
	}

	if err := db.Exec(`CREATE TABLE IF NOT EXISTS bot_settings (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		shutdown_at TIMESTAMPTZ NULL,
		daily_off_time TEXT NULL,
		daily_on_time TEXT NULL,
		updated_at TIMESTAMPTZ NOT NULL
	)`).Error; err != nil {
		return err
	}
	if err := db.Exec("INSERT INTO bot_settings (id, updated_at) VALUES (1, ?) ON CONFLICT (id) DO NOTHING", time.Now()).Error; err != nil {
		return err
	}

	if err := db.Model(&model.Target{}).
		Where("status = ? AND payment_expires_at IS NULL", model.TargetReserved).
		Updates(map[string]any{"status": model.TargetCompleted, "payment_url": ""}).Error; err != nil {
		return err
	}
	return db.Where("type = ?", "CAPTCHA_REQUIRED").Delete(&model.Notification{}).Error
}
