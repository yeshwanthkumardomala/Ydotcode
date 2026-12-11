# YDOTCODE: Final Draft 1 Plan (v3)

Status: PLAN ONLY. No application code exists. Nothing is built, committed or pushed until this plan is approved.

Sources merged into this plan: the original master instruction, the YDOTCODE identity and direction notes, the "DOTCODE Draft 1 Implementation Concept" Word document, and the ID-card mockup. All older DOTCODE terminology is replaced by YDOTCODE.

---

## 1. What YDOTCODE is

A Universal Visual Identification, Geometric Encoding and Localization System: **Identify, Register, Verify, Locate.**

A camera finds a registered geometric pattern, determines orientation and perspective, decodes a compact identifier, verifies it, and resolves it through a registry. With a calibrated camera and known marker size it can also estimate pose. Student ID cards are a first application, not the limit.

### Naming

| Name | Role |
|---|---|
| YDOTCODE CORE | Protocol, constants, versioning, coordinates, profiles, ID validation |
| YDOTCODE GPM | Geometric Point Matrix (reference, anchor, data, verification) |
| YDOTCODE ID | Standard generated marker |
| YDOTCODE STUDIO | Marker editor and generator (SVG export; PDF later) |
| YDOTCODE WM | Logo/watermark registration and extension |
| YDOTCODE VISION | Camera reader and decoder |
| YDOTCODE REGISTRY | Issuers, templates, markers, status |
| YDOTCODE VERIFY | Signatures, trusted keys, trust status |
| YDOTCODE SPATIAL | Orientation, calibration, pose (interfaces in Draft 1) |
| YDOTCODE LAB | Simulation, benchmarks, size calculator |
| YDOTCODE SDK | External integration (deferred) |

---

## 2a. Phase 0 decisions (v3, latest; overrides anything below that disagrees)

**Scope**
- **Pilot: labels.** Rectangle markers only. Other shapes come later through the profile system.
- **Watermark (WM-1/2/3) is deferred.** No logo work in Draft 1.
- **Build order:** label print editor + generator, with the scanner built alongside it so both are tested against each other from the start.

**Print editor (Studio)**
- Set the label size in mm (width x height), with unit options.
- Set dot size, dot spacing, grid size, quiet zone and anchor layout.
- Live preview at true physical size, and a size check against the 10-30 cm scan range.
- Export SVG and print-ready PDF at exact physical size (PDF moves into Draft 1).
- Size and dot size are always editable. The decoder works on normalized grid coordinates, so changing physical size or dot size does not break decoding. What the decoder needs to know is the grid layout, which a small profile code in the marker identifies.

**Scanner**
- **Phone camera first, laptop webcam second.**
- **Distance range 10-30 cm.**
- **Smooth and never frozen:** image processing runs in a Web Worker, so the UI stays responsive. Frame rate adapts, and the scanner always shows a clear state (starting, searching, found, failed, why). Speed figures are measured, not promised.

**Short ID**
- A short, readable ID (provisionally 7-8 characters from an alphabet without look-alike letters such as 0/O and 1/I). The final length comes from capacity tests, not guesses.
- You don't need to decide the payload. Studio either auto-generates IDs or accepts one you type.
- Because the ID is short, there is no room for a signature inside the marker. Authenticity is checked through signed records in the registry (and its offline cache), not from the print itself.

**Developer tuning**
- A developer panel exposes every parameter: dot diameter, pitch, grid size, quiet zone, threshold, sampling, error-correction level, frame rate, capture resolution.
- Settings save as presets (JSON) that can be shared and reloaded. The normal editor shows only the simple controls.

**Test setup (confirmed)**
- **Browsers:** Chrome and Brave on Android. Both are Chromium-based so camera behavior should match, but both are tested.
- **Phones:** Moto Edge as the main reference phone, Redmi 9i as the low-end check (if it scans well there, it should scan well on better phones). Any other phone is a bonus.
- **Laptop webcam:** second, after the phones.
- **Printing:** a normal office printer first. Print at 100% scale with no "fit to page", and the app will show a printer-scale check (a ruler bar to measure after printing).
- **Default label preset: 50 x 30 mm.** More presets can be added in the editor.
- **Hand-made labels:** Studio can export a hand-draw template (a blank grid with guide marks and a light guide pattern) so you can draw the dots by pen. The Lab simulates the same imperfections (uneven dot size, shifted dots, ink spread), so the scanner's tolerance to hand-drawn dots is measured and reported honestly.
- The test pages are served over HTTPS (GitHub Pages) or localhost, which phone cameras require.

**Access control (confirmed: you control everyone with access)**
- Roles: **Owner** (you, controls everything) and, later, **Issuer/Operator** accounts that you grant and revoke. Only the Owner can add or remove people, create or revoke labels, and manage keys.
- In Draft 1 (no backend) this is modelled in the local mock registry only, with demo keys generated in the browser. Demo keys are clearly marked non-production and never committed. Real owner-controlled signing and user accounts need the backend, which is a Draft 2 item.

**Rough size check (estimate only; assumes about 65 degrees horizontal field of view, to be validated on real phones)**
- At 30 cm the view is about 38 cm wide. At 640 px wide that is about 17 px per cm, so a 4-6 px dot needs roughly 2.4-3.6 mm. At 1280 px wide it needs about 1.2-1.8 mm.
- At 10 cm the view is only about 13 cm wide, so the whole marker must be well under that (roughly 8-9 cm maximum, smaller to leave margin).
- Some phones struggle to focus at 10 cm. This must be tested on your actual phone.

---

## 2. Confirmed decisions

| Topic | Decision |
|---|---|
| Repo | `ydotcode` (lowercase), public, with a proprietary notice |
| Licence | All rights reserved. No open-source grant. Draft notice; needs lawyer review. A public repo stays viewable and forkable on GitHub whatever the notice says. |
| Product shape | One app that contains Studio (editor), the engine, the Vision scanner, Lab and Registry explorer |
| Dot size | Marker geometry is defined in units of dot diameter. Physical size follows from the dot size. Never fixed at 15 mm. |
| Tech stack | TypeScript, Vite + React, Vitest, vite-plugin-pwa. Custom TypeScript vision code on typed arrays. No AI, TensorFlow or OpenCV.js in Draft 1. |
| Backend | Interfaces plus a local mock registry in Draft 1 (GitHub Pages is static) |

**Deviation from the reference notes:** they suggest Next.js. This plan uses Vite instead because it is simpler and more reliable for a static, subpath-hosted PWA. Next.js static export would also work. Say so if you prefer it.

---

## 3. Repository structure

A TypeScript workspace monorepo. This follows the reference structure but only populates what Draft 1 needs. Everything else is a documented placeholder.

```
ydotcode/
  apps/
    web/             Draft 1: ONE app = Studio, Vision, Lab, Registry explorer, Docs (PWA)
    api/             deferred (NestJS)
    admin/           deferred
  packages/
    core/            protocol, versions, IDs, profiles
    geometry/        coordinates [0,1], transforms, homography
    gpm/             reference / anchor / data / verification matrices
    encoder/         payload encoding + error detection/correction
    decoder/         sampling, decode, validation, rejection rules
    image-processing/ grayscale, threshold, candidates, blobs
    watermark/       YDOTCODE WM templates and extensions
    verification/    Web Crypto signature verification, trusted keys
    generator/       SVG (PDF later)
    registry/        types + local mock implementation
    lab/             simulators, benchmarks, size calculator
  engine/rust-wasm/  deferred, only after profiling
  database/migrations/  deferred (PostgreSQL)
  tests/             geometry, encoding, decoding, watermark, camera, security, benchmarks
  docs/              protocol (YPS-001), architecture, security, testing, test-results
```

---

## 4. Core design principles

1. **Protocol first, then app.** A written YDOTCODE Protocol Specification, **YPS-001**, is maintained from day one. Every geometry, payload, version, decoding rule and compatibility decision goes in it.
2. **Dot size drives everything.** The Lab's size calculator takes camera width (px), field of view and distance, and returns the minimum dot size. The reference notes suggest the smallest critical feature should be roughly 4-6 px in the captured image. That is a starting heuristic to be validated on real devices.
3. **Identification is separate from localization.** A marker must still be identified when pose is unavailable. Pose is reported as "unavailable" without calibration and known physical size.
4. **Profile-based geometry, one profile first.** The engine is extensible, but Draft 1 ships one circular profile.
5. **Template identity is separate from item identity.** The logo identifies an organisation/design. A per-item marker ID identifies one card. The registry links them. For 600 cards: one shared template plus 600 compact marker records.
6. **No personal data in the marker.** Only a compact opaque ID. Details come from the application.
7. **Local processing only.** Camera frames never leave the device. Only the decoded ID or lookup request goes to a registry.
8. **Honest quality reporting.** Each scan returns marker ID, template ID, confidence, orientation, image coordinates, pose (if available), verification status and quality warnings. Confidence scores are not called probabilities until calibrated on real test data.
9. **Offline-first reader.** Cache templates, profiles and public keys. Revocation status may be stale until sync, and the UI says so.

### Logical marker information (not a bit layout)

Protocol version, issuer, template, unique marker ID, error detection/correction and verification metadata. Exact bit capacity is decided in Phase 0/1 from requirements, not assumed. The earlier 15 mm / 31-bit / BCH(31,21) example is a hypothesis to test only. The illustrative ID format `YD-ORG-000125-000042` is an example only.

---

## 5. Scanner pipeline (VISION)

Stages run one after another, each with a quality score and a clear failure reason, rejecting early:

1. Capture (getUserMedia, reusable buffers)
2. Grayscale
3. Threshold / contrast normalization
4. Candidate detection (region of interest after first lock)
5. Reference and anchor detection, orientation
6. Rotation / scale / perspective normalization
7. Sample registered data positions
8. Decode with error detection/correction, reject ambiguous reads
9. Signature check (when signed)
10. Registry lookup (cache first)
11. Return ID, confidence, quality, and pose when available

Performance tactics: grayscale buffers, region of interest, template caching, adaptive frame sampling, stop processing after a stable valid scan. A debug view shows each stage's output.

---

## 6. YDOTCODE WM levels

| Level | Function | Draft 1 |
|---|---|---|
| WM-1 | Register and recognize an existing logo | Deferred |
| WM-2 | Add minimal geometric reference points | Deferred |
| WM-3 | Encode a per-item identity via controlled modification | Deferred until WM-1/WM-2 are tested |

Start with added points (easiest to test). Point displacement (P' = P + delta) is a design model only; offsets, tolerances and state counts must be found experimentally. Added features must stay visible and separated at the intended camera resolution. Faint watermark detail alone is not relied on for short range.

**ID-card mockup (reference):** the supplied card shows the organisation logo plus five added black squares: four near the corners and one extra on the right edge. The asymmetric fifth point gives orientation, which is the WM-2 idea. Notes:
- The mockup uses squares. The dot/shape and its size will come out of Lab testing.
- The logo (WM-1) and the added points (WM-2) are tested separately.
- The mockup contains real personal details. **Do not commit it, or any real card data, to the public repo.** Tests and docs will use a clearly fake sample card.

---

## 7. Registry and verify (Draft 1 = local mock + interfaces)

Records: issuer/organisation namespace, template (versioned), marker, profile/version, status (active, suspended, revoked, expired, with timestamps), verification metadata (public key, signature, key version), optional physical metadata (size, mounting orientation, world coordinates).

Early features: status management, duplicate-ID detection, template versioning, organisation namespaces, print-quality validation.

Security: issuer signs the payload or a credential; readers verify with cached trusted public keys; private keys are never in the frontend. A valid signature proves who issued the data. It does not prove the physical print is original, because a copied marker can still pass. Tests must reject modified payloads, invalid signatures, unknown issuers and revoked markers (when status is known).

Later (not Draft 1): NestJS API, PostgreSQL, S3-compatible storage, managed auth and key service.

---

## 8. Phases

Every phase ends with tests run, errors fixed, TODO.md and docs updated, and one logical commit (only after approval).

- **Phase 0: Freeze testable requirements.** Pilot scenario, payload needs, camera/resolution/distance targets, print method. Open decisions are listed in section 10. Start the prior-art / patent search task (no novelty claims until done).
- **Phase 1: Geometry prototype + Lab basics.** Coordinates, transforms, anchor detection, perspective normalization. Synthetic rotation/scale/blur/perspective/lighting images. Prove a candidate can be found and oriented before any payload.
- **Phase 2: YPS-001 + generator/editor.** Versioning, ID structure, capacity, bit order, anchor layout, data positions, ECC, rejection rules. Studio editor and SVG export, deterministic encode/decode test vectors.
- **Phase 3: Decoder + camera scanner (PWA).** Decode generated images, then camera. Manifest, service worker, offline shell, permission handling, online/offline status. Scanner labelled experimental until measured.
- **Phase 4 (deferred): WM-1 and WM-2.** Not in Draft 1. This slot is used instead for label print-quality validation and the developer tuning panel.
- **Phase 5: Registry + verify.** Local mock registry, status, duplicates, versioning, Web Crypto verification, offline key/template cache.
- **Phase 6: Docs, print, deploy workflow.** All docs, physical-camera test protocol, `deploy.yml`, subpath tests. The workflow is prepared, not run.

### Reference milestones mapping

M1 geometry = Phase 1; M2 generator/decoder = Phase 2-3; M3 camera = Phase 3; M4 registry = Phase 5; M5 verification = Phase 5; M6 watermark = Phase 4; M7 benchmark = Phase 3/6 (real devices); M8 spatial = after Draft 1 (interfaces only now).

---

## 9. Testing and acceptance

Automated: geometry transforms, generation, encode/decode round trip, invalid payload rejection, duplicate IDs, template registration, WM normalization, SVG export, signature tests, PWA build, Pages subpath routing.

Physical (you run on real devices, I write the protocol): detection rate, correct-ID rate, false-positive/false-acceptance rate, max reliable distance, minimum readable size, sensitivity to rotation/perspective/blur/occlusion, median and 95th-percentile latency, CPU and peak memory, at 320x240 and 640x480.

Benchmark comparison, only at equal size/camera/resolution/lighting: AprilTag 36h11, AprilTag circular where relevant, ArUco, WhyCode/WhyCon, RuneTag. No "better than" claims without these.

**Draft 1 is accepted only when:** the protocol is documented, test vectors are deterministic, generator and decoder agree, the registry resolves IDs correctly, and measured camera results meet the targets agreed in Phase 0.

Buffer-size arithmetic (e.g. a 320x240 grayscale frame) is not measured RAM. No memory or install-size targets are published until a prototype is profiled.

---

## 10. Open decisions (Phase 0)

Resolved in section 2a: pilot (labels), shape (rectangle), watermark (deferred), distance (10-30 cm), devices (phone first), ID style (short).

All Phase 0 questions are now answered (see section 2a): phones (Moto Edge, Redmi 9i), browsers (Chrome, Brave), normal printer plus hand-drawn labels, default 50x30 mm, Owner controls all access.

Still to be decided by measurement, not by asking: final ID length, grid size, minimum dot size, and the pixel threshold.

---

## 11. Not claimed, not locked

- No novelty claim for circular markers, concentric rings, radial data or logo-based marks until a prior-art search is done.
- No fixed size, payload, ECC scheme, RAM or install-size figure before testing.
- No universal device support claim.
- No pose without calibration and known physical size.
- No fake statistics, customers, registrations or scan results anywhere.
- Never claim a GitHub connection or deployment that hasn't happened. Current access is read-only.

## 12. Deferred

Many shapes, advanced occlusion recovery, multi-marker fusion, indoor mapping/navigation, native apps, Rust/WASM before profiling, public registry/federation, WM-3, SDK, ROS2 integration.
