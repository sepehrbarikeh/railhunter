package targetservice

import (
	"errors"
	"strings"
	"unicode"

	"railhunter/internal/model"
)

var (
	ErrPassengerNationalIDRequired = errors.New(
		"passenger national ID is required",
	)

	ErrPassengerNameRequired = errors.New(
		"first and last name are required for a foreign national",
	)

	ErrPassengerBirthDateRequired = errors.New(
		"passenger birth date is required",
	)

	ErrDuplicatePassenger = errors.New(
		"این مسافر قبلاً اضافه شده است (کد ملی یا گذرنامه تکراری)",
	)

	ErrPassengerCountMismatch = errors.New(
		"passenger count does not match target",
	)
)

// NormalizePassengerID makes the same person always produce the same ID text:
// spaces/dashes removed, Persian and Arabic digits turned into Latin ones,
// letters (passport numbers) upper-cased. Without it "0012345678", "۰۰۱۲۳۴۵۶۷۸"
// and "0012 345678" would count as three different passengers.
func NormalizePassengerID(id string) string {
	var b strings.Builder
	for _, r := range strings.TrimSpace(id) {
		switch {
		case r >= '۰' && r <= '۹':
			b.WriteRune('0' + (r - '۰'))
		case r >= '٠' && r <= '٩':
			b.WriteRune('0' + (r - '٠'))
		case unicode.IsSpace(r), r == '-', r == '‌', r == '‍':
		default:
			b.WriteRune(unicode.ToUpper(r))
		}
	}
	return b.String()
}

// checkNoDuplicates fails when two passengers share an ID number.
func checkNoDuplicates(passengers []model.TargetPassenger) error {
	seen := make(map[string]struct{}, len(passengers))
	for _, p := range passengers {
		id := NormalizePassengerID(p.NationalID)
		if _, dup := seen[id]; dup {
			return ErrDuplicatePassenger
		}
		seen[id] = struct{}{}
	}
	return nil
}

func validatePassengers(
	target *model.Target,
	passengers []model.TargetPassenger,
) error {
	if len(passengers) != target.PassengerCount {
		return ErrPassengerCountMismatch
	}

	for _, passenger := range passengers {
		if err := validatePassenger(passenger); err != nil {
			return err
		}
	}

	return checkNoDuplicates(passengers)
}
