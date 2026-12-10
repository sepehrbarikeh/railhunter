package seeder

import (
	"context"
	"fmt"
	"log/slog"
	"strings"

	"railhunter/internal/model"
	"railhunter/internal/raja"
	"railhunter/internal/repository"
)

// RefreshStations re-downloads station.json on every start even when the
// stations table is already filled. Leave false; set true once to refresh.
const RefreshStations = false

// ExtraStations are manual stations added on top of the downloaded list
// (name -> Raja station code). Empty by default; example:
//
//	{Name: "تهران", RajaCode: 1}
func ExtraStations() []raja.Station {
	return []raja.Station{}
}

// StationFetcher downloads Raja's station list (see PlaywrightProvider.FetchStations).
type StationFetcher func(ctx context.Context) ([]raja.RajaStation, error)

// SeedStations downloads station.json and upserts it into the stations table.
// It returns how many stations were stored and how many were skipped.
//
// Unless force is true the download is skipped when the table already has
// stations, so a restart does not depend on raja.ir being reachable.
func SeedStations(
	ctx context.Context,
	repo repository.StationRepository,
	fetch StationFetcher,
	logger *slog.Logger,
	force bool,
) (stored, skipped int, err error) {
	if !force {
		count, err := repo.Count(ctx)
		if err != nil {
			return 0, 0, err
		}
		if count > 1 {
			logger.Info("stations already seeded, skipping download", "count", count)
			return 0, 0, nil
		}
	}

	records, err := fetch(ctx)
	if err != nil {
		return 0, 0, fmt.Errorf("fetch stations: %w", err)
	}

	seenCodes := make(map[int]struct{}, len(records))
	seenNames := make(map[string]struct{}, len(records))

	for _, record := range records {
		name := strings.TrimSpace(record.Name)
		if record.Code <= 0 || name == "" {
			skipped++
			continue
		}
		// The table has UNIQUE(name) and UNIQUE(raja_code); first entry wins.
		if _, dup := seenCodes[record.Code]; dup {
			skipped++
			continue
		}
		if _, dup := seenNames[name]; dup {
			logger.Warn("duplicate station name in station.json, skipping", "name", name, "code", record.Code)
			skipped++
			continue
		}
		seenCodes[record.Code] = struct{}{}
		seenNames[name] = struct{}{}

		station := model.Station{
			Name:        name,
			RajaCode:    record.Code,
			EnglishName: strings.TrimSpace(record.EnglishName),
			GroupName:   strings.TrimSpace(record.Group),
			TelCode:     strings.TrimSpace(record.TelCode),
			IsCarTicket: record.IsCarTicket,
			IsExclusion: record.IsExclusion,
			IsActive:    true,
		}

		if err := repo.Upsert(ctx, &station); err != nil {
			// Typically a name that already belongs to another code.
			logger.Warn("failed to store station", "name", name, "code", record.Code, "error", err)
			skipped++
			continue
		}
		stored++
	}

	if stored == 0 {
		return 0, skipped, fmt.Errorf("no station could be stored (%d skipped)", skipped)
	}

	return stored, skipped, nil
}
