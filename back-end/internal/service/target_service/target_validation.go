package targetservice

import (
	"errors"
	"strings"
	"time"

	"railhunter/internal/model"

	"github.com/google/uuid"
)

var (
	ErrOriginRequired         = errors.New("origin is required")
	ErrDestinationRequired    = errors.New("destination is required")
	ErrInvalidOriginCode      = errors.New("invalid origin Raja code")
	ErrInvalidDestinationCode = errors.New("invalid destination Raja code")
	ErrSearchFromRequired     = errors.New("search from date is required")
	ErrSearchToRequired       = errors.New("search to date is required")
	ErrInvalidSearchRange     = errors.New("invalid search date range")
	ErrInvalidPassengerCount  = errors.New("passenger count must be greater than zero")
	ErrInvalidPassengerType   = errors.New("invalid passenger type")
	ErrInvalidMaxPrice        = errors.New("max price cannot be negative")
	ErrDuplicateCompany       = errors.New("duplicate company selected")
	ErrInvalidStartAt         = errors.New("start time must be in the future and before the end of the search window")
)

func validateTarget(input TargetInput) error {

	if strings.TrimSpace(input.OriginName) == "" {
		return ErrOriginRequired
	}

	if strings.TrimSpace(input.DestinationName) == "" {
		return ErrDestinationRequired
	}

	if input.OriginRajaCode <= 0 {
		return ErrInvalidOriginCode
	}

	if input.DestinationRajaCode <= 0 {
		return ErrInvalidDestinationCode
	}

	if input.SearchFrom.IsZero() {
		return ErrSearchFromRequired
	}

	if input.SearchTo.IsZero() {
		return ErrSearchToRequired
	}

	// The window [SearchFrom, SearchTo] must be a real, still open time span.
	if !input.SearchTo.After(input.SearchFrom) || !input.SearchTo.After(time.Now()) {
		return ErrInvalidSearchRange
	}

	if input.StartAt != nil && (!input.StartAt.After(time.Now()) || !input.StartAt.Before(input.SearchTo)) {
		return ErrInvalidStartAt
	}

	if input.PassengerCount <= 0 {
		return ErrInvalidPassengerCount
	}

	if input.PassengerType != model.PassengerNormal &&
		input.PassengerType != model.PassengerFemale &&
		input.PassengerType != model.PassengerMale {
		return ErrInvalidPassengerType
	}

	if input.MaxPrice < 0 {
		return ErrInvalidMaxPrice
	}

	for _, wagonType := range input.WagonTypes {
		if !model.IsValidWagonType(wagonType) {
			return ErrInvalidWagonType
		}
	}

	selectedCompanies := make(map[uuid.UUID]struct{}, len(input.CompanyIDs))

	for _, companyID := range input.CompanyIDs {
		if _, exists := selectedCompanies[companyID]; exists {
			return ErrDuplicateCompany
		}

		selectedCompanies[companyID] = struct{}{}
	}

	return nil
}

// normalizeTargetInput removes empty and duplicate wagon types, so
// validation and storage see clean values.
func normalizeTargetInput(input TargetInput) TargetInput {
	input.WagonTypes = cleanWagonTypes(input.WagonTypes)
	return input
}

// cleanWagonTypes trims, drops empty values and removes duplicates. It never
// returns nil, so the JSON column always holds an array.
func cleanWagonTypes(values []string) []string {
	cleaned := make([]string, 0, len(values))
	seen := make(map[string]struct{}, len(values))

	for _, value := range values {
		value = strings.TrimSpace(value)
		if value == "" {
			continue
		}
		if _, exists := seen[value]; exists {
			continue
		}
		seen[value] = struct{}{}
		cleaned = append(cleaned, value)
	}

	return cleaned
}
