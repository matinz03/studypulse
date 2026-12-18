# StudyPulse agent handover

## Current release

- [StudyPulse v2](https://v2.study.matinz03.tech/) runs from `codex/studypulse-v2` in [matinz03/studypulse](https://github.com/matinz03/studypulse). The deployed app code is `39ef1a0` as of December 18, 2026.
- [StudyPulse main](https://study.matinz03.tech/) serves the original frontend. Main and v2 share the production API, accounts, and SQLite data.
- [Android downloads](https://v2.study.matinz03.tech/android/) currently offers **1.2.1**, Android version code **4**. The app package is `tech.matinz03.studypulse`.
- [University](https://university.matinz03.tech/) serves public course material and the shared chat service. The model change is in [matinz03/University](https://github.com/matinz03/University/tree/codex/study-coach-model), branch `codex/study-coach-model`, deployed at `0b72ebb`.

The root README records earlier iterations. Use this file and the current code to understand what ships on v2.

## Where to work

| Area | Source and behavior |
| --- | --- |
| Web entry and design | `src/App.tsx` controls app navigation, bootstrap, and timer state. `src/studio.css`, `src/index.css`, and `src/themes.ts` provide layout and theme tokens. Verify narrow widths and light themes when touching shared styles. |
| Focus and analytics | `src/components/FocusView.tsx`, `FloatingTimer.tsx`, and `src/utils/pipEngine.ts` cover the timer and floating controls. `SubcategoryInput.tsx` and `StudyFilters.tsx` cover subject tags and the filters used in Feed and Compete. Keep untagged historical sessions usable. |
| Quest | `src/components/EclipseView.tsx`, `EclipseWalk.tsx`, and `server/eclipseEngine.js` implement Eclipse and the `/api/eclipse` state and action endpoints. Eclipse is the current Quest game. The older game code still has references elsewhere in the project. |
| University Vault | `/#/vault` opens `UniversityVaultPanel.tsx` and `UniversityExamWorkspace.tsx`. The Vault has University Exams and Notes & Goals. Flashcards, Calculators, and Mock Exam have been removed from this frontend. Legacy API routes and stored records still serve the original app. The lecture API currently allows the Internet Architecture and Technologies manifest. |
| Study Coach | `/#/coach` opens `UniversityStudyCoach.tsx`. The selected public lecture and chat remain in memory while switching pages. `server/universityVault.js` handles synced attempts, exam calls and study blocks, and streams chat through University. University `chat/server.mjs` selects `z-ai/glm-5.3:free` using its existing OpenRouter configuration. |
| Photo and exam planning | `ExamPhotoImport.tsx` and `examCalls.ts` run Tesseract locally, normalize display names and dates, and present editable results. `ExamCallWorkspace.tsx` and `examCallPlanner.ts` compare both calls, keep later-session exams out of the selected plan, weigh booking status and availability, and produce a draft. Saved calls and blocks sync through StudyPulse. Images, dates, and study availability stay out of chat requests. |
| Android | `mobile/App.tsx` hosts the WebView and checks for APK updates at startup and foreground return. The Kotlin module under `mobile/modules/focus-android/android/` owns the WebView bridge, Photo Picker, timer controls, notifications, and alarms. `FocusAndroidModule.kt` sets the v2 host. |

## Local setup

Use Node 22 to match the web Docker image. From the project root, run `npm ci`, then use two terminals.

```sh
npm start
npm run dev
```

Vite runs on `http://localhost:5173` and proxies `/api` and `/ws` to port 8080. Open the Vite URL and register a disposable local account. `DB_PATH` can point at a temporary SQLite file outside the repo. Use port 8080 with Vite or update the proxy for a different port. To test the production bundle, run `npm run build` then open the Express URL on port 8080. The backend creates its local schema on startup.

Android dependencies are installed separately with `npm ci` in `mobile/`. Run `npm run typecheck` there and build through Expo prebuild or an existing native Android workspace. For example, on a configured workstation run `npx expo prebuild --platform android`, then `gradlew.bat :app:assembleRelease` from `mobile/android` on Windows, or `./gradlew :app:assembleRelease` on Linux. Check the generated Gradle version values after bumping `mobile/app.json`. The wrapper loads the deployed v2 site by default, so direct it to an approved test environment before end-to-end testing against local data.

## VPS deployment

Use the owner's approved VPS access. The [VPS setup thread](codex://threads/01a0f759-9e9e-7193-bf10-c919c16ec39a) records prior access. Obtain credentials through the owner's existing channels.

| Service | Deployment layout |
| --- | --- |
| v2 frontend | `/srv/apps/studypulse-v2`, service `web` in VPS-local `compose.v2.yaml`. The image is `studypulse-v2-web`, listening on `127.0.0.1:3182`. |
| Shared production API | `/srv/apps/studypulse`, service `web` in `compose.yaml` and `compose.override.yaml`, listening on `127.0.0.1:3122`. The current image is `studypulse-web:exam-calls-25af002`. Volume `studypulse_studypulse-data` mounts at `/app/data` and holds the authoritative SQLite database and server-generated auth and push files. |
| Nginx | `/etc/nginx/sites-available/studypulse-v2` proxies frontend traffic to 3182, and both `/api/` and `/ws` to 3122. The v2 web container has its own local volume for its bundled server. Production user data goes through 3122. The Nginx config also serves the Android manifest and APKs. |
| University chat | `/srv/apps/university`, service `chat`, container `university-chat-1`. Its Compose environment file is protected and may require authorized sudo. The existing key is configured there. |

For frontend-only work, build and test locally, push the v2 branch, and fast-forward the VPS checkout. Tag the running web image for rollback, build the new commit under a unique tag, then point `studypulse-v2-web` at that image and run `docker compose -f compose.v2.yaml up -d --no-build web`. Verify the live HTML references the new entry asset, then smoke-test the affected view. To roll back, restore the previous image tag and recreate only that service.

For shared API changes, stage the backend separately and confirm the production DB mount before rollout. The last University Vault rollout layered the updated `server/universityVault.js` over the existing shared image and changed the Compose override, leaving the original static app in that image. A v2 frontend rebuild alone does not publish shared API changes. Keep the prior image, Compose override, and a recoverable SQLite backup for schema changes. Treat the shared volume as production when running Compose commands.

For a University model change, update the University repo, run `node --test chat/server.test.mjs` with its dependencies installed, and deploy the University chat service. Check the chat health endpoint and a real streamed response using synthetic input. The VPS could not fetch the University GitHub branch over SSH during the last release. A Git bundle created from the approved local worktree was used to transfer the tested commit.

## Publishing an Android update

Web UI changes ship through v2 and appear when the Android wrapper reloads. Native changes require a new signed APK.

1. Increase `expo.version` and `expo.android.versionCode` in `mobile/app.json`. Build a release APK. `mobile/eas.json` has an internal APK preview profile. The current public APK was built locally with Gradle and signed using the owner's existing release key.
2. Verify the package, version, and signing certificate with `aapt2 dump badging` and `apksigner verify --print-certs`. An in-place update must match the signing certificate on the public APK. Keep signing credentials outside the repo.
3. From the matching VPS checkout, run `python3 mobile/publish-android.py /path/to/signed.apk /var/www/studypulse-android`. The script publishes the immutable versioned APK first, then replaces `latest.json` atomically. It rejects older version codes and changes to bytes under an existing versioned APK URL.
4. Verify `/android/latest.json` returns the new version and `Cache-Control: no-store`. Download the release over HTTPS and compare its SHA-256 with the manifest. Test an upgrade from the previous APK on an emulator or device. A newer release opens a download prompt, and installation still uses Android's package installer.

## Verification before handing back

- Run `npm run build`, `git diff --check`, and `node --check server/universityVault.js` for relevant web changes. The tracked `tsconfig.tsbuildinfo` is generated by the build. Keep unrelated changes to it out of feature commits.
- Check the affected page at mobile and desktop widths. The latest Vault change was verified on the live frontend at 360 and 1280 pixels with isolated fixture accounts. University Exams, Notes & Goals, and Study Coach were reachable.
- For exam calls, test a screenshot with split title/date lines, missing years, and booking badges. Confirm two calls per target course, later-session exclusion, explicit second-call selection, and calendar saves with an isolated account. Confirm that a second account cannot read the first account's calls.
- For Android, test on-device photo selection, foreground update checks, and notification actions with the app backgrounded. The Photo Picker and updater were emulator-tested. Expanded Live Alerts, lock-screen controls, and always-on display behavior still need verification on the owner's OnePlus 15R and OxygenOS.
- Use [StudyPulse health](https://v2.study.matinz03.tech/api/health), [University chat health](https://university.matinz03.tech/api/chat/health), and the [Android release manifest](https://v2.study.matinz03.tech/android/latest.json) after deploying the corresponding service.
