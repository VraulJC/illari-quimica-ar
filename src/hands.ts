import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { GestureReader, type HandFrame, type Viewport } from './gestures';

export type Facing = 'environment' | 'user';

/** Tiempo sin ver la mano antes de darla por perdida. */
const LOST_AFTER_MS = 700;

const assetUrl = (path: string) => new URL(path, document.baseURI).href;

async function createLandmarker(): Promise<HandLandmarker> {
  const fileset: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>> = {
    wasmLoaderPath: assetUrl('wasm/vision_wasm_internal.js'),
    wasmBinaryPath: assetUrl('wasm/vision_wasm_internal.wasm'),
  };
  const create = (delegate: 'GPU' | 'CPU') =>
    HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: assetUrl('models/hand_landmarker.task'), delegate },
      runningMode: 'VIDEO',
      numHands: 1,
    });
  try {
    return await create('GPU');
  } catch {
    return create('CPU');
  }
}

export class HandTracker {
  facing: Facing = 'environment';
  private landmarker: HandLandmarker | null = null;
  private readonly reader = new GestureReader();
  private stream: MediaStream | null = null;
  private lastVideoTime = -1;
  private lastSeen = 0;
  private frame: HandFrame | null = null;
  private session = 0;

  constructor(private readonly video: HTMLVideoElement) {}

  get mirrored(): boolean { return this.facing === 'user'; }

  async start(facing: Facing): Promise<void> {
    this.stop();
    const session = this.session;
    if (!navigator.mediaDevices) throw new DOMException('Se necesita HTTPS', 'SecurityError');
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: facing, width: { ideal: 640 }, height: { ideal: 480 } },
    });
    // El usuario pudo salir mientras se pedía el permiso.
    if (session !== this.session) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    this.stream = stream;
    this.facing = facing;
    this.video.srcObject = stream;
    this.video.classList.toggle('mirrored', this.mirrored);
    await this.video.play();
    this.landmarker ??= await createLandmarker();
  }

  stop(): void {
    this.session++;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
    this.frame = null;
    this.reader.reset();
  }

  /** Devuelve la mano visible, o null si no hay ninguna. */
  poll(now: number, screen: Viewport): HandFrame | null {
    const { video, landmarker } = this;
    if (!this.stream || !landmarker || video.readyState < 2) return null;
    if (video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = video.currentTime;
      const result = landmarker.detectForVideo(video, now);
      if (result.landmarks.length > 0) {
        const size = { width: video.videoWidth, height: video.videoHeight };
        this.frame = this.reader.read(
          result.landmarks[0], result.worldLandmarks[0], size, screen, this.mirrored,
        );
        this.lastSeen = now;
      }
    }
    if (this.frame && now - this.lastSeen > LOST_AFTER_MS) {
      this.frame = null;
      this.reader.reset();
    }
    return this.frame;
  }
}
