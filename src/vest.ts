import { Platform, PermissionsAndroid } from "react-native";
import BleManager, { type Peripheral } from "react-native-ble-manager";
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

export async function startBluetooth() {
  if (Platform.OS === "android") {
    await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    ]);
  }
  if (!started) {
    await BleManager.start({ showAlert: true });
    started = true;
  }
}

const vestName = (p: Peripheral) => p.name ?? p.advertising?.localName ?? "";

/** Scans for 8 seconds and reports every vest it sees. */
export async function scanVests(onFound: (vest: FoundVest) => void): Promise<void> {
  await startBluetooth();
  const found = BleManager.onDiscoverPeripheral((p) => {
    const name = vestName(p);
    if (isVestName(name)) onFound({ id: p.id, name, rssi: p.rssi });
  });
  return new Promise((resolve) => {
    const stop = BleManager.onStopScan(() => {
      found.remove();
      stop.remove();
      resolve();
    });
    BleManager.scan({ serviceUUIDs: [], seconds: 8, allowDuplicates: false }).catch(() => {
      found.remove();
      stop.remove();
      resolve();
    });
  });
}

type Listener = (bytes: Uint8Array) => void;

export class VestConnection {
  private listeners = new Set<Listener>();
  private subscription: { remove(): void } | null = null;

  constructor(readonly id: string, readonly name: string) {}

  async connect() {
    await startBluetooth();
    await BleManager.connect(this.id);
    await BleManager.retrieveServices(this.id);
    if (Platform.OS === "android") {
      // Packets are up to 185 bytes; ask for room for them.
      await BleManager.requestMTU(this.id, 247).catch(() => undefined);
      await BleManager.requestConnectionPriority(this.id, 1).catch(() => undefined);
    }
    this.subscription = BleManager.onDidUpdateValueForCharacteristic((event) => {
      if (event.peripheral !== this.id) return;
      const bytes = Uint8Array.from(event.value);
      this.listeners.forEach((listener) => listener(bytes));
    });
    await BleManager.startNotification(this.id, SERVICE_UUID, NOTIFY_UUID);
  }

  async disconnect() {
    this.subscription?.remove();
    this.subscription = null;
    await BleManager.disconnect(this.id).catch(() => undefined);
  }

  private send(bytes: number[]) {
    return BleManager.write(this.id, SERVICE_UUID, WRITE_UUID, bytes);
  }

  /** Sends a command and collects answers until `done` says so, or until it stays quiet. */
  private request<T>(bytes: number[], take: (b: Uint8Array) => T | undefined, quietMs = 3000): Promise<T> {
    return new Promise((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout>;
      const finish = (error?: Error, value?: T) => {
        clearTimeout(timer);
        this.listeners.delete(listener);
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
      // One part only (or none) is fine when the vest holds few sessions.
      if (all.length || parts) return all;
      throw error;
    });
  }

  /** Downloads one session; `progress` gets the number of positions so far. */
  download(file: VestFile, progress: (points: number) => void, hz: 2 | 10 = 10): Promise<TrackPoint[]> {
    const points: TrackPoint[] = [];
    return this.request(
      downloadCommand(file.id, hz),
      (b) => {
        if (b[0] === REPLY.end) return points;
        const part = parseData(b);
        if (part) {
          points.push(...part);
          progress(points.length);
        }
        return undefined;
      },
      8000
    ).catch((error) => {
      // Some vests stop without the end packet: keep what arrived.
      if (points.length) return points;
      throw error;
    });
  }
}
