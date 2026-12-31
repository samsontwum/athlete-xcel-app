import { Platform, PermissionsAndroid } from "react-native";
import BleManager, { BleState, type Peripheral } from "react-native-ble-manager";
import { isComplete, recordedMs, sameEnd, type Attempt } from "./download";
import {
  NOTIFY_UUID,
  REPLY,
  SERVICE_UUID,
  WRITE_UUID,
  CMD,
  downloadCommand,
  isVestName,
  parseData,
  parseFiles,
  parseStatus,
  parseLivePosition,
  type LivePosition,
  type TrackPoint,
  type VestFile,
  type VestStatus,
} from "./protocol";

/*
 * Talking to one Action Tracer vest over Bluetooth: scan, connect, ask
 * for the status and the list of sessions, and download one session.
 * Only reads: nothing on the vest is changed or deleted.
 */

export type FoundVest = { id: string; name: string; rssi: number };

let started = false;

/** Texts for the screen (English, for t()). */
const OFF = "Bluetooth is off. Turn it on and try again.";
const NOT_ALLOWED = "The app may not use Bluetooth. Allow it in the settings of your phone.";
const UNREACHABLE = "The vest could not be reached. Turn it on and close the Action Tracer app.";
const LOST = "The connection with the vest was lost. Keep your phone close to the vest and try again.";
const INCOMPLETE = "The recording did not arrive completely. Keep your phone close to the vest and try again.";

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A promise that gives up after `ms`: connecting on an iPhone never stops by itself. */
function within<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        reject(new Error(message));
      }
    );
  });
}

/** Says so when Bluetooth is off or not allowed, instead of finding no vests. */
async function checkBluetooth() {
  let state = await BleManager.checkState();
  // An iPhone needs a moment after the start before it knows.
  for (let i = 0; i < 10 && (state === BleState.Unknown || state === BleState.Resetting); i++) {
    await wait(200);
    state = await BleManager.checkState();
  }
  if (state === BleState.Off) throw new Error(OFF);
  if (state === BleState.Unauthorized) throw new Error(NOT_ALLOWED);
}

async function startBluetooth() {
  if (Platform.OS === "android") {
    const { BLUETOOTH_SCAN, BLUETOOTH_CONNECT, ACCESS_FINE_LOCATION } = PermissionsAndroid.PERMISSIONS;
    const answers = await PermissionsAndroid.requestMultiple([BLUETOOTH_SCAN, BLUETOOTH_CONNECT, ACCESS_FINE_LOCATION]);
    // Android 12 and later ask for Bluetooth itself; before that it comes with the location.
    const needed = Number(Platform.Version) >= 31 ? [BLUETOOTH_SCAN, BLUETOOTH_CONNECT] : [ACCESS_FINE_LOCATION];
    if (needed.some((permission) => answers[permission] !== PermissionsAndroid.RESULTS.GRANTED)) throw new Error(NOT_ALLOWED);
  }
  if (!started) {
    await BleManager.start({ showAlert: true });
    started = true;
  }
  await checkBluetooth();
}

const vestName = (p: Peripheral) => p.name ?? p.advertising?.localName ?? "";

/** Scans for 8 seconds and reports every vest it sees. */
export async function scanVests(onFound: (vest: FoundVest) => void): Promise<void> {
  await startBluetooth();
  const found = BleManager.onDiscoverPeripheral((p) => {
    const name = vestName(p);
    if (isVestName(name)) onFound({ id: p.id, name, rssi: p.rssi });
  });
  return new Promise((resolve, reject) => {
    const finish = (error?: Error) => {
      clearTimeout(timer);
      found.remove();
      stop.remove();
      if (error) reject(error);
      else resolve();
    };
    const stop = BleManager.onStopScan(() => finish());
    // In case the phone never says that the scan stopped.
    const timer = setTimeout(() => finish(), 12000);
    BleManager.scan({ serviceUUIDs: [], seconds: 8, allowDuplicates: false }).catch(() =>
      finish(new Error("Searching for vests did not work. Turn Bluetooth off and on and try again."))
    );
  });
}

type Listener = (bytes: Uint8Array) => void;

export class VestConnection {
  private listeners = new Set<Listener>();
  private subscriptions: { remove(): void }[] = [];
  /** Requests that are waiting; they stop at once when the connection drops. */
  private waiting = new Set<(error: Error) => void>();
  private open = false;

  constructor(readonly id: string, readonly name: string) {}

  async connect() {
    await startBluetooth();
    try {
      await this.openConnection();
    } catch (error) {
      // Also cancels an attempt that is still running on the phone.
      await this.disconnect();
      throw error;
    }
  }

  /** False once the vest is out of reach or switched off. */
  get connected() {
    return this.open;
  }

  private async openConnection() {
    await within(BleManager.connect(this.id), 15000, UNREACHABLE);
    this.open = true;
    this.subscriptions.push(
      BleManager.onDisconnectPeripheral((event) => {
        if (event.peripheral !== this.id) return;
        this.open = false;
        [...this.waiting].forEach((stop) => stop(new Error(LOST)));
      })
    );
    await within(BleManager.retrieveServices(this.id), 10000, UNREACHABLE);
    if (Platform.OS === "android") {
      // Packets are up to 185 bytes; ask for room for them.
      await BleManager.requestMTU(this.id, 247).catch(() => undefined);
      await BleManager.requestConnectionPriority(this.id, 1).catch(() => undefined);
    }
    this.subscriptions.push(
      BleManager.onDidUpdateValueForCharacteristic((event) => {
        if (event.peripheral !== this.id) return;
        const bytes = Uint8Array.from(event.value);
        this.listeners.forEach((listener) => listener(bytes));
      })
    );
    await within(BleManager.startNotification(this.id, SERVICE_UUID, NOTIFY_UUID), 10000, UNREACHABLE);
  }

  async disconnect() {
    this.open = false;
    this.subscriptions.forEach((subscription) => subscription.remove());
    this.subscriptions = [];
    [...this.waiting].forEach((stop) => stop(new Error(LOST)));
    await within(BleManager.disconnect(this.id), 5000, LOST).catch(() => undefined);
  }

  private send(bytes: number[]) {
    return BleManager.write(this.id, SERVICE_UUID, WRITE_UUID, bytes);
  }

  /** Sends a command and collects answers until `done` says so, or until it stays quiet. */
  private request<T>(bytes: number[], take: (b: Uint8Array) => T | undefined, quietMs = 3000): Promise<T> {
    if (!this.open) return Promise.reject(new Error(LOST));
    return new Promise((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout>;
      const stop = (error: Error) => finish(error);
      const finish = (error?: Error, value?: T) => {
        clearTimeout(timer);
        this.listeners.delete(listener);
        this.waiting.delete(stop);
        if (error) reject(error);
        else resolve(value as T);
      };
      const arm = () => {
        clearTimeout(timer);
        timer = setTimeout(() => finish(new Error("The vest did not answer.")), quietMs);
      };
      const listener: Listener = (b) => {
        arm();
        const value = take(b);
        if (value !== undefined) finish(undefined, value);
      };
      this.listeners.add(listener);
      this.waiting.add(stop);
      arm();
      this.send(bytes).catch((error) => finish(error instanceof Error ? error : new Error(String(error))));
    });
  }

  status(): Promise<VestStatus> {
    return this.request([CMD.status], (b) => parseStatus(b) ?? undefined);
  }

  /** Starts a recording on the vest (like a long press on its button). */
  startRecording(): Promise<boolean> {
    return this.request([CMD.start], (b) => (b[0] === CMD.start + 1 ? true : undefined));
  }

  /** Stops the recording (the protocol calls it "pause"); the session is then on the vest. */
  stopRecording(): Promise<boolean> {
    return this.request([CMD.pause], (b) => (b[0] === CMD.pause + 1 ? true : undefined));
  }

  /** Where the vest is now (its own GPS); null while it has no fix. */
  livePosition(): Promise<LivePosition | null> {
    return this.request([CMD.livePosition], (b) => {
      const p = parseLivePosition(b);
      if (!p) return undefined;
      return p.latitude === 0 && p.longitude === 0 ? null : p;
    });
  }

  /** The sessions on the vest (it answers in two parts of up to 8). */
  files(): Promise<VestFile[]> {
    const all: VestFile[] = [];
    let parts = 0;
    return this.request(
      [CMD.files],
      (b) => {
        const files = parseFiles(b);
        if (!files) return undefined;
        // Unused slots come back as all zeros: leave them out.
        all.push(...files.filter((file) => file.startDateRaw !== 0 || file.length > 0));
        parts++;
        return parts >= 2 ? all : undefined;
      },
      2500
    ).catch((error) => {
      // One part only (or none) is fine when the vest holds few sessions, not when the connection dropped.
      if (this.open && (all.length || parts)) return all;
      throw error;
    });
  }

  /**
   * Downloads one session; `progress` gets the number of positions so far.
   * Gives the whole recording or an error, never a part of it: a part would
   * become a session that is too short.
   */
  async download(file: VestFile, progress: (points: number) => void, hz: 2 | 10 = 10): Promise<TrackPoint[]> {
    const duration = recordedMs(file);
    const first = await this.downloadOnce(file, progress, hz);
    if (isComplete(first, duration)) return first.points;
    // It went quiet before the end: ask once more.
    progress(0);
    const second = await this.downloadOnce(file, progress, hz);
    if (isComplete(second, duration) || sameEnd(first, second)) return second.points;
    throw new Error(INCOMPLETE);
  }

  private async downloadOnce(file: VestFile, progress: (points: number) => void, hz: 2 | 10): Promise<Attempt> {
    const points: TrackPoint[] = [];
    try {
      return await this.request<Attempt>(
        downloadCommand(file.id, hz),
        (b) => {
          if (b[0] === REPLY.end) return { points, ended: true };
          const part = parseData(b);
          if (part) {
            points.push(...part);
            progress(points.length);
          }
          return undefined;
        },
        8000
      );
    } catch (error) {
      // Some vests stop without the end packet: download() checks whether everything arrived.
      if (this.open && points.length) return { points, ended: false };
      throw error;
    }
  }
}
