import type { KomariNode, KomariPublicInfo, NodePingData, NodeStatus } from "@/types/komari";

export const MOCK_PUBLIC_INFO: KomariPublicInfo = {
  sitename: "Komari Monitor (Mock)",
  description: "Local preview data — configure KOMARI_ORIGIN in .env to connect a real backend.",
  theme: "Shittim",
  theme_settings: {
    customTitle: "",
    defaultView: "grid",
    defaultDensity: "comfortable",
    contentWidth: "wide",
    showSummaryStrip: true,
    showAdminLink: true,
    showThemeToggle: true,
    footerText: "",
    showOfflineNodes: true,
    showNodeTags: true,
    defaultSort: "weight",
    refreshInterval: 5,
    showPingTrend: true,
    pingTask1: "",
    pingTask2: "",
    pingTask3: "",
    pingHours: 1,
    pingRefreshInterval: 60,
    colorMode: "light",
    enableClickFx: true,
    clickFxIntensity: "subtle",
    enableBgMotion: true,
    enableSakura: true,
    sakuraDensity: "medium",
    enableCursors: true,
    bootTransition: "off",
    bgType: "auto",
    bgUrl: "",
    bgDarkUrl: "",
    bgPosition: "center",
    bgOverlayOpacity: 18,
    bgBlur: 0,
    bgCardOpacity: 88,
    bgKeepPolygons: false,
  },
};

export const MOCK_NODES: KomariNode[] = [
  {
    uuid: "mock-jp-01",
    name: "Tokyo-Edge-01",
    region: "🇯🇵",
    group: "Asia-Pacific",
    os: "Debian 12",
    arch: "amd64",
    virtualization: "kvm",
    cpu_name: "AMD EPYC 7763",
    cpu_cores: 2,
    mem_total: 4 * 1024 ** 3,
    swap_total: 1 * 1024 ** 3,
    disk_total: 40 * 1024 ** 3,
    tags: "edge;bgp",
    public_remark: "Mock Tokyo node",
  },
  {
    uuid: "mock-us-01",
    name: "SanJose-Core-01",
    region: "🇺🇸",
    group: "North America",
    os: "Ubuntu 24.04",
    arch: "amd64",
    virtualization: "kvm",
    cpu_name: "Intel Xeon Platinum",
    cpu_cores: 4,
    mem_total: 8 * 1024 ** 3,
    swap_total: 2 * 1024 ** 3,
    disk_total: 120 * 1024 ** 3,
    tags: "core;nvme",
    public_remark: "Mock US node",
  },
  {
    uuid: "mock-de-01",
    name: "Frankfurt-Backup-01",
    region: "🇩🇪",
    group: "Europe",
    os: "Alpine 3.20",
    arch: "arm64",
    virtualization: "kvm",
    cpu_name: "Ampere Altra",
    cpu_cores: 4,
    mem_total: 24 * 1024 ** 3,
    swap_total: 0,
    disk_total: 200 * 1024 ** 3,
    tags: "storage",
    public_remark: "Mock offline node",
  },
];

export function createMockStatuses(): Record<string, NodeStatus> {
  const now = new Date().toISOString();
  const jitter = (base: number, range: number) =>
    Math.max(0, base + (Math.random() - 0.5) * range);

  return {
    "mock-jp-01": {
      online: true,
      cpuUsage: jitter(18.4, 8),
      ramUsed: Math.round(jitter(1.7, 0.2) * 1024 ** 3),
      ramTotal: 4 * 1024 ** 3,
      swapUsed: 128 * 1024 ** 2,
      swapTotal: 1 * 1024 ** 3,
      diskUsed: 14.2 * 1024 ** 3,
      diskTotal: 40 * 1024 ** 3,
      load1: Number(jitter(0.35, 0.2).toFixed(2)),
      load5: 0.41,
      load15: 0.38,
      netIn: jitter(1.8 * 1024 ** 2, 0.8 * 1024 ** 2),
      netOut: jitter(3.2 * 1024 ** 2, 1.2 * 1024 ** 2),
      netTotalUp: 142 * 1024 ** 3,
      netTotalDown: 96 * 1024 ** 3,
      uptime: 18 * 86400 + 4 * 3600 + 1230,
      process: 118,
      connectionsTcp: 42,
      connectionsUdp: 8,
      updatedAt: now,
    },
    "mock-us-01": {
      online: true,
      cpuUsage: jitter(46.2, 14),
      ramUsed: Math.round(jitter(5.1, 0.5) * 1024 ** 3),
      ramTotal: 8 * 1024 ** 3,
      swapUsed: 320 * 1024 ** 2,
      swapTotal: 2 * 1024 ** 3,
      diskUsed: 76.5 * 1024 ** 3,
      diskTotal: 120 * 1024 ** 3,
      load1: Number(jitter(1.62, 0.4).toFixed(2)),
      load5: 1.48,
      load15: 1.32,
      netIn: jitter(12.4 * 1024 ** 2, 4 * 1024 ** 2),
      netOut: jitter(8.6 * 1024 ** 2, 3 * 1024 ** 2),
      netTotalUp: 810 * 1024 ** 3,
      netTotalDown: 1240 * 1024 ** 3,
      uptime: 42 * 86400 + 11 * 3600 + 820,
      process: 204,
      connectionsTcp: 165,
      connectionsUdp: 23,
      updatedAt: now,
    },
    "mock-de-01": {
      online: false,
      cpuUsage: 0,
      ramUsed: 0,
      ramTotal: 24 * 1024 ** 3,
      swapUsed: 0,
      swapTotal: 0,
      diskUsed: 98.4 * 1024 ** 3,
      diskTotal: 200 * 1024 ** 3,
      load1: 0,
      load5: 0,
      load15: 0,
      netIn: 0,
      netOut: 0,
      netTotalUp: 24 * 1024 ** 3,
      netTotalDown: 51 * 1024 ** 3,
      uptime: 0,
      process: 0,
      connectionsTcp: 0,
      connectionsUdp: 0,
      updatedAt: new Date(Date.now() - 3600 * 1000).toISOString(),
    },
  };
}

export function createMockPingData(uuid: string): NodePingData {
  const now = Date.now();
  const baseByNode: Record<string, [number, number, number]> = {
    "mock-jp-01": [32, 46, 54],
    "mock-us-01": [138, 152, 168],
  };
  const bases = baseByNode[uuid] ?? [48, 62, 75];
  const defs = [
    { id: 1, name: "电信 CT", base: bases[0], lossProb: uuid === "mock-us-01" ? 0.08 : 0.03 },
    { id: 2, name: "联通 CU", base: bases[1], lossProb: 0.0 },
    { id: 3, name: "移动 CM", base: bases[2], lossProb: 0.04 },
  ];

  return {
    updatedAt: now,
    tasks: defs.map((def) => {
      const samples = Array.from({ length: 24 }, (_, idx) => {
        const ts = now - (23 - idx) * 60_000;
        const drop = Math.random() < def.lossProb;
        const value = drop ? -1 : Math.max(5, Math.round(def.base + (Math.random() - 0.5) * 14));
        return { ts, value };
      });
      const valid = samples.map((s) => s.value).filter((v) => v >= 0);
      const loss = ((samples.length - valid.length) / samples.length) * 100;
      const latest = samples[samples.length - 1].value;
      const avg = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : 0;
      return {
        id: def.id,
        name: def.name,
        interval: 60,
        latest,
        avg,
        min: valid.length ? Math.min(...valid) : 0,
        max: valid.length ? Math.max(...valid) : 0,
        loss,
        samples,
      };
    }),
  };
}
