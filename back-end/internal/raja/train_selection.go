package raja

import (
	"regexp"
	"strconv"
	"strings"
	"time"

	"railhunter/pkg/jalali"
)

type TrainFilter struct {
	MaxPrice        float64
	CompanyNames    map[string]struct{}
	FilterByCompany bool

	// WagonTypes are matched against Raja's WagonInfo; a train matches when
	// it is any of them. Empty means any wagon type.
	WagonTypes []string

	// Date is the searched travel day. DepartFrom and DepartTo are the first
	// and the last moment a train may depart (zero = no limit on that side);
	// a train departs on Date at its ExitTime (Tehran time).
	Date       time.Time
	DepartFrom time.Time
	DepartTo   time.Time
}

func selectTrain(
	trains []Train,
	filter TrainFilter,
) *Train {
	for i := range trains {
		train := &trains[i]

		if train.IsDisabled {
			continue
		}

		if filter.MaxPrice > 0 &&
			train.Cost > filter.MaxPrice {
			continue
		}

		if !wagonMatchesAny(train.WagonInfo, filter.WagonTypes) {
			continue
		}

		if !departsInWindow(train.ExitTime, filter) {
			continue
		}

		if filter.FilterByCompany {
			if _, ok := filter.CompanyNames[normalizeCompanyName(train.CompanyName)]; !ok {
				continue
			}
		}

		return train
	}

	return nil
}

// departsInWindow reports whether a train with the given ExitTime, running on
// filter.Date, departs between filter.DepartFrom and filter.DepartTo.
func departsInWindow(exitTime string, filter TrainFilter) bool {
	if filter.DepartFrom.IsZero() && filter.DepartTo.IsZero() {
		return true
	}

	dayStart := jalali.StartOfDay(filter.Date)

	minutes, ok := parseDepartureMinutes(exitTime)
	if !ok {
		// The departure time cannot be read. That is harmless on a day that
		// lies completely inside the window, but on the first / last day a
		// guess could book a train outside the requested time.
		dayEnd := dayStart.AddDate(0, 0, 1)
		return (filter.DepartFrom.IsZero() || !dayStart.Before(filter.DepartFrom)) &&
			(filter.DepartTo.IsZero() || !dayEnd.After(filter.DepartTo))
	}

	departure := time.Date(
		dayStart.Year(), dayStart.Month(), dayStart.Day(),
		minutes/60, minutes%60, 0, 0, jalali.Tehran(),
	)

	if !filter.DepartFrom.IsZero() && departure.Before(filter.DepartFrom) {
		return false
	}
	if !filter.DepartTo.IsZero() && departure.After(filter.DepartTo) {
		return false
	}

	return true
}

func normalizeCompanyName(name string) string {
	return strings.TrimSpace(name)
}

var (
	departureClockPattern  = regexp.MustCompile(`(\d{1,2}):(\d{2})`)
	departureDigitsPattern = regexp.MustCompile(`^\s*(\d{2})(\d{2})\s*$`)
)

// parseDepartureMinutes reads Raja's ExitTime ("18:30", "۱۸:۳۰", "1830" or a
// text that contains such a time) as minutes since midnight.
func parseDepartureMinutes(exitTime string) (int, bool) {
	value := normalizeDigits(exitTime)

	match := departureClockPattern.FindStringSubmatch(value)
	if match == nil {
		match = departureDigitsPattern.FindStringSubmatch(value)
	}
	if match == nil {
		return 0, false
	}

	hour, err := strconv.Atoi(match[1])
	if err != nil || hour > 23 {
		return 0, false
	}
	minute, err := strconv.Atoi(match[2])
	if err != nil || minute > 59 {
		return 0, false
	}

	return hour*60 + minute, true
}

var wagonTextReplacer = strings.NewReplacer(
	// Arabic letter variants -> Persian.
	"ي", "ی", "ك", "ک", "ى", "ی",
	// ZWNJ, ZWJ and direction marks -> space.
	"‌", " ", "‍", " ", "‏", " ", "‎", " ",
)

// normalizeWagonText makes Raja's spelling comparable with ours: Arabic
// letters, ZWNJ, Persian digits and repeated spaces no longer matter.
func normalizeWagonText(value string) string {
	value = normalizeDigits(wagonTextReplacer.Replace(value))
	return strings.Join(strings.Fields(value), " ")
}

// wagonMatchesAny reports whether wagonInfo describes any of the wanted wagon
// types. An empty list matches everything.
func wagonMatchesAny(wagonInfo string, wanted []string) bool {
	if len(wanted) == 0 {
		return true
	}

	info := normalizeWagonText(wagonInfo)
	for _, w := range wanted {
		w = normalizeWagonText(w)
		if w != "" && strings.Contains(info, w) {
			return true
		}
	}

	return false
}

// normalizeDigits converts Persian and Arabic-Indic digits to ASCII digits.
func normalizeDigits(value string) string {
	return strings.Map(func(r rune) rune {
		switch {
		case r >= '۰' && r <= '۹':
			return '0' + (r - '۰')
		case r >= '٠' && r <= '٩':
			return '0' + (r - '٠')
		default:
			return r
		}
	}, value)
}
