package raja

type SearchResult struct {
	Trains []Train
}

type Train struct {
	TrainNumber int

	CompanyName string
	WagonName   string
	WagonInfo   string
	WagonType   int
	WagonFilter string

	PathCode   int
	RowID      int
	RationCode int

	Cost          float64
	ExitTime      string
	TimeOfArrival string

	Remain             int
	AvailableSellCount int

	IsDisabled bool
	Tooltip    string
}
