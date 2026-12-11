# YDOTCODE Prior-Art Notes (Phase 0, initial)

Status: first-pass notes only. This is NOT a patent search or legal opinion. Before any novelty claim, commercial launch or trademark filing, get a proper search by a patent/trademark professional.

## 1. Important finding: a rectangular dot code already exists

**DotCode** is a standardized 2D barcode symbology: a rectangular grid of sparse round dots (black on white or the reverse), invented by Hand Held Products in 2008, standardized by AIM in 2009 and reviewed in 2019. It is used mainly for GS1 data, notably in tobacco, with beverage, pharmaceutical and grocery uses. It uses Reed-Solomon error correction, has no finder pattern, and needs blob-detection to locate. The Wikipedia entry lists related patents from Hand Held Products, Datalogic and a Chinese company.

Source: [DotCode on Wikipedia](https://en.wikipedia.org/wiki/DotCode)

What this means for YDOTCODE:
1. **Name risk.** "YDOTCODE" is very close to "DotCode". Keeping a similar name for a rectangular dot-grid code could cause confusion or a trademark conflict. This needs a professional trademark check before public branding.
2. **Technical similarity.** A rectangular grid of round dots is close to an existing standard. We make no novelty claim for this. The rectangular Draft 1 profile is an engineering test bed, not an invention claim.
3. **Possible differences to test, not claim:** a clear orientation/finder feature for faster phone detection, adjustable physical size and dot size per label, hand-drawn tolerance, and the shared registry/verification layer. Each would need evidence.
4. **Do not copy the DotCode specification or its encoding.** We design and document our own layout (YPS-001).

## 2. Other systems to compare against

| System | Relevance | Note |
|---|---|---|
| Data Matrix | Rectangular, finder pattern, widely used | A machine-vision source says about 2.5 px per cell is needed to locate and decode ([NI Vision Concepts](https://www.ni.com/docs/en-US/bundle/ni-vision-concepts-help/page/2d_code_data_matrix_concepts.html)). It also needs at least one cell of quiet zone. This is a lower bound for a mature decoder, so our 4-6 px working heuristic is deliberately more conservative for phones and hand-drawn dots. |
| AprilTag, ArUco | Square fiducial markers for pose | Benchmark candidates, compared at equal size, camera and lighting |
| WhyCode / WhyCon, RuneTag | Circular / ring-based fiducials | Benchmark candidates |
| QR code | Everyday phone scanning | Real-world baseline: a QR code at the same label size is a useful practical comparison |

Search results also pointed to fiducial-marker comparison papers (for example AprilTag papers from the University of Michigan group). These have not been read in detail yet. Reading them for size and detection-rate baselines is a Phase 1 task.

## 3. What we can and cannot say

Can say: YDOTCODE Draft 1 is an experimental rectangular dot-grid label system with an editor, a browser scanner and a mock registry.

Cannot say (yet): that it is new, better than, smaller than or more reliable than any existing system. No such claim without benchmarks at equal conditions and a professional prior-art review.

## 4. Actions

- [ ] Owner decides whether to keep the name YDOTCODE after a trademark check, or consider alternatives.
- [ ] Professional trademark and patent search before public launch or commercial sale.
- [ ] Phase 1: read the main fiducial comparison papers and record baseline numbers.
- [ ] Phase 1: add a QR/Data Matrix comparison scan at the same label size to the Lab benchmark plan.
