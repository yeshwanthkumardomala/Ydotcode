import type { ScanOptions } from '../vision/scan';
import type { WorkerRequest, WorkerResponse } from '../vision/worker';

export type CamError = 'insecure' | 'denied' | 'no-camera' | 'busy' | 'other';
export const camMessage: Record<CamError, string> = {
  insecure: 'Camera needs a secure (HTTPS) page. Open the https:// address of this app.',
  denied: 'Camera permission was blocked. Allow the camera for this site in the browser settings, then try again.',
  'no-camera': 'No camera was found on this device.',
  busy: 'The camera is in use by another app. Close it and try again.',
  other: 'The camera could not be started.',
};

export function classifyCamError(e: unknown): CamError {
  if (typeof window !== 'undefined' && !window.isSecureContext) return 'insecure';
  const n = (e as { name?: string })?.name ?? '';
  if (n === 'NotAllowedError' || n === 'SecurityError') return 'denied';
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'no-camera';
  if (n === 'NotReadableError' || n === 'AbortError') return 'busy';
  return 'other';
}

export function createWorker(): Worker {
  return new Worker(new URL('../vision/worker.ts', import.meta.url), { type: 'module' });
}

export interface ScanSettings {
  maxWidth: number; // frames are downscaled to this width before scanning
  minIntervalMs: number;
  facing: 'environment' | 'user';
  minCodeDots: number;
  opts: Partial<ScanOptions>;
}
export const DEFAULT_SCAN_SETTINGS: ScanSettings = { maxWidth: 960, minIntervalMs: 60, facing: 'environment', minCodeDots: 3, opts: {} };

/** Drives camera -> canvas -> worker, one frame in flight at a time (no backlog, UI never blocks). */
export class CameraScanner {
  private worker = createWorker();
  private canvas = document.createElement('canvas');
  private stream: MediaStream | null = null;
  private running = false;
  private busy = false;
  private last = 0;
  private raf = 0;

  constructor(
    private video: HTMLVideoElement,
    private getSettings: () => ScanSettings,
    private onResult: (r: WorkerResponse) => void,
  ) {
    this.worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      this.busy = false;
      this.onResult(e.data);
    };
  }

  async start(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('insecure'), { name: 'SecurityError' });
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: this.getSettings().facing, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    this.video.srcObject = this.stream;
    this.video.muted = true;
    await this.video.play();
    this.running = true;
    this.tick();
  }

  private tick = (): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    const s = this.getSettings();
    const now = performance.now();
    const v = this.video;
    if (this.busy || now - this.last < s.minIntervalMs || v.readyState < 2 || !v.videoWidth) return;
    this.last = now;
    const scale = Math.min(1, s.maxWidth / v.videoWidth);
    const w = Math.round(v.videoWidth * scale);
    const h = Math.round(v.videoHeight * scale);
    this.canvas.width = w;
    this.canvas.height = h;
    const ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, w, h);
    const rgba = ctx.getImageData(0, 0, w, h).data.buffer as ArrayBuffer;
    this.busy = true;
    this.worker.postMessage({ rgba, w, h, opts: s.opts, minCodeDots: s.minCodeDots } satisfies WorkerRequest, [rgba]);
  };

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }

  dispose(): void {
    this.stop();
    this.worker.terminate();
  }
}

/** Scan a still image file once. */
export async function scanFile(file: File, opts: Partial<ScanOptions>, maxWidth = 1600, minCodeDots = 3): Promise<WorkerResponse> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bmp.width);
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const rgba = ctx.getImageData(0, 0, w, h).data.buffer as ArrayBuffer;
  const worker = createWorker();
  return new Promise((resolve) => {
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      worker.terminate();
      resolve(e.data);
    };
    worker.postMessage({ rgba, w, h, opts, minCodeDots } satisfies WorkerRequest, [rgba]);
  });
}
