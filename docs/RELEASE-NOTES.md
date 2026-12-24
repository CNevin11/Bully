# v0.1.0 — Development milestone 1 / camera feasibility

## Implemented

The prior standalone design prototype remains unchanged. This is a separate modular static app: maintained approved visual identity, scoring/domain module, real camera pipeline, manually guided projective calibration, independent checks, provisional candidate review, captured private labels and dataset replay. The requested early focus on camera feasibility takes priority over a formal framework rewrite.

## Design decisions

- Dependency-free ES modules rather than immediately migrating the accepted interface to React/Vite. This minimizes setup and keeps Pages deployment simple while the iPhone camera foundation is evaluated. Later framework choice is not locked.
- Game persistence is the original browser-local format for continuity; camera sample images are in IndexedDB. Browser persistence/offline PWA behavior still needs actual device verification.
- Fit 8 outer-double landmarks; check actual 4 hold-out points. Nominal radii: 6.35/15.9/99.4/107.4/162/170 mm. Target 600 px projected minimum, independent median ≤2 mm and max ≤4 mm. The user must validate the actual overlay/board.
- Frame processing uses ~5 Hz timer gated by new video time and downsampled board crop (max long side 520 px) for change gating. This is a first experimentation configuration, not an optimal detector. Tip review uses full intrinsic pixels. No machine learning trained.
- Drift checks compare rough normalized grayscale patches at stationary outer ring landmarks and pause on sustained large change; this is heuristic. A camera shift can go undetected. Human validation is required.
- Candidate endpoint heuristic is explicitly unverified. No autonomous visit commit. Camera requires per-candidate review for this trial; once measured detection meets gates, move to per-visit review. Miss/bounce-out explicit.
- Dataset crop images/labels are only persisted when opt-in is checked; no remote services. Replay uses saved images/data to rerun the first heuristic, and reports captured-labelled metrics separately from live accuracy. JPEG compression/replay can differ from the live raw frame stream.

## Verification completed

Automated tests: 21 checks in Node, including synthetic calibrated projection and reject gates; domain scoring/checkout exhaustive validity sweep; artificial frame difference/occlusion and synthetic elongated component; mocked DOM/app-camera integration, player persistence/stat/chart behavior, and mocked camera lifecycle (request constraints, permission denial, cancellation, secure context).

Not verified: actual rendered browser UI, iPhone Safari/home screen/permission, board framing resolution, real calibration accuracy, sustained camera/CPU performance, service-worker/offline behavior on phone, real dart tip localization or scoring accuracy. Physical gate remains blocked until testing on iPhone 12 using the HTTPS Pages URL.

## Next

1. Deploy to agreed GitHub Pages repository. Verify HTTPS actual page.
2. Complete iPhone 12 physical test checklist and collect a small opt-in sample export.
3. Evaluate samples/independent attempt tally. Fix observed capture/calibration issues first.
4. Grow labelled dataset; improve detector from measured failures; consider a compact keypoint model only if baseline shows need. Do not use a model, dataset or third-party code without licensing review. Remain free and local.

# v0.1.1 — Assisted calibration
- Start rear camera, confirm the board is empty and mount stable, then select **Auto-calibrate board**.
- A local colour-and-geometry detector attempts to locate both scoring rings. No API, image upload or learned model is used.
- The yellow 20 marker should sit on red double 20. Shift labels by two sectors if necessary (colours alone do not identify absolute numbers).
- All 12 points are suggested but require separate human confirmation. Tap/drag the selected point or nudge by one original-image pixel. Use Previous point or Edit points to revisit corrections. Manual calibration always remains available.
- Incomplete/weak ring matching falls back to manual; the existing resolution, visibility and held-out geometry checks are still required. Since proposals share a template, residuals by themselves are not evidence of detection accuracy.
- Synthetic image tests exercise front-on, oblique, dim and cluttered scenes. One supplied screenshot of a board displayed on a phone produced a plausible 12-point proposal. No live physical dartboard/iPhone result has been verified.

# v0.1.2 — Automatic provisional draft test
- The previous version deliberately stopped on each detected change for individual review. Synthetic simulation reproduced this and showed thin darts could be rejected by its global change threshold.
- New local component detection supports smaller, lower-contrast coherent changes. It requires a repeated change and checks the frozen frame before accepting a suggested dart. Multiple substantial changes, obstructions and ambiguous compact changes are withheld/reviewed.
- **Start watching** now defaults to auto-fill provisional scores. Wait until each draft appears before the next throw. Suggestions are estimates (not verified contact points). A clear review prompt appears after three proposals or a possible checkout/bust; tap any slot and correct it with the existing scorer.
- Main remaining score is the confirmed value for manual and camera entry. The small note previews the new value. Confirmation is the only action which records the visit and deducts points. The board-clear gate also checks for local changes rather than relying only on a global fraction.
- Optional labelled capture works in auto-fill mode: only store a sample after final visit confirmation using the reviewed score, preserving corrections. For contact-point training labels, turn auto-fill off. Images never leave the device unless exported.
- Manual review and miss/bounce-out entry remain available.
- Synthetic calibrated frame simulation with real scoring callbacks: S20 → S6 → S3 automatically; 501 remains unchanged; edit S6 to T6; confirm 41 → 460; no duplicate counting, cleared board restores watching. This tests orchestration and simple vision fixtures, not physical dart detection or tip accuracy.
