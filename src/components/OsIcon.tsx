interface OsIconProps {
  os?: string;
  size?: number;
}

type OsKind =
  | "debian"
  | "ubuntu"
  | "alpine"
  | "centos"
  | "rocky"
  | "almalinux"
  | "fedora"
  | "arch"
  | "rhel"
  | "opensuse"
  | "windows"
  | "macos"
  | "freebsd"
  | "android"
  | "linux";

function detectOs(os?: string): OsKind {
  const s = (os ?? "").toLowerCase();
  if (s.includes("debian") || s.includes("pve") || s.includes("proxmox")) return "debian";
  if (s.includes("ubuntu")) return "ubuntu";
  if (s.includes("alpine")) return "alpine";
  if (s.includes("centos")) return "centos";
  if (s.includes("rocky")) return "rocky";
  if (s.includes("alma")) return "almalinux";
  if (s.includes("fedora")) return "fedora";
  if (s.includes("arch") || s.includes("manjaro")) return "arch";
  if (s.includes("red hat") || s.includes("rhel") || s.includes("oracle")) return "rhel";
  if (s.includes("suse")) return "opensuse";
  if (s.includes("win")) return "windows";
  if (s.includes("mac") || s.includes("darwin") || s.includes("osx")) return "macos";
  if (s.includes("bsd")) return "freebsd";
  if (s.includes("android")) return "android";
  return "linux";
}

export function OsIcon({ os, size = 14 }: OsIconProps) {
  const kind = detectOs(os);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className="sh-os-icon"
      aria-hidden="true"
    >
      {kind === "debian" ? (
        <g fill="none" stroke="#d70a53" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12.5 21c-4.7 0-8.5-3.8-8.5-8.5C4 7.3 7.8 3.5 13 3.5c3.9 0 7 2.8 7 6.3 0 2.9-2.2 5.2-5 5.2-2.2 0-3.8-1.5-3.8-3.5 0-1.6 1.2-2.8 2.8-2.8 1.2 0 2.1.8 2.1 1.9" />
        </g>
      ) : kind === "ubuntu" ? (
        <g>
          <circle cx="12" cy="12" r="9.5" fill="#e95420" />
          <circle cx="12" cy="12" r="4.8" fill="none" stroke="#fff" strokeWidth="2" />
          <circle cx="12" cy="5.6" r="1.8" fill="#fff" />
          <circle cx="6.5" cy="15.2" r="1.8" fill="#fff" />
          <circle cx="17.5" cy="15.2" r="1.8" fill="#fff" />
        </g>
      ) : kind === "alpine" ? (
        <g>
          <rect x="1.5" y="1.5" width="21" height="21" rx="5" fill="#0d597f" />
          <path d="M4.5 16.5 9.6 8.8l3.2 4.9 1.9-2.7 4.8 5.5z" fill="#fff" />
        </g>
      ) : kind === "windows" ? (
        <g fill="#0078d4">
          <rect x="3" y="3" width="8.3" height="8.3" rx="1" />
          <rect x="12.7" y="3" width="8.3" height="8.3" rx="1" />
          <rect x="3" y="12.7" width="8.3" height="8.3" rx="1" />
          <rect x="12.7" y="12.7" width="8.3" height="8.3" rx="1" />
        </g>
      ) : kind === "fedora" ? (
        <g>
          <path d="M12 2.5A9.5 9.5 0 1 0 21.5 12V10.5A8 8 0 0 0 12 2.5Z" fill="#294172" />
          <path
            d="M9 14.5a2.3 2.3 0 0 0 4.6 0V9.6a2.3 2.3 0 0 1 4.6 0M9 12h6.8"
            fill="none"
            stroke="#51a2da"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </g>
      ) : kind === "arch" ? (
        <path
          d="M12 2.5C10.8 5.6 9.5 8 7.6 11.4L4 19.6c2.6-1.4 4.8-2.2 6.8-2.5-.1-.4-.1-.8-.1-1.3 0-1.6.6-2.9 1.3-2.9s1.3 1.3 1.3 2.9c0 .5 0 .9-.1 1.3 2 .3 4.2 1.1 6.8 2.5l-3.6-8.2C14.5 8 13.2 5.6 12 2.5z"
          fill="#1793d1"
        />
      ) : kind === "rocky" ? (
        <g>
          <circle cx="12" cy="12" r="9.5" fill="#10b981" />
          <path d="M6.5 16.5 12.2 7l4.2 7-2.6 2.5-1.6-2.7-2.2 2.7z" fill="#fff" />
        </g>
      ) : kind === "centos" ? (
        <g>
          <rect x="4" y="4" width="7.2" height="7.2" rx="1" fill="#932279" />
          <rect x="12.8" y="4" width="7.2" height="7.2" rx="1" fill="#efa724" />
          <rect x="4" y="12.8" width="7.2" height="7.2" rx="1" fill="#9ccd2a" />
          <rect x="12.8" y="12.8" width="7.2" height="7.2" rx="1" fill="#262577" />
        </g>
      ) : kind === "almalinux" ? (
        <g>
          <circle cx="12" cy="12" r="9.5" fill="#2b4c7e" />
          <path d="M12 5.5 17 12l-5 6.5L7 12z" fill="#4fb3f6" />
          <circle cx="12" cy="12" r="2.2" fill="#ffd340" />
        </g>
      ) : kind === "rhel" ? (
        <g>
          <ellipse cx="12" cy="14" rx="9" ry="4.2" fill="#ee0000" />
          <path d="M7.5 13.2 9.4 6.5c2 1.2 3.2 1.2 5.2 0l1.9 6.7c-3 1.4-6 1.4-9 0z" fill="#c00" />
        </g>
      ) : kind === "opensuse" ? (
        <g>
          <circle cx="12" cy="12" r="9.5" fill="#73ba25" />
          <circle cx="14.5" cy="10.5" r="2.5" fill="#fff" />
          <circle cx="15" cy="10.5" r="1.2" fill="#2d4c72" />
        </g>
      ) : kind === "macos" ? (
        <g>
          <rect x="3" y="4" width="18" height="13" rx="2.5" fill="#2d4c72" />
          <rect x="5" y="6" width="14" height="9" rx="1.2" fill="#72daff" />
          <path d="M8.5 20h7M12 17v3" stroke="#2d4c72" strokeWidth="2" strokeLinecap="round" />
        </g>
      ) : kind === "freebsd" ? (
        <g>
          <circle cx="12" cy="12" r="8.5" fill="#ab2b28" />
          <path d="M4.5 6.5 8 9M19.5 6.5 16 9" stroke="#ab2b28" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      ) : kind === "android" ? (
        <g>
          <path d="M5.5 14a6.5 6.5 0 0 1 13 0z" fill="#3ddc84" />
          <circle cx="9.2" cy="11.2" r="1" fill="#fff" />
          <circle cx="14.8" cy="11.2" r="1" fill="#fff" />
          <path d="M7.5 6.5 9 8.8M16.5 6.5 15 8.8" stroke="#3ddc84" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      ) : (
        /* Generic Linux / Server OS badge in BA palette */
        <g>
          <rect x="3" y="3" width="18" height="18" rx="4.5" fill="#eaf4ff" stroke="#467a99" strokeWidth="1.8" />
          <path d="M7.5 9.5 10.8 12l-3.3 2.5M12.5 15h4" fill="none" stroke="#2d4c72" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}
