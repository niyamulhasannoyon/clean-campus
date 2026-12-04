# EcoBid

Hyperlocal recyclable waste marketplace for Bangladesh (`BDT/kg` reverse-bidding platform), built with Next.js 15, Prisma, PostgreSQL, and packaged for Android with Capacitor (`bd.ecobid.app`).

## Features

- **Household Seller App (`/dashboard/household`)**:
  - Real DB-backed summary metrics (Total Recycled `kg`, Total Earned `৳`, Active Posts), live `MarketRate` reference cards, and active listings with bid counts.
  - Create Waste Post (`/dashboard/household/post`) with category chips, up to 3 compressed photos (Android Camera/Gallery + web fallback), weight steppers (`+1`, `+5`), GPS capture, and pickup time windows.
  - Post Details & Bid Comparison (`/dashboard/household/posts/[id]`) sorted by highest `৳/kg` and recycler rating, transactional bid acceptance (`POST /api/posts/[id]/accept-bid`), 4-digit `pickupOtp` (visible only to seller), direct `tel:` buyer call, 1–5 star ratings, and dispute filing.
- **Recycler Buyer App (`/dashboard/recycler`)**:
  - NID verification gating (`PENDING`/`REJECTED` banner + `403 FORBIDDEN` API enforcement).
  - Nearby `OPEN` waste feed filtered by category, area/search query, and Haversine distance within `serviceRadiusKm`.
  - Reverse-bid submission (`POST /api/posts/[id]/bids`), pickup navigation (`tel:` + Google Maps directions), digital scale weighing, payment selection (`Cash`, `bKash`, `Nagad`), and atomic 4-digit OTP completion (`POST /api/posts/[id]/complete`).
- **Admin Panel (`/admin`)**:
  - Strictly `ADMIN`-protected workspace for NID recycler verification (`GET /api/admin/recyclers`, `PATCH /api/admin/recyclers/[id]`), daily BDT/kg reference rates (`PATCH /api/admin/rates`), and dispute resolution (`GET /api/admin/disputes`, `PATCH /api/admin/disputes/[id]`).

## Requirements

- Node.js 20+ (Node.js 22+ recommended for Capacitor CLI 8+)
- PostgreSQL 14+
- Android Studio / Android SDK + JDK 17+ (for APK builds)

## Local Setup & Database

```bash
npm install
cp .env.example .env
```

Configure `.env`:
- `DATABASE_URL`: PostgreSQL connection string
- `JWT_SECRET`: Random secret of at least 32 characters
- `CAPACITOR_SERVER_URL`: Hosted HTTPS URL (or `http://10.0.2.2:3000` for Android Emulator dev)
- `NEXT_PUBLIC_FIREBASE_*`: Optional Firebase Analytics web config

Push schema, seed Bangladesh `MarketRate` rows + default admin account, and run locally:

```bash
npm run db:push
npm run db:seed
npm run dev
```

The web app runs at [http://localhost:3000](http://localhost:3000).

## Production Deployment

1. Provision a managed PostgreSQL database and set `DATABASE_URL` and `JWT_SECRET` in your production hosting environment (Vercel, Railway, Fly.io, or Docker/Node server).
2. Run database migrations/sync and seed initial rates:

```bash
npx prisma db push
npm run db:seed
```

3. Build and start the Next.js production server:

```bash
npm run build
npm run start
```

## Android APK Build (Capacitor)

`capacitor.config.ts` uses `appId: "bd.ecobid.app"`, `appName: "EcoBid"`, dark status bar styling (`#09090B`), `androidScheme: "https"`, and `server.url` from `CAPACITOR_SERVER_URL` for hybrid hosted API/SSR execution inside the Android APK.

1. Build the Next.js production bundle:

```bash
npm run build
```

2. Point Capacitor to your production HTTPS backend URL (or emulator URL for local testing):

```bash
export CAPACITOR_SERVER_URL="https://your-ecobid-domain.com"
```

3. Initialize Android (first time only if `android/` does not exist) and sync plugins/config:

```bash
npx cap add android
npx cap sync android
```

4. Build Debug or Release APK via Gradle:

```bash
cd android
./gradlew assembleDebug
# Or for a signed release APK:
./gradlew assembleRelease
```

The debug APK is generated at `android/app/build/outputs/apk/debug/app-debug.apk`.
You can also open the native project in Android Studio with:

```bash
npx cap open android
```

## Verification Scripts

- `npm run typecheck` — TypeScript check
- `npm run lint` — ESLint check
- `npm run build` — Prisma generate + Next.js production build

## Automated Android Releases (`/download`)

- Pushing to `main` (or pushing a `v*` tag / running **Release Android APK** via GitHub Actions) builds `android/app/build/outputs/apk/release/app-release.apk`, generates `release.json`, and publishes a GitHub Release marked as `latest`.
- The website route [`/download`](app/download/page.tsx) and direct download endpoint [`/api/download/apk`](app/api/download/apk/route.ts) always fetch and serve the latest published APK automatically.
- For consistent upgradeable release signing in CI, add GitHub repository secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` (otherwise Gradle falls back to debug signing).
