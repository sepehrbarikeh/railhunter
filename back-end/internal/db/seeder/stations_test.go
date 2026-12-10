package seeder

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"testing"

	"railhunter/internal/model"
	"railhunter/internal/raja"
)

type fakeStationRepo struct {
	count   int64
	stored  map[int]model.Station
	failFor map[int]bool
}

func (f *fakeStationRepo) ListActive(context.Context) ([]model.Station, error) { return nil, nil }
func (f *fakeStationRepo) Count(context.Context) (int64, error)                { return f.count, nil }
func (f *fakeStationRepo) Upsert(_ context.Context, s *model.Station) error {
	if f.failFor[s.RajaCode] {
		return errors.New("unique violation")
	}
	if f.stored == nil {
		f.stored = map[int]model.Station{}
	}
	f.stored[s.RajaCode] = *s
	return nil
}

func quietLogger() *slog.Logger { return slog.New(slog.NewTextHandler(io.Discard, nil)) }

func fetchOf(records []raja.RajaStation, err error, calls *int) StationFetcher {
	return func(context.Context) ([]raja.RajaStation, error) {
		*calls++
		return records, err
	}
}

func TestSeedStationsStoresAllFields(t *testing.T) {
	repo := &fakeStationRepo{}
	calls := 0
	fetch := fetchOf([]raja.RajaStation{
		{Code: 1, Name: " تهران ", EnglishName: "TEHRAN", Group: "ایستگاه های پردد", TelCode: "021", IsCarTicket: true},
		{Code: 191, Name: "مشهد", EnglishName: "MASHHAD", TelCode: "051"},
	}, nil, &calls)

	stored, skipped, err := SeedStations(context.Background(), repo, fetch, quietLogger(), false)
	if err != nil || stored != 2 || skipped != 0 {
		t.Fatalf("SeedStations = (%d, %d, %v), want (2, 0, nil)", stored, skipped, err)
	}

	tehran := repo.stored[1]
	if tehran.Name != "تهران" || tehran.EnglishName != "TEHRAN" || tehran.GroupName != "ایستگاه های پردد" ||
		tehran.TelCode != "021" || !tehran.IsCarTicket || !tehran.IsActive {
		t.Fatalf("stored station = %+v", tehran)
	}
}

func TestSeedStationsSkipsDownloadWhenAlreadySeeded(t *testing.T) {
	calls := 0
	repo := &fakeStationRepo{count: 150}
	fetch := fetchOf([]raja.RajaStation{{Code: 1, Name: "تهران"}}, nil, &calls)

	stored, _, err := SeedStations(context.Background(), repo, fetch, quietLogger(), false)
	if err != nil || stored != 0 || calls != 0 {
		t.Fatalf("expected no download, got stored=%d calls=%d err=%v", stored, calls, err)
	}

	// force=true downloads again even though the table is filled.
	stored, _, err = SeedStations(context.Background(), repo, fetch, quietLogger(), true)
	if err != nil || stored != 1 || calls != 1 {
		t.Fatalf("expected a forced download, got stored=%d calls=%d err=%v", stored, calls, err)
	}
}

func TestSeedStationsSkipsInvalidAndDuplicateRecords(t *testing.T) {
	calls := 0
	repo := &fakeStationRepo{failFor: map[int]bool{9: true}}
	fetch := fetchOf([]raja.RajaStation{
		{Code: 1, Name: "تهران"},
		{Code: 1, Name: "تهران دوباره"}, // duplicate code
		{Code: 2, Name: "تهران"},        // duplicate name
		{Code: 0, Name: "بدون کد"},      // invalid code
		{Code: 3, Name: "  "},           // blank name
		{Code: 9, Name: "خطای دیتابیس"}, // repository rejects it
		{Code: 4, Name: "قم"},
	}, nil, &calls)

	stored, skipped, err := SeedStations(context.Background(), repo, fetch, quietLogger(), false)
	if err != nil || stored != 2 || skipped != 5 {
		t.Fatalf("SeedStations = (%d, %d, %v), want (2, 5, nil)", stored, skipped, err)
	}
}

func TestSeedStationsErrors(t *testing.T) {
	calls := 0
	fetchErr := errors.New("raja unreachable")

	_, _, err := SeedStations(context.Background(), &fakeStationRepo{}, fetchOf(nil, fetchErr, &calls), quietLogger(), false)
	if !errors.Is(err, fetchErr) {
		t.Fatalf("expected the fetch error to be wrapped, got %v", err)
	}

	_, _, err = SeedStations(context.Background(), &fakeStationRepo{},
		fetchOf([]raja.RajaStation{{Code: 0, Name: ""}}, nil, &calls), quietLogger(), false)
	if err == nil {
		t.Fatal("expected an error when nothing could be stored")
	}
}
