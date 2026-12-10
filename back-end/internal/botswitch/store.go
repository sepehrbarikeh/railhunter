package botswitch

import (
	"context"
	"time"

	"gorm.io/gorm"
)

type GormStore struct{ db *gorm.DB }

func NewGormStore(db *gorm.DB) *GormStore { return &GormStore{db: db} }

func (g *GormStore) Load(ctx context.Context) (Settings, error) {
	var row struct {
		ShutdownAt   *time.Time
		DailyOffTime *string
		DailyOnTime  *string
	}
	err := g.db.WithContext(ctx).Raw("SELECT shutdown_at, daily_off_time, daily_on_time FROM bot_settings WHERE id = 1").Scan(&row).Error
	s := Settings{ShutdownAt: row.ShutdownAt}
	if row.DailyOffTime != nil {
		s.DailyOff = *row.DailyOffTime
	}
	if row.DailyOnTime != nil {
		s.DailyOn = *row.DailyOnTime
	}
	return s, err
}

func (g *GormStore) Save(ctx context.Context, s Settings) error {
	var off, on *string
	if s.DailyOff != "" && s.DailyOn != "" {
		off, on = &s.DailyOff, &s.DailyOn
	}
	return g.db.WithContext(ctx).Exec(
		`INSERT INTO bot_settings (id, shutdown_at, daily_off_time, daily_on_time, updated_at) VALUES (1, ?, ?, ?, ?)
		 ON CONFLICT (id) DO UPDATE SET shutdown_at = EXCLUDED.shutdown_at, daily_off_time = EXCLUDED.daily_off_time,
		   daily_on_time = EXCLUDED.daily_on_time, updated_at = EXCLUDED.updated_at`, s.ShutdownAt, off, on, time.Now()).Error
}
