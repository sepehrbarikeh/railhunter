
FROM golang:1.26-bookworm AS builder

WORKDIR /src

COPY . .

RUN go mod tidy && go mod download

RUN CGO_ENABLED=0 GOOS=linux go build \
    -trimpath \
    -ldflags='-s -w' \
    -o /out/railhunter ./cmd/server

FROM debian:bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY --from=builder /out/railhunter /app/railhunter

ENV APP_ENV=production \
    APP_PORT=8080 \
    LOG_LEVEL=warn

EXPOSE 8080

ENTRYPOINT ["/app/railhunter"]