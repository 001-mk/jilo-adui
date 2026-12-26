import { useMemo } from "react";
import { encode } from "uqr";

/** QR code as crisp SVG (one path), generated locally: the secret in an otpauth:// URL never leaves the browser. */
export function QRCode({ value, size = 160, color = "#101828", bgColor = "#fff", className }: { value: string; size?: number; color?: string; bgColor?: string; className?: string }) {
  const { d, n } = useMemo(() => {
    const qr = encode(value, { ecc: "M", border: 2 });
    let path = "";
    qr.data.forEach((row, y) => row.forEach((on, x) => { if (on) path += `M${x} ${y}h1v1h-1z`; }));
    return { d: path, n: qr.size };
  }, [value]);
  return (
    <svg className={className} width={size} height={size} viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges" role="img" aria-label="QR code">
      <rect width={n} height={n} fill={bgColor} />
      <path d={d} fill={color} />
    </svg>
  );
}
