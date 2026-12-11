# Testing

## Automatic
`npm test` — RS codec, ID, protocol, layout, scanner on synthetic images, Lab bench, registry, size calculator. Synthetic results prove the logic, **not** real-camera accuracy.

## Real-device protocol (needs a person)
Devices: Moto Edge (main), Redmi 9i (low-end). Browsers: Chrome, Brave. Distance 10, 20, 30 cm.
1. Studio: 50×30 mm, profile Compact, new ID. Print at 100% (office printer). Check the 100 mm scale bar on the A4 sheet.
2. Scan at each distance, 10 attempts each; record reads, wrong IDs (must be 0), time to read.
3. Repeat with Standard/Robust profiles, then with a hand-drawn label (Hand-draw template).
4. Note glare, dim light, tilt limits. Report results to tune the targets in `docs/requirements.md`.
