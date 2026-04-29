# 基础UI组件

<cite>
**本文档引用的文件**
- [App.tsx](file://App.tsx)
- [package.json](file://package.json)
- [README.md](file://README.md)
- [__tests__/App.test.tsx](file://__tests__/App.test.tsx)
- [android/app/src/main/res/values/styles.xml](file://android/app/src/main/res/values/styles.xml)
- [android/app/src/main/res/drawable/rn_edit_text_material.xml](file://android/app/src/main/res/drawable/rn_edit_text_material.xml)
</cite>

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构概览](#架构概览)
5. [详细组件分析](#详细组件分析)
6. [依赖分析](#依赖分析)
7. [性能考虑](#性能考虑)
8. [故障排除指南](#故障排除指南)
9. [结论](#结论)
10. [附录](#附录)

## 简介
本文件系统性梳理了PeakComApp应用中的基础UI组件实现，覆盖按钮组件（连接按钮、发送按钮、扫描按钮）、文本输入组件（频率输入、距离输入、自定义距离输入）、标签组件（设备名称、距离显示、状态标签）和图标组件（六边形设备图标、连接状态指示器）。文档从样式设计、交互行为与状态管理三个维度展开，并补充props属性、事件处理机制、样式定制选项、响应式适配、无障碍访问支持及跨平台兼容性建议。

## 项目结构
该React Native项目采用单文件主应用入口（App.tsx），所有UI组件均在该文件内通过组合原生组件实现，配合StyleSheet集中管理样式。项目依赖包含React、React Native、SafeAreaView等核心库，测试框架为Jest与React Test Renderer。

```mermaid
graph TB
A["App.tsx<br/>主应用入口"] --> B["React Native 核心组件<br/>View, Text, TouchableOpacity, TextInput, ScrollView, SafeAreaView"]
A --> C["StyleSheet<br/>样式定义"]
D["package.json<br/>依赖声明"] --> E["React 19.2.3"]
D --> F["React Native 0.84.1"]
D --> G["react-native-safe-area-context"]
H["__tests__/App.test.tsx<br/>应用渲染测试"] --> A
```

**图表来源**
- [App.tsx:1-541](file://App.tsx#L1-L541)
- [package.json:1-42](file://package.json#L1-L42)
- [__tests__/App.test.tsx:1-14](file://__tests__/App.test.tsx#L1-L14)

**章节来源**
- [App.tsx:1-541](file://App.tsx#L1-L541)
- [package.json:1-42](file://package.json#L1-L42)
- [README.md:1-98](file://README.md#L1-L98)

## 核心组件
本节概述所有基础UI组件的职责与交互要点：
- 按钮组件：扫描按钮、连接按钮、断开按钮、发送按钮、重新搜索按钮、刷新按钮
- 文本输入组件：频道频率输入、聊天固定频率输入、自定义距离输入
- 标签组件：设备名称、距离显示、状态标签、单位标签
- 图标组件：六边形设备图标、连接状态指示器、波形图标

这些组件通过状态驱动（useState、useRef、useEffect）实现交互逻辑，样式通过StyleSheet统一管理，部分Android端EditText外观由原生资源控制。

**章节来源**
- [App.tsx:48-176](file://App.tsx#L48-L176)
- [App.tsx:177-434](file://App.tsx#L177-L434)
- [App.tsx:436-540](file://App.tsx#L436-L540)

## 架构概览
应用采用函数式组件+Hooks的状态管理模式，组件树分为头部区域（标题与连接状态/扫描按钮）、设备列表弹层（扫描指示、设备项、连接按钮、重新搜索）、主应用内容（对讲设置、灯光控制、声音设置、通话设置）和发送配置按钮。动画通过Animated实现连接设备时的脉冲效果。

```mermaid
graph TB
subgraph "头部区域"
H1["标题 Text"]
H2["连接状态指示器<br/>圆点 + 已连接标签 + 断开按钮"]
H3["扫描按钮"]
end
subgraph "设备列表弹层"
L1["扫描指示器"]
L2["设备列表 ScrollView"]
L3["设备项 View"]
L4["六边形图标 View + Ripple 动画"]
L5["设备信息 Text 组合"]
L6["连接按钮 TouchableOpacity"]
L7["重新搜索按钮"]
end
subgraph "主应用内容"
M1["对讲设置 Section"]
M2["灯光控制 Section"]
M3["声音设置 Section"]
M4["通话设置 Section"]
end
subgraph "底部操作"
B1["发送配置按钮"]
end
H2 --> L6
H3 --> L1
L2 --> L3
L3 --> L4
L3 --> L5
L3 --> L6
M1 --> B1
M2 --> B1
M3 --> B1
M4 --> B1
```

**图表来源**
- [App.tsx:177-434](file://App.tsx#L177-L434)

## 详细组件分析

### 按钮组件

#### 扫描按钮（搜索设备）
- 触发行为：启动设备扫描流程，显示扫描指示，清空设备列表并定时生成虚拟设备。
- 关键状态：isScanning、showDeviceList、showMainApp。
- 交互细节：禁用状态下显示“搜索中...”，点击后进入扫描循环，持续约2分钟。
- 样式特性：绿色背景、圆角、居中布局、字体加粗。
- 可访问性：无特殊ARIA属性，建议添加可访问性标签以提升屏幕阅读体验。

```mermaid
sequenceDiagram
participant U as "用户"
participant S as "扫描按钮"
participant A as "App 组件"
participant T as "定时器"
U->>S : 点击
S->>A : 触发 startScan()
A->>A : 设置 showDeviceList=true, showMainApp=false, isScanning=true, foundDevices=[]
A->>T : 启动每500ms扫描任务
T-->>A : 每轮生成虚拟设备并去重
A->>A : 扫描完成时 isScanning=false
```

**图表来源**
- [App.tsx:101-126](file://App.tsx#L101-L126)

**章节来源**
- [App.tsx:190-194](file://App.tsx#L190-L194)
- [App.tsx:101-126](file://App.tsx#L101-L126)

#### 连接按钮（设备项内）
- 触发行为：调用connectToDevice，显示连接中状态，延时后更新连接状态。
- 关键状态：connectingDeviceId、connectedDeviceId、connectedDeviceName。
- 交互细节：禁用条件为已有连接或正在连接；连接成功后切换到主应用界面。
- 样式特性：根据连接状态切换颜色（蓝色/灰色/绿色）。

```mermaid
sequenceDiagram
participant U as "用户"
participant C as "连接按钮"
participant A as "App 组件"
U->>C : 点击
C->>A : connectToDevice(id, name)
A->>A : connectingDeviceId=id
A->>A : 1.5秒后设置 isConnected=true, connectedDeviceId=id, connectedDeviceName=name
A->>A : 切换到主应用界面
```

**图表来源**
- [App.tsx:134-142](file://App.tsx#L134-L142)

**章节来源**
- [App.tsx:245-252](file://App.tsx#L245-L252)
- [App.tsx:134-142](file://App.tsx#L134-L142)

#### 断开按钮（头部区域）
- 触发行为：disconnectDevice，断开连接并回到设备扫描界面。
- 关键状态：isConnected、showMainApp、showDeviceList。
- 交互细节：阻止事件冒泡，确保父级不触发额外逻辑。

**章节来源**
- [App.tsx:151-156](file://App.tsx#L151-L156)
- [App.tsx:186](file://App.tsx#L186)

#### 发送按钮（主应用底部）
- 触发行为：sendConfig，发送配置到对讲机。
- 关键状态：isConnected。
- 交互细节：未连接时禁用并提示“请先连接设备”。

**章节来源**
- [App.tsx:163-165](file://App.tsx#L163-L165)
- [App.tsx:427-429](file://App.tsx#L427-L429)

#### 重新搜索按钮（设备列表底部）
- 触发行为：restartScan，重启扫描流程。
- 关键状态：isScanning。
- 交互细节：扫描进行中禁用。

**章节来源**
- [App.tsx:128](file://App.tsx#L128)
- [App.tsx:258-260](file://App.tsx#L258-L260)

#### 刷新按钮（聊天随机频率）
- 触发行为：生成新的随机频率（433.000-443.000 MHz）。
- 关键状态：chatRandomFreq。
- 交互细节：首次点击自动填充默认值。

**章节来源**
- [App.tsx:326-328](file://App.tsx#L326-L328)

### 文本输入组件

#### 频率输入（频道频率）
- 输入类型：十进制数字键盘，支持小数点。
- 数据绑定：受控组件，通过updateChannelFrequency更新频道频率。
- 样式特性：带边框、圆角、右侧单位标签“MHz”。

**章节来源**
- [App.tsx:284](file://App.tsx#L284)
- [App.tsx:167-169](file://App.tsx#L167-L169)

#### 聊天固定频率输入
- 输入类型：十进制数字键盘。
- 数据绑定：受控组件，直接更新chatFixedFreq。
- 样式特性：与频道频率输入一致的外观。

**章节来源**
- [App.tsx:311-313](file://App.tsx#L311-L313)

#### 自定义距离输入
- 输入类型：数字键盘。
- 数据绑定：受控组件，更新customDistance。
- 条件显示：仅在“近距离不开启”且选择“自定义”时出现。

**章节来源**
- [App.tsx:418-422](file://App.tsx#L418-L422)

### 标签组件

#### 设备名称标签
- 内容来源：设备列表中的设备名称。
- 样式特性：较粗字体、深色。

**章节来源**
- [App.tsx:240-244](file://App.tsx#L240-L244)

#### 距离显示标签
- 计算方式：基于RSSI估算距离（幂函数转换）。
- 样式特性：较小字体、灰色。

**章节来源**
- [App.tsx:241-243](file://App.tsx#L241-L243)

#### 状态标签
- 已连接标签：当设备处于已连接状态时显示。
- 样式特性：绿色、较小字体。

**章节来源**
- [App.tsx:243](file://App.tsx#L243)

#### 单位标签
- 显示内容：MHz、米。
- 样式特性：辅助信息、浅色。

**章节来源**
- [App.tsx:285](file://App.tsx#L285)
- [App.tsx:312](file://App.tsx#L312)
- [App.tsx:420](file://App.tsx#L420)

### 图标组件

#### 六边形设备图标
- 形状与样式：圆形背景内的六边形容器，内部居中放置波形图标。
- 动画效果：连接时的脉冲涟漪（Animated），多实例交错播放。
- 交互细节：点击图标触发设备闪烁提醒。

```mermaid
flowchart TD
Start(["点击设备图标"]) --> SetFlash["设置 flashingDeviceId"]
SetFlash --> Animate["启动 Animated 脉冲序列"]
Animate --> Ripple["多个 Animated.View 产生涟漪"]
Ripple --> Stop["3秒后清除 flashingDeviceId"]
Stop --> End(["结束"])
```

**图表来源**
- [App.tsx:227-239](file://App.tsx#L227-L239)
- [App.tsx:84-99](file://App.tsx#L84-L99)

**章节来源**
- [App.tsx:227-239](file://App.tsx#L227-L239)
- [App.tsx:84-99](file://App.tsx#L84-L99)

#### 连接状态指示器
- 形状：绿色圆点。
- 文案：已连接。
- 交互：点击进入设备设置。

**章节来源**
- [App.tsx:182-189](file://App.tsx#L182-L189)

## 依赖分析
- React与React Native：提供组件模型与原生桥接能力。
- react-native-safe-area-context：安全区域适配，确保UI不被刘海屏遮挡。
- 测试依赖：Jest与React Test Renderer用于应用渲染测试。

```mermaid
graph LR
P["package.json"] --> R["React 19.2.3"]
P --> RN["React Native 0.84.1"]
P --> SAC["react-native-safe-area-context"]
T["__tests__/App.test.tsx"] --> APP["App.tsx"]
```

**图表来源**
- [package.json:12-17](file://package.json#L12-L17)
- [__tests__/App.test.tsx:1-14](file://__tests__/App.test.tsx#L1-L14)

**章节来源**
- [package.json:12-17](file://package.json#L12-L17)
- [__tests__/App.test.tsx:1-14](file://__tests__/App.test.tsx#L1-L14)

## 性能考虑
- 动画优化：Animated使用原生驱动，减少JS线程压力；脉冲动画按索引延迟交错，避免同步抖动。
- 渲染优化：设备列表使用ScrollView，避免一次性渲染大量节点；连接按钮根据状态动态计算样式类名，减少不必要的重绘。
- 状态管理：将高频状态（如扫描计数）放在effect外部，避免重复创建闭包。
- 键盘输入：针对不同输入场景使用合适的keyboardType，减少输入错误与重排。

[本节为通用指导，无需特定文件来源]

## 故障排除指南
- 应用无法启动：确认Node版本满足要求，执行安装依赖后再启动。
- 扫描按钮无效：检查isScanning状态是否被正确置位，确认定时器未被提前清理。
- 连接按钮无响应：确认connectingDeviceId与connectedDeviceId状态逻辑，确保1.5秒延时回调正常执行。
- 输入框样式异常（Android）：检查rn_edit_text_material资源与主题样式配置。
- 测试失败：确保Jest配置与React Test Renderer版本匹配，测试环境变量正确。

**章节来源**
- [README.md:35-59](file://README.md#L35-L59)
- [App.tsx:101-126](file://App.tsx#L101-L126)
- [App.tsx:134-142](file://App.tsx#L134-L142)
- [android/app/src/main/res/values/styles.xml:1-9](file://android/app/src/main/res/values/styles.xml#L1-L9)
- [android/app/src/main/res/drawable/rn_edit_text_material.xml:29-37](file://android/app/src/main/res/drawable/rn_edit_text_material.xml#L29-L37)
- [__tests__/App.test.tsx:1-14](file://__tests__/App.test.tsx#L1-L14)

## 结论
本应用的基础UI组件以简洁直观的方式实现了对讲设备配置场景下的核心交互：扫描、连接、参数设置与配置下发。组件通过状态驱动与受控输入保证一致性，样式通过StyleSheet集中管理，动画与交互细节提升了用户体验。建议后续引入可访问性标签、完善单元测试覆盖，并在Android端进一步统一输入框外观以提升一致性。

[本节为总结性内容，无需特定文件来源]

## 附录

### 组件属性与事件映射表
- 扫描按钮
  - 属性：onPress、disabled（isScanning）
  - 事件：startScan
- 连接按钮（设备项）
  - 属性：onPress、disabled（connectingDeviceId或已连接）
  - 事件：connectToDevice
- 断开按钮（头部）
  - 属性：onPress（阻止冒泡）
  - 事件：disconnectDevice
- 发送按钮（主应用）
  - 属性：onPress、disabled（!isConnected）
  - 事件：sendConfig
- 重新搜索按钮
  - 属性：onPress、disabled（isScanning）
  - 事件：restartScan
- 刷新按钮（聊天随机频率）
  - 属性：onPress
  - 事件：生成新随机频率
- 频率输入（频道/聊天/自定义）
  - 属性：value、onChangeText、keyboardType、placeholder
  - 事件：updateChannelFrequency/updateChannelDistance/受控更新

**章节来源**
- [App.tsx:190-194](file://App.tsx#L190-L194)
- [App.tsx:245-252](file://App.tsx#L245-L252)
- [App.tsx:186](file://App.tsx#L186)
- [App.tsx:427-429](file://App.tsx#L427-L429)
- [App.tsx:258-260](file://App.tsx#L258-L260)
- [App.tsx:326-328](file://App.tsx#L326-L328)
- [App.tsx:284](file://App.tsx#L284)
- [App.tsx:311-313](file://App.tsx#L311-L313)
- [App.tsx:418-422](file://App.tsx#L418-L422)

### 样式定制与响应式适配
- 主题色板：蓝色（功能按钮）、绿色（成功/连接）、灰色（禁用/辅助）。
- 字体层级：标题（较大）、正文（中等）、辅助信息（较小）。
- 响应式策略：使用flex布局与百分比宽度，间距与圆角统一；在不同屏幕尺寸下保持元素比例一致。
- Android输入框：通过原生资源控制焦点与禁用态背景，确保跨平台一致性。

**章节来源**
- [App.tsx:436-540](file://App.tsx#L436-L540)
- [android/app/src/main/res/values/styles.xml:1-9](file://android/app/src/main/res/values/styles.xml#L1-L9)
- [android/app/src/main/res/drawable/rn_edit_text_material.xml:29-37](file://android/app/src/main/res/drawable/rn_edit_text_material.xml#L29-L37)

### 无障碍访问与跨平台兼容性
- 无障碍建议：为按钮添加可访问性标签（如描述当前状态），为输入框添加占位符与辅助文本。
- 跨平台兼容：Android端通过主题与drawable资源统一输入框外观；iOS端依赖系统控件默认样式；SafeAreaView确保安全区域适配。

**章节来源**
- [App.tsx:177-434](file://App.tsx#L177-L434)
- [package.json:16](file://package.json#L16)