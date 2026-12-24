# Build prompt — free local darts autoscorer

Use this prompt with the accompanying **Darts-Autoscorer-Technical-Specification.md** as the project source of truth.

---

Act as the senior software engineer and computer-vision lead for a new, original personal-use steel-tip darts autoscorer. Read the supplied technical specification completely before implementation. The product owner wants to give their brother a free alternative to subscription-based scoring apps. Use a conventional dartboard and a single tripod-mounted iPhone. Do not reproduce the branding, visual interface, proprietary code, or assets of any existing product.

## Outcome

Build a mobile-first, installable Progressive Web App (PWA) using React, TypeScript and Vite, suitable for static HTTPS deployment on GitHub Pages. It must be usable without an account, subscription, paid inference service, backend or special hardware. The manual scorer must work irrespective of camera availability. The long-term camera system should process live video locally, propose each dart's score and allow one-tap confirmation of the whole visit with fast correction. I want checkouts, remaining points, solo and local multiplayer, reliable calibration, and diagnostic/capture tools to build a private training dataset.

Treat the single-camera vision as a research problem, not a guaranteed implementation. Report observed accuracy honestly; never label simulated results as physical testing.

## Deliver in controlled milestones

**Milestone 1 — functional, offline manual scorer (implement first).**
- Inspect the available repository and existing files before changing anything; do not overwrite unrelated work. If new, initialize an original project with clear module boundaries.
- Pure TypeScript X01 scoring and event-replay engine. Support 301, 501, 701; 1–2 named local players selected from saved profiles or newly created on demand; stable player identity independent of names and match slots; straight-in/double-out; best-of legs; legal per-dart tokens S/D/T 1–20, outer bull 25, inner bull 50, MISS 0. Bust restores start-of-visit remainder if negative, 1, or zero without a double; do not continue beyond a valid checkout or bust. Manual undo/edit, recalculation, durable session resume.
- Compute valid checkout paths for remaining score and 1–3 darts by enumerating legal sequences ending on a double or bull, with practical ordering and separate suggested leaves for unreachable scores. Test 170, 169, 121, 45, 40, 50, 60 with one dart, and common busts/finishes. No false checkout suggestions.
- Mobile game UI: large remainder, active player, three individually editable dart slots, provisional visit and checkout, obvious confirm button, clear leg/match status, high contrast, responsive original visual language. Avoid accounts, upsells, ads and filler.
- Persistent player profiles, match/visit archive, and individual progress. Select existing or add new players in New Match; never require re-entering names. Tie every confirmed visit to a stable player and match ID, preserve completed/unfinished matches; undo/edit must update archives rather than duplicate records. Player Progress: select a profile and optional comparison, daily timeline charts for weighted 3-dart average, highest visit, highest checkout (entire confirmed winning visit; no value on days without a successful finish), 100+ visits, 180s and legs won; filter 7 days/30 days/all time; display actual chart data and separate clearly marked example data. Include clearly labelled dashed linear trend lines for each selected player, fit to actual dates in the filtered range, only when two or more daily points exist. History filter by profile. Include tests for distinct players, repeated games, reload, undo/reconfirm and isolation of samples.
- IndexedDB game/event/profile persistence; export/import player records; service worker, manifest, relative paths; build/test and GitHub Pages workflow, documented deployment. Host-ready when finished, but do not deploy publicly without a resolved destination/authorization. No external APIs required during play.
- Unit and integration tests; mobile viewport smoke tests. Run typecheck/lint/test/build and document actual results. Verify offline cache, reload and game recovery.

**Milestone 2 — camera and calibration feasibility.**
- Start only after manual core passes tests. Implement rear-camera capture via getUserMedia from a user gesture, permission errors, actual resolution reporting, playsInline, frame callback/fallback, foreground/wake-lock and stream interruption handling. Do not claim rear camera quality, focus/exposure control, frame rate or device performance without measuring actual iPhone.
- Guided mandatory camera calibration. Full board visibility and resolution/angle/stability guidance, empty board, 6–10 named board-plane landmarks with known coordinates, robust homography/inverse, held-out validation, projected ring/wedge overlay, save calibrated geometry and reference profile; detect movement, rotation, blur/resolution changes and pause/recalibrate. Use safe stable mounting outside throw/ricochet paths; ask for intended phone model/iOS, board make/model and safe room layout before physical testing. Never place a device in the direct flight lane.
- Provide diagnostics screen with live feed, ROI, actual pixel dimensions, projected minor scoring diameter, calibration residuals, frame rate/latency, state, replay import and export. Opt-in private frame capture with before/after images, predicted and independently corrected labels, contact pixel when visible and failure reason; no automatic uploads.
- Implement a deterministic replay source and synthetic geometry fixtures. Real-device requirements are blocked until the user/brother tests the HTTPS app on actual iPhone Safari and as Home Screen PWA. Prepare a concise test sheet with positions, independent ground truth and reporting metrics, following the specification.
- STOP/REPORT if the live browser camera foundation or safe calibration fails. Retain working manual game. Do not proceed to a heavy model until the cause is understood.

**Milestone 3 — experimental auto-scoring.**
- Build replaceable detector interface and event state machine. Implement controlled fixed-camera CV baseline using settled before/after difference, motion/stability and hand/lighting/drift gating, full-resolution tip localisation candidates, confidence and new-event association. A dart tip at the board surface is the target, not a dart bounding box centre. A homography maps only points on the board plane. Track prior candidates and permit clustered darts; prevent duplicates, do not count removal as a new throw.
- Integrate proposed per-dart events with review slots, provisional checkout/bust/win, quick edit/add/remove/miss, one-tap visit confirmation, next-player clear-board gate and durable committed log. Missing/bounce-out darts must be manually recordable without false certainty. The detector must never directly commit game state. Recalibration/camera-loss/manual fallback must preserve scores.
- Test replay against independent labels. Publish precision, recall, false events, raw all-attempt and retained-dart exact token accuracy, full visit accuracy, corrections per visit, latency and calibration error. Count misses, duplicates, abstentions and false positives rather than filtering them out. At least 100 real retained throws plus separate idle/removal/miss tests for proof gate; physical accuracy not verified until recordings/device tests exist.
- Only after baseline evaluation and sufficient permissioned local ground truth, investigate a compact independent tip-keypoint model via ONNX Runtime Web / WASM (single-thread compatible defaults). Do not download or redistribute DeepDarts code/data/weights or other third-party artifacts with uncertain licensing. Audit dependencies, model and dataset licenses. Do not train on test data. Compare baseline, learned and hybrid on session-separated held-out replay; keep manual and low-confidence behavior. If physical accuracy or sustained runtime is not good enough, document the blocker and propose the smallest next experiment.

**Milestone 4 — beta readiness (later, after evidence).**
- Personal-use acceptance targets: at least 300 independently labelled real attempts across three or more sessions; aim ≥95% uncorrected retained-dart token accuracy, ≥97% retained recall, ≥95% precision, ≥80% exact full three-dart visits, ≥99% confirmed visit accuracy, ≤20% visits needing correction, p95 settled-to-visible latency ≤2 s and ≤1 idle false detection per 10 min. Measure and separately report all attempts including misses/bounce-outs, confidence coverage and a 45-minute device run. These are proposed targets, not achieved claims.
- Native iOS is NOT part of initial work. Consider it only if a measured browser limitation prevents acceptable performance. Preserve camera and detector interfaces for possible AVFoundation/Core ML implementation. Avoid recurring fees and weekly signing inconvenience unless a native benefit warrants it.

## Engineering hard requirements

- No backend requirement or paid APIs; never put any camera data into a public repository. App assets can be fetched over HTTPS; keep play/inference local. Respect storage quota/eviction, privacy and opt-in dataset capture.
- Separate `domain`, `camera`, `calibration`, `vision`, `storage`, `ui` and tests. Use pure deterministic rules/scoring geometry. All detector sources produce provisional events with IDs, timestamp/order, confidence and source. User confirmation commits once; corrections replay from events.
- Board orientation, wheel order and bull/ring geometry follow spec and verified actual board profile. Use actual intrinsic video pixels, account for view scaling, distortion and uncertainty near wires; show adjacent candidate segments. Never assume one camera can see occluded tips.
- Bounded frame processing, UI remains responsive, no unbounded image buffers, memory cleanup, stop capture when inactive. Optimize only from measurements.
- Version schema, model and calibration. Add tests, fixtures, reproducible commands, setup guide, developer README, known limitations, test plan and license/provenance notes. Don't include private data or secrets. Never pretend a mock detector or generated fixture is successful live auto-scoring.
- Focus on functionality and clear interaction, not copying an existing interface. Build small, maintainable pieces; separate experiment work from production game rules.

## First work instruction

Begin with Milestone 1 as a complete working release and prepare a physical-device test checklist for Milestone 2. Return:
1. Exact changes and architecture, tests and build results.
2. How to run locally and deploy to Pages; if deployment is possible and authorised, provide the verified URL.
3. Manual gameplay demonstration / smoke-test evidence, offline/resume behavior, and known limitations.
4. Next milestone plan and only the physical information needed from me (iPhone model/iOS, board and setup). State what you could not verify.

Do not begin native signing, paid services, public data release or model training. Do not move beyond a failed milestone on the assumption that future AI will solve it. Use the specification's decision gates and stop/report blockers. A robust free scorekeeper plus a measurable camera feasibility plan is better than a superficially working but untrustworthy automatic scorer.
