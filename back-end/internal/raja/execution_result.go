package raja

type ExecutionStatus string

const (
	ExecutionStatusCompleted       ExecutionStatus = "COMPLETED"
	ExecutionStatusNoTrain         ExecutionStatus = "NO_TRAIN"
	ExecutionStatusCaptchaRequired ExecutionStatus = "CAPTCHA_REQUIRED"
)

type ExecutionResult struct {
	Status       ExecutionStatus
	SearchResult *SearchResult
	Train        *Train
	PaymentURL   string
}
