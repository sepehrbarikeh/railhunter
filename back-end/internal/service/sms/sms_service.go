package sms

import "context"

// Message is either free text (Text) or a panel pattern (BodyID + Args).
type Message struct {
	To   string
	Text string
	// BodyID is the pattern code from the panel; Args fill {0}, {1}, … in order.
	BodyID string
	Args   []string
}
type Sender interface {
	Send(context.Context, Message) error
}
type Service struct{ sender Sender }

func NewService(sender Sender) *Service { return &Service{sender: sender} }

// Enabled tells whether a real provider is configured.
func (s *Service) Enabled() bool {
	if s == nil || s.sender == nil {
		return false
	}
	_, disabled := s.sender.(DisabledSender)
	return !disabled
}

// SendPattern sends a panel pattern (الگو) message; args fill {0}, {1}, … .
func (s *Service) SendPattern(c context.Context, to, bodyID string, args ...string) error {
	if s.sender == nil {
		return nil
	}
	return s.sender.Send(c, Message{To: to, BodyID: bodyID, Args: args})
}

func (s *Service) Send(c context.Context, to, text string) error {
	if s.sender == nil {
		return nil
	}
	return s.sender.Send(c, Message{To: to, Text: text})
}

type DisabledSender struct{}

func (DisabledSender) Send(context.Context, Message) error { return nil }
