export type ViewMode = "grid" | "list" | "table";
export type DensityMode = "comfortable" | "compact";
export type ContentWidthMode = "normal" | "wide" | "full";
export type ColorMode = "light" | "dark" | "auto";
export type SakuraDensity = "light" | "medium" | "dense";
export type BootTransitionMode = "auto" | "arona" | "plana" | "off";
export type ClickFxIntensity = "whisper" | "subtle" | "standard";
export type BgType = "auto" | "image" | "video";
export type BgPosition = "center" | "top" | "bottom" | "left" | "right";
export type BgMobilePosition = "auto" | BgPosition;
export type SortKey = "weight" | "name" | "cpu" | "ram" | "disk" | "netIn" | "netOut" | "uptime";
export type SortDir = "asc" | "desc";

export interface ThemeSettings {
  customTitle?: string;
  defaultView?: ViewMode;
  defaultDensity?: DensityMode;
  contentWidth?: ContentWidthMode;
  showSummaryStrip?: boolean;
  showAdminLink?: boolean;
  privacyMode?: boolean;
  showThemeToggle?: boolean;
  footerText?: string;
  showOfflineNodes?: boolean;
  showNodeTags?: boolean;
  defaultSort?: SortKey;
  refreshInterval?: number;
  showPingTrend?: boolean;
  pingTask1?: string;
  pingTask2?: string;
  pingTask3?: string;
  privacyPingTask1?: string;
  privacyPingTask2?: string;
  privacyPingTask3?: string;
  pingHours?: number;
  pingRefreshInterval?: number;
  colorMode?: ColorMode;
  enableClickFx?: boolean;
  clickFxIntensity?: ClickFxIntensity;
  enableBgMotion?: boolean;
  enableSakura?: boolean;
  sakuraDensity?: SakuraDensity;
  enableCursors?: boolean;
  bootTransition?: BootTransitionMode;
  bgType?: BgType;
  bgUrl?: string;
  bgDarkUrl?: string;
  bgPosition?: BgPosition;
  bgOverlayOpacity?: number;
  bgBlur?: number;
  bgCardOpacity?: number;
  bgKeepPolygons?: boolean;
  bgMobileType?: BgType;
  bgMobileUrl?: string;
  bgMobileDarkUrl?: string;
  bgMobilePosition?: BgMobilePosition;
  [key: string]: unknown;
}

export interface KomariPublicInfo {
  sitename: string;
  description: string;
  theme?: string;
  theme_settings?: ThemeSettings;
  private_site?: boolean;
  record_enabled?: boolean;
  record_preserve_time?: number;
  ping_record_preserve_time?: number;
  oauth_enable?: boolean;
  oauth_provider?: string;
  disable_password_login?: boolean;
  custom_head?: string;
  custom_body?: string;
  allow_cors?: boolean;
}

export interface KomariNode {
  uuid: string;
  name: string;
  region?: string;
  group?: string;
  os?: string;
  arch?: string;
  virtualization?: string;
  kernel_version?: string;
  cpu_name?: string;
  cpu_cores?: number;
  gpu_name?: string;
  mem_total?: number;
  swap_total?: number;
  disk_total?: number;
  weight?: number;
  price?: number;
  billing_cycle?: number;
  currency?: string;
  expired_at?: string | null;
  public_remark?: string;
  tags?: string;
  traffic_limit?: number;
  traffic_limit_type?: string;
  hidden?: boolean;
  updated_at?: string;
}

export interface NodeStatus {
  online: boolean;
  cpuUsage: number;
  ramUsed: number;
  ramTotal: number;
  swapUsed: number;
  swapTotal: number;
  diskUsed: number;
  diskTotal: number;
  load1: number;
  load5: number;
  load15: number;
  netIn: number;
  netOut: number;
  netTotalUp: number;
  netTotalDown: number;
  uptime: number;
  process: number;
  connectionsTcp: number;
  connectionsUdp: number;
  updatedAt: string;
}

export interface NodeHistoryPoint {
  ts: number;
  cpu: number;
  ramPct: number;
  ramUsed?: number;
  swapPct?: number;
  swapUsed?: number;
  diskPct?: number;
  diskUsed?: number;
  load1?: number;
  netIn: number;
  netOut: number;
}

export type HistoryRangeKey = "live" | "1h" | "4h" | "24h" | "7d";

export interface HistoryRangeOption {
  key: HistoryRangeKey;
  label: string;
  hours: number;
  xFormat: "second" | "time" | "date";
}

export interface LoadHistoryPoint {
  ts: number;
  cpu: number;
  ramPct: number;
  ramUsed: number;
  ramTotal: number;
  swapPct: number;
  swapUsed: number;
  swapTotal: number;
  diskPct: number;
  diskUsed: number;
  diskTotal: number;
  load1: number;
  netIn: number;
  netOut: number;
}

export interface NodeLoadHistoryData {
  points: LoadHistoryPoint[];
  hours: number;
  count: number;
  updatedAt: number;
}

export interface PingSample {
  ts: number;
  value: number; // ms; < 0 indicates timeout / packet loss
}

export interface PingTaskSeries {
  id: number;
  name: string;
  interval?: number;
  latest: number;
  avg: number;
  min: number;
  max: number;
  loss: number; // percentage 0..100
  samples: PingSample[];
}

export interface NodePingData {
  tasks: PingTaskSeries[];
  updatedAt: number;
}

export interface NodeWithStatus {
  node: KomariNode;
  status: NodeStatus;
  history: NodeHistoryPoint[];
  ping?: NodePingData;
}

export type ConnectionMode = "websocket" | "polling" | "mock" | "connecting" | "error";
