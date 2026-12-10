package raja

import (
	"encoding/json"
	"fmt"
)

type TrainResponse struct {
	GoTrains []TrainResponseItem `json:"GoTrains"`
}

type TrainResponseItem struct {
	TrainNumber               int `json:"TrainNumber"`
	Remain                    int `json:"Remain"`
	AvailableSellCount        int `json:"AvaliableSellCount"`
	RequestNumberOfPassengers int `json:"RequestNumberOfPassengers"`

	Counting  float64 `json:"Counting"`
	SoldCount int     `json:"SoldCount"`

	CompartmentCapacity int `json:"CompartmentCapicity"`
	IsCompartment       int `json:"IsCompartment"`

	CompanyName string `json:"CompanyName"`
	WagonName   string `json:"WagonName"`
	WagonInfo   string `json:"WagonInfo"`
	WagonType   int    `json:"WagonType"`
	WagonFilter string `json:"WagonFilter"`

	PathCode   int `json:"PathCode"`
	RowID      int `json:"RowId"`
	RationCode int `json:"RationCode"`

	Cost float64 `json:"Cost"`

	ExitTime      string `json:"ExitTime"`
	TimeOfArrival string `json:"TimeOfArrival"`

	IsDisabled      bool   `json:"IsDisabled"`
	Tooltip         string `json:"Tooltip"`
	BackgroundColor string `json:"BackgroundColor"`
}

func parseTrainResponse(body []byte) (*SearchResult, error) {

	var response TrainResponse

	if err := json.Unmarshal(body, &response); err != nil {
		return nil, fmt.Errorf(
			"unmarshal train response: %w",
			err,
		)
	}

	result := &SearchResult{
		Trains: make([]Train, 0, len(response.GoTrains)),
	}

	for _, raw := range response.GoTrains {

		train := Train{
			TrainNumber:        raw.TrainNumber,
			CompanyName:        raw.CompanyName,
			WagonName:          raw.WagonName,
			WagonInfo:          raw.WagonInfo,
			WagonType:          raw.WagonType,
			WagonFilter:        raw.WagonFilter,
			PathCode:           raw.PathCode,
			RowID:              raw.RowID,
			RationCode:         raw.RationCode,
			Cost:               raw.Cost,
			ExitTime:           raw.ExitTime,
			TimeOfArrival:      raw.TimeOfArrival,
			Remain:             raw.Remain,
			AvailableSellCount: raw.AvailableSellCount,
			IsDisabled:         raw.IsDisabled,
			Tooltip:            raw.Tooltip,
		}

		result.Trains = append(
			result.Trains,
			train,
		)
	}

	return result, nil
}
