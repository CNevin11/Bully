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

# v0.1.3 — Fix startup pause after calibration
- Physical iPhone screenshots supplied by the user showed a valid calibration (637 px projected diameter) followed by "The view changed during calibration" and a Paused state with a live preview. The previous startup guard rejected a single full-crop frame if the raw pixel-change fraction exceeded 2.5%, without distinguishing a moved board from exposure, small taps or camera settling.
- Start watching now visibly enters **Stabilising**; the rear video is played and sampled only after new video timestamps arrive. It waits for four stable samples and verifies a new frozen frame. Do not throw until the state says Watching.
- Distributed wire patches are matched with normalized local contrast. A bounded consistent translation can adjust the existing geometry; fresh board geometry and an empty baseline are verified before the detector starts.
- If the landmarks do not match or a local change appears while arming, the app retains the calibration and presents the new view with the old/adjusted overlay. Inspect the actual wires and confirm an empty board before retrying. Edit points if the overlay is not aligned; do not approve a wrong overlay.
- The video overlay now clearly says PREVIEW · NOT SCORING, SETTLING · DO NOT THROW, WATCHING · SCORING, or CLEAR BOARD · NOT SCORING. The camera metadata displays the app version for deployment troubleshooting.
- A transient in-play landmark mismatch suspends candidates; persistent stable mismatches still pause. Real camera movements, focus changes, occlusions and lighting fluctuations may still cause review or pause.
- Simulated startup with a 35.3% raw change (contrast/exposure plus small translation) reached Watching; larger movement and blocked frames were not accepted. Existing three-dart provisional-confirmation simulation remains passing. Physical iPhone performance still requires a retest; images are not a live paired frame stream.

# v0.1.4 — Break startup verification loop; two-view scoring
- Physical iPhone testing reported that startup settled and then repeatedly returned to calibration, even though the scoring overlay visually aligned. Automatic matching is now an advisory startup check, not a mandatory second gate after explicit human verification.
- If automatic startup matching is unreliable, the UI switches to a distinct **Confirm live view** state with the transparent green overlay and yellow 20 mark. Confirm **Aligned & empty — start scoring** only if it matches the real wires and there are no darts. One tap captures the currently visible camera frame and starts detection directly; no repeat matching or recalibration. Adjust overlay if it does not match.
- Scoring uses separate views: the visible approved empty-board reference (with the scoring overlay) and the live video rendered behind that reference canvas, hidden from view but not display:none. The video continues to supply frames for local analysis; diagnostic live preview is optional. Individual review shows a frozen current frame when necessary.
- The immutable approved reference supports geometry and empty-board checks. The change baseline advances after each accepted draft to avoid counting the same landed dart again; estimated scores remain editable and never deduct from confirmed remaining until visit confirmation.
- If a stable view becomes unreliable during play and the resolution is unchanged, the previous geometry can be re-verified via **Verify live overlay** without repeating the entire calibration. Finish any existing visit manually and remove darts before recovery. A frame-stall message asks the user to enable live preview for diagnosis.
- Test harness simulated failed automatic check, explicit live verification, and sequential S20, S6 and S3 proposals with unchanged reference and no duplicate counts. Actual iPhone camera rendering and detection remain to be verified; do not interpret simulated coverage as real-world accuracy.

# v0.1.5 — Camera selection (Mac + iPhone webcam)
- Select any browser-exposed video input; automatic still prefers the rear-facing camera on mobile. Refresh after permissions or connection changes. Exact selection does not impose a facing-mode constraint.
- Switch releases the previous stream, clears the active calibration and returns to setup. Saved calibration is matched to camera identity and dimensions. Existing gameplay and records are untouched.
- Supports iPhone-as-webcam when macOS exposes it through Continuity Camera. Same Apple Account and OS permissions are prerequisites; this is not USB screen mirroring or a network camera bridge.
- Existing detection behavior is unchanged. Mocked device selection/lifecycle tests cover explicit iPhone inputs, listing, switching and calibration isolation; actual Continuity Camera performance and dart detection still require physical testing.

# v0.1.6 — Dartboard heatmap and match forfeits
- Stats shows confirmed scoring-segment frequencies by player and selected period, including historical visits and bust darts. Single inner/outer regions share a frequency; no exact coordinates are fabricated. Misses are shown separately.
- Forfeit explicitly selects the forfeiting player, records match win/loss/forfeit, retains confirmed darts and actual legs, and discards unconfirmed drafts. Solo practice can end without awarding an opponent win. Undo restores the previous state.
- Header displays the version; service worker cache version updated. Camera detection logic unchanged.

# v0.1.7 — No inferred misses
- Automatic draft code already excluded misses; however, automatic/manual image review could preselect a miss from an off-board endpoint. An inferred miss is now disallowed throughout image review (including board taps and acceptance). Explicit Record miss / bounce-out and manual keypad miss remain available.
- Wait indefinitely for a genuine observed change; three consecutive fresh observations of a stable candidate are required. A stalled feed resets candidate evidence. Compact visual changes are withheld from auto-drafting and require confirmation.
- Review labels distinguish an unverified image change from a confirmed landed dart; dismiss any false change without counting a throw. Calibration, confirmed scoring rules and player records are unchanged.
- This is a targeted safeguard, not a verified physical-camera false-positive fix. Lighting or shadows may still resemble a dart; review all provisional scores.

# v0.1.8 — Reversible visual nuisance suppression
- A change explicitly rejected as not a dart is remembered for the current visit with both observed pixel appearances. When the same shadow returns or disappears, matching pixels do not trigger a new review. Unrecognized changes remain visible to the detector; accepted dart changes remove affected pixels from the nuisance model.
- The model is local and cleared when the board is cleared, camera stops or calibration restarts. A new or sufficiently different shadow can still require review. Complete overlap cannot be resolved reliably from one camera.
- Synthetic replay: three darts with nearby T20 tips (roughly 4–6 mm apart) and separate visible shafts yielded T20/T20/T20. Stronger silhouette overlap yielded three drafts but T20/S20/S20, correctable to 180 before confirming. Identical projected pixels yielded no second draft. These are controlled synthetic frames, not physical-camera accuracy measurements.

# v0.1.9 — Ranked checkout options
- Show up to three legal, distinct checkout routes ordered by practical target preferences; the first is labelled Recommended. 141 now recommends T20, T19, D12; alternatives include T20, T15, D18 and T19, T16, D18.
- Recalculate for the provisional score and remaining darts after entry, correction, and undo. Direct doubles are not padded with unnecessary darts; 50 offers single-to-double routes when at least two darts remain, as well as the bull.
- Suggestions are heuristic preferences, not player-specific probabilities. All generated routes are checked against double-out rules by exhaustive score/dart-count tests. Camera logic, player records and stats unchanged.

# v0.1.10 — Dark mode and update notification
- The moon/sun header switch instantly toggles the app theme, including score entry, checkout routes, camera controls, player statistics, charts, history, and dialogs. Dartboard graphics and camera image colours remain unchanged.
- The appearance preference is stored separately from match data and restored on reload. Light is the default.
- Service-worker updates fetch fresh app-shell assets; the app requests an update check on launch and focus. When a new worker replaces the current one, a reload notice appears rather than interrupting a match automatically.
- Theme interaction, persistence and score-data isolation verified by automated tests. Native Safari rendering and the update lifecycle on the hosted site require a physical browser retest.

# v0.1.11 — Multi-contrast tip refinement and temporal evidence
- Three fresh observations vote on the score, with frozen-frame verification. No change or inactivity cannot generate a miss. Near-wire candidates are rechecked at two lower contrast thresholds; an extended tip must agree at both settings and remain spatially consistent with the original dart. The incident detection threshold is unchanged.
- Amber dots flag near-wire, ambiguous or conflicting estimates in the current visit. Compact or multiple changes retain a manual review; complete occlusion remains unobservable. Visit confirmation is still required before deduction.
- Opt-in confirmed samples include threshold, frame votes, competing score tokens and wire distance, alongside the human-verified label. Pair replay uses the updated spatial estimator (not temporal voting).
- Regression on supplied video: independently armed five visits, 14 automatic provisional darts and one manual review in both versions. V5D1 changed from T1 to user-confirmed T20; V5 now drafts T20/T20/T20. Other automatic tokens unchanged. V3D3 remains review. Cropped board diameter was 502 px, below the live calibration gate; this diagnostic did not test continuous removal/rearming or production phone performance. No full ground truth for all darts, so no overall accuracy percentage is claimed.
- Future on-device ML: use user-confirmed landed/no-dart labels and manually marked tip coordinates to train a small keypoint model. Combine its tip hypotheses with calibrated board geometry and temporal evidence rather than asking a general language model to guess a score. No model, service or subscription added in this release.

# v0.1.12 — Dedicated Practice mode
- Practice is a separate Play-screen action with a mandatory saved-player or new-player selection and 301/501/701 starting score.
- Solo players retain the same turn after confirmation and can complete unlimited double-out legs; Start next leg resets their remaining score. End practice saves confirmed visits and completed legs, discards unconfirmed drafts and does not add a competitive win, loss or forfeit.
- Existing player profiles, scoring stats, trend charts and heatmaps include confirmed practice visits, with practice identified in history. Legs completed includes both practice checkouts and match legs won; match win/loss statistics remain competitive. Existing stored sessions and outcomes are retained.
- Camera detection and manual scoring remain available. The new flow and reload persistence are covered by automated tests; physical phone layout/camera behavior still needs a device check.

# v0.1.13 — Camera rearming and faint-dart recovery
- Active cameras now resume automatically after eight consecutive stable, empty-board checks when a new visit is available. Retain the manual Resume button; a stuck clear-board gate can be recovered by explicitly checking the empty live overlay without repeating the twelve calibration points.
- If the primary contrast gate sees nothing, two lower-threshold checks may recognize a consistent isolated elongated change. These candidates are flagged for human review in the provisional visit. Still require three fresh observations and frozen revalidation; no automatic miss.
- Display camera detector status directly on the match screen and frame-motion/wire-drift measurements in diagnostics. A feed that has no usable frames reports that state rather than silently waiting.
- The original report did not include actual camera diagnostics, so the physical cause is not confirmed. Synthetic tests verify rearming, faint shaft detection, rejected noise, no inactivity events and no duplicate drafts. Retest on the actual camera.

# v0.1.14 — Learned tip detection, independent fallback registration

- Local pretrained InstaDarts 960 model, AGPL-3.0-only. The user agreed to AGPL-compatible distribution; the complete Bully source and licence are provided. LiteRT.js 2.5.3 bundled runtime under Apache-2.0. The model weights are unmodified.
- AI camera engine decodes learned wire landmarks and individual dart tips, validates the learned geometry against the manually approved calibration, projects tips through board geometry, tracks one observation per landed tip, and adds only a provisional dart after two consistent predictions. No inactivity-based miss or automatic visit deduction.
- Motion gate limits idle inference but periodic health inference remains active. WebGPU attempted where supported, WASM fallback on failure. Human controls remain available.
- Classic engine now performs continuous landmark registration and photometric correction. Brief obstruction automatically recovers; large verified shifts still require rechecking.
- Browser smoke test: local headless Chromium CPU/WASM executed the shipped model on a frame from the previously supplied video. It returned two dart-tip points and board landmarks; initial inference approximately 1.38 seconds on the test machine. Native LiteRT test ran on 10 sampled images; not all physical tips were detected, some scores were incorrect and off-board false tips occurred. No live accuracy or iPhone latency claim. Source video and its frames are NOT distributed.
- Regression coverage includes synthetic output decoding, board geometry, repeated tips, three close T20s, transient events, asynchronous cancellation, and camera-to-draft confirmation. This is not a real-world accuracy benchmark.
- Repeat browser CPU/WASM benchmark on the same frame: 881 ms first inference, then 330 and 291 ms warmed (includes preprocessing/readback); measured in test browser only, not iPhone. Two model observations plus sampling are needed before a draft.


# v0.1.15 — Hybrid detection and audible provisional scores

- Hybrid is the default engine. Persistent new visual change establishes a candidate; the unchanged local AI model refines the impact only if its tip is supported by the new change. Weak tip candidates (starting at 0.35, versus 0.80 in AI-only mode) cannot initiate a draft. Faint/ambiguous visual evidence, disagreement or a visual fallback is flagged for review. No new stabilisation mechanism; existing bounded registration is retained.
- Model initialisation occurs in the background. Visual fallback does not depend on the model returning tips. The AI-only and visual-only engines remain selectable.
- Clearance requires three consecutive stable visual reference checks, never simply an absence of model tips. Minor residual compression/focus differences are tolerated only with strict contrast/shape checks. Explicit recovery is still available.
- Spoken provisional hits use browser speech synthesis, on by default with a persistent toggle and Test voice button. The utterance names the segment (e.g. Treble 20 / Bullseye, 50). A review-only detection says Check dart; a human must select the actual hit. No spoken duplicate at visit confirmation. Platform speech audio and device volume must be checked on the iPhone; browser restrictions vary.
- Existing opt-in sample export retains human-confirmed labels and hybrid evidence. The model is not automatically fine-tuned. No paid API, no new dependencies, no camera footage distributed.

- Full original-video diagnostic: 208 sampled frames (3 fps), 5 visits, browser CPU/WASM, actual hybrid detector and shipped model. The calibration gate was bypassed solely in the test harness because the recorded scoring diameter was 501 px (<600). An explicitly approved empty reference was used at clip start; visits were confirmed at scripted boundaries. One real uncertain change was manually accepted as the user-verified S1. Results: 14/15 automatic drafts, 1/15 manual review, 0 duplicate drafts, 0 phantom misses, 5/5 clearances (no premature clearance observed). V5 T20/T20/T20, final T20 from visual fallback. Automatic tokens: S20/S20/S20; S20/S5/S20; S20/T20/review; S20/S20/S1; T20/T20/T20. Two wire-boundary labels remain uncertain; not a verified accuracy score. Median sampled throw-to-draft estimate ~1.13 s including computation (range ~0.97–2.82 s); median model inference 337 ms (14 invocations). Frame-stepped processing does not replicate live camera scheduling. No iPhone speech or processing latency measurement. Earlier v0.1.14 continuous replay: 7/15 automatic drafts; 4/5 correct clearance checks. Test suite: 78 passed.
