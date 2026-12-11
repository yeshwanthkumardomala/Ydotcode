/// <reference lib="webworker" />
import { Scratch, scanRgba, type ScanOptions, type ScanResult } from './scan';

export interface WorkerRequest {
  rgba: ArrayBuffer;
  w: number;
  h: number;
  opts?: Partial<ScanOptions>;
}
export type WorkerResponse = { result: ScanResult; w: number; h: number };

const scratch = new Scratch();
self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const { rgba, w, h, opts } = e.data;
  const result = scanRgba(new Uint8ClampedArray(rgba), w, h, scratch, opts ?? {});
  (self as unknown as Worker).postMessage({ result, w, h } satisfies WorkerResponse);
};
