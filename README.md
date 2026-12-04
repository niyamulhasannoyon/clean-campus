# Clean Campus

Campus cleanliness reporting, staff dispatch, and cleanup verification platform built with Next.js 15, React 19, Prisma, PostgreSQL, and packaged for Android with Capacitor (`bd.cleancampus.app`). Supports bilingual English and Bengali (`en` / `bn`) interfaces with light and dark themes.

## Features

- **Campus Member App (`/dashboard/member`)**:
  - Submit cleaning reports (`/dashboard/member/report`) with campus zone selection (`CampusZone`), floor and spot details, issue category (`GENERAL_WASTE`, `PLASTIC_BOTTLES`, `FOOD_WASTE`, `OVERFLOWING_BIN`, `WASHROOM_HYGIENE`, `LIQUID_SPILL`, `OTHER`), urgency level (`LOW`, `NORMAL`, `URGENT`), and before-cleanup photos.
  - AI-assisted reporting tools: photo issue analysis (`POST /api/ai/analyze-issue`) and voice-to-report transcription (`POST /api/ai/voice-to-report`).
  - Track report lifecycle (`OPEN` → `IN_PROGRESS` → `COMPLETED`, or `REOPENED` / `CANCELLED`) at `/dashboard/member/reports/[id]`, inspect staff after-cleanup photos, submit 1–5 star ratings (`POST /api/ratings`), or reopen unresolved spots (`POST /api/reports/[id]/reopen`).
- **Cleaning Staff App (`/dashboard/staff`)**:
  - Staff verification gating (`PENDING`, `APPROVED`, `SUSPENDED`), assigned shifts (`MORNING`, `AFTERNOON`, `FULL_DAY`), and zone assignments.
  - Browse `OPEN` and `REOPENED` campus reports, accept assignments (`POST /api/reports/[id]/accept`), upload after-cleanup verification photos with completion notes, and mark tasks completed (`POST /api/reports/[id]/complete`).
- **Community Feed, Realtime & Notifications**:
  - Interactive campus report feed (`/community/posts/[id]`) with likes, saves, nested comments, and content reporting (`POST /api/community/report`).
  - Real-time updates via Server-Sent Events (`/api/realtime/stream`) and optional Firebase RTDB signaling, plus in-app notifications (`/api/notifications`) and FCM push notifications (`/api/push/register`).
- **Admin Panel (`/admin`)**:
  - Strictly `ADMIN`-protected dashboard (supports email/phone login and Google OAuth restricted via `ADMIN_GOOGLE_EMAILS`).
  - Manage staff approvals, shifts, and assigned zones (`/api/admin/staff`), campus zones (`/api/admin/zones`), cleaning reports (`/api/admin/cleaning-reports`), users and suspensions (`/api/admin/users`), content moderation (`/api/admin/reports`, `/api/admin/comments`), password reset requests (`/api/admin/password-resets/[id]`), and audit logs (`/api/admin/audit-logs`).

## Requirements

- Node.js 20+ (Node.js 22+ recommended for Capacitor CLI 8+)
- PostgreSQL 14+
- Android Studio / Android SDK + JDK 21 (for Android APK builds)

## Local Setup & Database

```bash
npm install
cp .env.example .env
```

Configure `.env` (see [`.env.example`](.env.example) for all options):

- `DATABASE_URL`: PostgreSQL connection string
- `JWT_SECRET`: Random secret of at least 32 characters
- `CAPACITOR_SERVER_URL`: Hosted HTTPS URL (or `http://10.0.2.2:3000` for Android Emulator development)
- **Media Storage**: `CLOUDINARY_*` (primary), `S3_*` (fallback S3/R2/Supabase Storage), or local `/public/uploads` + Prisma `StoredAsset`
- **Optional Services**:
  - `OPENROUTER_API_KEY` / `MISTRAL_API_KEY` for AI photo analysis and voice-to-report transcription
  - `NEXT_PUBLIC_FIREBASE_*` and `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` for Analytics, FCM push notifications, and RTDB realtime sync
  - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ADMIN_GOOGLE_EMAILS`, `GOOGLE_ANDROID_CLIENT_ID` for Google OAuth sign-in
  - `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for sliding-window rate limiting

Push the Prisma schema, seed initial campus zones (`AC-1`–`AC-3`, `AD`, `HALL-M1`, `HALL-M2`, `HALL-F1`, `CANTEEN`, `LIBRARY`, `GROUND`) plus the default admin account, and start the dev server:

```bash
npm run db:push
npm run db:seed
npm run dev
```

> **Seed Admin Configuration**: `prisma/seed.ts` reads `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PHONE`, and `SEED_ADMIN_PASSWORD` if set (or falls back to default dev credentials defined in [`prisma/seed.ts`](prisma/seed.ts)). Change the default admin password immediately in production.

The web app runs at [http://localhost:3000](http://localhost:3000).

## Production Deployment

1. Provision a managed PostgreSQL database and configure your environment variables (`DATABASE_URL`, `JWT_SECRET`, storage, and optional Firebase/AI/OAuth keys) in your hosting platform (e.g. Vercel, Railway, Fly.io, or Docker/Node server).
2. Push the schema and seed initial campus zones:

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

[`capacitor.config.ts`](capacitor.config.ts) is configured with `appId: "bd.cleancampus.app"`, `appName: "Clean Campus"`, warm canvas styling (`#F6F4EE`), `androidScheme: "https"`, and `server.url` read from `CAPACITOR_SERVER_URL`.

1. Build the Next.js production bundle:

```bash
npm run build
```

2. Point Capacitor to your hosted HTTPS backend URL (or emulator URL for local testing):

```bash
export CAPACITOR_SERVER_URL="https://your-cleancampus-domain.com"
```

3. Sync plugins and configuration to the Android project:

```bash
npm run cap:sync
```

4. Build a Debug or Release APK via Gradle:

```bash
cd android
./gradlew assembleDebug
# Or for a release APK:
./gradlew assembleRelease
```

The debug APK is generated at `android/app/build/outputs/apk/debug/app-debug.apk`.
To open the native project in Android Studio:

```bash
npm run cap:open
```

## Automated Android Releases (`/download`)

- Pushing to `main` (or pushing a `v*` tag / manually dispatching **Release Android APK** in GitHub Actions via [`.github/workflows/release-android.yml`](.github/workflows/release-android.yml)) builds the Android release APK, generates `release.json`, and publishes a GitHub Release marked as `latest`.
- The website route [`/download`](app/download/page.tsx) and direct download endpoint [`/api/download/apk`](app/api/download/apk/route.ts) serve the latest published APK automatically.
- Configure repository secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` for signed releases, and `GOOGLE_SERVICES_JSON_BASE64` to include `google-services.json` for FCM push notifications.

## Verification Scripts

- `npm run typecheck` — TypeScript type check (`tsc --noEmit`)
- `npm run lint` — ESLint check
- `npm run test` — Unit/integration tests with Vitest
- `npm run test:e2e` — End-to-end tests with Playwright
- `npm run build` — Prisma generate + Next.js production build
