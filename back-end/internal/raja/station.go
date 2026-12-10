package raja

import (
	"errors"
	"fmt"
	"sort"
	"strings"
	"sync"
)

var ErrStationNotFound = errors.New("station not found")

// Station is a station as exposed by GET /api/v1/stations. Name and RajaCode
// are the original fields; the rest come from Raja's station.json.
type Station struct {
	Name        string `json:"name"`
	RajaCode    int    `json:"raja_code"`
	EnglishName string `json:"english_name,omitempty"`
	Group       string `json:"group,omitempty"`
	TelCode     string `json:"tel_code,omitempty"`
	IsCarTicket bool   `json:"is_car_ticket"`
	IsExclusion bool   `json:"is_exclusion"`
}

type StationResolver struct {
	mu       sync.RWMutex
	stations map[string]Station
}

func NewStationResolver(extra []Station) *StationResolver {
	r := &StationResolver{stations: map[string]Station{}}
	// Codes confirmed from the Raja train response used by RailHunter.
	r.Add(Station{Name: "تهران", RajaCode: 1})
	r.Add(Station{Name: "مشهد", RajaCode: 191})
	for _, st := range extra {
		r.Add(st)
	}
	return r
}

func (r *StationResolver) Add(st Station) {
	name := strings.TrimSpace(st.Name)
	if name == "" || st.RajaCode <= 0 {
		return
	}
	st.Name = name

	r.mu.Lock()
	defer r.mu.Unlock()
	r.stations[name] = st
}

func (r *StationResolver) Resolve(name string) (Station, error) {
	name = strings.TrimSpace(name)

	r.mu.RLock()
	st, ok := r.stations[name]
	r.mu.RUnlock()

	if !ok {
		return Station{}, fmt.Errorf("%w: %s", ErrStationNotFound, name)
	}
	return st, nil
}

func (r *StationResolver) List() []Station {
	r.mu.RLock()
	out := make([]Station, 0, len(r.stations))
	for _, st := range r.stations {
		out = append(out, st)
	}
	r.mu.RUnlock()

	sort.Slice(out, func(i, j int) bool { return out[i].Name < out[j].Name })
	return out
}
