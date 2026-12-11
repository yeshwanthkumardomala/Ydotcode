/// <reference lib="webworker" />
import { Scratch, scanRgba, type ScanOptions, type ScanResult } from './scan';
import { scanFrameScratch, type FrameResult } from '../frame/scan';

export interface WorkerRequest {
  rgba: ArrayBuffer;
  w: number;
  h: number;
  opts?: Partial<ScanOptions>;
  minCodeDots?: number;
}
export type WorkerResponse = { result: ScanResult; frame?: FrameResult; w: number; h: number };

const scratch = new Scratch();
self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const { rgba, w, h, opts, minCodeDots } = e.data;
  // Dot-cluster label first; if that finds nothing, look for a card frame in the same picture.
  const result = scanRgba(new Uint8ClampedArray(rgba), w, h, scratch, opts ?? {});
  const frame = result.ok ? undefined : scanFrameScratch(scratch, opts ?? {}, { minCodeDots: minCodeDots ?? 3 });
  (self as unknown as Worker).postMessage({ result, frame, w, h } satisfies WorkerResponse);
};
