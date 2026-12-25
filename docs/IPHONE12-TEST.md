# iPhone 12 — first camera feasibility test

**Goal:** prove the real phone can provide useful, stable board images and a valid position/calibration before investing in an AI detector. Do not infer live scoring accuracy from synthetic tests.

## A. Connection and physical setup (10–15 min)

- [ ] Open the deployed HTTPS Pages URL in Safari on the iPhone 12. Record exact iOS version, board make/model, lighting and available stand/mount.
- [ ] New game → choose/save the player. Confirm a manual visit and refresh; verify scores and profiles persist.
- [ ] Ensure phone is firmly secured outside the direct throwing and likely deflection area; never put a phone or person in the throwing lane. Throwing must stop during adjustments/retrieval. Do not improvise an unstable mount.
- [ ] Rear camera at roughly bull height, with a moderate safe oblique view (around 25–35° off straight-on is an initial hypothesis). Adjust distance and angle to show the entire board with margins; do not use unsafe locations or excessive digital zoom. Keep lighting stable. Record setup photo privately and mark safe position.
- [ ] Open Camera → Start rear camera. Allow permission. Record actual negotiated resolution/frame rate and camera label shown in app. Make sure the feed is from the rear camera.
- [ ] Deny permission in a separate test, verify manual fallback and reacquire permission.
- [ ] Record orientation and any visible focus hunting, glare or shadow variation.

## B. Calibration

- [ ] Empty the board; confirm mount and empty board checkbox.
- [ ] Calibrate board. Capture eight outer-double wire / wedge junctions in the named order, then four held-out points (bull centre and three outer-treble junctions). Tap in the captured image; magnifier and arrows allow pixel nudging. Green = fit landmarks; yellow = verification landmarks.
- [ ] Correctly interpret the junction at the outside edge of the named scoring ring, not the decorative outer number ring. Do not force a fit if the image/point is unclear.
- [ ] Note projected scoring diameter (initial minimum ≥600 px; seek 700+), independent check median ≤2 mm and max ≤4 mm. Verify green projected circles/wedges align with the board. If any gate fails, reposition safely or refine points; report failure rather than bypass.
- [ ] Start watching only with empty board. Stop camera, restart and try Verify saved setup. Re-tap four fresh check points. Change the phone position intentionally only while not throwing, and verify recheck invalidation.
- [ ] Record screenshot of diagnostics numbers or write them down. Do not claim accuracy from calibration alone.

## C. Initial sample batch: 10–20 real attempts

- [ ] Enable optional Save labelled throw samples in Camera diagnostics. The app retains cropped board images and labels **on-device only**. Decline if not comfortable.
- [ ] Throw safely. A stable visible change should open a review screen. Yellow and pink markers are possible endpoints, **not proven tips**.
- [ ] If the tip at the board surface is visible, tap its exact pixel on the frozen image. Independently read the real board and correct token if needed, especially near a wire. If hidden, use the score selector only; do not invent a tip label.
- [ ] Add to visit. Review all proposed darts; confirm the visit. Test repeated hits within one segment, editing, bust and checkout.
- [ ] If a retained dart never triggers detection, use Review current frame and label it. If a throw misses or bounces out with no visible change, use Record miss / bounce-out. It is not a successful detection just because absence was labelled.
- [ ] If a false trigger occurs, select Not a dart. Those negative examples are valuable. Never deliberately create dangerous ricochets.
- [ ] After confirming, remove darts, wait until the board appears clear, verify physically and resume. Ensure removal itself is not scored.
- [ ] Use a mix of singles, doubles, trebles, bulls, and tightly grouped darts. Score based on actual impact, not intended target.

## D. Stability and recovery (before larger trial)

- [ ] Keep camera active for 20 minutes; report visible heating, lag, frame stutter, interruptions and diagnostics. Stop if the phone overheats or behaves poorly.
- [ ] Test a small accidental-style camera move only with throwing stopped; verify it requests a recheck, or report if heuristic misses it.
- [ ] Test phone orientation changes, backgrounding/locking and reopening: camera should pause or stop and require a new setup check. Preserve the game.
- [ ] Test actual Home Screen mode and re-launch after initial online cache. No guarantee of browser data retention; export backup first.
- [ ] If permission, stable safe calibration or sustained runtime fails, stop before claiming detection feasibility. Manual play remains available.

## E. Export and replay

- [ ] Expand Camera diagnostics → Export samples. Save/share the JSON privately with the developer. Do **not** commit it to GitHub; it contains photographs and labels.
- [ ] Open Replay exported samples and load the exported JSON. Inspect candidate endpoints versus true contact pixels where supplied. Results are for **captured labelled samples only**, not total physical throws.
- [ ] Export small batches (e.g. 20–60 samples) to limit phone memory. Verify export before deleting local sample records.
- [ ] Keep a simple independent tally of all physical attempts and outcomes, including missed detections and negative triggers. Export alone cannot establish all-attempt recall without this tally.

## F. Second-stage geometry experiment

If A–D pass, try two or three safe modestly different angles (e.g. ~15–25°, ~25–35°, ~40–50° when room permits) with similar lighting and actual board image size. Record 60+ actual attempts per promising position, compare real retained-dart accuracy/recall and correction burden. Repeat best candidates with at least 100 fresh attempts before choosing. No straight-on live test in the direct throw path.

### Report to developer

- iOS version, dartboard model, safe mount, lighting, angle/distance estimate.
- Permission, actual resolution, estimated frame rate, calibration median/max and projected diameter.
- Number of actual attempts, detected changes, misses, false changes, visible vs occluded tips.
- Relevant reproducible failures, export file, thermal/lag/20-minute observations.
- A screenshot of the alignment overlay is useful if it does not contain private room details.

The objective of the first session is to gather evidence and expose failure modes, not to achieve OMNI-class accuracy.

## v0.1.14 AI test (preferred)
- Select AI dart-tip detection. Keep the board empty until AI ready appears.
- On first load allow time for the model download and initialization. Record the backend (WebGPU or WASM), inference time and number of board landmarks.
- Throw 3 separated darts and wait for the provisional result before each. Confirm the visit only after checking every draft. Repeat with close T20s and at least 30 mixed real throws.
- Record actual score, predicted score, whether a dart was detected, time to draft, and any extra detections. Record 60 seconds idle and a board-clear cycle.
- If AI is unavailable or cannot get a reliable board prediction, try the fallback engine and send the diagnostic screenshots. Never assume a missing detection is a miss.
