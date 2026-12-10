package raja

import "errors"

var (
	ErrCaptchaRequired = errors.New("Raja captcha required")
)

type CaptchaRequiredError struct {
	URL string
}

func (e *CaptchaRequiredError) Error() string {
	return ErrCaptchaRequired.Error()
}

func (e *CaptchaRequiredError) Unwrap() error {
	return ErrCaptchaRequired
}
