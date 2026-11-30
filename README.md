# Restaurant Management Frontend

Vue 3 + Vite frontend for POS, tables, orders, kitchen display, menu management, staff, branches, and reports. It connects to the separate Laravel API using Sanctum bearer tokens.

## Requirements

- Node.js 22.18+ within version 22, or Node.js 24.12+.
- npm.
- The running Laravel API. See the [backend README](../restaurnat-management-system/README.md) when both repositories are checked out beside each other.

## Local setup

Run commands from the frontend repository root.

1. Install the locked dependencies:

   ```sh
   npm ci
   ```

2. Create `.env.local` in this directory with:

   ```dotenv
   VITE_API_BASE_URL=http://localhost:8000/api
   ```

   Include `/api` and omit the trailing slash. Vite exposes `VITE_` values to the browser; do not put secrets in them.

3. Set up and start the backend. Its `.env` must contain:

   ```dotenv
   APP_URL=http://localhost:8000
   FRONTEND_URL=http://localhost:5173
   ```

4. Start the frontend in another terminal:

   ```sh
   npm run dev -- --host localhost --port 5173 --strictPort
   ```

5. Open [http://localhost:5173](http://localhost:5173). Keep both servers running.

On Windows PowerShell, if execution policy blocks `npm.ps1` or `npx.ps1`, use `npm.cmd` and `npx.cmd` for the same commands.

## Demo login

After running the backend's default seed on a new local database, these accounts use the password `password`:

| Role | HQ Branch | Riverside Branch |
| --- | --- | --- |
| Admin | admin@gmail.com (all branches) | — |
| Manager | manager@gmail.com | manager2@gmail.com |
| Cashier | cashier@gmail.com | cashier2@gmail.com |
| Kitchen | kitchen@gmail.com | kitchen2@gmail.com |

These are local demo credentials. Do not use the demo seed for a live installation. Administrators select a branch in branch-specific screens.

## Checks and production build

```sh
npx vitest run
npm run lint
npm run build
```

`npm run lint` applies fixes; inspect its changes afterward. `npm run test:unit` starts Vitest in watch mode.

The build is written to `dist/`. Preview it locally with:

```sh
npm run preview -- --host localhost --port 4173
```

For API access from that preview, set the backend's `FRONTEND_URL=http://localhost:4173` and run `php artisan config:clear` in the backend. Restore port 5173 when returning to development.

For deployment, set `VITE_API_BASE_URL` to the deployed API URL before building. Configure the web server to serve `index.html` for frontend routes such as `/dashboard/pos`.

## Troubleshooting

- **Network or CORS errors:** verify the API is running and `FRONTEND_URL` matches the browser's exact origin. `localhost` and `127.0.0.1` are different origins. Restart Vite after changing frontend environment values.
- **Missing menu images:** run `php artisan storage:link` in the backend and confirm the API base URL points to that backend.
- **Login fails:** confirm backend migrations and seeders completed. `inactive@gmail.com` is deliberately disabled.
- **Forgot-password email does not arrive:** the backend defaults to logging email. See its README for local OTP access and SMTP configuration.
