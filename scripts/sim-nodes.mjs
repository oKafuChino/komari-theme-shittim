import fs from "node:fs";
import path from "node:path";

const KOMARI_ORIGIN = (process.env.KOMARI_ORIGIN || "http://127.0.0.1:25774").replace(/\/+$/, "");
const WS_ORIGIN = KOMARI_ORIGIN.replace(/^http/i, "ws");
const NODES_FILE = process.env.SIM_NODES_FILE || path.join(process.cwd(), ".local", "komari", "nodes.json");
const REPORT_INTERVAL_MS = Number(process.env.SIM_INTERVAL_MS || 1500);
const OFFLINE_ARG = process.argv.find((arg) => arg.startsWith("--offline="));
const OFFLINE_NAMES = new Set(
  OFFLINE_ARG ? OFFLINE_ARG.slice("--offline=".length).split(",").map((s) => s.trim()).filter(Boolean) : [],
);

const PROFILES = {
  "Tokyo-Edge-01": {
    os: "Debian GNU/Linux 12 (bookworm)",
    arch: "amd64",
    virtualization: "kvm",
    kernel_version: "6.1.0-28-amd64",
    cpu_name: "AMD EPYC 7763 64-Core Processor",
    cpu_cores: 2,
    gpu_name: "",
    ipv4: "198.51.100.11",
    ipv6: "2001:db8:10::11",
    mem_total: 4 * 1024 ** 3,
    swap_total: 1 * 1024 ** 3,
    disk_total: 40 * 1024 ** 3,
    baseCpu: 22,
    cpuJitter: 14,
    baseRamRatio: 0.42,
    baseSwapRatio: 0.12,
    baseDiskRatio: 0.36,
    baseLoad: 0.45,
    baseNetIn: 2.1 * 1024 ** 2,
    baseNetOut: 3.8 * 1024 ** 2,
    totalUp: 186 * 1024 ** 3,
    totalDown: 124 * 1024 ** 3,
    baseUptime: 28 * 86400 + 6 * 3600,
    baseProcess: 112,
    baseTcp: 48,
    baseUdp: 9,
  },
  "HongKong-Relay-02": {
    os: "Ubuntu 24.04.1 LTS",
    arch: "amd64",
    virtualization: "kvm",
    kernel_version: "6.8.0-49-generic",
    cpu_name: "Intel(R) Xeon(R) Gold 6248R CPU @ 3.00GHz",
    cpu_cores: 4,
    gpu_name: "",
    ipv4: "198.51.100.22",
    ipv6: "2001:db8:20::22",
    mem_total: 8 * 1024 ** 3,
    swap_total: 2 * 1024 ** 3,
    disk_total: 80 * 1024 ** 3,
    baseCpu: 68,
    cpuJitter: 22,
    baseRamRatio: 0.74,
    baseSwapRatio: 0.28,
    baseDiskRatio: 0.58,
    baseLoad: 2.65,
    baseNetIn: 26 * 1024 ** 2,
    baseNetOut: 31 * 1024 ** 2,
    totalUp: 1.42 * 1024 ** 4,
    totalDown: 1.28 * 1024 ** 4,
    baseUptime: 14 * 86400 + 11 * 3600,
    baseProcess: 188,
    baseTcp: 342,
    baseUdp: 64,
  },
  "SanJose-Core-01": {
    os: "AlmaLinux 9.4 (Seafoam Ocelot)",
    arch: "amd64",
    virtualization: "kvm",
    kernel_version: "5.14.0-427.el9.x86_64",
    cpu_name: "AMD EPYC 9654 96-Core Processor",
    cpu_cores: 8,
    gpu_name: "NVIDIA L4",
    ipv4: "198.51.100.33",
    ipv6: "2001:db8:30::33",
    mem_total: 16 * 1024 ** 3,
    swap_total: 4 * 1024 ** 3,
    disk_total: 240 * 1024 ** 3,
    baseCpu: 41,
    cpuJitter: 18,
    baseRamRatio: 0.56,
    baseSwapRatio: 0.08,
    baseDiskRatio: 0.48,
    baseLoad: 1.85,
    baseNetIn: 11.5 * 1024 ** 2,
    baseNetOut: 8.4 * 1024 ** 2,
    totalUp: 780 * 1024 ** 3,
    totalDown: 950 * 1024 ** 3,
    baseUptime: 61 * 86400 + 3 * 3600,
    baseProcess: 246,
    baseTcp: 192,
    baseUdp: 28,
  },
  "Frankfurt-Storage-01": {
    os: "Alpine Linux v3.20",
    arch: "arm64",
    virtualization: "kvm",
    kernel_version: "6.6.58-0-virt",
    cpu_name: "Ampere Altra Q80-30",
    cpu_cores: 4,
    gpu_name: "",
    ipv4: "198.51.100.44",
    ipv6: "2001:db8:40::44",
    mem_total: 24 * 1024 ** 3,
    swap_total: 0,
    disk_total: 500 * 1024 ** 3,
    baseCpu: 11,
    cpuJitter: 7,
    baseRamRatio: 0.31,
    baseSwapRatio: 0,
    baseDiskRatio: 0.82,
    baseLoad: 0.28,
    baseNetIn: 4.5 * 1024 ** 2,
    baseNetOut: 1.2 * 1024 ** 2,
    totalUp: 310 * 1024 ** 3,
    totalDown: 1850 * 1024 ** 3,
    baseUptime: 112 * 86400 + 19 * 3600,
    baseProcess: 74,
    baseTcp: 36,
    baseUdp: 5,
  },
  "Osaka-BGP-01": {
    os: "Debian GNU/Linux 12 (bookworm)",
    arch: "amd64",
    virtualization: "kvm",
    kernel_version: "6.1.0-28-amd64",
    cpu_name: "AMD EPYC 7543",
    cpu_cores: 2,
    gpu_name: "",
    ipv4: "198.51.100.51",
    ipv6: "2001:db8:50::51",
    mem_total: 2 * 1024 ** 3,
    swap_total: 1 * 1024 ** 3,
    disk_total: 25 * 1024 ** 3,
    baseCpu: 14,
    cpuJitter: 10,
    baseRamRatio: 0.38,
    baseSwapRatio: 0.05,
    baseDiskRatio: 0.29,
    baseLoad: 0.24,
    baseNetIn: 1.4 * 1024 ** 2,
    baseNetOut: 2.1 * 1024 ** 2,
    totalUp: 95 * 1024 ** 3,
    totalDown: 82 * 1024 ** 3,
    baseUptime: 45 * 86400 + 2 * 3600,
    baseProcess: 88,
    baseTcp: 39,
    baseUdp: 6,
  },
  "Singapore-Hub-01": {
    os: "Ubuntu 24.04.1 LTS",
    arch: "amd64",
    virtualization: "kvm",
    kernel_version: "6.8.0-49-generic",
    cpu_name: "AMD EPYC 7R13",
    cpu_cores: 4,
    gpu_name: "",
    ipv4: "198.51.100.52",
    ipv6: "2001:db8:50::52",
    mem_total: 8 * 1024 ** 3,
    swap_total: 2 * 1024 ** 3,
    disk_total: 100 * 1024 ** 3,
    baseCpu: 54,
    cpuJitter: 18,
    baseRamRatio: 0.62,
    baseSwapRatio: 0.14,
    baseDiskRatio: 0.51,
    baseLoad: 1.92,
    baseNetIn: 18 * 1024 ** 2,
    baseNetOut: 22 * 1024 ** 2,
    totalUp: 1120 * 1024 ** 3,
    totalDown: 980 * 1024 ** 3,
    baseUptime: 33 * 86400 + 9 * 3600,
    baseProcess: 164,
    baseTcp: 256,
    baseUdp: 44,
  },
  "Seoul-Game-01": {
    os: "Rocky Linux 9.4",
    arch: "amd64",
    virtualization: "kvm",
    kernel_version: "5.14.0-427.el9.x86_64",
    cpu_name: "AMD Ryzen 9 7950X",
    cpu_cores: 8,
    gpu_name: "",
    ipv4: "198.51.100.53",
    ipv6: "2001:db8:50::53",
    mem_total: 16 * 1024 ** 3,
    swap_total: 4 * 1024 ** 3,
    disk_total: 160 * 1024 ** 3,
    baseCpu: 48,
    cpuJitter: 30,
    baseRamRatio: 0.68,
    baseSwapRatio: 0.06,
    baseDiskRatio: 0.43,
    baseLoad: 2.35,
    baseNetIn: 9.2 * 1024 ** 2,
    baseNetOut: 14.6 * 1024 ** 2,
    totalUp: 640 * 1024 ** 3,
    totalDown: 410 * 1024 ** 3,
    baseUptime: 19 * 86400 + 15 * 3600,
    baseProcess: 142,
    baseTcp: 128,
    baseUdp: 184,
  },
  "Taipei-CDN-01": {
    os: "Debian GNU/Linux 12 (bookworm)",
    arch: "amd64",
    virtualization: "kvm",
    kernel_version: "6.1.0-28-amd64",
    cpu_name: "Intel(R) Xeon(R) E-2388G",
    cpu_cores: 4,
    gpu_name: "",
    ipv4: "198.51.100.54",
    ipv6: "2001:db8:50::54",
    mem_total: 4 * 1024 ** 3,
    swap_total: 1 * 1024 ** 3,
    disk_total: 60 * 1024 ** 3,
    baseCpu: 36,
    cpuJitter: 16,
    baseRamRatio: 0.52,
    baseSwapRatio: 0.09,
    baseDiskRatio: 0.64,
    baseLoad: 1.18,
    baseNetIn: 8.5 * 1024 ** 2,
    baseNetOut: 42 * 1024 ** 2,
    totalUp: 2480 * 1024 ** 3,
    totalDown: 520 * 1024 ** 3,
    baseUptime: 27 * 86400 + 22 * 3600,
    baseProcess: 126,
    baseTcp: 412,
    baseUdp: 22,
  },
  "LosAngeles-CN2-01": {
    os: "Ubuntu 22.04.5 LTS",
    arch: "amd64",
    virtualization: "kvm",
    kernel_version: "5.15.0-126-generic",
    cpu_name: "Intel(R) Xeon(R) Gold 6138",
    cpu_cores: 2,
    gpu_name: "",
    ipv4: "198.51.100.61",
    ipv6: "2001:db8:60::61",
    mem_total: 4 * 1024 ** 3,
    swap_total: 1 * 1024 ** 3,
    disk_total: 50 * 1024 ** 3,
    baseCpu: 31,
    cpuJitter: 18,
    baseRamRatio: 0.49,
    baseSwapRatio: 0.11,
    baseDiskRatio: 0.41,
    baseLoad: 0.72,
    baseNetIn: 14 * 1024 ** 2,
    baseNetOut: 19 * 1024 ** 2,
    totalUp: 890 * 1024 ** 3,
    totalDown: 760 * 1024 ** 3,
    baseUptime: 52 * 86400 + 14 * 3600,
    baseProcess: 109,
    baseTcp: 198,
    baseUdp: 32,
  },
  "Seattle-Edge-01": {
    os: "Fedora Linux 41 (Server Edition)",
    arch: "amd64",
    virtualization: "kvm",
    kernel_version: "6.11.8-300.fc41.x86_64",
    cpu_name: "AMD EPYC 7443P",
    cpu_cores: 4,
    gpu_name: "",
    ipv4: "198.51.100.62",
    ipv6: "2001:db8:60::62",
    mem_total: 8 * 1024 ** 3,
    swap_total: 2 * 1024 ** 3,
    disk_total: 80 * 1024 ** 3,
    baseCpu: 18,
    cpuJitter: 10,
    baseRamRatio: 0.34,
    baseSwapRatio: 0.03,
    baseDiskRatio: 0.32,
    baseLoad: 0.41,
    baseNetIn: 3.1 * 1024 ** 2,
    baseNetOut: 4.4 * 1024 ** 2,
    totalUp: 245 * 1024 ** 3,
    totalDown: 198 * 1024 ** 3,
    baseUptime: 73 * 86400 + 4 * 3600,
    baseProcess: 134,
    baseTcp: 64,
    baseUdp: 11,
  },
  "NewYork-Web-01": {
    os: "Debian GNU/Linux 12 (bookworm)",
    arch: "amd64",
    virtualization: "kvm",
    kernel_version: "6.1.0-28-amd64",
    cpu_name: "Intel(R) Xeon(R) Platinum 8375C",
    cpu_cores: 4,
    gpu_name: "",
    ipv4: "198.51.100.63",
    ipv6: "2001:db8:60::63",
    mem_total: 8 * 1024 ** 3,
    swap_total: 2 * 1024 ** 3,
    disk_total: 120 * 1024 ** 3,
    baseCpu: 44,
    cpuJitter: 16,
    baseRamRatio: 0.61,
    baseSwapRatio: 0.07,
    baseDiskRatio: 0.54,
    baseLoad: 1.45,
    baseNetIn: 6.4 * 1024 ** 2,
    baseNetOut: 12.2 * 1024 ** 2,
    totalUp: 690 * 1024 ** 3,
    totalDown: 430 * 1024 ** 3,
    baseUptime: 91 * 86400 + 8 * 3600,
    baseProcess: 176,
    baseTcp: 288,
    baseUdp: 15,
  },
  "Toronto-CI-01": {
    os: "Ubuntu 24.04.1 LTS",
    arch: "arm64",
    virtualization: "kvm",
    kernel_version: "6.8.0-49-generic",
    cpu_name: "AWS Graviton3",
    cpu_cores: 8,
    gpu_name: "",
    ipv4: "198.51.100.64",
    ipv6: "2001:db8:60::64",
    mem_total: 16 * 1024 ** 3,
    swap_total: 4 * 1024 ** 3,
    disk_total: 200 * 1024 ** 3,
    baseCpu: 82,
    cpuJitter: 16,
    baseRamRatio: 0.81,
    baseSwapRatio: 0.22,
    baseDiskRatio: 0.72,
    baseLoad: 5.4,
    baseNetIn: 24 * 1024 ** 2,
    baseNetOut: 9.8 * 1024 ** 2,
    totalUp: 510 * 1024 ** 3,
    totalDown: 1380 * 1024 ** 3,
    baseUptime: 9 * 86400 + 18 * 3600,
    baseProcess: 312,
    baseTcp: 145,
    baseUdp: 12,
  },
  "London-Edge-01": {
    os: "Ubuntu 24.04.1 LTS",
    arch: "amd64",
    virtualization: "kvm",
    kernel_version: "6.8.0-49-generic",
    cpu_name: "AMD EPYC 7713",
    cpu_cores: 2,
    gpu_name: "",
    ipv4: "198.51.100.71",
    ipv6: "2001:db8:70::71",
    mem_total: 4 * 1024 ** 3,
    swap_total: 1 * 1024 ** 3,
    disk_total: 60 * 1024 ** 3,
    baseCpu: 27,
    cpuJitter: 12,
    baseRamRatio: 0.45,
    baseSwapRatio: 0.06,
    baseDiskRatio: 0.37,
    baseLoad: 0.56,
    baseNetIn: 2.9 * 1024 ** 2,
    baseNetOut: 3.7 * 1024 ** 2,
    totalUp: 320 * 1024 ** 3,
    totalDown: 275 * 1024 ** 3,
    baseUptime: 64 * 86400 + 13 * 3600,
    baseProcess: 118,
    baseTcp: 76,
    baseUdp: 14,
  },
  "Amsterdam-Proxy-01": {
    os: "Debian GNU/Linux 12 (bookworm)",
    arch: "amd64",
    virtualization: "kvm",
    kernel_version: "6.1.0-28-amd64",
    cpu_name: "Intel(R) Xeon(R) Gold 6230",
    cpu_cores: 4,
    gpu_name: "",
    ipv4: "198.51.100.72",
    ipv6: "2001:db8:70::72",
    mem_total: 4 * 1024 ** 3,
    swap_total: 1 * 1024 ** 3,
    disk_total: 40 * 1024 ** 3,
    baseCpu: 39,
    cpuJitter: 20,
    baseRamRatio: 0.58,
    baseSwapRatio: 0.16,
    baseDiskRatio: 0.47,
    baseLoad: 1.32,
    baseNetIn: 16 * 1024 ** 2,
    baseNetOut: 17.5 * 1024 ** 2,
    totalUp: 1620 * 1024 ** 3,
    totalDown: 1580 * 1024 ** 3,
    baseUptime: 41 * 86400 + 7 * 3600,
    baseProcess: 138,
    baseTcp: 580,
    baseUdp: 96,
  },
  "Paris-App-01": {
    os: "Ubuntu 24.04.1 LTS",
    arch: "amd64",
    virtualization: "kvm",
    kernel_version: "6.8.0-49-generic",
    cpu_name: "AMD EPYC 9354P",
    cpu_cores: 4,
    gpu_name: "",
    ipv4: "198.51.100.73",
    ipv6: "2001:db8:70::73",
    mem_total: 16 * 1024 ** 3,
    swap_total: 2 * 1024 ** 3,
    disk_total: 160 * 1024 ** 3,
    baseCpu: 29,
    cpuJitter: 14,
    baseRamRatio: 0.64,
    baseSwapRatio: 0.04,
    baseDiskRatio: 0.49,
    baseLoad: 0.88,
    baseNetIn: 5.2 * 1024 ** 2,
    baseNetOut: 6.1 * 1024 ** 2,
    totalUp: 430 * 1024 ** 3,
    totalDown: 390 * 1024 ** 3,
    baseUptime: 83 * 86400 + 1 * 3600,
    baseProcess: 192,
    baseTcp: 134,
    baseUdp: 19,
  },
  "Zurich-Vault-01": {
    os: "Alpine Linux v3.20",
    arch: "amd64",
    virtualization: "kvm",
    kernel_version: "6.6.58-0-virt",
    cpu_name: "Intel(R) Xeon(R) E-2286G",
    cpu_cores: 2,
    gpu_name: "",
    ipv4: "198.51.100.74",
    ipv6: "2001:db8:70::74",
    mem_total: 8 * 1024 ** 3,
    swap_total: 0,
    disk_total: 320 * 1024 ** 3,
    baseCpu: 6,
    cpuJitter: 4,
    baseRamRatio: 0.22,
    baseSwapRatio: 0,
    baseDiskRatio: 0.69,
    baseLoad: 0.12,
    baseNetIn: 1.8 * 1024 ** 2,
    baseNetOut: 0.4 * 1024 ** 2,
    totalUp: 112 * 1024 ** 3,
    totalDown: 940 * 1024 ** 3,
    baseUptime: 214 * 86400 + 12 * 3600,
    baseProcess: 62,
    baseTcp: 22,
    baseUdp: 3,
  },
  "Sydney-Relay-01": {
    os: "Debian GNU/Linux 12 (bookworm)",
    arch: "amd64",
    virtualization: "kvm",
    kernel_version: "6.1.0-28-amd64",
    cpu_name: "AMD EPYC 7502P",
    cpu_cores: 2,
    gpu_name: "",
    ipv4: "198.51.100.81",
    ipv6: "2001:db8:80::81",
    mem_total: 4 * 1024 ** 3,
    swap_total: 1 * 1024 ** 3,
    disk_total: 60 * 1024 ** 3,
    baseCpu: 33,
    cpuJitter: 14,
    baseRamRatio: 0.47,
    baseSwapRatio: 0.08,
    baseDiskRatio: 0.39,
    baseLoad: 0.67,
    baseNetIn: 5.5 * 1024 ** 2,
    baseNetOut: 7.2 * 1024 ** 2,
    totalUp: 380 * 1024 ** 3,
    totalDown: 340 * 1024 ** 3,
    baseUptime: 37 * 86400 + 16 * 3600,
    baseProcess: 114,
    baseTcp: 84,
    baseUdp: 18,
  },
  "SaoPaulo-Edge-01": {
    os: "Ubuntu 24.04.1 LTS",
    arch: "amd64",
    virtualization: "kvm",
    kernel_version: "6.8.0-49-generic",
    cpu_name: "Intel(R) Xeon(R) Silver 4214",
    cpu_cores: 2,
    gpu_name: "",
    ipv4: "198.51.100.82",
    ipv6: "2001:db8:80::82",
    mem_total: 2 * 1024 ** 3,
    swap_total: 1 * 1024 ** 3,
    disk_total: 40 * 1024 ** 3,
    baseCpu: 19,
    cpuJitter: 11,
    baseRamRatio: 0.56,
    baseSwapRatio: 0.19,
    baseDiskRatio: 0.52,
    baseLoad: 0.48,
    baseNetIn: 1.6 * 1024 ** 2,
    baseNetOut: 1.9 * 1024 ** 2,
    totalUp: 158 * 1024 ** 3,
    totalDown: 142 * 1024 ** 3,
    baseUptime: 22 * 86400 + 5 * 3600,
    baseProcess: 96,
    baseTcp: 54,
    baseUdp: 8,
  },
  "HomeLab-NAS-01": {
    os: "Debian GNU/Linux 12 (bookworm)",
    arch: "amd64",
    virtualization: "dedicated",
    kernel_version: "6.6.62-amd64",
    cpu_name: "Intel(R) Core(TM) i9-13900K",
    cpu_cores: 16,
    gpu_name: "NVIDIA GeForce RTX 4090",
    ipv4: "192.168.10.20",
    ipv6: "fd00::20",
    mem_total: 64 * 1024 ** 3,
    swap_total: 8 * 1024 ** 3,
    disk_total: 4096 * 1024 ** 3,
    baseCpu: 24,
    cpuJitter: 18,
    baseRamRatio: 0.58,
    baseSwapRatio: 0.02,
    baseDiskRatio: 0.76,
    baseLoad: 1.82,
    baseNetIn: 32 * 1024 ** 2,
    baseNetOut: 18 * 1024 ** 2,
    totalUp: 4200 * 1024 ** 3,
    totalDown: 6850 * 1024 ** 3,
    baseUptime: 148 * 86400 + 10 * 3600,
    baseProcess: 342,
    baseTcp: 124,
    baseUdp: 42,
  },
  "HomeLab-Pi5-01": {
    os: "Debian GNU/Linux 12 (bookworm)",
    arch: "arm64",
    virtualization: "lxc",
    kernel_version: "6.6.51+rpt-rpi-2712",
    cpu_name: "Broadcom BCM2712 (Cortex-A76)",
    cpu_cores: 4,
    gpu_name: "",
    ipv4: "192.168.10.55",
    ipv6: "fd00::55",
    mem_total: 8 * 1024 ** 3,
    swap_total: 2 * 1024 ** 3,
    disk_total: 128 * 1024 ** 3,
    baseCpu: 7,
    cpuJitter: 5,
    baseRamRatio: 0.29,
    baseSwapRatio: 0,
    baseDiskRatio: 0.24,
    baseLoad: 0.19,
    baseNetIn: 320 * 1024,
    baseNetOut: 240 * 1024,
    totalUp: 42 * 1024 ** 3,
    totalDown: 68 * 1024 ** 3,
    baseUptime: 67 * 86400 + 21 * 3600,
    baseProcess: 86,
    baseTcp: 28,
    baseUdp: 16,
  },
  "Moscow-Edge-01": {
    os: "Debian GNU/Linux 12 (bookworm)",
    arch: "amd64",
    virtualization: "kvm",
    kernel_version: "6.1.0-28-amd64",
    cpu_name: "Intel(R) Xeon(R) Gold 6148",
    cpu_cores: 2,
    gpu_name: "",
    ipv4: "198.51.100.91",
    ipv6: "2001:db8:90::91",
    mem_total: 4 * 1024 ** 3,
    swap_total: 1 * 1024 ** 3,
    disk_total: 40 * 1024 ** 3,
    baseCpu: 0,
    cpuJitter: 0,
    baseRamRatio: 0,
    baseSwapRatio: 0,
    baseDiskRatio: 0.45,
    baseLoad: 0,
    baseNetIn: 0,
    baseNetOut: 0,
    totalUp: 64 * 1024 ** 3,
    totalDown: 78 * 1024 ** 3,
    baseUptime: 0,
    baseProcess: 0,
    baseTcp: 0,
    baseUdp: 0,
  },
  "Mumbai-Relay-01": {
    os: "Ubuntu 22.04.5 LTS",
    arch: "amd64",
    virtualization: "kvm",
    kernel_version: "5.15.0-126-generic",
    cpu_name: "AMD EPYC 7543",
    cpu_cores: 2,
    gpu_name: "",
    ipv4: "198.51.100.92",
    ipv6: "2001:db8:90::92",
    mem_total: 2 * 1024 ** 3,
    swap_total: 1 * 1024 ** 3,
    disk_total: 30 * 1024 ** 3,
    baseCpu: 0,
    cpuJitter: 0,
    baseRamRatio: 0,
    baseSwapRatio: 0,
    baseDiskRatio: 0.52,
    baseLoad: 0,
    baseNetIn: 0,
    baseNetOut: 0,
    totalUp: 91 * 1024 ** 3,
    totalDown: 105 * 1024 ** 3,
    baseUptime: 0,
    baseProcess: 0,
    baseTcp: 0,
    baseUdp: 0,
  },
  "Dallas-Backup-01": {
    os: "Rocky Linux 9.4",
    arch: "amd64",
    virtualization: "kvm",
    kernel_version: "5.14.0-427.el9.x86_64",
    cpu_name: "Intel(R) Xeon(R) E-2378G",
    cpu_cores: 4,
    gpu_name: "",
    ipv4: "198.51.100.93",
    ipv6: "2001:db8:90::93",
    mem_total: 8 * 1024 ** 3,
    swap_total: 2 * 1024 ** 3,
    disk_total: 160 * 1024 ** 3,
    baseCpu: 0,
    cpuJitter: 0,
    baseRamRatio: 0,
    baseSwapRatio: 0,
    baseDiskRatio: 0.71,
    baseLoad: 0,
    baseNetIn: 0,
    baseNetOut: 0,
    totalUp: 240 * 1024 ** 3,
    totalDown: 380 * 1024 ** 3,
    baseUptime: 0,
    baseProcess: 0,
    baseTcp: 0,
    baseUdp: 0,
  },
  "Johannesburg-Test-01": {
    os: "Alpine Linux v3.20",
    arch: "arm64",
    virtualization: "kvm",
    kernel_version: "6.6.58-0-virt",
    cpu_name: "Ampere Altra Q64-22",
    cpu_cores: 2,
    gpu_name: "",
    ipv4: "198.51.100.94",
    ipv6: "2001:db8:90::94",
    mem_total: 4 * 1024 ** 3,
    swap_total: 0,
    disk_total: 50 * 1024 ** 3,
    baseCpu: 0,
    cpuJitter: 0,
    baseRamRatio: 0,
    baseSwapRatio: 0,
    baseDiskRatio: 0.34,
    baseLoad: 0,
    baseNetIn: 0,
    baseNetOut: 0,
    totalUp: 18 * 1024 ** 3,
    totalDown: 27 * 1024 ** 3,
    baseUptime: 0,
    baseProcess: 0,
    baseTcp: 0,
    baseUdp: 0,
  },
};

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function jitter(base, range) {
  return base + (Math.random() - 0.5) * range;
}

if (!fs.existsSync(NODES_FILE)) {
  console.error(`Nodes file not found: ${NODES_FILE}`);
  process.exit(1);
}

const rawJson = fs.readFileSync(NODES_FILE, "utf8").replace(/^\uFEFF/, "");
const nodes = JSON.parse(rawJson);

async function uploadBasicInfo(node, profile) {
  const url = `${KOMARI_ORIGIN}/api/clients/v2/rpc?token=${encodeURIComponent(node.token)}`;
  const body = {
    jsonrpc: "2.0",
    id: "basic-info",
    method: "agent.basicInfo",
    params: {
      info: {
        os: profile.os,
        arch: profile.arch,
        virtualization: profile.virtualization,
        kernel_version: profile.kernel_version,
        cpu_name: profile.cpu_name,
        cpu_cores: profile.cpu_cores,
        gpu_name: profile.gpu_name,
        ipv4: profile.ipv4,
        ipv6: profile.ipv6,
        mem_total: profile.mem_total,
        swap_total: profile.swap_total,
        disk_total: profile.disk_total,
        region: node.region || "",
        version: "komari-agent/2.0-sim",
      },
    },
  };

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const txt = await res.text();
    if (!res.ok || txt.includes('"error"')) {
      console.warn(`[${node.name}] agent.basicInfo HTTP ${res.status}: ${txt}`);
    } else {
      console.log(`[${node.name}] agent.basicInfo uploaded`);
    }
  } catch (err) {
    console.warn(`[${node.name}] agent.basicInfo failed: ${err.message}`);
  }
}

const GROUP_LATENCY_BASE = {
  HomeLab: 18,
  "Asia-Pacific": 52,
  "North America": 168,
  Europe: 215,
  Oceania: 192,
  "South America": 286,
  Africa: 310,
};

function simulatePingLatency(node, taskId) {
  const base = GROUP_LATENCY_BASE[node.group] ?? 120;
  // Slightly different baseline per carrier test point (task 1/2/3).
  const carrierOffset = ((Number(taskId) || 1) - 2) * 9;
  const nodeBias = (node.name.length % 7) * 4;
  // ~2.5% simulated packet loss.
  if (Math.random() < 0.025) {
    return -1;
  }
  const value = Math.round(jitter(base + carrierOffset + nodeBias, Math.max(8, base * 0.22)));
  return Math.max(4, value);
}

function startSimulatedAgent(node) {
  const profile = PROFILES[node.name] || PROFILES["Tokyo-Edge-01"];
  const isOffline = Boolean(node.offline) || OFFLINE_NAMES.has(node.name);
  if (isOffline) {
    console.log(`[${node.name}] offline node (uploading basic info only, skipping live WS)`);
    void uploadBasicInfo(node, profile);
    return;
  }

  let totalUp = Math.round(profile.totalUp);
  let totalDown = Math.round(profile.totalDown);
  const startedAt = Date.now();
  let stopped = false;

  const buildReport = () => {
    const cpuUsage = clamp(jitter(profile.baseCpu, profile.cpuJitter), 1, 99.5);
    const ramUsed = Math.round(
      clamp(jitter(profile.baseRamRatio, 0.08), 0.08, 0.96) * profile.mem_total,
    );
    const swapUsed = Math.round(profile.swap_total * clamp(jitter(profile.baseSwapRatio, 0.04), 0, 0.9));
    const diskUsed = Math.round(profile.disk_total * profile.baseDiskRatio);
    const netIn = Math.max(1024, Math.round(jitter(profile.baseNetIn, profile.baseNetIn * 0.7)));
    const netOut = Math.max(1024, Math.round(jitter(profile.baseNetOut, profile.baseNetOut * 0.7)));
    const dtSec = REPORT_INTERVAL_MS / 1000;
    totalUp = Math.round(totalUp + netOut * dtSec);
    totalDown = Math.round(totalDown + netIn * dtSec);

    const load1 = Number(Math.max(0.01, jitter(profile.baseLoad, profile.baseLoad * 0.5)).toFixed(2));
    const load5 = Number((load1 * 0.92 + profile.baseLoad * 0.08).toFixed(2));
    const load15 = Number((profile.baseLoad * 0.95).toFixed(2));
    const uptime = profile.baseUptime + Math.floor((Date.now() - startedAt) / 1000);

    return {
      jsonrpc: "2.0",
      method: "agent.report",
      params: {
        report: {
          cpu: { usage: Number(cpuUsage.toFixed(2)) },
          ram: { total: profile.mem_total, used: ramUsed },
          swap: { total: profile.swap_total, used: swapUsed },
          load: { load1, load5, load15 },
          disk: { total: profile.disk_total, used: diskUsed },
          network: {
            up: netOut,
            down: netIn,
            totalUp,
            totalDown,
          },
          connections: {
            tcp: Math.max(1, Math.round(jitter(profile.baseTcp, profile.baseTcp * 0.35))),
            udp: Math.max(0, Math.round(jitter(profile.baseUdp, Math.max(2, profile.baseUdp * 0.4)))),
          },
          uptime,
          process: Math.max(10, Math.round(jitter(profile.baseProcess, 14))),
          message: "",
        },
      },
    };
  };

  const connect = () => {
    if (stopped) return;
    const wsUrl = `${WS_ORIGIN}/api/clients/v2/rpc?token=${encodeURIComponent(node.token)}`;
    const ws = new WebSocket(wsUrl);
    let timer;

    ws.addEventListener("open", () => {
      console.log(`[${node.name}] WS v2 connected`);
      ws.send(JSON.stringify(buildReport()));
      timer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(buildReport()));
        }
      }, REPORT_INTERVAL_MS);
    });

    ws.addEventListener("message", (ev) => {
      const msg = String(ev.data);
      if (msg.includes('"error"')) {
        console.warn(`[${node.name}] RPC error: ${msg}`);
        return;
      }
      try {
        const rpc = JSON.parse(msg);
        if (rpc?.method === "agent.ping" && rpc.params) {
          const taskId = Number(rpc.params.ping_task_id ?? rpc.params.task_id);
          const pingType = String(rpc.params.ping_type || "icmp");
          const value = simulatePingLatency(node, taskId);
          ws.send(
            JSON.stringify({
              jsonrpc: "2.0",
              method: "agent.pingResult",
              params: {
                task_id: taskId,
                ping_type: pingType,
                value,
                finished_at: new Date().toISOString(),
              },
              id: null,
            }),
          );
        }
      } catch {
        // Ignore non-JSON frames.
      }
    });

    ws.addEventListener("close", (ev) => {
      clearInterval(timer);
      if (!stopped) {
        console.warn(`[${node.name}] WS closed (code ${ev.code}), reconnecting in 3s...`);
        setTimeout(connect, 3000);
      }
    });

    ws.addEventListener("error", () => {
      // Close event handles reconnect.
    });
  };

  const delayMs = Math.floor(Math.random() * 600);
  const startTimer = setTimeout(() => {
    void uploadBasicInfo(node, profile).then(connect);
  }, delayMs);

  return () => {
    stopped = true;
    clearTimeout(startTimer);
  };
}

console.log(`Starting ${nodes.length} simulated Komari agents -> ${KOMARI_ORIGIN}`);
const stops = nodes.map(startSimulatedAgent).filter(Boolean);

process.on("SIGINT", () => {
  for (const stop of stops) stop();
  process.exit(0);
});
