package server

import (
	"errors"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
	"railhunter/internal/raja"
	"railhunter/internal/repository"
	executionservice "railhunter/internal/service/execution_service"
	targetservice "railhunter/internal/service/target_service"
	userservice "railhunter/internal/service/user_service"
)

func errorHandler(c *fiber.Ctx, err error) error {
	status := fiber.StatusInternalServerError
	message := "internal server error"

	var fiberErr *fiber.Error
	switch {
	case errors.As(err, &fiberErr):
		status, message = fiberErr.Code, fiberErr.Message
	case errors.Is(err, gorm.ErrRecordNotFound), errors.Is(err, repository.ErrUserNotFound), errors.Is(err, repository.ErrRajaAccountNotFound), errors.Is(err, targetservice.ErrPassengerNotFound):
		status, message = fiber.StatusNotFound, "resource not found"
	case errors.Is(err, raja.ErrStationNotFound), errors.Is(err, repository.ErrUserAlreadyExists), errors.Is(err, targetservice.ErrTargetCannotBePaused), errors.Is(err, targetservice.ErrTargetCannotBeResumed), errors.Is(err, targetservice.ErrPassengerCountMismatch),
		errors.Is(err, targetservice.ErrOriginRequired), errors.Is(err, targetservice.ErrDestinationRequired), errors.Is(err, targetservice.ErrInvalidOriginCode),
		errors.Is(err, targetservice.ErrInvalidDestinationCode), errors.Is(err, targetservice.ErrSearchFromRequired), errors.Is(err, targetservice.ErrSearchToRequired),
		errors.Is(err, targetservice.ErrInvalidSearchRange), errors.Is(err, targetservice.ErrInvalidPassengerCount), errors.Is(err, targetservice.ErrInvalidPassengerType),
		errors.Is(err, targetservice.ErrInvalidMaxPrice), errors.Is(err, targetservice.ErrInvalidStartAt), errors.Is(err, targetservice.ErrInvalidWagonType), errors.Is(err, targetservice.ErrSearchRangeExpired), errors.Is(err, targetservice.ErrDuplicateCompany), errors.Is(err, targetservice.ErrPassengerNationalIDRequired),
		errors.Is(err, targetservice.ErrPassengerNameRequired), errors.Is(err, targetservice.ErrDuplicatePassenger), errors.Is(err, targetservice.ErrPassengerBirthDateRequired),
		errors.Is(err, executionservice.ErrDateOutsideTarget), errors.Is(err, executionservice.ErrPassengerCountMatch), errors.Is(err, repository.ErrInvalidCompanySelection),
		errors.Is(err, userservice.ErrCannotDeleteSelf), errors.Is(err, userservice.ErrCannotDeleteLastAdmin):
		status, message = fiber.StatusBadRequest, err.Error()
	default:
		// Do not expose repository, Playwright, DB, or provider internals.
	}

	return c.Status(status).JSON(fiber.Map{
		"error": fiber.Map{
			"code":    httpCodeName(status),
			"message": message,
		},
	})
}

func httpCodeName(code int) string {
	switch code {
	case 400:
		return "BAD_REQUEST"
	case 401:
		return "UNAUTHORIZED"
	case 403:
		return "FORBIDDEN"
	case 404:
		return "NOT_FOUND"
	case 409:
		return "CONFLICT"
	case 422:
		return "UNPROCESSABLE_ENTITY"
	case 503:
		return "SERVICE_UNAVAILABLE"
	default:
		return "INTERNAL_ERROR"
	}
}
