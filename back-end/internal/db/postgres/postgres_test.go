package postgres

import (
	"os"
	"testing"

	"railhunter/internal/config"
)

// Needs a real PostgreSQL: TEST_DATABASE_URL=postgres://user:pass@localhost:5432/test?sslmode=disable
func TestMigrate(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL is not set")
	}
	db, err := New(config.DatabaseConfig{URL: dsn})
	if err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if err := Migrate(db); err != nil {
			t.Fatal(err)
		}
	}
	for _, table := range []string{"users", "targets", "target_passengers", "target_companies", "raja_accounts", "notifications", "saved_passengers", "stations", "bot_settings"} {
		if !db.Migrator().HasTable(table) {
			t.Errorf("expected table %q to exist", table)
		}
	}
}
