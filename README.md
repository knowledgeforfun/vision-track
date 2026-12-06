# VISION TRACK — Free-tier GitHub + Render + Neon starter

This project uses:
- GitHub Pages for the static dashboard
- Render Web Service for Node.js/Express API (free tier may sleep)
- Neon PostgreSQL for the database (free tier quotas apply)
- No Supabase, Firebase, or VPS required

## Important limitations
This is an MVP starter, not a hardened commercial SaaS. Free-tier hosting has quotas, cold starts/sleep, and no guaranteed production uptime. A sleeping backend means the first QR scan may take longer, or a scan may fail if the service is unavailable. Do not print large batches of QR codes until you have tested the deployed redirect path. The anonymous tracking endpoint needs rate limiting, abuse protection, and consent/privacy review before public production.

## A. Create Neon database
1. Create a free account at https://neon.com/
2. Create a project and database.
3. Copy the pooled connection string from the Neon dashboard.
4. Open Neon SQL Editor and run the full contents of `backend/schema.sql`.
5. Keep the connection string private.

## B. Push project to GitHub
1. Create a GitHub repository named `vision-track`.
2. Upload the contents of this folder.
3. Keep the `frontend` and `backend` folders in the repository.

## C. Deploy backend on Render
1. Create an account at https://render.com/ and connect GitHub.
2. Create a new Web Service from the `vision-track` repository.
3. Set Root Directory to `backend`.
4. Build command: `npm install`
5. Start command: `npm start`
6. Choose the Free instance if offered.
7. Add environment variables:
   - `DATABASE_URL`: your Neon connection string
   - `JWT_SECRET`: a long random secret (32+ random bytes)
   - `FRONTEND_ORIGIN`: `https://YOUR-GITHUB-USERNAME.github.io`
8. Deploy. Test `https://YOUR-RENDER-SERVICE.onrender.com/health`; it should return JSON with `ok: true`.

Do not put DATABASE_URL or JWT_SECRET in frontend files or GitHub.

## D. Connect frontend
1. Open `frontend/config.js`.
2. Replace `https://YOUR-RENDER-SERVICE.onrender.com` with your real Render URL.
3. In GitHub repository Settings → Pages, deploy from branch `main`, folder `/frontend` (if the Pages UI does not offer `/frontend`, move frontend files to repository root or use GitHub Actions).
4. Your dashboard will be `https://YOUR-USERNAME.github.io/vision-track/`.

The GitHub Pages site origin includes the repository path for the app, but CORS origin is only `https://YOUR-USERNAME.github.io`.

## E. First login
1. Open the GitHub Pages URL.
2. Register with your email and a strong password.
3. Sign in.
4. Create a QR. QR destination is `https://YOUR-RENDER-SERVICE.onrender.com/r/SLUG`.
5. Update destination later in the dashboard; the QR remains the same.
6. Add a website you own, copy the tracking snippet, and install it on that website.

## QR redirect uptime warning
Render free web services can spin down when idle. A cold start can make the redirect slower. If this QR will be printed on business cards, packaging, or public signage, test carefully and consider a paid always-on host once the project is ready.

## Privacy and security
- Collect analytics only on websites you own or have permission to track.
- Publish a privacy notice and obtain consent where legally required.
- This starter stores page URL, referrer, browser/device category, event name and a random session ID. Avoid putting personal/sensitive information in URL query strings.
- It does not collect IP address or precise geolocation.
- Before a public launch, disable open registration or add an invite/admin approval process, rate limiting, email verification, password reset, request validation, backups and monitoring.
