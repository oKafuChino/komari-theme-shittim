export type MetricIconName =
  | "cpu"
  | "ram"
  | "disk"
  | "swap"
  | "net"
  | "online"
  | "uptime";

interface MetricIconProps {
  name: MetricIconName;
  size?: number;
  className?: string;
}

export function MetricIcon({ name, size = 16, className }: MetricIconProps) {
  return (
    <svg
      width={size}
      height={size}
      className={className ? `sh-metric-icon ${className}` : "sh-metric-icon"}
      aria-hidden="true"
    >
      <use href={`./ba/shittim-icons.svg#metric-${name}`} />
    </svg>
  );
}
