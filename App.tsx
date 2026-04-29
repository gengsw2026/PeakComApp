/**
 * PeakCom App
 * PeakCom 穿戴对讲机配置应用
 */

import React, {useState, useRef, useEffect} from 'react';
import {
  SafeAreaView,
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Alert,
  Animated,
} from 'react-native';
import BleManager from './src/bluetooth/BleManager';

interface Channel {
  id: number;
  name: string;
  frequency: string;
  distance: string;
}

interface BluetoothDevice {
  id: string;
  name: string;
  rssi: number;
}

const getChannelNameByDistance = (id: number, distance: string): string => {
  let type = '标准';
  if (distance === '100米' || distance === '200米') type = '短距离';
  else if (distance === '1000米') type = '长距离';
  return `${id}${type}频道`;
};

const defaultChannels: Channel[] = [
  {id: 1, name: '1标准频道', frequency: '433.500', distance: '500米'},
  {id: 2, name: '2标准频道', frequency: '433.525', distance: '500米'},
  {id: 3, name: '3标准频道', frequency: '433.550', distance: '500米'},
  {id: 4, name: '4标准频道', frequency: '433.575', distance: '500米'},
  {id: 5, name: '5标准频道', frequency: '433.600', distance: '500米'},
  {id: 6, name: '6标准频道', frequency: '433.625', distance: '500米'},
];

export default function App() {
  const [isConnected, setIsConnected] = useState(false);
  const [showMainApp, setShowMainApp] = useState(false);
  const [channels, setChannels] = useState<Channel[]>(defaultChannels);
  const [selectedChannel, setSelectedChannel] = useState(1);
  const [lightMode, setLightMode] = useState('中');
  const [volumeLevel, setVolumeLevel] = useState('中');
  const [soundQuality, setSoundQuality] = useState('标准');
  const [noiseReduction, setNoiseReduction] = useState('3');
  const [closeRangeOff, setCloseRangeOff] = useState(false);
  const [closeRangeDistance, setCloseRangeDistance] = useState('1米');
  const [channelMode, setChannelMode] = useState('对讲模式');
  const [chatDistance, setChatDistance] = useState('50米');
  const [chatSubMode, setChatSubMode] = useState('固定频率');
  const [chatFixedFreq, setChatFixedFreq] = useState('433.500');
  const [chatRandomFreq, setChatRandomFreq] = useState('');
  const [customDistance, setCustomDistance] = useState('');
  const [bleError, setBleError] = useState<string | null>(null);
  
  const [isScanning, setIsScanning] = useState(false);
  const [showDeviceList, setShowDeviceList] = useState(true);
  const [foundDevices, setFoundDevices] = useState<BluetoothDevice[]>([]);
  const [connectingDeviceId, setConnectingDeviceId] = useState<string | null>(null);
  const [flashingDeviceId, setFlashingDeviceId] = useState<string | null>(null);
  const [pressedDeviceId, setPressedDeviceId] = useState<string | null>(null);
  
  const pulseAnimsRef = useRef(
    Array.from({ length: 3 }, () => new Animated.Value(0))
  );
  const pulseAnims = pulseAnimsRef.current;
  const rippleAnimationsRef = useRef<Animated.CompositeAnimation[] | null>(null);
  const alertTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const scanTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => startScan(), 500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const intervalId = scanIntervalRef.current;
    const alertId = alertTimeoutRef.current;
    const scanId = scanTimeoutRef.current;
    const anims = rippleAnimationsRef.current;
    return () => {
      if (intervalId) clearInterval(intervalId);
      if (alertId) clearTimeout(alertId);
      if (scanId) clearTimeout(scanId);
      anims?.forEach(a => a.stop());
      BleManager.destroy();
    };
  }, []);

  useEffect(() => {
    rippleAnimationsRef.current?.forEach(a => a.stop());
    rippleAnimationsRef.current = null;

    if (!flashingDeviceId) {
      pulseAnims.forEach(a => a.setValue(0));
      return;
    }

    const animations = pulseAnims.map((anim, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(index * 200),
          Animated.timing(anim, { toValue: 1, duration: 800, useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0, duration: 0, useNativeDriver: true }),
        ])
      )
    );
    animations.forEach(a => a.start());
    rippleAnimationsRef.current = animations;

    return () => {
      animations.forEach(a => a.stop());
    };
  }, [flashingDeviceId, pulseAnims]);

  const startScan = async () => {
    setShowDeviceList(true);
    setShowMainApp(false);
    setIsScanning(true);
    setFoundDevices([]);
    setBleError(null);

    BleManager.stopScan();
    if (scanTimeoutRef.current) {
      clearTimeout(scanTimeoutRef.current);
      scanTimeoutRef.current = null;
    }

    const permitted = await BleManager.requestPermissions();
    if (!permitted) {
      setBleError('需要蓝牙权限才能搜索设备');
      setIsScanning(false);
      return;
    }

    const state = await BleManager.state();
    if (state !== 'PoweredOn') {
      setBleError('请开启蓝牙');
      setIsScanning(false);
      return;
    }

    BleManager.startScan(
      (device) => {
        setFoundDevices(prev => {
          if (prev.find(d => d.id === device.id)) return prev;
          return [...prev, device].slice(0, 10);
        });
      },
      (error) => {
        setBleError(error.message);
        setIsScanning(false);
      }
    );

    scanTimeoutRef.current = setTimeout(() => {
      BleManager.stopScan();
      setIsScanning(false);
      scanTimeoutRef.current = null;
    }, 180000);
  };

  const restartScan = () => startScan();

  // 当前连接的设备
  const [connectedDeviceId, setConnectedDeviceId] = useState<string | null>(null);
  const [connectedDeviceName, setConnectedDeviceName] = useState<string>('');

  const connectToDevice = async (deviceId: string, deviceName: string) => {
    setConnectingDeviceId(deviceId);
    try {
      await BleManager.connect(deviceId);
      setIsConnected(true);
      setConnectedDeviceId(deviceId);
      setConnectedDeviceName(deviceName);
      BleManager.stopScan();
      if (scanTimeoutRef.current) {
        clearTimeout(scanTimeoutRef.current);
        scanTimeoutRef.current = null;
      }
      setIsScanning(false);
    } catch (error) {
      Alert.alert('连接失败', error instanceof Error ? error.message : '未知错误');
    } finally {
      setConnectingDeviceId(null);
    }
  };

  const enterDeviceSettings = (deviceId: string) => {
    if (connectedDeviceId === deviceId) {
      setShowDeviceList(false);
      setShowMainApp(true);
    }
  };

  const disconnectDevice = async () => {
    await BleManager.disconnect();
    setIsConnected(false);
    setShowMainApp(false);
    setShowDeviceList(true);
    setConnectedDeviceId(null);
    setConnectedDeviceName('');
    startScan();
  };

  const stopScan = () => {
    BleManager.stopScan();
    if (scanTimeoutRef.current) {
      clearTimeout(scanTimeoutRef.current);
      scanTimeoutRef.current = null;
    }
    setIsScanning(false);
  };

  const enterSimulationMode = () => {
    BleManager.stopScan();
    if (scanTimeoutRef.current) {
      clearTimeout(scanTimeoutRef.current);
      scanTimeoutRef.current = null;
    }
    setIsScanning(false);
    setConnectedDeviceId('simulated-device');
    setConnectedDeviceName('PeakCom-模拟器');
    setIsConnected(true);
    setShowDeviceList(false);
    setShowMainApp(true);
  };

  const triggerDeviceAlert = (deviceId: string) => {
    if (alertTimeoutRef.current) {
      clearTimeout(alertTimeoutRef.current);
    }
    setFlashingDeviceId(deviceId);
    alertTimeoutRef.current = setTimeout(() => {
      setFlashingDeviceId(null);
      alertTimeoutRef.current = null;
    }, 3000);
  };

  const sendConfig = () => {
    Alert.alert('配置已发送', '配置已成功发送到对讲机');
  };

  const updateChannelFrequency = (id: number, frequency: string) => {
    setChannels(prev => prev.map(ch => ch.id === id ? {...ch, frequency} : ch));
  };

  const updateChannelDistance = (id: number, distance: string) => {
    setChannels(prev => prev.map(ch => ch.id === id ? {
      ...ch, distance, name: getChannelNameByDistance(ch.id, distance)
    } : ch));
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>{isConnected && connectedDeviceName ? connectedDeviceName : 'PeakCom'}</Text>
        {isConnected ? (
          <TouchableOpacity style={styles.connectionStatus} onPress={() => connectedDeviceId && enterDeviceSettings(connectedDeviceId)}>
            <View style={styles.connectedDot} />
            <Text style={styles.connectedText}>已连接</Text>
            <TouchableOpacity style={styles.disconnectButton} onPress={(e) => { e.stopPropagation(); disconnectDevice(); }}>
              <Text style={styles.disconnectButtonText}>断开</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.scanButton} onPress={startScan}>
            <Text style={styles.scanButtonText}>搜索设备</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Device List */}
      {showDeviceList && (
        <View style={styles.deviceListOverlay}>
          <View style={styles.deviceListContainer}>
            <View style={styles.deviceListHeader}>
              <Text style={styles.deviceListTitle}>搜索设备</Text>
              <TouchableOpacity style={styles.simulateButton} onPress={enterSimulationMode}>
                <Text style={styles.simulateButtonText}>软件模拟</Text>
              </TouchableOpacity>
            </View>
            
            {isScanning && (
              <View style={styles.scanningIndicator}>
                <Text style={styles.scanningText}>正在搜索对讲设备...</Text>
                <TouchableOpacity style={styles.stopScanButtonSmall} onPress={stopScan}>
                  <Text style={styles.stopScanButtonText}>停止搜索</Text>
                </TouchableOpacity>
              </View>
            )}
            {bleError && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>{bleError}</Text>
              </View>
            )}
            
            <ScrollView style={styles.deviceList}>
              {foundDevices.length === 0 && !isScanning ? (
                <Text style={styles.noDeviceText}>未找到设备</Text>
              ) : (
                foundDevices.map(device => (
                  <TouchableOpacity 
                    key={device.id} 
                    style={[
                      styles.deviceItem, 
                      connectedDeviceId === device.id && styles.deviceItemConnected,
                      pressedDeviceId === device.id && styles.deviceItemPressed
                    ]}
                    onPress={() => enterDeviceSettings(device.id)}
                    onPressIn={() => connectedDeviceId === device.id && setPressedDeviceId(device.id)}
                    onPressOut={() => setPressedDeviceId(null)}
                    activeOpacity={0.8}>
                    <TouchableOpacity style={styles.deviceIconContainer} onPress={(e) => { e.stopPropagation(); triggerDeviceAlert(device.id); }}>
                      <View style={styles.hexagonWrapper}>
                        {flashingDeviceId === device.id && pulseAnims.map((anim, index) => (
                          <Animated.View key={index} style={[styles.rippleRing, {
                            transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [1, 2.5] }) }],
                            opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
                          }]} />
                        ))}
                        <View style={styles.hexagon}>
                          <Text style={styles.hexagonText}>📻</Text>
                        </View>
                      </View>
                    </TouchableOpacity>
                    <View style={styles.deviceInfo}>
                      <Text style={styles.deviceName}>{device.name}</Text>
                      <Text style={styles.deviceDistance}>距离: {Math.max(1, Math.round(Math.pow(10, (-device.rssi - 40) / 20)))} 米</Text>
                      {connectedDeviceId === device.id && <Text style={styles.connectedLabel}>已连接</Text>}
                    </View>
                    <TouchableOpacity 
                      style={[styles.connectDeviceButton, connectingDeviceId === device.id && styles.connectingButton, connectedDeviceId === device.id && styles.connectedButton]} 
                      onPress={(e) => { e.stopPropagation(); connectToDevice(device.id, device.name); }} 
                      disabled={connectingDeviceId !== null || connectedDeviceId === device.id}>
                      <Text style={styles.connectDeviceButtonText}>
                        {connectingDeviceId === device.id ? '连接中...' : connectedDeviceId === device.id ? '已连接' : '连接'}
                      </Text>
                    </TouchableOpacity>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
            
            <TouchableOpacity style={[styles.rescanButton, isScanning && styles.rescanButtonStop]} onPress={isScanning ? stopScan : restartScan}>
              <Text style={styles.rescanButtonText}>{isScanning ? '停止搜索' : '重新搜索'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Main App */}
      {showMainApp && (
        <ScrollView style={styles.content}>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>对讲设置</Text>
            
            <View style={styles.modeTabContainer}>
              <TouchableOpacity style={[styles.modeTab, channelMode === '对讲模式' && styles.modeTabActive]} onPress={() => setChannelMode('对讲模式')}>
                <Text style={[styles.modeTabText, channelMode === '对讲模式' && styles.modeTabTextActive]}>对讲模式</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modeTab, channelMode === '聊天模式' && styles.modeTabActive]} onPress={() => setChannelMode('聊天模式')}>
                <Text style={[styles.modeTabText, channelMode === '聊天模式' && styles.modeTabTextActive]}>聊天模式</Text>
              </TouchableOpacity>
            </View>

            {channelMode === '对讲模式' && (
              <View style={styles.modeContent}>
                {channels.map(channel => (
                  <TouchableOpacity key={channel.id} style={[styles.channelItem, selectedChannel === channel.id && styles.channelItemSelected]} onPress={() => setSelectedChannel(channel.id)}>
                    <Text style={styles.channelName}>{channel.name}</Text>
                    <TextInput style={styles.frequencyInput} value={channel.frequency} onChangeText={text => updateChannelFrequency(channel.id, text)} keyboardType="decimal-pad" placeholder="频率 (MHz)" />
                    <Text style={styles.unit}>MHz</Text>
                  </TouchableOpacity>
                ))}
                
                <View style={styles.txPowerSection}>
                  <Text style={styles.txPowerTitle}>通讯距离</Text>
                  <View style={styles.distanceSelector}>
                    {['100米', '200米', '500米', '1000米'].map(distance => (
                      <TouchableOpacity key={distance} style={[styles.distanceButton, channels[selectedChannel - 1]?.distance === distance && styles.distanceButtonSelected]} onPress={() => updateChannelDistance(selectedChannel, distance)}>
                        <Text style={[styles.distanceButtonText, channels[selectedChannel - 1]?.distance === distance && styles.distanceButtonTextSelected]}>{distance}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </View>
            )}

            {channelMode === '聊天模式' && (
              <View style={styles.modeContent}>
                <TouchableOpacity style={[styles.chatOption, chatSubMode === '固定频率' && styles.chatOptionSelected]} onPress={() => setChatSubMode('固定频率')}>
                  <View style={styles.chatOptionHeader}>
                    <View style={styles.radioButton}>{chatSubMode === '固定频率' && <View style={styles.radioButtonSelected} />}</View>
                    <Text style={styles.chatOptionTitle}>固定频率</Text>
                  </View>
                  {chatSubMode === '固定频率' && (
                    <View style={styles.chatFreqRow}>
                      <TextInput style={styles.chatFrequencyInput} value={chatFixedFreq} onChangeText={setChatFixedFreq} keyboardType="decimal-pad" placeholder="输入频率" />
                      <Text style={styles.unit}>MHz</Text>
                    </View>
                  )}
                </TouchableOpacity>

                <TouchableOpacity style={[styles.chatOption, chatSubMode === '随机频率' && styles.chatOptionSelected]} onPress={() => { setChatSubMode('随机频率'); if (!chatRandomFreq) setChatRandomFreq((433.000 + Math.random() * 10).toFixed(3)); }}>
                  <View style={styles.chatOptionHeader}>
                    <View style={styles.radioButton}>{chatSubMode === '随机频率' && <View style={styles.radioButtonSelected} />}</View>
                    <Text style={styles.chatOptionTitle}>随机频率</Text>
                  </View>
                  {chatSubMode === '随机频率' && (
                    <View style={styles.randomFreqDisplay}>
                      <Text style={styles.randomFreqText}>{chatRandomFreq ? `${chatRandomFreq} MHz` : '点击生成随机频率'}</Text>
                      <TouchableOpacity style={styles.refreshButton} onPress={() => setChatRandomFreq((433.000 + Math.random() * 10).toFixed(3))}>
                        <Text style={styles.refreshButtonText}>刷新</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </TouchableOpacity>

                <View style={styles.txPowerSection}>
                  <Text style={styles.txPowerTitle}>通讯距离（两台设备间）</Text>
                  <View style={styles.distanceSelector}>
                    {['20米', '50米', '100米'].map(distance => (
                      <TouchableOpacity key={distance} style={[styles.distanceButton, chatDistance === distance && styles.distanceButtonSelected]} onPress={() => setChatDistance(distance)}>
                        <Text style={[styles.distanceButtonText, chatDistance === distance && styles.distanceButtonTextSelected]}>{distance}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </View>
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>灯光控制</Text>
            <View style={styles.lightSelector}>
              {['弱', '中', '强'].map(mode => (
                <TouchableOpacity key={mode} style={[styles.lightButton, lightMode === mode && styles.lightButtonSelected]} onPress={() => setLightMode(mode)}>
                  <Text style={[styles.lightButtonText, lightMode === mode && styles.lightButtonTextSelected]}>{mode}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>声音设置</Text>
            
            {/* 音量大小 */}
            <Text style={styles.subTitle}>音量大小</Text>
            <View style={styles.volumeSelector}>
              {['小', '中', '大', '超大'].map(volume => (
                <TouchableOpacity key={volume} style={[styles.volumeButton, volumeLevel === volume && styles.volumeButtonSelected]} onPress={() => setVolumeLevel(volume)}>
                  <Text style={[styles.volumeButtonText, volumeLevel === volume && styles.volumeButtonTextSelected]}>{volume}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* 分隔线 */}
            <View style={styles.soundSettingDivider} />

            {/* 音质设置 */}
            <Text style={styles.subTitle}>音质设置</Text>
            <View style={styles.qualitySelector}>
              {['低音增强', '标准', '高音增强'].map(quality => (
                <TouchableOpacity key={quality} style={[styles.qualityButton, soundQuality === quality && styles.qualityButtonSelected]} onPress={() => setSoundQuality(quality)}>
                  <Text style={[styles.qualityButtonText, soundQuality === quality && styles.qualityButtonTextSelected]}>{quality}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* 分隔线 */}
            <View style={styles.soundSettingDivider} />

            {/* 降噪等级 */}
            <Text style={styles.subTitle}>降噪等级</Text>
            <View style={styles.sqSelector}>
              {['1', '2', '3', '4', '5'].map(level => (
                <TouchableOpacity key={level} style={[styles.sqButton, noiseReduction === level && styles.sqButtonSelected]} onPress={() => setNoiseReduction(level)}>
                  <Text style={[styles.sqButtonText, noiseReduction === level && styles.sqButtonTextSelected]}>{level}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>通话设置</Text>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>近距离不开启</Text>
              <TouchableOpacity style={[styles.switchButton, closeRangeOff && styles.switchButtonOn]} onPress={() => setCloseRangeOff(!closeRangeOff)}>
                <View style={[styles.switchThumb, closeRangeOff && styles.switchThumbOn]} />
              </TouchableOpacity>
            </View>
            
            {closeRangeOff && (
              <View style={styles.distanceSettingContainer}>
                <Text style={styles.subTitle}>不开启通话距离</Text>
                <View style={styles.distanceSelector}>
                  {['1米', '2米', '3米', '自定义'].map(distance => (
                    <TouchableOpacity key={distance} style={[styles.distanceButton, closeRangeDistance === distance && styles.distanceButtonSelected]} onPress={() => setCloseRangeDistance(distance)}>
                      <Text style={[styles.distanceButtonText, closeRangeDistance === distance && styles.distanceButtonTextSelected]}>{distance}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {closeRangeDistance === '自定义' && (
                  <View style={styles.customDistanceRow}>
                    <TextInput style={styles.customDistanceInput} value={customDistance} onChangeText={setCustomDistance} placeholder="输入距离（米）" keyboardType="number-pad" />
                    <Text style={styles.unit}>米</Text>
                  </View>
                )}
              </View>
            )}
          </View>

          <TouchableOpacity style={[styles.sendButton, !isConnected && styles.sendButtonDisabled]} onPress={sendConfig} disabled={!isConnected}>
            <Text style={styles.sendButtonText}>{isConnected ? '发送配置到对讲机' : '请先连接设备'}</Text>
          </TouchableOpacity>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  header: { backgroundColor: '#2196F3', padding: 16, alignItems: 'center' },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#fff', marginBottom: 8 },
  connectionStatus: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 8 },
  connectedDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#4CAF50', marginRight: 8 },
  connectedText: { color: '#fff', fontSize: 14, marginRight: 12 },
  disconnectButton: { backgroundColor: '#f44336', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 4 },
  disconnectButtonText: { color: '#fff', fontSize: 12 },
  scanButton: { backgroundColor: '#4CAF50', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8, minWidth: 120, alignItems: 'center' },
  scanButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  content: { flex: 1, padding: 16 },
  deviceListOverlay: { position: 'absolute', top: 80, left: 0, right: 0, bottom: 0, backgroundColor: '#f5f5f5', zIndex: 100 },
  deviceListContainer: { flex: 1, padding: 16 },
  deviceListHeader: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginBottom: 16, paddingVertical: 8 },
  deviceListTitle: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  scanningIndicator: { alignItems: 'center', paddingVertical: 20 },
  scanningText: { fontSize: 14, color: '#2196F3' },
  deviceList: { flex: 1 },
  noDeviceText: { textAlign: 'center', color: '#999', paddingVertical: 40, fontSize: 16 },
  deviceItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16, paddingHorizontal: 12, backgroundColor: '#fff', borderRadius: 12, marginBottom: 12, shadowColor: '#000', shadowOffset: {width: 0, height: 2}, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 },
  deviceItemConnected: { borderColor: '#4CAF50', borderWidth: 2 },
  deviceItemPressed: { transform: [{ scale: 0.98 }] },
  deviceIconContainer: { marginRight: 12 },
  hexagonWrapper: { width: 50, height: 50, justifyContent: 'center', alignItems: 'center' },
  hexagon: { width: 50, height: 50, backgroundColor: '#2196F3', borderRadius: 16, justifyContent: 'center', alignItems: 'center', zIndex: 2 },
  rippleRing: { position: 'absolute', width: 50, height: 50, borderRadius: 16, backgroundColor: 'rgba(33, 150, 243, 0.4)', zIndex: 1 },
  hexagonText: { fontSize: 24 },
  deviceInfo: { flex: 1 },
  deviceName: { fontSize: 16, fontWeight: '600', color: '#333', marginBottom: 4 },
  deviceDistance: { fontSize: 12, color: '#666' },
  connectDeviceButton: { backgroundColor: '#2196F3', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 },
  connectingButton: { backgroundColor: '#ccc' },
  connectedButton: { backgroundColor: '#4CAF50' },
  connectDeviceButtonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  connectedLabel: { fontSize: 12, color: '#4CAF50', marginTop: 2 },
  rescanButton: { backgroundColor: '#4CAF50', paddingVertical: 14, borderRadius: 8, alignItems: 'center', marginTop: 16 },
  rescanButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  section: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 16, shadowColor: '#000', shadowOffset: {width: 0, height: 2}, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 },
  sectionTitle: { fontSize: 18, fontWeight: '600', color: '#333', marginBottom: 12 },
  modeTabContainer: { flexDirection: 'row', marginBottom: 16, borderRadius: 8, backgroundColor: '#f0f0f0', padding: 4 },
  modeTab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 6 },
  modeTabActive: { backgroundColor: '#2196F3' },
  modeTabText: { fontSize: 14, fontWeight: '600', color: '#666' },
  modeTabTextActive: { color: '#fff' },
  modeContent: { marginTop: 8 },
  channelItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: '#eee' },
  channelItemSelected: { backgroundColor: '#e3f2fd', borderRadius: 4 },
  channelName: { width: 100, fontSize: 15, fontWeight: '600', color: '#333' },
  frequencyInput: { flex: 1, borderWidth: 1, borderColor: '#ddd', borderRadius: 4, paddingHorizontal: 12, paddingVertical: 8, fontSize: 16, marginHorizontal: 8 },
  unit: { fontSize: 14, color: '#666' },
  txPowerSection: { marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: '#eee' },
  txPowerTitle: { fontSize: 14, fontWeight: '600', color: '#333', marginBottom: 12 },
  distanceSelector: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  distanceButton: { paddingHorizontal: 14, paddingVertical: 12, borderRadius: 8, backgroundColor: '#f0f0f0', minWidth: 70, alignItems: 'center', marginHorizontal: 4 },
  distanceButtonSelected: { backgroundColor: '#2196F3' },
  distanceButtonText: { fontSize: 13, color: '#333', fontWeight: '500' },
  distanceButtonTextSelected: { color: '#fff', fontWeight: '600' },
  chatOption: { marginBottom: 12, padding: 12, backgroundColor: '#f9f9f9', borderRadius: 8, borderWidth: 2, borderColor: 'transparent' },
  chatOptionSelected: { borderColor: '#2196F3', backgroundColor: '#e3f2fd' },
  chatOptionHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  radioButton: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#666', marginRight: 10, justifyContent: 'center', alignItems: 'center' },
  radioButtonSelected: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#2196F3' },
  chatOptionTitle: { fontSize: 14, fontWeight: '600', color: '#333' },
  chatFreqRow: { flexDirection: 'row', alignItems: 'center' },
  chatFrequencyInput: { flex: 1, borderWidth: 1, borderColor: '#ddd', borderRadius: 4, paddingHorizontal: 12, paddingVertical: 8, fontSize: 16, marginRight: 8 },
  randomFreqDisplay: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff', padding: 12, borderRadius: 8, borderWidth: 1, borderColor: '#ddd' },
  randomFreqText: { fontSize: 16, color: '#333', fontWeight: '500' },
  refreshButton: { backgroundColor: '#4CAF50', paddingVertical: 8, paddingHorizontal: 16, borderRadius: 6 },
  refreshButtonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  subTitle: { fontSize: 14, fontWeight: '600', color: '#666', marginBottom: 8 },
  soundSettingDivider: { height: 1, backgroundColor: '#eee', marginVertical: 28 },
  volumeSelector: { flexDirection: 'row', justifyContent: 'space-around' },
  volumeButton: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: 8, backgroundColor: '#f0f0f0', minWidth: 60, alignItems: 'center' },
  volumeButtonSelected: { backgroundColor: '#2196F3' },
  volumeButtonText: { fontSize: 16, color: '#333' },
  volumeButtonTextSelected: { color: '#fff', fontWeight: '600' },
  qualitySelector: { flexDirection: 'row', justifyContent: 'space-around' },
  qualityButton: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 8, backgroundColor: '#f0f0f0', minWidth: 80, alignItems: 'center' },
  qualityButtonSelected: { backgroundColor: '#2196F3' },
  qualityButtonText: { fontSize: 14, color: '#333' },
  qualityButtonTextSelected: { color: '#fff', fontWeight: '600' },
  sqSelector: { flexDirection: 'row', justifyContent: 'space-around' },
  sqButton: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#f0f0f0', justifyContent: 'center', alignItems: 'center' },
  sqButtonSelected: { backgroundColor: '#2196F3' },
  sqButtonText: { fontSize: 18, color: '#333' },
  sqButtonTextSelected: { color: '#fff', fontWeight: '600' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  switchLabel: { fontSize: 16, color: '#333' },
  switchButton: { width: 50, height: 30, borderRadius: 15, backgroundColor: '#ccc', padding: 2 },
  switchButtonOn: { backgroundColor: '#4CAF50' },
  switchThumb: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#fff' },
  switchThumbOn: { marginLeft: 20 },
  distanceSettingContainer: { marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: '#eee' },
  customDistanceRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  customDistanceInput: { flex: 1, borderWidth: 1, borderColor: '#ddd', borderRadius: 4, paddingHorizontal: 12, paddingVertical: 8, fontSize: 16, marginRight: 8 },
  lightSelector: { flexDirection: 'row', justifyContent: 'space-around' },
  lightButton: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#f0f0f0', justifyContent: 'center', alignItems: 'center' },
  lightButtonSelected: { backgroundColor: '#FF9800' },
  lightButtonText: { fontSize: 18, color: '#333' },
  lightButtonTextSelected: { color: '#fff', fontWeight: '600' },
  sendButton: { backgroundColor: '#2196F3', paddingVertical: 16, borderRadius: 8, alignItems: 'center', marginTop: 8, marginBottom: 32 },
  sendButtonDisabled: { backgroundColor: '#ccc' },
  sendButtonText: { color: '#fff', fontSize: 18, fontWeight: '600' },
  simulateButton: { backgroundColor: '#FF9800', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 },
  simulateButtonText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  stopScanButtonSmall: { backgroundColor: '#f44336', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 6, marginTop: 8 },
  stopScanButtonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  errorBanner: { backgroundColor: '#ffebee', padding: 12, borderRadius: 8, marginBottom: 12 },
  errorText: { color: '#c62828', fontSize: 14, textAlign: 'center' },
  rescanButtonStop: { backgroundColor: '#f44336' },
});
