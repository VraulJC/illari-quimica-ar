import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { GestureReader, type HandFrame, type Viewport } from './gestures';

export type Facing = 'environment' | 'user';

/** Tiempo sin ver la mano antes de darla por perdida. */
const LOST_AFTER_MS = 700;
/** Si no aparece ninguna mano, se busca también girada: con el celular en horizontal suele entrar de lado. */
const TURNS = [0, 90, 0, 270];
const TRIES = 2;

const assetUrl = (path: string) => new URL(path, document.baseURI).href;

async function createLandmarker(gpu = true): Promise<HandLandmarker> {
  const fileset: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>> = {
    wasmLoaderPath: assetUrl('wasm/vision_wasm_internal.js'),
    wasmBinaryPath: assetUrl('wasm/vision_wasm_internal.wasm'),
  };
  const create = (delegate: 'GPU' | 'CPU') =>
    HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: assetUrl('models/hand_landmarker.task'), delegate },
      runningMode: 'VIDEO',
      numHands: 1,
      // Algo menos exigente que lo normal (0,5): al juntar los dedos, la mano se reconoce peor.
      minHandDetectionConfidence: 0.4,
      minHandPresenceConfidence: 0.4,
      minTrackingConfidence: 0.4,
    });
  if (!gpu) return create('CPU');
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
  private misses = 0;
  private turn = 0;
  private failures = 0;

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
    this.misses = this.turn = this.failures = 0;
  }

  /** Devuelve la mano visible, o null si no hay ninguna. */
  poll(now: number, screen: Viewport): HandFrame | null {
    const { video, landmarker } = this;
    if (!this.stream || !landmarker || video.readyState < 2) return null;
    if (video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = video.currentTime;
      const result = this.detect(landmarker, now);
      if (result?.landmarks.length) {
        const size = { width: video.videoWidth, height: video.videoHeight };
        this.frame = this.reader.read(
          result.landmarks[0], result.worldLandmarks[0], size, screen, this.mirrored,
        );
        this.lastSeen = now;
        this.misses = 0;
      } else if (++this.misses % TRIES === 0) this.turn = (this.turn + 1) % TURNS.length;
    }
    if (this.frame && now - this.lastSeen > LOST_AFTER_MS) {
      this.frame = null;
      this.reader.reset();
    }
    return this.frame;
  }

  private detect(landmarker: HandLandmarker, now: number) {
    try {
      const result = landmarker.detectForVideo(this.video, now, { rotationDegrees: TURNS[this.turn] });
      this.failures = 0;
      return result;
    } catch (error) {
      // Algunos teléfonos pierden la GPU, por ejemplo al girar la pantalla: se sigue con el procesador.
      if (++this.failures === 3) {
        console.error(error);
        this.landmarker = null;
        void createLandmarker(false).then((next) => { this.landmarker = next; }).catch(console.error);
      }
      return null;
    }
  }
}
