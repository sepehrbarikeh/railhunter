package server

import (
	_ "embed"

	"github.com/gofiber/fiber/v2"
)

//go:embed swagger/openapi.yaml
var openAPISpec []byte

const swaggerUIPage = `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>RailHunter API</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css">
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.onload = () => SwaggerUIBundle({
      url: '/swagger/openapi.yaml',
      dom_id: '#swagger-ui',
      deepLinking: true,
      persistAuthorization: true,
      tryItOutEnabled: true
    });
  </script>
</body>
</html>`

// swagger serves the Swagger UI page.
func (s *Server) swagger(c *fiber.Ctx) error {
	return c.Type("html", "utf-8").SendString(swaggerUIPage)
}

// swaggerSpec serves the embedded OpenAPI document.
func (s *Server) swaggerSpec(c *fiber.Ctx) error {
	c.Set(fiber.HeaderContentType, "application/yaml; charset=utf-8")
	return c.Send(openAPISpec)
}
