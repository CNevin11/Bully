# Bully — Darts scorer v0.1.15 (hybrid detection and spoken scores)

Bully is a private-data-first, free, local steel-tip darts scorekeeper. This first development build preserves the approved green/white/red interface and replaces the simulated camera prototype with a real, experimental browser Camera Lab. **No live iPhone, camera accuracy, thermal, or offline-install claim has been verified yet.**

## New in v0.1.15 — Hybrid camera detection and spoken scores

The hybrid camera engine uses the unmodified InstaDarts 960-pixel trained TFLite keypoint model (AGPL-3.0-only) through the local LiteRT.js runtime. Bully's code and model distribution are now AGPL-3.0-only, with public source available in the GitHub repository. The LiteRT runtime remains Apache-2.0; see its notices. No Winmau code is used.

1. Upload all release files and folders, including `models/` and `vendor/litert/`, to the existing Pages source. Do not upload personal images or backups. Check *both* displayed versions are v0.1.15.
2. Select **Hybrid AI + visual detection (recommended)** in the camera panel. Start camera, calibrate an empty board, verify the overlay, and click Start watching.
3. First use downloads the local model and WASM runtime in the background. The visual detector can operate while it loads. Tap **Test voice** once to check the browser permits spoken scores; Speech remains optional. Throw one dart, wait for its provisional score, then throw again. Confirm the current visit to deduct the points. A missed dart must still be entered manually.
4. Remove darts after confirmation; three consecutive near-empty, visually verified frames rearm the visit. If the engine is unavailable, select **Stabilised visual detection (fallback)** and verify the empty board again.
5. In Camera diagnostics, Change area reports the new visual change and Frame processing reports the AI inference duration or visual fallback. AI does not upload camera images.

Known limitations: the model can miss closely overlapping or obscured tips and incorrectly score hits close to wires. CPU/WASM may be noticeably slower than a native app. Three persistent visual observations are needed; do not throw before the draft appears. AI-only remains a diagnostic option. Model weights are unchanged; no live retraining is performed. Existing opt-in training samples retain confirmed labels and detector evidence. A real iPhone test remains required. The fallback uses fixed-landmark registration, bounded translation, exposure normalization and an incremental baseline. It no longer permanently pauses just because brightness changes.

## Mac + iPhone camera setup

- Enable Continuity Camera on the iPhone in Settings → General → AirPlay & Continuity. Mac and iPhone must share the same Apple Account and have Wi-Fi/Bluetooth on. The rear camera should be safely mounted, landscape, with the board fully visible. USB or wireless is supported by macOS.
- Quit apps using the phone camera, including QuickTime and Safari camera capture on the iPhone. Lock the phone and select it via the Mac browser. If available, turn off Center Stage, Portrait, and other dynamic video effects for fixed geometry.
- On the Mac, open Bully over HTTPS, then Open camera. Select the iPhone under Camera source. If names are hidden, start Automatic, grant camera permission, refresh cameras, choose the iPhone, and click Switch camera. The metadata confirms the actual stream label and dimensions.
- Do not confuse ordinary USB screen mirroring with an exposed webcam. If Continuity Camera is unavailable (including different Apple Accounts), Bully cannot manufacture a webcam device; a separate phone-as-camera streaming implementation would be needed.
- Camera access and stored calibration are local. Switching releases the previous stream and requires verifying/calibrating the new view. Existing confirmed scores and player records are not changed.
- Apple setup details: https://support.apple.com/en-gb/guide/mac-help/mchl77879b8a/mac.


## Quick start

- The manual scorer runs from an HTTP server or an HTTPS static host; opening a local HTML file directly is not supported by the modular app.
- From this directory, run `python3 -m http.server 8080` (or `npm run serve`).
- Open http://localhost:8080 in a desktop browser. Localhost on the **same device** is a secure-context exception. An iPhone browsing your Mac's ordinary HTTP LAN address cannot be relied on to obtain camera permission.
- For the phone test, deploy the folder contents to an HTTPS GitHub Pages site (instructions below).
- No package installation, paid API, database server or Xcode is required.

## Features

- Manual or camera-assisted 301/501/701, double-out, confirmed visits, bust/checkout, legs, undo/correction. Dedicated Practice button prompts for a saved or new player and permits unlimited legs; ending practice saves confirmed visits without recording a competitive win, loss or forfeit.
- Saved player profiles, match history, comparison and per-player trend graphs, average, highest score, highest checkout, 180s, 100+ visits, legs won; local backup/import.
- Select any browser-exposed video input (automatic selection prefers the rear camera by default); refresh the list after granting permission and explicitly switch without changing the confirmed score. Calibrate each camera/view separately. Real stream resolution, explicit start/stop, foreground-only lifecycle. Startup reveals the live feed, waits for four fresh stable frames, matches distributed wire patches despite exposure changes, corrects a small consistent translation and captures a new empty-board baseline. If matching fails, the confirmed calibration is retained and a transparent live overlay is presented. If the user verifies that the overlay is aligned and the board is empty, one confirmation captures that live frame directly as the reference and starts scoring without repeating automatic alignment. Preview-only status is separate from active scoring.
- Assisted calibration: local red/green ring recognition proposes twelve named points; verify the 20 marker, rotate labels if necessary, then individually confirm or drag/nudge each point. Manual fallback remains available. Failed geometry can be edited without recapturing.
- Frozen-image calibration: eight fit points, four held-out check points (must be inspected against real wires, because auto-proposals are correlated), magnifier/nudge, projective overlay, fit residual and projected diameter gates; verify saved setups with four fresh checks.
- Local change-component detection with three fresh stable observations, multi-contrast tip refinement near scoring wires, and temporal score voting. Experimental auto-fill of provisional dart scores (default); amber dots identify ambiguous or near-wire estimates; compact or multiple changes require individual review. The confirmed score remains unchanged until the human reviews and confirms the visit. The user-facing camera panel displays the approved empty-board image: the live video continues rendering behind it for on-device analysis. The empty reference stays fixed; the comparison baseline advances only after a draft is accepted or manually reviewed, preventing repeated counts. Live preview can be enabled for diagnostics.
- Board-clear gate after visit confirmation; experimental stationary outer-ring patch comparison; invalidation when stream resolution changes.
- Opt-in cropped JPEG sample capture (before/after and human labels, calibration, proposed score, negatives, misses), local IndexedDB export/delete; replay matching exported samples locally with candidate coverage and raw token comparison.
- Offline-cache infrastructure and Home Screen manifest, not verified on physical iPhone.

## Deployment to GitHub Pages

1. Create or identify the repository. Do not include private player backup or camera dataset files.
2. Put **the contents of this folder** in the repository root (index.html should be at the Pages source root). Preserve `.nojekyll`, assets, src and manifest.
3. Commit/push to the intended branch. In the repository Settings → Pages choose Deploy from a branch, then the intended branch and root folder. Ensure HTTPS is enabled. A suitable GitHub Pages repository may be public; this must not contain recordings or personal records.
4. Open the actual Pages URL on the iPhone in Safari (not a download preview/chat iframe). It may take time for the site to become available. All URLs are relative to support project Pages paths.
5. In Safari, choose Add to Home Screen for the installable web experience; test Safari first, then Home Screen mode. First load requires network; verify offline after cache installation. Camera permissions are browser/device-dependent.
6. See `docs/IPHONE12-TEST.md` for the physical test.

The first release was deployed by the user to CNevin11/Bully. This updated release is not uploaded automatically. Upload the update to the folder that contains the live index.html; do not nest it in another version folder.

## Data and privacy

Player state/records use the original localStorage event format for this first compatibility build; Camera Lab images use separate IndexedDB with explicit opt-in. Both are origin/device-local and can be evicted; export backups. Production migration of game archives to IndexedDB remains a planned engineering task. No telemetry, payments, remote storage or camera upload. Record only the board from a safe mount, and share samples privately. Keep `bully-camera-samples-*.json` and player backups out of GitHub; the .gitignore is a guard, not a security boundary.

## Tests

```sh
npm run check
npm test
```

No external dependencies. Unit tests cover calibrated board geometry, X01/checkout, synthetic change-gating/endpoint behavior; a mocked DOM/camera-boundary smoke test checks original game/profile/stat behavior and a camera proposal's separate draft/commit lifecycle. Tests also cover synthetic front-on, rotated/oblique and dim/cluttered board proposal generation. A screenshot of a board shown on a phone also produced all twelve proposals in an ad-hoc development check. Startup simulations exercise exposure and contrast shifts, bounded translation, large movement, blank views, prematurely landed darts, stable frame timing and stale-frame cancellation. The direct live-confirmation fallback is tested through to three sequential proposals with an unchanged reference and no duplicate counts. A three-dart synthetic frame simulation uses the actual camera processing and real scoring callbacks in a mocked DOM, verifying automatic drafts, no duplicate counts, editing, 501 unchanged until confirmation, confirmed sample labels, clear-board gating and manual review. Tests do not claim live camera accuracy or rendered phone UI correctness.

## Source overview

- `index.html`, `styles.css`, `assets/`: approved original Bully UI/logo.
- `src/app.js`: game presentation and event/profile/archive/stat handling.
- `src/domain.js`: pure X01 scoring and checkout.
- `src/geometry.js`: nominal board model, named landmarks, normalized projective fitting, independent check/error gates, tip to score.
- `src/auto-calibration.js`: colour segmentation, ellipse hypotheses, projective two-ring template and proposed landmarks.
- `src/camera.js`: live browser camera and calibration UI, stability/clear gates, candidate human review and sample capture.
- `src/vision.js`: experimental, deterministic grayscale difference and endpoint candidate functions.
- `src/dataset.js`, `replay.html`, `src/replay.js`: private local storage, export and replay.
- `manifest.webmanifest`, `sw.js`: install/cache assets.
- `tests/`: reproducible automated checks.
- `docs/`: test protocol and specification/build prompt.

## Current limitations / next decision gate

This is a **camera feasibility build**, not a production-quality unattended detector. The fixed-camera baseline cannot guarantee identification of a physical tip, occluded darts, misses, motion or shadows. Auto-fill is an experimental testing convenience: wait for a draft after each dart and review every visit; disable auto-fill for per-dart review. Do not take a guessed endpoint as a verified label; tap the contact point when visible, or label its score only. A miss/bounce-out must be manually recorded. The drift check is a heuristic and may pause on benign changes or miss some movement. Calibration uses a configurable-code nominal standard board, not a measured model-specific spider, and may need correction for a particular board. Resolution, stability and validation thresholds are acceptance targets, not measured claims.

The first camera milestone is an actual iPhone 12 **HTTPS** smoke test, followed by stable captured and independently labelled examples. Benchmark the baseline with replay before selecting/training an ML model. Automatic provisional drafts are now available for supervised testing, not validated unattended scoring. Benchmark physical detection coverage and accuracy before relying on it. Never auto-commit a visit.
