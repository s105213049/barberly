# Barberly

Find your next favorite barber or stylist. A Vite + React single-page app with Supabase auth,
statically hosted on Vercel.

## Routes

- `/` — home and stylist discovery
- `/login` — sign in, or sign up as a Customer or Barber
- `/barbers` — signed-in account page (redirects to `/login` when signed out)

Routing is client-side with `react-router-dom`. `vercel.json` rewrites every path to
`index.html`, so deep links such as `/login` and `/barbers` load the app instead of a 404.

## Development

```sh
npm install
npm run dev      # local dev server
npm run build    # production build into dist/
npm test         # vitest
```

## Environment

The app reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` at build time (see `.env`).
Set the same variables in the Vercel project settings.

## Deploying to Vercel

Import the repository in Vercel. It detects Vite: build command `npm run build`,
output directory `dist`.
