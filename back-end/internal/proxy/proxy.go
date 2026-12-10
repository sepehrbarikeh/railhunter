package proxy

import (
	"fmt"
	"net/url"
	"strconv"
	"strings"
)

type Proxy struct {
	Host     string
	Port     int
	Username string
	Password string
}

func (p *Proxy) Server() string {
	return fmt.Sprintf("http://%s:%d", p.Host, p.Port)
}

func (p *Proxy) Key() string {
	return fmt.Sprintf("%s:%d", p.Host, p.Port)
}

// ParseURLs parses a comma-separated list of mandatory Raja proxy URLs.
func ParseURLs(raw string) ([]*Proxy, error) {
	parts := strings.Split(raw, ",")
	result := make([]*Proxy, 0, len(parts))

	for _, part := range parts {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}

		u, err := url.Parse(part)
		if err != nil {
			return nil, fmt.Errorf("parse proxy %q: %w", part, err)
		}

		host := u.Hostname()
		if host == "" {
			return nil, fmt.Errorf("proxy %q has no host", part)
		}

		port := 0
		if u.Port() != "" {
			port, err = strconv.Atoi(u.Port())
			if err != nil || port <= 0 || port > 65535 {
				return nil, fmt.Errorf("proxy %q has invalid port", part)
			}
		}

		if port == 0 {
			switch strings.ToLower(u.Scheme) {
			case "https":
				port = 443
			default:
				port = 80
			}
		}

		p := &Proxy{Host: host, Port: port}
		if u.User != nil {
			p.Username = u.User.Username()
			p.Password, _ = u.User.Password()
		}

		result = append(result, p)
	}

	if len(result) == 0 {
		return nil, ErrNoProxyConfigured
	}
	return result, nil
}
