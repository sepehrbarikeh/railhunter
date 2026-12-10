# ریل‌هانتر (RailHunter frontend)
npm install && npm run dev      # set API_URL in .env.local (server-side, default http://localhost:8080)

## Architecture
Browser ──axios──▶ Next BFF (/api) ──▶ Go backend
- Token lives in an HttpOnly cookie set by `/api/auth/login`; `/api/proxy/*` adds the Bearer header; `middleware.ts` guards routes.

src/
  app/        routing only — thin pages that render a feature view; `api/` = BFF route handlers
  config/     env + constants (server)
  features/   one folder per domain: api.ts, types.ts, hooks, form config, components/ (views)
              auth · targets · passengers · stations · companies · notifications · admin · system
  widgets/    layout (AppShell, Sidebar, Logo, nav)
  shared/     api/ (axios client), ui/ (Modal, JalaliDate, …), lib/ (format, validators)
Dependency rule: app → widgets → features → shared (shared never imports from features).

Adding a feature: create features/<name>/{api.ts,types.ts,components/<Name>View.tsx}, add a page in app/, add a link in widgets/layout/nav.ts.

## UI notes
- **Font**: Vazirmatn (variable) is bundled in `src/app/fonts/` and loaded with `next/font/local` — no Google Fonts request.
- **Data fetching**: SWR (`features/*/hooks.ts`). Targets and notifications revalidate every 10s, on focus and on reconnect; no manual refresh needed.
- **Feedback**: `sonner` toasts via `notify` (`shared/ui/notify.ts`); destructive actions use `useConfirm()` (`shared/ui/ConfirmDialog.tsx`). No `alert`/`confirm` left.
- **Pagination**: client-side (`shared/hooks/usePaged.ts` + `<Pagination/>`) since the backend returns full lists.
- **Targets history tab**: derived on the client (`features/targets/history.ts`): COMPLETED/FAILED, reservations whose payment window closed, and ACTIVE/STOPPED targets whose search window ended.
