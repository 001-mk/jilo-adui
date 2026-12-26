import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

/** The order-status donut; its own module so the dashboard paints before the chart library loads. */
export default function StatusDonut({ data, colors }: { data: { name: string; value: number }[]; colors: string[] }) {
  return <ResponsiveContainer width="100%" height={260}>
    <PieChart>
      <Pie data={data} dataKey="value" nameKey="name" innerRadius={72} outerRadius={103} paddingAngle={3} stroke="none">
        {data.map((_, index) => <Cell key={index} fill={colors[index % colors.length]} />)}
      </Pie>
      <Tooltip />
    </PieChart>
  </ResponsiveContainer>;
}
