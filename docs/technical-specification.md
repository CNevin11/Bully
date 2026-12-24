# Darts autoscorer — technical specification
**Revision:** 1.3 | **Date:** 24 December 2026 | **Status:** Research and proposed design; no implementation or live-device validation yet

## 1. Objective and product principles

Build an original, free steel-tip darts scorekeeper for personal use. The first deployment is a mobile-first, installable web application, hosted as static HTTPS assets on GitHub Pages. A single iPhone on a fixed tripod observes a conventional dartboard. The system proposes a score for each thrown dart, shows the provisional visit and checkout, and allows the player to confirm or correct it. The game must remain playable when the camera fails, misses a dart, or cannot see the tip.

The primary user is one player practising at home, with local two-player games supported as well. Do not depend on subscriptions, paid vision APIs, accounts, a cloud database, streaming video to a server, special darts, or an electronic board. A free static host is the starting point, not a guarantee of permanent third-party hosting terms. Keep the source portable and self-hostable. Initial downloads require connectivity; installed/cached sessions should work offline. No commercial feature parity, proprietary assets, or copy of a competitor's interface.

**Critical distinction:** this is an assisted scoring product, not an unattended tournament referee. Wrong guesses must be visible and correctable. The game engine is authoritative only after confirmation. Single-camera occlusion is a physical limit, not a software bug that more training always fixes.

### Scope and priority
| Priority | Deliverable |
|---|---|
| P0 | Manual 301/501/701, solo and 2-player local; standard straight-in, double-out; per-dart entry, checkout suggestions, leg/match totals, undo, save/resume; reusable local player profiles and separate historical match records; per-player progress timeline and optional comparison; mobile layout |
| P0 | iPhone camera permission and preview; guided mandatory calibration in camera mode; board overlay; safe placement cues; reference and drift checks |
| P0 | Automatic *provisional* per-dart detection; confirmation/correction at end of visit; immediate review on uncertainty; manual miss/zero, missing dart entry, removal detection and recovery |
| P0 | Calibration/vision diagnostic mode, replay fixtures, consent-based ground-truth capture/export, accuracy metrics; offline assets; zero recurring app/service fees |
| P1 | Practice modes, additional analytics (including target-aware doubles/checkout performance where properly recorded and placement heatmaps), improved learned detector, optional larger scoreboard on same device |
| Later | Native camera/Core ML if web performance warrants it; optional second device/camera or scoreboard sync if evidence justifies it; additional games |
| Out of scope now | Online matchmaking/accounts, subscriptions, remote ranking, shop, AI opponent, proprietary integrations, cloud training/hosting, unattended scoring, exact DartCounter/OMNI replication |

## 2. Research and feasibility

### Existing techniques

| Reference | What it establishes | Implication for this project |
|---|---|---|
| Target OMNI | Purpose-built multi-view hardware and controlled lighting are a route to robust auto scoring. | Do not benchmark one phone against an array of cameras without acknowledging missing viewpoints. |
| Autodarts Lens [1–3] | A commercial implementation recognises darts using a phone/tablet's own hardware. Its guidance calls for stable mounting, good lighting and a modestly oblique view, and its troubleshooting acknowledges hidden darts. The free allowance is limited (five Lens matches per 30 days as documented at research time). | One-phone scoring is technically credible. Unlimited local games, no accounts and no subscriptions distinguish our product. Lens is a native product, not evidence that iPhone Safari will meet our latency target. |
| DeepDarts (CVPR workshop, 2021) [4–5] | Uses an image detector for landing-point and board reference keypoints. Correct **total score per test image** was 94.7% on a roughly 15,000-image primarily face-on smartphone dataset and 84.0% on a separate 830-image multi-angle dataset. It did not establish continuous live scoring accuracy. | A learned tip detector plus a planar transform is a credible upgrade. The published numbers cannot be treated as our per-dart recall or complete-turn accuracy, especially with clustered darts. |
| OpenDartboard / ThrowVision [6–7] | Public projects demonstrate event-triggered/optical approaches and multi-camera consensus. | Reuse concepts, not unverified code. Classical CV provides an inexpensive baseline and useful diagnostic reference. |
| GitHub Pages, browsers [8–13] | Static hosting supports HTTPS; camera capture needs permission and a secure context. Service workers can cache assets, but storage may be evicted. ONNX Runtime Web supports CPU WASM inference on iOS; browser acceleration varies. | Static PWA can run games and experimental detection without a server. Verify actual frames, sustained runtime and latency on the intended iPhone. |

**Dependency and licensing gate.** Inspect each dependency and its exact version/license before importing it. DeepDarts' public repository describes Python/CUDA-era dependencies and separate IEEE DataPort model/image downloads. No explicit license was visible in the repository listing reviewed; do not assume that public code, weights, or data are freely redistributable. Check code, model and dataset terms separately. If uncertain, implement independent methods and train using our own consented images. Do not publish private recordings or a model of uncertain provenance. Record notices, sources and model checksums.

## 3. User flows and interaction design

### Manual play (works without camera)
1. Start game → choose X01 starting score, select existing saved player profile(s) or create a named profile once, and choose best-of-legs or first-to-N. Reuse profiles on future games; reject the same profile in both slots. Store stable player IDs (not names as keys).
2. A large remaining score and three per-dart slots are visible; the active player is unmistakable.
3. Enter S/D/T segments, outer bull (25), inner bull (50), or miss (0). A selectable dartboard can be an alternative. Total-score keypad can be added only with explicit last-double confirmation on a finishing visit; total alone cannot establish dart order or checkout type.
4. Show provisional sum, remainder, suggested legal checkout and bust/win state as each dart is added.
5. Confirm visit; switch active player or end leg. Undo/edit the latest visit and recalculate from events. Retain game after refresh.
6. Show game history and a concise result. Offer a persistent Player Progress screen: select an individual player, optionally compare a second profile, switch metrics and filter 7 days / 30 days / all time. Keep every real confirmed visit tied to a stable player ID and match ID across games. No sign-in.

### Camera-assisted play
1. Select camera mode; ask for camera access only after an explicit tap. If denied, explain recovery and keep manual play accessible.
2. Guide placement using the live board preview; require empty board, complete scoring area, appropriate projected size, stable lighting, no obstruction. Choose rear camera (prefer normal 1× lens), show actual video dimensions and register intended orientation.
3. Calibration wizard: tap prescribed board landmarks; validate transform and overlay; capture an empty-board reference and profile. Save position details for repeat setup; recheck every session. Never silently use an invalid calibration.
4. Automatically propose dart 1, 2, 3. Each appears as a numbered marker and editable token (e.g. T20). Remaining score and checkout update provisionally, including potential bust/win.
5. Once three darts, or confirmed bust/finish, show one large **Confirm visit** button. Allow early manual end when appropriate and allow tapping any slot to change, add, remove or mark it as a miss. Low-confidence or missing events are indicated; no guessed zero is silently recorded. The player can review per dart if desired, but default review is one tap per visit to preserve the flow of three-dart throws.
6. Confirm only after verifying darts still in the board. Do not require reaching into the throw area during play. Player retrieves darts after confirmation; detection pauses during hand activity and waits until board clears. Next player starts only when clear. If camera shifts, pause with recalibrate/manual choices.
7. If a dart falls out before confirmation, remove/correct its proposal or record a zero; if a bounce-out leaves no stable evidence, offer an explicit Miss/0 control. An unobserved attempt may not be inferable by camera alone.

### UX details
- Portrait-first, accessible large controls, camera thumbnail/overlay, high-contrast score with meaningful labels, no distracting animation. Support landscape if usable.
- Keep the board feed in intrinsic coordinates separate from CSS fit/crop, including letterboxing and orientation. The rear camera should not be mirrored.
- Visible states: Ready, Calibrating, Watching, Dart candidate, Review needed, Visit ready, Confirmed/Remove darts, Board blocked, Camera moved, Camera unavailable.
- Show candidate confidence as a simple actionable category, not a fabricated probability; demonstrate uncertainty with highlighted adjacent segments.
- Never correct a score invisibly; emphasize proposed versus committed.
- Prevent duplicate confirmation from double taps; offer edit/undo and durable recovery.
- Same-phone camera and confirmation is simplest but tapping a tripod-mounted phone may shift the view. Use a stable mount; check drift after a tap. Optional second-device controller is later scope and cannot be assumed to work on static hosting without a communication layer.

## 4. Camera setup and position experiment

**Goal:** find the best repeatable position for the actual iPhone, room, board and darts rather than assume a universal angle. A face-on image preserves spatial scale but can hide entry points behind flights. A very steep side view compresses scoring rings. Published Lens guidance recommends a balance [1].

Initial hypotheses (not established ideal distances/angles):
- Place phone in a secure clamp, off the line of throw and outside the likely dart flight/ricochet path, without obstructing a walkway. Stop throwing while adjusting equipment. A stable side mount or protected position is preferable to a tripod in a narrow throw lane.
- Start with normal rear lens, camera roughly bull height, 0.8–1.2 m camera-to-board centre as a trial range, angled about 25–35° away from a board-normal (straight-on) view. Adjust for actual room and safe positioning, not arbitrarily to hit those numbers.
- Test modestly different safe positions (both sides when possible). Use 0° face-on only for safely staged static images or a protected geometry, never place a phone directly in the flight line to test live throws.
- Whole board including orientation references visible; board fills frame but leaves margins. Seek ≥700 px along the *short projected diameter* of the 340 mm double ring at full detection capture resolution (minimum initial gate 600 px); adjust after benchmarking. At 600 px the average short-axis scale is ~1.76 px/mm, so an 8 mm band is only about 14 px before considering distortion, compression or local perspective. A cropped image enlarged digitally does not add information.
- Diffuse, uniform fixed light preferred, ideally existing dartboard lighting. Avoid glare, motion blur, backlighting, changing sunlight, excessive shadow.
- Tape floor marks for feet, record camera position, height, lens, side, distance, angle, resolution and lighting. Take reference photo of setup. Do not rely on GPS or phone IMU for mm precision.

### Experiment protocol
Test geometry, then detection. Collect data by matched scripted conditions, not an unbalanced set of lucky throws.
| Configuration | Intended comparison |
|---|---|
| A | Near-front static/reference view (safe staged images only if the flight lane is involved) |
| B | Near-side oblique ~15–25° |
| C | Moderate oblique ~25–35° (initial candidate) |
| D | More oblique ~40–50° |
| E | Mirror side or modest elevation change, holding scale/lighting as constant as practical |

For each safe live configuration: 60+ actual dart attempts over 20+ visits; stage additional tip positions for difficult sectors, bulls, doubles/trebles and occlusions. Use balanced distribution of board locations rather than mostly T20. Include individual darts, 2–3 closely grouped darts, different finishes/flights, misses and bounce-outs where naturally occurring, hand removal, standing still, lighting disturbance and slight camera motion. Do not induce dangerous ricochets. Record independent ground truth before retrieval. Log all attempts including those never detected. Repeat the best two setups with at least 100 new attempts each before choosing. Test removal/replacement of tripod and calibration on another day; separate calibration repeatability from detection performance.

Ranking criteria: count all attempts, compare precision/recall and raw per-dart score accuracy, exact 3-dart visits, corrections/visit, false events per idle minute, missed-event rate, performance near boundaries, median/p95 latency, heat and stability. Measure actual view resolution, blur, residual error and user access. Choose the least burdensome safe geometry that meets gates, not just the highest score on easy throws.

## 5. Architecture

```text
iPhone rear camera / recorded replay
  → Frame source (capture/lifecycle, actual dimensions)
  → Stable board ROI + calibrated camera-to-board mapping
  → Cheap motion/change gate & frame stability
  → Visual detector adapter (CV baseline; optional learned tip model)
  → Track/event association + uncertainty + board removal state
  → Proposed dart events  →  Review/edit UI
                                  ↓ confirm
                         Pure X01 rules + checkout engine
                                  ↓
                    Event log, game projections, statistics, IndexedDB
                                  ↓ opt-in
                        Local dataset/replay/export bundle
```

### Proposed technology choices
- TypeScript, React and Vite: static bundle, small independent testable modules. Avoid a framework requiring a running server. Use SVG/Canvas for an original interactive board and overlays. Pin versions and lockfile.
- Browser MediaDevices/getUserMedia: request environment-facing video at up to ideal 1920×1080, 30 fps, audio false; constraints are requests, not promises. Inspect getSettings/videoWidth/videoHeight, use device capabilities only when available; select normal lens with supported settings/verified preview, do not assume control of focus/exposure/zoom. Do not flip or apply display transforms to source pixels.
- Video element muted, playsInline; sample real newly presented frames via requestVideoFrameCallback with feature-detected fallback. Keep heavyweight work off main UI thread where supported (Web Worker); bounded one-frame/latest-frame queue; no accumulating lag or memory. Reuse buffers. Profile fallback if worker frame transfer/OffscreenCanvas is unavailable. Start with motion sampling ~5–10 Hz and heavier inference only once scene stabilizes; tune using timing logs.
- Pure TS geometry or lightweight numeric library; evaluate OpenCV.js/WASM for image operations independently. Avoid downloading a large CV library unless it adds measurable value. Separate feature flag for detector.
- ONNX Runtime Web for optional compact keypoint model, CPU WASM single-thread baseline; do not assume WebGPU, native Neural Engine or cross-origin isolation on Pages. Pin model/assets and runtime together, same-origin relative URLs. Benchmark actual throughput before deciding model.
- IndexedDB for structured events, reusable player profiles, board profiles, session records and opted-in sample blobs; localStorage only for simple preferences in the production app. The HTML prototype may use localStorage for demonstration only. IndexedDB schema versioning and transactional confirmation; export/import JSON/ZIP with schema version. Storage permission/eviction handling and backups; no camera frames uploaded by default.
- Service worker + manifest + original icon set; relative repository base path/asset paths, hash router if routes needed, GitHub Actions build/test/deploy. Offline cache game shell and installed detector version; update only between matches and fail gracefully if essential assets missing. HTTPS required for capture; development via HTTPS preview (localhost on same device can be a secure context, ordinary Mac LAN HTTP on phone cannot). Verify Safari and Home Screen install independently.
- Wake lock feature-detect/request/reacquire on active page; handle denied/released lock, track mute/ended, orientation changes, backgrounding, calls, screen lock, low power and thermal/memory pressure. Pause auto mode during interruptions and revalidate empty/reference state before resuming.
- No server or cloud ML. Connection is needed initially to fetch the app/model; gameplay local. GitHub Pages contents are public; never commit personal samples, tokens, account details or raw images. Export data locally and voluntarily transfer to developer. A Pages deployment is not a protected/private application; self-host if access control becomes necessary.

### Suggested module boundaries
```text
src/domain/{board,x01,checkout,events,stats}
src/camera/{frameSource,permissions,lifecycle}
src/calibration/{landmarks,homography,quality,drift,profiles}
src/vision/{detector,changeGate,classical,tracker,confidence,replay}
src/storage/{db,migrations,export}
src/ui/{game,setup,review,diagnostics,history}
tests/{unit,fixtures,integration,e2e}
tools/{dataset-validation,metrics,training}  # optional offline Python tools
docs/{setup,architecture,evaluation,licenses}
```
No detector implementation should mutate the scoreboard directly. Every input source emits the same proposed dart/visit interface.

## 6. Calibration and scoring geometry

A dart has depth, but the point where it enters the board lies approximately on a plane. A planar homography maps that pixel into board-plane millimetres; it does NOT correctly flatten a dart flight or barrel that protrudes off the plane. The detector must locate the tip at contact, not an arbitrary visible dart pixel.

### Calibration
1. Store exact camera resolution, aspect ratio, lens/camera identity where available, orientation and original pixel coordinates.
2. Use 6–10 distributed, named landmarks with known positions, ideally spider intersections on the outer double ring at prescribed angular boundaries and additional inner ring or bull landmarks. UI shows sequence and corresponding points on a schematic; allow zoom for precise taps. Use points on the same board plane; never assume a number-ring decoration or off-plane sticker is at a known physical coordinate. Four non-collinear pairs are mathematical minimum, but exact four-point fitting has no independent residual check.
3. Estimate homography using normalized DLT/least-squares with outlier rejection where appropriate. Check conditioning, winding/orientation, plausible shape, field-of-view, physical proportions and inverse transform. Use independent landmarks not used in fit to measure reprojection residual in board mm. Display projected rings/sector boundaries; player must visually accept.
4. Initial provisional fit target: independent median ≤2 mm and max ≤4 mm on validated points; otherwise adjust or redo. Require enough contact precision and model uncertainty to meet scoring goals, not just a good transform. Distinguish lens distortion from homography: avoid ultra-wide, and add intrinsic calibration/undistortion only if measured residual pattern warrants it.
5. Reference profile: board/model, transform and inverse, resolution, orientation, landmark positions, nominal and adjusted ring radii, empty-board image or feature descriptors, lighting quality, timestamp/version. Multiple profiles optional. A fresh session requires empty-board comparison and live overlay check.
6. During play, compare stationary board features outside expected dart changes; detect geometric displacement, large lighting/blur changes and lens/resolution changes. Pause on suspect movement; never let new darts update the geometric reference. A small refit is acceptable only after verification, else require recalibration when board empty. Board rotation (even if circular outline unchanged) invalidates segment orientation. Do not advance player from an obstructed frame.

### Board coordinates / hit classification
- Board-plane axes x right, y up, centre at (0,0); clockwise angle theta = atan2(x,y), normalized to [0,360).
- Segment centres: 20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5; first centred on 0°, then every 18°. Segment index floor((theta+9)/18) modulo 20.
- Nominal idealised boundaries: inner bull radius 6.35 mm; outer bull 15.9 mm; approximate treble 99–107.4 mm; approximate double 162–170 mm; outside double is zero. These are engineering starting values, not precise measured spider edges: standards distinguish wire inside/outside and blade apex dimensions; calibrate the actual scoring boundaries/spider model (see DRA/WDF references [14–16]). Represent radius defaults as a configurable board specification and define deterministic tie-handling.
- Score inner bull 50 (double for checkout); outer bull 25; multiply wedge by 1,2,3. Preserve full segment token, not merely total (D6 != S12 for checkout).
- Compute distance to nearest scoring boundary using both radial separation and perpendicular distance to wedge rays in millimetres. Combine positional, calibration and association uncertainty. If near a boundary or point unseen, flag for review and adjacent alternatives; actual ownership decided by player. Do not infer ballistics or score a hidden tip from its flight alone.
- Unit-test all 62 nonzero token regions (including two bulls) plus MISS, angular wrap, ring boundaries, rotations, homography with synthetic perspective, and near-wire cases.

## 7. Vision strategy: baseline, then learning

### A. Controlled classical computer vision (first experiment)
Exploit the fixed calibrated setup and temporal information instead of training immediately.
1. Store last settled board frame (initially empty). Track frame-to-frame changes inside ROI; align small safe shifts only if reference remains valid. Compute robust difference mask with illumination normalization, adaptive thresholds and morphology; ignore isolated noise and large hand/lighting changes.
2. Detect a newly stable object after brief motion settles (e.g. 200–500 ms stability, tunable, not a promise). Compare before/after frames to isolate new dart; use full-resolution crop for localisation. Find thin shaft/line or connected component, evaluate endpoint candidates and geometry relative to the board face. Distinguish shadow, tail, barrel and contact point; if ambiguous, abstain. A simple contour endpoint or Hough line is a hypothesis, not guaranteed contact point.
3. Reconcile candidate with existing tracks in image and canonical board coords. Do not repeatedly score persistent darts; avoid deduplication based solely on same scoring segment, as multiple darts may legitimately land close together. Link to temporal event/track, appearance and stable before/after change.
4. Emit one tentative observation/event with ID, order, image/board x/y, token, status, diagnostic and confidence evidence. Track movement/fallout prior to confirmation and flag conflicts rather than silently reassign old darts.
5. Wait for global stability after player removes darts and verify empty board versus reference. Use separate empty-board and last-settled baselines; removal/occlusion is not a new throw.

Classical differencing can be sufficient on a fixed board in ideal lighting; it is vulnerable to shadows, shaft foreshortening, occlusion and misidentified endpoints. It is also valuable as a motion gate and source of failure examples even if the tip detector later becomes learned.

### B. Learned detector (only after baseline + captured labels)
- Independent tip-keypoint model: input full board crop, output set of 0–3+ point candidates (tip at board surface), visibility/uncertainty; optionally landmark classes or confidence. A box around an entire dart is not the required target. Compact detector / small keypoint-as-object model with ONNX export is promising. Compare small ROI models and full-resolution refinement; preserve scale and letterbox mapping.
- Use a versioned `Detector` adapter so baseline, learned and replay inputs share event logic. Optionally combine motion gate + learned detection after stable frame, tracking previous confirmed/provisional tips. Don't require a new model for manual play.
- Evaluate baseline vs learned vs hybrid on the identical held-out replay clips. Establish that the model improves both wrong suggestions and misses rather than just training accuracy; check close points/NMS suppression. If it worsens positional or sustained performance, keep baseline.
- Train offline on the Mac or another available machine with appropriate tools; no requirement for a paid training service. Validate export parity and CPU WASM compatibility. Measure model size, load time, thermal cost and actual iPhone latency, optimize/quantize only after accuracy comparison. Native Core ML later if necessary. Do not pretend training works before obtaining labels or compatible compute. No automatic online weight updates.

### C. State model and safeguards
```text
UNAVAILABLE → SETUP → CALIBRATED_EMPTY → WATCHING
WATCHING → MOTION → STABLE_CANDIDATE → WATCHING (pending darts 1–2)
WATCHING/CANDIDATE → REVIEW (three darts / possible bust / possible win / uncertainty / early end)
REVIEW → CONFIRM → WAIT_CLEAR → WATCHING (next visit)
ANY CAMERA STATE → PAUSED (blocked / drift / stream lost / error) → revalidate or manual
REVIEW → EDIT → REVIEW; clear before switching if camera mode
```
A miss may leave no visual change; the UI must always permit MISS or adding a missing throw. If two unseen events cannot be distinguished, request human confirmation. Persist pending and confirmed events separately. Do not auto-commit a visit, a bust or a leg winner based on a candidate. After a crash/interruption, keep committed records; recover or explicitly discard pending visit and reconcile physical board. Manual scoring remains available throughout.

## 8. X01 rules and checkout engine

Use deterministic functions with no UI or vision dependencies:
- Each player has starting total; a visit comprises up to three ordered dart tokens. Straight-in standard; legal checkout only on a double 1–20 or inner bull. If remainder becomes negative, 1, or zero with a non-double, bust: restore beginning-of-visit remainder and stop that visit. A valid checkout ends visit/leg immediately; darts after terminal state not counted. Reset for next leg; support alternating starters consistently.
- Game stores visit start remainder, ordered attempted darts (including MISS and terminal last dart), status, committed total, remainder, player, leg, source and revision. Bust deducts zero, but attempted darts still count for dart-count/average policy. Document stats definitions and distinguish darts for which there is no confirmed outcome. Recompute history after edits; initially limit edits to latest visit or provide explicit downstream invalidation rather than corrupting later state.
- Checkout solver enumerates legal scoring sequences for remaining 1–3 darts ending on a double or bull, disallowing intermediate bust/finish. Include single 1–20, doubles, trebles, both bulls. Rank shortest legal finish; among equal lengths prefer standard practical routes (e.g. double 16/20/18 as appropriate, less bull reliance, user preference). Provide a clear suggested leave separately for scores without a legal checkout in available darts. Do not label a setup as a checkout.
- Recalculate after each proposed dart. Examples: 170 with 3 darts → T20 T20 Bull; 169 no checkout; 121 → e.g. T20 T11 D14 or T20 S11 Bull, legal ranking may prefer other routes; 45 with 2 → S5 D20; 40 with 1 → D20; 50 with 1 → Bull; 1 no checkout and a bust if left in double-out; 60 with 1 cannot finish (T20 is not a double).
- Explicit tests: 501 → T20 T20 T20 = 321; starting a visit 40 → S20 S19 (leaves 1) bust and restore 40; 40 → S20 S20 zero on single bust and restore 40; 40 → D20 wins; 50 → Bull wins; 32 with D16 wins; 20 → T20 overshoots and busts; 0/miss counts an attempt but not points; edit/undo and 2-player alternating visits.
- Player progress is a Phase 1 requirement. Use a stable player ID for each reusable name and associate every confirmed visit and leg with immutable player and match IDs. Keep match history independent of current game; after undo/edit, update or replay the same event rather than count twice. Show separate player stats, history filtering and optional comparison. Profiles and archived data survive reload. No account or cloud sync is required.
- Show daily time-series charts for three-dart average (3 × credited points / actual attempted darts, including darts thrown in bust visits), highest visit, highest checkout, 100+ visits, 180s and legs won. Highest checkout is the total confirmed successful finishing visit, not the final double; days without a successful finish have no checkout value and are excluded from its trend. Allow selecting a profile and optional comparison, 7-day/30-day/all-time date filters, and a chart data table. Plot a distinct dashed least-squares linear trend for each selected player over the displayed time period, using actual dates; show a trend only when at least two daily points exist. Daily average must be weighted by dart count, not an average of match averages. Plot only actual recorded confirmed visits; any example data must be clearly marked and isolated from player records. Provide versioned export/import to preserve profiles/history when browser storage is cleared or moving devices.
- Later advanced statistics: first-nine average, confirmed checkout success and target-aware attempt rates only when intent is captured. Do not claim a dart was intended for a double from landing position alone. Heatmaps only from confirmed coordinates; score-only corrections must not fabricate placement.

## 9. Capturing a private training and validation dataset

Training is a separate deliberate operation. Calibration makes one setup geometrically repeatable. Corrections improve data, not model weights instantly; retraining is a versioned offline release.
- Opt-in data collection screen with visible recording status, default no retention; preview/delete/export all samples; crop to board plus context, avoid faces/room details when possible, no microphone. Never save raw match imagery to public repository or stream it to an API.
- Sample each candidate and missed attempt: pre-throw reference, settled post-throw image, optional short locally retained clip, proposed tip/segment, prior tracked darts, confidence and reason, outcome, corrected segment, *independently* human-annotated board-contact pixel where visible. Track hidden/uncertain/occluded tips separately; score-only labels are valid for evaluating score but not exact-pixel supervision. Record camera profile, resolution, lighting, dart count, environment/condition, session/attempt IDs, frame timestamps and model version. Include idle play, removals, hands, glare, board movements, misses and no-dart negatives. Use minimal image retention, bounds and export warning; log all attempts explicitly for recall denominator.
- Correction UI can tap a correct segment or drag tip on zoomed image; if neither exact point is visible nor known, store segment-only and an occluded label. Preserve original prediction and true label without overwriting evidence.
- Begin with geometry experiment above; aim for ~500–1,000 genuinely diverse annotated local examples for a focused baseline/fine-tune experiment, not a promise of model sufficiency. Add balanced sectors, triples/doubles/bull, multiple darts, dense groups, near-wire and failure cases. Expand data if learning curves still improve. Actual darts, staged stills and synthetic fixtures must be separately tagged.
- Split by entire session/video/condition before extracting adjacent frames (e.g. 60% train / 20% validation / 20% test), avoid near-duplicate leakage; reserve independent future-day test sessions and a truly held-out candidate position/device if generalization is required. Human label audit and adjudicate disagreements before metrics. Never tune thresholds on final test.
- Dataset export: manifest.json, labels.jsonl or CSV, private frame images, optional clips, calibration JSON, schema/model/version hash and README; no model release with uncertain licensing.

## 10. Measurement and acceptance criteria

### Metrics (real attempts, not just detected hits)
- Detection recall = true matched automated dart events / independently labelled attempts; separately report retained-dart recall and miss/bounce-out recall. Detection precision = matched real events / all emitted events. Count duplicate candidates as false positives. Define one-to-one chronological matching per attempt.
- End-to-end exact raw per-attempt segment accuracy = correct token without user edit / all ground-truth attempts, including undetected attempts, with retained subset reported separately. Do not exclude abstentions from the denominator. Also report precision of high-confidence subset and coverage; confidence calibration is tested, not asserted.
- Visit accuracy: full ordered score/attempt sequence correct before human adjustment / all visits. Report exact total separately (can mask offsetting errors). Illustrative only: if independent per-dart accuracy were 95%, three-dart exact accuracy would be ~85.7%; correlated occlusions can make it worse. Corrected committed visit accuracy is a separate measure.
- Manual burden: % visits requiring correction, average edits/visit, confirmation time, missed detections, duplicates, idle false events, clear/removal errors.
- Calibration: held-out point error in mm, drift false negatives/positives and return-to-setup repeatability. Performance: settled-frame-to-visible-suggestion median/p95, event age from impact where measurable, device temperature observations, dropped frames, memory, 30–60 min session reliability, offline recovery.

### Proposed gates (targets, NOT verified capabilities)
| Gate | Acceptance |
|---|---|
| Phase 1 manual | All geometry/rules/checkout unit and integration tests pass; solo + two-player full legs, bust, finish, correction, undo, resume and offline shell verified. Player profiles reusable across games/reloads, actual visit records separated by player, daily weighted timeline charts, comparison and backup/restore tested. No camera dependency. |
| Phase 2 camera feasibility | On the brother's actual iPhone in both Safari and Home Screen mode: working rear-camera stream; ≥600 px projected scoring diameter with a safe setup; 20-minute preview/ROI runs without unhandled failure; permissions, wake lock, background/resume, orientation, malformed profile, denied access and fallback tested. Calibration fit targets independently measured. |
| Phase 3 detection proof | At least 100 labelled real retained darts on fixed setup plus independent idle/removal/miss tests. Initially ≥80% raw retained dart token accuracy, ≥85% recall, ≤1 false event/10 idle min (test at least 60 idle min), median ≤1.5 s after settling. If not met, report failure and diagnose; no claim of auto-scoring readiness. |
| Phase 4 personal-use beta | ≥300 independent real attempts across ≥3 sessions with different group sizes and wire-adjacent examples, all attempts logged. Aim ≥95% raw retained-dart token accuracy, ≥97% retained recall, ≥95% precision, ≥80% exact full 3-dart visits before correction, ≥99% corrected committed visits matched to independently recorded reference, p95 ≤2 s after settling, ≤1 false event/10 idle min; report all-attempt accuracy, bounce/miss performance and correction burden separately. At most 20% visits should need correction (including explicit miss entry) under agreed conditions; evaluate 45-minute thermal/session test. If gates missed, hold beta or retain assisted/manual mode. |
| Longer-term stretch | ≥98% retained dart accuracy and ≥90% exact three-dart visits on an expanded independent test; no claim of Target parity unless a comparable independently defined benchmark exists. |

Targets are chosen to balance usefulness against feasibility; change only after seeing real results. Include sample counts, confidence intervals where appropriate, failure categories and results by position. Test repeated darts in same segment, tight occlusion, partial visibility, score boundaries, board rotation, drift, negative scenes, fallback and no silent score changes.

## 11. Deployment and evolution

**Phase 0:** confirm board make/model, available iPhone model/iOS, safe room dimensions, existing lighting, GitHub owner/repo and capture consent. If unknown, proceed with manual engine and design defaults while marking physical gates blocked.
**Phase 1:** implement manual scoring, event log, checkout, offline PWA, basic game UI, reusable player profiles, persistent per-player records, daily metric timeline charts with comparison and backup/restore, unit tests and sample games. Deploy static build when repo/deployment authorised. A functional scorekeeper ships regardless of camera uncertainty.
**Phase 2:** implement camera feasibility page, actual frame resolution/ROI benchmark, calibration wizard, synthetic homography fixtures, drift checks, dataset/replay recorder. Run geometry experiment with brother.
**Phase 3:** implement time-based classical detector, track/review integration and diagnostics; compare fixed-layout replay results with human labels. Iterate evidenced failures. Do not require trained model or cloud.
**Phase 4:** improve with optional compact learned model if justified, compare independent tests, finish feedback UX/history, private beta. If web performance is the bottleneck, experiment with lower sample rate/crop/model size, then evaluate native.
**Phase 5:** native only where demonstrated necessary. A PWA can be added to iPhone Home Screen without Xcode. Native packaging with e.g. a Capacitor shell can reuse UI/domain, but a wrapper alone does not improve camera algorithms or guarantee browser-like behavior. For real performance, a native AVFoundation frame-source and Core ML detector can use camera frame buffers and system acceleration [17]. Preserve domain/event interfaces, calibration and dataset format. Native installation/signing remains a requirement: Apple free Personal Team testing profiles expire after seven days and require periodic reprovisioning [18], making weekly maintenance unattractive for a family member. Paid developer distribution introduces costs; avoid until benefit warrants it. Do not promise free indefinite sideloading.

## 12. Test and operational checklist

- CI: typecheck/lint, unit tests, synthetic board/checkout/property tests (legal route sums, final double, no premature finish), deterministic replay; mobile-sized Playwright smoke tests with mocked frame source explicitly marked simulated. Desktop/WebKit browser automation is not real iPhone device validation.
- Manual integration: actual iPhone Safari + installed PWA, permission deny/regrant, foreground-only X01, offline after cache, refresh mid-visit, crash recovery, persistent storage unavailable/full, import/export, orientation and camera switching, clearing board, manual mode.
- Static deployment: repo base path, HTTPS, standalone manifest, relative icons/assets/model/worker paths, cache version rollback, no API calls while playing. Verify actual Pages URL only after deployment, not fabricated.
- Privacy: don't persist images unless opt-in; storage limits, delete all, export/import, no analytics/accounts/secret keys, no user content in Pages repo.
- Safety: phone secured outside throw/ricochet paths; no physical setup prescription overrides safe room layout; only adjust/approach board after throwing has stopped. Warn if mounting cannot be safe.
- Documentation: README with setup/deploy/test commands, installation instructions, device compatibility as tested, known limitations, troubleshooting, data capture/labeling protocol, measurement report and model provenance. No false accuracy claims.

## 13. Open decisions and risk register

| Risk / unknown | Mitigation / decision |
|---|---|
| Brother's phone/iOS performance unmeasured | Identify device; test native stream, resolution, sustained thermal/CPU performance before choosing model. |
| Single camera cannot see stacked tips | Optimize pose, exploit new-dart time sequence, abstain and allow fast correction; two-camera only if simpler UX fails. |
| Dart lands outside view / bounce-out | Explicit zero/miss/missing dart action; report separately, do not count absence as detected miss. |
| Thin scoring areas / lens distortion | High-resolution ROI, measured calibration, actual wire profile, uncertainty flags, physical data. |
| Camera moved when confirming | Stable mount, check drift, retain game state, revalidate before next visit. |
| Too little or biased data | Balanced placement experiment, private active-learning export, split by session, independently label held-out examples. |
| Static host/browser limitations | Single-thread WASM baseline, private local storage, service worker; no server assumption. |
| Browser storage eviction | Optional persist request, quota handling, backup/export and restore. |
| Model/code license uncertainty | Audit before use and build independently if rights are not clear. |
| Native signing cost/maintenance | PWA first; native only after evidence and separate approval. |

Assumptions made: a standard bristle steel-tip board, local solo/two-player X01, one phone, no subscription/accounts, end-of-visit confirmation by default, manually mark unobserved misses, phone kept on screen. None of the proposed physical setup or accuracy thresholds has been tested. Confirm exact device, board and available safe mounting space before live capture.

## Sources reviewed (24 Dec 2026)

1. Autodarts Lens setup and positioning, limitations and free-match guidance: https://docs.autodarts.com/getting-started/detection/lens/
2. Autodarts Lens troubleshooting (occlusion, glare, temperature): https://docs.autodarts.com/troubleshooting/mobile-app/
3. Winmau Lens product overview: https://winmau.com/pages/autodarts-x-lens
4. McNally et al., DeepDarts, CVPR Workshops 2021: https://arxiv.org/abs/2105.09880 ; full paper https://openaccess.thecvf.com/content/CVPR2021W/CVSports/papers/McNally_DeepDarts_Modeling_Keypoints_as_Objects_for_Automatic_Scorekeeping_in_Darts_CVPRW_2021_paper.pdf
5. DeepDarts research repository (dependency/data instructions; license check outstanding): https://github.com/wmcnally/deep-darts
6. OpenDartboard public project: https://github.com/OpenDartboard/OpenDartboard
7. ThrowVision public project: https://github.com/kashiwagiren/ThrowVision
8. GitHub Pages static hosting: https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages ; HTTPS https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https
9. MDN getUserMedia, frame callback: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia ; https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback
10. MDN wake lock: https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API
11. MDN service worker: https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers
12. WebKit storage policy: https://webkit.org/blog/14403/updates-to-storage-policy/
13. ONNX Runtime Web browser support and WASM options: https://onnxruntime.ai/docs/get-started/with-javascript/web.html ; https://onnxruntime.ai/docs/api/js/interfaces/Env.WebAssemblyFlags.html
14. PDC Rules of Darts: https://www.pdc.tv/play-darts/rules-of-darts ; DRA current rulebook download: https://www.thedra.co.uk/dra-rulebook
15. Historic BDO 2016 playing and tournament rules, board dimensions: https://www.theukrules.co.uk/wp-content/uploads/2023/08/BDO-Darts-Games-Rules.pdf
16. Australian government sports dimensions guide (board and oche): https://www.cits.wa.gov.au/sport-and-recreation/sports-dimensions-guide/darts ; its treble edge wording differs from historic BDO/WDF specifications; use verified actual board boundaries.
17. Apple's AVFoundation camera frame interface: https://developer.apple.com/documentation/AVFoundation/AVCaptureVideoDataOutput
18. Apple developer account overview (Personal Team expiry): https://developer.apple.com/help/account/basics/about-your-developer-account/

References describe research and available technology; the design decisions, suggested dimensions for placement, target thresholds and effort sequencing are project hypotheses, not claims made by the sources.
