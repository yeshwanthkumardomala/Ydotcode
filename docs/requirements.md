# YDOTCODE Draft 1: Testable Requirements (Phase 0)

Status: DRAFT for owner approval. Derived from docs/PLAN.md v3 (section 2a). Targets marked "proposed" are to be confirmed after the Phase 1 baseline measurement; they are goals, not claims.

## 1. Scope

| ID | Requirement |
|---|---|
| S-1 | Pilot is printed labels. Default label 50 x 30 mm. |
| S-2 | One marker family: rectangular dot grid. Other shapes are out of scope for Draft 1. |
| S-3 | Watermark (WM-1/2/3) is out of scope for Draft 1. |
| S-4 | No AI/ML, TensorFlow or OpenCV.js. Deterministic geometry only. |
| S-5 | Everything ships as one app (Studio, Vision scanner, Lab, Registry explorer), as a PWA. |

## 2. Devices and environment

| ID | Requirement |
|---|---|
| D-1 | Primary test phone: Moto Edge. Low-end check: Redmi 9i. |
| D-2 | Browsers: Chrome and Brave on Android. Laptop webcam is tested second. |
| D-3 | Scan distance 10 cm to 30 cm. |
| D-4 | Capture resolutions tested: 640x480 and the phone's default/higher stream (for example 1280x720). 320x240 is tested as a stress case only. |
| D-5 | Served over HTTPS (GitHub Pages) or localhost, as camera access requires. |
| D-6 | Printing: normal office printer at 100% scale. Hand-drawn labels are also tested. |

## 3. Studio (print editor)

| ID | Requirement |
|---|---|
| E-1 | User sets label width and height in mm (unit options), default 50 x 30. |
| E-2 | User sets dot diameter, dot spacing, grid size, quiet zone, orientation anchors. All editable at any time. |
| E-3 | Live preview at true physical size. |
| E-4 | Warns when the chosen size is unlikely to scan across 10-30 cm (uses the Lab size calculator). |
| E-5 | Export SVG and print-ready PDF at exact physical size. |
| E-6 | Printer-scale check: a ruler bar to verify the printout is at 100%. |
| E-7 | Hand-draw template export: blank grid with guide marks. |
| E-8 | Short ID: auto-generate or user-entered. |
| E-9 | Duplicate IDs are rejected. |
| E-10 | Developer panel exposes every tunable parameter. Presets save/load as JSON. Normal view shows simple controls only. |
| E-11 | Changing physical size or dot size must not break decoding. Layout is identified by a small profile code, not by physical size. |

## 4. Marker and ID

| ID | Requirement |
|---|---|
| M-1 | The marker contains: protocol/profile code, short ID, error detection/correction. No personal data. |
| M-2 | ID is short and readable (provisional 7-8 chars, no look-alike characters). Final length decided by capacity tests. |
| M-3 | The marker has an asymmetric orientation feature so it decodes at any rotation. |
| M-4 | The same encoder/decoder code is used by Studio, Lab and Scanner. |
| M-5 | Encode/decode is deterministic. Test vectors are committed. |
| M-6 | Invalid or ambiguous reads are rejected, never guessed. A failed read is shown as failed. |

## 5. Scanner (Vision)

| ID | Requirement |
|---|---|
| V-1 | Processing runs in a Web Worker. The UI stays responsive at all times. |
| V-2 | The scanner shows clear states: starting, camera blocked, searching, found, failed (with reason). |
| V-3 | Camera permission denied or missing is handled with a plain message. |
| V-4 | Frame rate adapts to device load. Processing stops or slows after a stable valid scan. |
| V-5 | Frames never leave the device. |
| V-6 | Each scan result reports ID, confidence, orientation, image position and quality warnings (blur, too small, too dark). Pose is "unavailable" without calibration and known size. |
| V-7 | A decoded ID is never displayed unless it actually decoded and passed validation. |
| V-8 | A debug view shows each pipeline stage. |

## 6. Lab

| ID | Requirement |
|---|---|
| L-1 | Simulate rotation, perspective, blur, noise, brightness/contrast, resolution. |
| L-2 | Simulate hand-drawn imperfections: uneven dot size, shifted dots, ink spread. |
| L-3 | Size calculator: from camera width (px), field of view and distance, returns the minimum dot size. |
| L-4 | Benchmarks record: detection rate, correct-ID rate, false-positive rate, latency (median and 95th percentile), and where measurable CPU and memory. |
| L-5 | Results are saved as reports. Nothing is published unmeasured. |

## 7. Registry and verify (local mock)

| ID | Requirement |
|---|---|
| R-1 | Local mock registry: issuer, template, label records, status (active, suspended, revoked, expired). |
| R-2 | Owner role controls everything. Issuer/operator roles are modelled but not real accounts. |
| R-3 | Signature verification interface using Web Crypto, with demo keys marked non-production. |
| R-4 | Demo keys and private keys are never committed. Private signing keys are never in shipped frontend code. |
| R-5 | Valid, unknown, invalid-signature and revoked cases are all handled and tested. |
| R-6 | Registry data stays behind an interface so a real backend can replace the mock later. |

## 8. PWA and deployment

| ID | Requirement |
|---|---|
| P-1 | Installable PWA: manifest, service worker, icons, offline app shell. |
| P-2 | Online/offline status is visible. No claim of offline registry beyond cached data. |
| P-3 | Works under a GitHub Pages repository subpath, not only at the root. |
| P-4 | `deploy.yml` is prepared but not triggered until the owner approves and Pages is enabled. |

## 9. Proposed acceptance targets (to confirm after the Phase 1 baseline)

These are goals to measure against. They are not performance claims.

| Target | Proposed |
|---|---|
| Correct-ID rate, printed 50x30 label, Moto Edge, 10-30 cm, normal indoor light | at least 95% of scan attempts within 3 seconds |
| Correct-ID rate on Redmi 9i | recorded; acceptable threshold agreed with the owner after measurement |
| Wrong-ID (false accept) rate | recorded; goal is zero wrong IDs displayed in the test set |
| UI responsiveness during scanning | no visible freezing; frame/long-task times recorded |
| Hand-drawn labels | tolerance level recorded honestly, with no minimum promised |

## 10. Draft 1 is accepted only when

Protocol documented (YPS-001), test vectors deterministic, generator and decoder agree, registry mock resolves IDs correctly, and measured results on the Moto Edge and Redmi 9i meet the targets agreed after the baseline.

## 11. Known risks

- 10 cm may be inside the focus limit of some phones. Needs a real test.
- Small dots at 30 cm need enough camera pixels. The Redmi 9i may need larger dots.
- Browser camera APIs give limited control of focus and exposure.
- Hand-drawn dots will have a lower success rate than printed ones.
- Existing symbologies, including a standardized rectangular round-dot code named DotCode, are close to this idea. See docs/prior-art.md.
