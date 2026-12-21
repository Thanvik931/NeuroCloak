# NeuroCloak Frontend

React 19 + TypeScript + Vite client for the NeuroCloak AI Decision Audit Ledger.

## Scripts

- `npm run dev`: Start Vite development server (`http://localhost:5173`)
- `npm run lint`: Run ESLint across `src/`
- `npm test`: Run Vitest unit tests
- `npm run build`: Typecheck (`tsc -b`) and build production bundle to `dist/`

## Environment

Copy `.env.example` to `.env` and set `VITE_API_URL` (defaults to `http://localhost:4000/api` when unset).
