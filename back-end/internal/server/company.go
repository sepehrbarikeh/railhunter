package server

import "github.com/gofiber/fiber/v2"

func (s *Server) listCompanies(c *fiber.Ctx) error {
	companies, err := s.companies.ListActive(c.UserContext())
	if err != nil {
		return err
	}
	return c.JSON(companies)
}
