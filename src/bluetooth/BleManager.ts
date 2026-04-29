import {BleManager as RNBluetooth} from 'react-native-ble-plx';
import {PermissionsAndroid, Platform} from 'react-native';

export interface BleDevice {
  id: string;
  name: string;
  rssi: number;
}

export type BleState = 'Unknown' | 'Resetting' | 'Unsupported' | 'Unauthorized' | 'PoweredOff' | 'PoweredOn';

class BleManager {
  private manager: RNBluetooth;
  private isScanning = false;
  private connectedDeviceId: string | null = null;

  constructor() {
    this.manager = new RNBluetooth();
  }

  async requestPermissions(): Promise<boolean> {
    if (Platform.OS === 'android') {
      const apiLevel = Platform.Version as number;
      const permissions =
        apiLevel >= 31
          ? [
              PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
              PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
            ]
          : [
              PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
            ];

      const results = await PermissionsAndroid.requestMultiple(permissions as any);
      return Object.values(results).every(
        r => r === PermissionsAndroid.RESULTS.GRANTED,
      );
    }
    return true;
  }

  async state(): Promise<BleState> {
    return this.manager.state() as Promise<BleState>;
  }

  async enableBluetooth(): Promise<boolean> {
    const currentState = await this.state();
    if (currentState === 'PoweredOn') {
      return true;
    }
    if (Platform.OS === 'android') {
      try {
        await this.manager.enable();
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  startScan(
    onDeviceFound: (device: BleDevice) => void,
    onError?: (error: Error) => void,
  ): void {
    if (this.isScanning) {
      return;
    }
    this.isScanning = true;

    this.manager.startDeviceScan(
      null,
      {allowDuplicates: false},
      (error, device) => {
        if (error) {
          onError?.(error);
          this.stopScan();
          return;
        }
        if (device && device.name) {
          onDeviceFound({
            id: device.id,
            name: device.name,
            rssi: device.rssi ?? -100,
          });
        }
      },
    );
  }

  stopScan(): void {
    if (!this.isScanning) {
      return;
    }
    this.manager.stopDeviceScan();
    this.isScanning = false;
  }

  isScanningActive(): boolean {
    return this.isScanning;
  }

  async connect(deviceId: string): Promise<void> {
    const device = await this.manager.connectToDevice(deviceId);
    await device.discoverAllServicesAndCharacteristics();
    this.connectedDeviceId = deviceId;
  }

  async disconnect(): Promise<void> {
    if (this.connectedDeviceId) {
      await this.manager.cancelDeviceConnection(this.connectedDeviceId);
      this.connectedDeviceId = null;
    }
  }

  getConnectedDeviceId(): string | null {
    return this.connectedDeviceId;
  }

  async sendConfig(
    deviceId: string,
    serviceUUID: string,
    characteristicUUID: string,
    data: string,
  ): Promise<void> {
    const base64Data = (globalThis as any).btoa(data);
    await this.manager.writeCharacteristicWithResponseForDevice(
      deviceId,
      serviceUUID,
      characteristicUUID,
      base64Data,
    );
  }

  destroy(): void {
    this.stopScan();
    if (this.connectedDeviceId) {
      this.manager.cancelDeviceConnection(this.connectedDeviceId).catch(() => {});
    }
    this.manager.destroy();
  }
}

export default new BleManager();
