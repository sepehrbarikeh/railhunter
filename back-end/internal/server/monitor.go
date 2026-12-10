package server

import (
	"github.com/gofiber/fiber/v2"
)

func (s *Server) monitorSnapshot(c *fiber.Ctx) error {
	if s.monitor == nil {
		return fiber.ErrServiceUnavailable
	}
	snap, err := s.monitor.Snapshot(c.UserContext())
	if err != nil {
		return err
	}
	return c.JSON(snap)
}
func (s *Server) listStations(c *fiber.Ctx) error { return c.JSON(s.stations.List()) }
