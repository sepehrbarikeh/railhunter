package targetservice

import (
	"context"
	"strings"
	"time"

	"railhunter/internal/model"
	"railhunter/internal/raja"
	"railhunter/internal/repository"

	"github.com/google/uuid"
)

type TargetService struct {
	targetRepository    repository.TargetRepository
	companyRepository   repository.CompanyRepository
	passengerRepository repository.TargetPassengerRepository
	stationResolver     *raja.StationResolver
}

func NewTargetService(targetRepository repository.TargetRepository, companyRepository repository.CompanyRepository, passengerRepository repository.TargetPassengerRepository, stationResolver *raja.StationResolver) *TargetService {
	return &TargetService{targetRepository: targetRepository, companyRepository: companyRepository, passengerRepository: passengerRepository, stationResolver: stationResolver}
}

type TargetInput struct {
	OriginName          string
	OriginRajaCode      int
	DestinationName     string
	DestinationRajaCode int
	SearchFrom          time.Time
	SearchTo            time.Time
	PassengerCount      int
	PassengerType       model.PassengerType
	CharterCoupe        bool
	WagonTypes          []string
	MaxPrice            float64
	CompanyIDs          []uuid.UUID
	// StartAt (optional, in the future) delays the start of hunting.
	StartAt *time.Time
}

func (s *TargetService) List(ctx context.Context, userID uuid.UUID) ([]model.Target, error) {
	targets, err := s.targetRepository.ListByUserID(ctx, userID)
	if err != nil {
		return nil, err
	}
	ids := make([]uuid.UUID, 0, len(targets))
	for _, t := range targets {
		ids = append(ids, t.ID)
	}
	companyIDs, err := s.targetRepository.CompanyIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	for i := range targets {
		targets[i].CompanyIDs = companyIDsOrEmpty(companyIDs[targets[i].ID])
	}
	return targets, nil
}

// ListAll returns the targets of every user (admin view).
func (s *TargetService) ListAll(ctx context.Context) ([]model.Target, error) {
	targets, err := s.targetRepository.ListAll(ctx)
	if err != nil {
		return nil, err
	}
	ids := make([]uuid.UUID, 0, len(targets))
	for _, t := range targets {
		ids = append(ids, t.ID)
	}
	companyIDs, err := s.targetRepository.CompanyIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	for i := range targets {
		targets[i].CompanyIDs = companyIDsOrEmpty(companyIDs[targets[i].ID])
	}
	return targets, nil
}

// OwnerID returns the user a target belongs to.
func (s *TargetService) OwnerID(ctx context.Context, targetID uuid.UUID) (uuid.UUID, error) {
	t, err := s.targetRepository.GetByID(ctx, targetID)
	if err != nil {
		return uuid.Nil, err
	}
	return t.UserID, nil
}

func (s *TargetService) Get(ctx context.Context, userID, targetID uuid.UUID) (*model.Target, error) {
	target, err := s.targetRepository.GetByUserID(ctx, userID, targetID)
	if err != nil {
		return nil, err
	}
	companyIDs, err := s.targetRepository.CompanyIDs(ctx, []uuid.UUID{target.ID})
	if err != nil {
		return nil, err
	}
	target.CompanyIDs = companyIDsOrEmpty(companyIDs[target.ID])
	return target, nil
}

// companyIDsOrEmpty makes sure the JSON output is [] and never null.
func companyIDsOrEmpty(ids []uuid.UUID) []uuid.UUID {
	if ids == nil {
		return []uuid.UUID{}
	}
	return ids
}

func (s *TargetService) Create(ctx context.Context, userID uuid.UUID, input TargetInput, passengers []model.TargetPassenger) ([]model.Target, error) {
	if len(passengers) == 0 {
		return nil, ErrPassengerCountMismatch
	}
	origin, err := s.stationResolver.Resolve(input.OriginName)
	if err != nil {
		return nil, err
	}
	destination, err := s.stationResolver.Resolve(input.DestinationName)
	if err != nil {
		return nil, err
	}
	input.OriginRajaCode, input.DestinationRajaCode = origin.RajaCode, destination.RajaCode
	input.PassengerCount = len(passengers)
	input = normalizeTargetInput(input)
	if err := validateTarget(input); err != nil {
		return nil, err
	}
	if err := s.companyRepository.ValidateIDs(ctx, input.CompanyIDs); err != nil {
		return nil, err
	}
	for i := range passengers {
		passengers[i].NationalID = NormalizePassengerID(passengers[i].NationalID)
		if err := validatePassenger(passengers[i]); err != nil {
			return nil, err
		}
	}
	if err := checkNoDuplicates(passengers); err != nil {
		return nil, err
	}
	const maxPassengersPerTarget = 12
	targets := make([]model.Target, 0, (len(passengers)+maxPassengersPerTarget-1)/maxPassengersPerTarget)
	for start := 0; start < len(passengers); start += maxPassengersPerTarget {
		end := start + maxPassengersPerTarget
		if end > len(passengers) {
			end = len(passengers)
		}
		chunk := append([]model.TargetPassenger(nil), passengers[start:end]...)
		target := model.Target{ID: uuid.New(), UserID: userID, OriginName: origin.Name, OriginRajaCode: origin.RajaCode, DestinationName: destination.Name, DestinationRajaCode: destination.RajaCode, SearchFrom: input.SearchFrom, SearchTo: input.SearchTo, PassengerCount: len(chunk), PassengerType: input.PassengerType, CharterCoupe: input.CharterCoupe, WagonTypes: input.WagonTypes, MaxPrice: input.MaxPrice, Status: model.TargetActive}
		if input.StartAt != nil {
			target.Status, target.StartAt = model.TargetScheduled, input.StartAt
		}
		if err := s.targetRepository.CreateWithCompaniesAndPassengers(ctx, &target, input.CompanyIDs, chunk); err != nil {
			return nil, err
		}
		target.CompanyIDs = companyIDsOrEmpty(input.CompanyIDs)
		targets = append(targets, target)
	}
	return targets, nil
}

func (s *TargetService) Update(ctx context.Context, userID, targetID uuid.UUID, input TargetInput) (*model.Target, error) {
	origin, err := s.stationResolver.Resolve(input.OriginName)
	if err != nil {
		return nil, err
	}
	destination, err := s.stationResolver.Resolve(input.DestinationName)
	if err != nil {
		return nil, err
	}
	input.OriginRajaCode, input.DestinationRajaCode = origin.RajaCode, destination.RajaCode
	target, err := s.targetRepository.GetByUserID(ctx, userID, targetID)
	if err != nil {
		return nil, err
	}
	input.PassengerCount = target.PassengerCount
	input = normalizeTargetInput(input)
	if err := validateTarget(input); err != nil {
		return nil, err
	}
	if err := s.companyRepository.ValidateIDs(ctx, input.CompanyIDs); err != nil {
		return nil, err
	}
	target.OriginName, target.OriginRajaCode = origin.Name, origin.RajaCode
	target.DestinationName, target.DestinationRajaCode = destination.Name, destination.RajaCode
	target.SearchFrom, target.SearchTo = input.SearchFrom, input.SearchTo
	target.PassengerType = input.PassengerType
	target.CharterCoupe = input.CharterCoupe
	target.WagonTypes = input.WagonTypes
	target.MaxPrice = input.MaxPrice
	switch target.Status {
	case model.TargetScheduled:
		// A scheduled target can get a new start time; none means start now.
		if input.StartAt != nil {
			target.StartAt = input.StartAt
		} else {
			target.Status, target.StartAt = model.TargetActive, nil
		}
	case model.TargetReserved, model.TargetCompleted, model.TargetFailed:
		// Editing a target invalidates its previous reservation/result. Make it
		// eligible for the scheduler again with the newly saved search criteria.
		target.Status = model.TargetActive
		target.StartAt = nil
		target.PaymentURL = ""
		target.PaymentExpiresAt = nil
	}
	if err := s.targetRepository.UpdateWithCompanies(ctx, target, input.CompanyIDs); err != nil {
		return nil, err
	}
	target.CompanyIDs = companyIDsOrEmpty(input.CompanyIDs)
	return target, nil
}

func (s *TargetService) Delete(ctx context.Context, userID, targetID uuid.UUID) error {
	target, err := s.targetRepository.GetByUserID(ctx, userID, targetID)
	if err != nil {
		return err
	}
	return s.targetRepository.Delete(ctx, target.ID)
}

func (s *TargetService) Pause(ctx context.Context, userID, targetID uuid.UUID) error {
	target, err := s.targetRepository.GetByUserID(ctx, userID, targetID)
	if err != nil {
		return err
	}
	if target.Status != model.TargetActive && target.Status != model.TargetScheduled {
		return ErrTargetCannotBePaused
	}
	return s.targetRepository.UpdateStatus(ctx, target.ID, model.TargetStopped)
}

func (s *TargetService) Resume(ctx context.Context, userID, targetID uuid.UUID) error {
	target, err := s.targetRepository.GetByUserID(ctx, userID, targetID)
	if err != nil {
		return err
	}
	if target.Status != model.TargetStopped && target.Status != model.TargetScheduled {
		return ErrTargetCannotBeResumed
	}
	if !target.SearchTo.After(time.Now()) {
		return ErrSearchRangeExpired
	}
	return s.targetRepository.UpdateStatus(ctx, target.ID, model.TargetActive)
}

func (s *TargetService) ListPassengers(ctx context.Context, userID, targetID uuid.UUID) ([]model.TargetPassenger, error) {
	target, err := s.Get(ctx, userID, targetID)
	if err != nil {
		return nil, err
	}
	return s.passengerRepository.ListByTargetID(ctx, target.ID)
}

func (s *TargetService) CreatePassenger(ctx context.Context, userID, targetID uuid.UUID, passenger model.TargetPassenger) (*model.TargetPassenger, error) {
	target, err := s.Get(ctx, userID, targetID)
	if err != nil {
		return nil, err
	}
	passenger.TargetID = target.ID
	passenger.NationalID = NormalizePassengerID(passenger.NationalID)
	if err := validatePassenger(passenger); err != nil {
		return nil, err
	}
	if err := s.ensureNotInTarget(ctx, target.ID, uuid.Nil, passenger.NationalID); err != nil {
		return nil, err
	}
	passenger.ID = uuid.New()
	if err := s.passengerRepository.CreateAndIncrementTargetCount(ctx, &passenger); err != nil {
		return nil, err
	}
	return &passenger, nil
}

// ensureNotInTarget rejects an ID number that another passenger of the target already uses.
func (s *TargetService) ensureNotInTarget(ctx context.Context, targetID, exceptID uuid.UUID, nationalID string) error {
	existing, err := s.passengerRepository.ListByTargetID(ctx, targetID)
	if err != nil {
		return err
	}
	for _, p := range existing {
		if p.ID != exceptID && NormalizePassengerID(p.NationalID) == nationalID {
			return ErrDuplicatePassenger
		}
	}
	return nil
}

func (s *TargetService) GetPassenger(ctx context.Context, userID, targetID, passengerID uuid.UUID) (*model.TargetPassenger, error) {
	target, err := s.Get(ctx, userID, targetID)
	if err != nil {
		return nil, err
	}
	passenger, err := s.passengerRepository.GetByID(ctx, passengerID)
	if err != nil {
		return nil, err
	}
	if passenger.TargetID != target.ID {
		return nil, ErrPassengerNotFound
	}
	return passenger, nil
}

func (s *TargetService) UpdatePassenger(ctx context.Context, userID, targetID, passengerID uuid.UUID, passenger model.TargetPassenger) (*model.TargetPassenger, error) {
	existing, err := s.GetPassenger(ctx, userID, targetID, passengerID)
	if err != nil {
		return nil, err
	}
	passenger.NationalID = NormalizePassengerID(passenger.NationalID)
	if err := validatePassenger(passenger); err != nil {
		return nil, err
	}
	if err := s.ensureNotInTarget(ctx, existing.TargetID, existing.ID, passenger.NationalID); err != nil {
		return nil, err
	}
	existing.NationalID, existing.BirthDate, existing.IsForeign = passenger.NationalID, passenger.BirthDate, passenger.IsForeign
	existing.FirstName, existing.LastName = passenger.FirstName, passenger.LastName
	if err := s.passengerRepository.Update(ctx, existing); err != nil {
		return nil, err
	}
	return existing, nil
}

func (s *TargetService) DeletePassenger(ctx context.Context, userID, targetID, passengerID uuid.UUID) error {
	if _, err := s.GetPassenger(ctx, userID, targetID, passengerID); err != nil {
		return err
	}
	return s.passengerRepository.DeleteAndDecrementTargetCount(ctx, passengerID)
}

// ValidatePassenger checks a passenger entered outside a target (the saved-passenger address book).
func ValidatePassenger(passenger model.TargetPassenger) error {
	if passenger.PassengerType == "" {
		passenger.PassengerType = model.PassengerNormal
	}
	return validatePassenger(passenger)
}

func validatePassenger(passenger model.TargetPassenger) error {
	if strings.TrimSpace(passenger.NationalID) == "" {
		return ErrPassengerNationalIDRequired
	}
	// The name is optional for Iranians (Raja usually fills it from the ID); foreign nationals must give it.
	if passenger.IsForeign && (strings.TrimSpace(passenger.FirstName) == "" || strings.TrimSpace(passenger.LastName) == "") {
		return ErrPassengerNameRequired
	}
	if passenger.BirthDate.IsZero() || passenger.BirthDate.After(time.Now()) {
		return ErrPassengerBirthDateRequired
	}
	if passenger.PassengerType != model.PassengerNormal && passenger.PassengerType != model.PassengerFemale && passenger.PassengerType != model.PassengerMale {
		return ErrInvalidPassengerType
	}
	return nil
}
