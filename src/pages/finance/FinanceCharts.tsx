import { Area, AreaChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { money, type TrendPoint } from "../../api/admin";

// Validated categorical pair (dataviz reference palette, slots 1–2) on the light surface.
const BLUE = "#2a78d6";
const ORANGE = "#eb6834";
const INK = "#52514e";
const GRID = "#ecebe8";

const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const axisMoney = (paise: number) => `₹${compact.format(paise / 100)}`;
const dayLabel = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(new Date(`${iso}T00:00:00`));

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string; payload: TrendPoint }[]; label?: string }) {
  if (!active || !payload?.length || !label) return null;
  return (
    <div className="chart-tooltip">
      <strong>{dayLabel(label)}</strong>
      {payload.map((p) => <span key={p.name}><i style={{ background: p.color }} />{p.name}: <b>{money(p.value)}</b></span>)}
      {payload[0]?.payload && <small>{payload[0].payload.orders} order{payload[0].payload.orders === 1 ? "" : "s"} placed</small>}
    </div>
  );
}

const axes = (
  <>
    <CartesianGrid stroke={GRID} vertical={false} />
    <XAxis dataKey="day" tickFormatter={dayLabel} tick={{ fill: INK, fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={24} />
    <YAxis tickFormatter={axisMoney} tick={{ fill: INK, fontSize: 11 }} axisLine={false} tickLine={false} width={64} />
  </>
);

/** Daily order value placed (one series, so the title names it and no legend is needed). */
export function GmvChart({ data }: { data: TrendPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs><linearGradient id="gmvFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={BLUE} stopOpacity={0.18} /><stop offset="100%" stopColor={BLUE} stopOpacity={0} /></linearGradient></defs>
        {axes}
        <Tooltip content={<ChartTooltip />} cursor={{ stroke: INK, strokeDasharray: "3 3" }} />
        <Area type="monotone" dataKey="gmv" name="Order value" stroke={BLUE} strokeWidth={2} fill="url(#gmvFill)" isAnimationActive={false} activeDot={{ r: 5, strokeWidth: 2, stroke: "#fcfcfb" }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/** Net commission earned vs refunds paid — same unit and similar scale, so one axis. */
export function RevenueChart({ data }: { data: TrendPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        {axes}
        <Tooltip content={<ChartTooltip />} cursor={{ stroke: INK, strokeDasharray: "3 3" }} />
        <Legend verticalAlign="top" align="right" height={28} iconType="plainline" wrapperStyle={{ color: INK, fontSize: 12 }} />
        <Line type="monotone" dataKey="netRevenue" name="Net commission" stroke={BLUE} strokeWidth={2} dot={false} isAnimationActive={false} activeDot={{ r: 5, strokeWidth: 2, stroke: "#fcfcfb" }} />
        <Line type="monotone" dataKey="refunds" name="Refunds paid" stroke={ORANGE} strokeWidth={2} strokeDasharray="6 3" dot={false} isAnimationActive={false} activeDot={{ r: 5, strokeWidth: 2, stroke: "#fcfcfb" }} />
      </LineChart>
    </ResponsiveContainer>
  );
}
