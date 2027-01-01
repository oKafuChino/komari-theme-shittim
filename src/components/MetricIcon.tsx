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
    <img
      src={`./ba/icons/metric-${name}.svg`}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      decoding="async"
      draggable={false}
      className={className ? `sh-metric-icon ${className}` : "sh-metric-icon"}
    />
  );
}
