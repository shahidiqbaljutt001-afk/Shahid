# ROYAL JUTT — Complete Original Source Code & Android Backup

**ROYAL JUTT** is a full-stack real-time voice lounge, synchronized music room, social community, and multiplayer HD gaming platform. This repository preserves the **complete, unmodified original application** (`src/`, `server.ts`, `public/`, Firebase rules) alongside the **Android Native Kotlin/Compose project** (`android-native/`) and Play Store packaging tooling.

---

## 1. Complete Project Structure

```text
.
├── index.html                      # SPA entry point & SEO metadata
├── package.json                    # Dependencies & npm scripts (dev, start, build, lint)
├── vite.config.ts                  # Vite + Tailwind CSS + Workbox PWA manifest config
├── tsconfig.json                   # TypeScript configuration
├── metadata.json                   # App identity & permissions
├── .env.example                    # Safe environment variable template (NO secrets)
├── .gitignore                      # Git exclusions (node_modules, dist, data, keystores, .env)
│
├── server.ts                       # Express + HTTP/WebSocket server & REST APIs (/api/*, /ws)
├── src/
│   ├── App.tsx                     # Main SPA shell, routing, minimized room player & auth state
│   ├── main.tsx                    # React 19 bootstrap
│   ├── index.css                   # Tailwind CSS global styles
│   ├── lib/firebase.ts             # Firebase App, Auth, Firestore (named DB), Storage init
│   ├── shared/                     # Shared TypeScript types, level curves, stickers, decorations, games
│   ├── services/                   # API client, WebSocket client, WebRTC voice engine, music & SFX
│   ├── hooks/                      # PWA install & helper hooks
│   ├── assets/images/              # All original logos, frames, banners, avatars & game icons
│   ├── server/                     # Server modules (auth, db, realtime, games, autoGames, gameRooms, mailer, rbacAdmin, youtube)
│   └── components/                 # All UI views, VoiceRoomView, MinimizedRoomWidget, ControlPanelView, Inbox, Moments, Wallet & Games
│       └── games/                  # JackpotSlotGame, TeenPattiHdGame, TeenPattiLiveGame, FruitWheelGame, DragonTigerGame, BigEaterGame, LudoHdGame, CarromHdGame, Pool8BallGame, ChessHdGame, DominoesHdGame, etc.
│
├── public/                         # Static icons, favicon, offline page & Play Store graphics
│   ├── playstore/                  # 512x512 icon, 1024x500 feature graphic, phone screenshots
│   └── pwa-*.png                   # PWA launcher icons
│
├── firebase-applet-config.json     # Firebase Web SDK project configuration (no admin private keys)
├── firebase-blueprint.json         # Firestore schema & entity blueprint
├── firestore.rules                 # Firestore security rules
├── storage.rules                   # Firebase Storage security rules
├── security_spec.md                # Security specification
├── PLAY_STORE_LISTING.md           # Google Play Store copy & Data Safety guide
│
├── android-native/                 # Separate Android Native Kotlin + Jetpack Compose project
│   ├── build.gradle.kts
│   ├── settings.gradle.kts
│   ├── gradle.properties
│   ├── keystore.properties.example # Release signing template (copy to keystore.properties locally)
│   └── app/
│       ├── build.gradle.kts
│       ├── proguard-rules.pro
│       └── src/
│           ├── main/AndroidManifest.xml
│           ├── main/java/com/royaljutt/app/  # MainActivity, Application, API/WS/Firebase repos, Compose UI screens
│           ├── main/res/                     # Launcher icons, colors, strings, themes
│           └── test/java/com/royaljutt/app/  # Unit tests
│
├── scripts/build-playstore-aab.sh  # Bubblewrap TWA builder (packages exact web/PWA app as signed APK & AAB)
└── .github/workflows/              # Cloud CI workflows for APK & AAB builds
```

---

## 2. Preserved Features

- **Auth & Profiles:** Permanent sign-in/registration, password reset, role-based hierarchy (`super_admin`, `manager`, `admin`, `bd`, `agency`, `host`, `user`), ID/Gifting/Game level badges, frames, and self-service account deletion.
- **Voice & Video Lounges:** Up to **30 microphone seats**, real-time WebRTC/WebSocket audio & mic mute/lock/kick controls, Room Owner & Admin permissions, **Room Minimize floating widget**, synced room DJ music & YouTube Cinema playback, VIP/SVIP Room Galleries, PK Battles, Lucky Bags, and animated/video gifts.
- **Games:** Jackpot Slots (`JackpotSlotGame`), Teen Patti HD & Live (`TeenPattiHdGame`, `TeenPattiLiveGame`), Fruit Wheel (`FruitWheelGame`), Dragon Tiger (`DragonTigerGame`), Big Eater (`BigEaterGame`), Ludo HD, Carrom HD, 8-Ball Pool, Chess, Dominoes, Party & Puzzle games.
- **Economy & Social:** Dual Coin Wallet (`Own Coins` + `Exchange Coins`), atomic Coin Exchange, daily bonuses, gift combos & Lucky Backup rewards, Direct Message Inbox (text, photo, video, voice), Moments feed, Bonds, Families, and Global Rankings.

---

## 3. Running the Full-Stack Backend & Web/PWA App

### Prerequisites
- **Node.js 20+** and `npm`
- **Build tools** for native `better-sqlite3` (`python3`, `make`, `g++` on Linux/macOS, or Visual Studio Build Tools on Windows)

### Setup & Start
```bash
# 1. Install dependencies
npm install

# 2. Create your local .env from the template (never commit .env)
cp .env.example .env
# Fill in SESSION_SECRET (32+ random chars), APP_URL, and optional SUPER_ADMIN_PASSCODE / email keys

# 3. Run development server (Express + Vite + WebSocket on port 3000)
npm run dev

# 4. Production build & run
npm run build
NODE_ENV=production npm start
```

### Required Environment Variables (`.env`)
| Variable | Purpose |
| :--- | :--- |
| `PORT` | Server port (defaults to `3000`) |
| `APP_URL` | Public HTTPS URL of your deployed backend |
| `SESSION_SECRET` | Random secret (>= 16 chars) used to sign auth JWT/session tokens |
| `SUPER_ADMIN_PASSCODE` | Optional master passcode for Super Admin control panel claim |
| `RESEND_API_KEY` or `SMTP_HOST` / `SMTP_USER` / `SMTP_PASS` | Optional email delivery for Forgot Password codes |
| `GEMINI_API_KEY` | Optional Gemini API key if using AI helpers |

---

## 4. Firebase & Database Configuration

1. **SQLite (`data/royal_jutt.db`) & Local Media (`data/*`):**
   - Created automatically on first server start by `src/server/db.ts`.
   - User accounts, rooms, custom gifts, coin transactions, and uploaded media in `data/` are **not** included in source backups for privacy. Back up the `data/` directory separately when migrating servers.
2. **Firebase (`oceanic-source-3pjks`):**
   - Web config is in `firebase-applet-config.json` (uses named Firestore DB `ai-studio-royaljutt-7155de6b-6a50-474c-a49f-5e73d87418d5`).
   - Deploy `firestore.rules` and `storage.rules` via Firebase CLI (`firebase deploy --only firestore:rules,storage`).

---

## 5. Building for Android (Android Studio & Play Store)

You have **two** ways to build Android APK / AAB outputs:

### Option A — Build the Native Kotlin/Compose Project in Android Studio (`/android-native`)
1. Open **Android Studio** -> **Open** -> select the **`android-native/`** folder.
2. Let Android Studio sync Gradle (downloads Gradle 8.9, Android SDK 35, Compose, Firebase, OkHttp, Coil, Media3).
3. *(Optional)* Update `BACKEND_BASE_URL` in `android-native/app/build.gradle.kts` if you deploy `server.ts` to a new domain.
4. *(Optional)* If using your own Firebase Android config, download `google-services.json` for package `com.royaljutt.app` from Firebase Console and place it at `android-native/app/google-services.json`.
5. For release signing: copy `android-native/keystore.properties.example` to `android-native/keystore.properties` and generate/point to your `.jks` keystore (`Build -> Generate Signed Bundle / APK...`).
6. Or run **GitHub Actions -> `Build Native Android APK & AAB`** on GitHub to compile & sign in the cloud.

### Option B — Package the Exact Full Web/PWA App for Android (`scripts/build-playstore-aab.sh`)
If you want **100% of the web app UI, all 15+ games, and the minimized room widget** wrapped as a full-screen Google Play Trusted Web Activity (APK + AAB):
1. Deploy the Node.js server (`server.ts` + built `dist/`) to an HTTPS domain (e.g., Google Cloud Run).
2. Run:
   ```bash
   ./scripts/build-playstore-aab.sh https://your-live-domain.com
   ```
   Or trigger **GitHub Actions -> `Build Signed Android APK & AAB`** with your live URL.
