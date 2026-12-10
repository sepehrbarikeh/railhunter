package raja

import (
	"encoding/json"
	"fmt"
	"strings"
)

// RajaStation is one entry of Raja's station.json (field names as in the file).
type RajaStation struct {
	Code        int    `json:"Code"`
	EnglishName string `json:"EnglishName"`
	Group       string `json:"Group"`
	IsCarTicket bool   `json:"IsCarTicket"`
	IsExclusion bool   `json:"IsExclusion"`
	Name        string `json:"Name"`
	TelCode     string `json:"TelCode"`
}

// ParseStationList decodes station.json.
func ParseStationList(text string) ([]RajaStation, error) {
	text = strings.TrimPrefix(strings.TrimSpace(text), "\ufeff")

	var stations []RajaStation
	if err := json.Unmarshal([]byte(text), &stations); err != nil {
		snippet := text
		if len(snippet) > 120 {
			snippet = snippet[:120]
		}
		return nil, fmt.Errorf("decode station list: %w (starts with %q)", err, snippet)
	}

	if len(stations) == 0 {
		return nil, fmt.Errorf("station list is empty")
	}

	return stations, nil
}
