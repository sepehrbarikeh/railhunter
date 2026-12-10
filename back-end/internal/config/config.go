package config

import (
	"errors"
	"fmt"
	"os"
	"strings"
	"time"

	"github.com/spf13/viper"
)

type Config struct {
	Auth      AuthConfig
	App       AppConfig
	Database  DatabaseConfig
	Redis     RedisConfig
	Log       LogConfig
	Worker    WorkerConfig
	Scheduler SchedulerConfig
	Browser   BrowserConfig
	Proxy     ProxyConfig
	SMS       SMSConfig
}

type AuthConfig struct {
	Secret string
}

type AppConfig struct {
	Env  string
	Port int
}

type DatabaseConfig struct {
	URL             string
	MaxOpenConns    int
	MaxIdleConns    int
	ConnMaxLifetime time.Duration
	ConnMaxIdleTime time.Duration
}

type RedisConfig struct {
	URL string
}

type LogConfig struct {
	Level string
}

type WorkerConfig struct {
	Concurrency int
	QueueSize   int
}

type SchedulerConfig struct {
	Interval time.Duration
}

// BrowserConfig is the address of the browser service (./browser) that runs
// Playwright. The browser window options (BROWSER_HEADLESS, ...) belong to
// that service's own .env.
type BrowserConfig struct {
	ServiceURL   string
	ServiceToken string
}

// SMSConfig is the Melipayamak (ملی پیامک) panel. SMS is off until username
// and password are set. The two notification texts are sent as panel PATTERNS
// (الگو): put the pattern codes in MELIPAYAMAK_PATTERN_RESERVED and
// MELIPAYAMAK_PATTERN_CAPTCHA. An empty code means that message is not sent.
// From (sender line) is only used by the admin test message (free text).
type SMSConfig struct {
	Username        string
	Password        string
	From            string
	BaseURL         string
	PatternReserved string
	PatternCaptcha  string
}

type ProxyConfig struct {
	URLs string
}

func Load() (*Config, error) {
	viper.SetConfigFile(".env")
	viper.SetConfigType("env")

	viper.AutomaticEnv()

	if err := viper.ReadInConfig(); err != nil {
		var notFound viper.ConfigFileNotFoundError
		if !errors.As(err, &notFound) && !errors.Is(err, os.ErrNotExist) {
			return nil, err
		}
	}

	cfg := &Config{
		Auth: AuthConfig{Secret: viper.GetString("AUTH_SECRET")},
		App: AppConfig{
			Env:  viper.GetString("APP_ENV"),
			Port: viper.GetInt("APP_PORT"),
		},
		Database: DatabaseConfig{
			URL:             viper.GetString("DATABASE_URL"),
			MaxOpenConns:    viper.GetInt("DB_MAX_OPEN_CONNS"),
			MaxIdleConns:    viper.GetInt("DB_MAX_IDLE_CONNS"),
			ConnMaxLifetime: viper.GetDuration("DB_CONN_MAX_LIFETIME"),
			ConnMaxIdleTime: viper.GetDuration("DB_CONN_MAX_IDLE_TIME"),
		},
		Redis: RedisConfig{
			URL: viper.GetString("REDIS_URL"),
		},
		Log: LogConfig{
			Level: viper.GetString("LOG_LEVEL"),
		},
		Worker: WorkerConfig{
			Concurrency: viper.GetInt("WORKER_CONCURRENCY"),
			QueueSize:   viper.GetInt("WORKER_QUEUE_SIZE"),
		},
		Scheduler: SchedulerConfig{
			Interval: viper.GetDuration("SCHEDULER_INTERVAL"),
		},
		Browser: BrowserConfig{
			ServiceURL:   strings.TrimSpace(viper.GetString("BROWSER_SERVICE_URL")),
			ServiceToken: strings.TrimSpace(viper.GetString("BROWSER_SERVICE_TOKEN")),
		},
		Proxy: ProxyConfig{URLs: viper.GetString("PROXY_URLS")},
		SMS: SMSConfig{
			Username:        strings.TrimSpace(viper.GetString("MELIPAYAMAK_USERNAME")),
			Password:        strings.TrimSpace(viper.GetString("MELIPAYAMAK_PASSWORD")),
			From:            strings.TrimSpace(viper.GetString("MELIPAYAMAK_FROM")),
			BaseURL:         strings.TrimSpace(viper.GetString("MELIPAYAMAK_URL")),
			PatternReserved: strings.TrimSpace(viper.GetString("MELIPAYAMAK_PATTERN_RESERVED")),
			PatternCaptcha:  strings.TrimSpace(viper.GetString("MELIPAYAMAK_PATTERN_CAPTCHA")),
		},
	}

	if cfg.App.Port <= 0 {
		cfg.App.Port = 8080
	}
	if cfg.Browser.ServiceURL == "" {
		cfg.Browser.ServiceURL = "http://127.0.0.1:3100"
	}
	// WORKER_CONCURRENCY: how many targets run at the same time.
	if cfg.Worker.Concurrency <= 0 {
		cfg.Worker.Concurrency = 1
	}
	if cfg.Worker.QueueSize <= 0 {
		cfg.Worker.QueueSize = cfg.Worker.Concurrency
	}
	if cfg.Scheduler.Interval <= 0 {
		cfg.Scheduler.Interval = 10 * time.Second
	}
	if strings.TrimSpace(cfg.Database.URL) == "" {
		return nil, fmt.Errorf("DATABASE_URL is required")
	}
	if strings.TrimSpace(cfg.Auth.Secret) == "" {
		return nil, fmt.Errorf("AUTH_SECRET is required")
	}
	// Production refuses to start with guessable credentials.
	if strings.EqualFold(strings.TrimSpace(cfg.App.Env), "production") {
		if len(cfg.Auth.Secret) < 32 || cfg.Auth.Secret == "change-me-in-production" {
			return nil, fmt.Errorf("AUTH_SECRET must be at least 32 random characters in production")
		}
	}
	if strings.EqualFold(strings.TrimSpace(cfg.App.Env), "production") && cfg.Auth.Secret == "change-me-in-production" {
		return nil, fmt.Errorf("AUTH_SECRET must be changed in production")
	}

	return cfg, nil
}
