import { trpc } from "@/providers/trpc";
import {
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
} from "recharts";

interface ActivityRadarProps {
  agentId: string;
}

export function ActivityRadar({ agentId }: ActivityRadarProps) {
  const { data: stats } = trpc.memory.stats.useQuery({ agentId });

  const radarData = [
    {
      category: "深层记忆",
      value: stats?.deep ?? 0,
      fullMark: Math.max(10, stats?.total ?? 10),
    },
    {
      category: "中层记忆",
      value: stats?.middle ?? 0,
      fullMark: Math.max(10, stats?.total ?? 10),
    },
    {
      category: "浅层记忆",
      value: stats?.shallow ?? 0,
      fullMark: Math.max(10, stats?.total ?? 10),
    },
    {
      category: "总记忆",
      value: stats?.total ?? 0,
      fullMark: Math.max(10, stats?.total ?? 10),
    },
    {
      category: "平均评分",
      value: stats?.avgCoef ?? 0,
      fullMark: 100,
    },
  ];

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-gray-500">
        记忆分布雷达
      </h3>
      <ResponsiveContainer width="100%" height={280}>
        <RadarChart data={radarData}>
          <PolarGrid stroke="rgba(0,0,0,0.08)" />
          <PolarAngleAxis
            dataKey="category"
            tick={{ fill: "#6b7280", fontSize: 12 }}
          />
          <PolarRadiusAxis
            tick={{ fill: "#9ca3af", fontSize: 10 }}
            axisLine={false}
          />
          <Radar
            name="Memory"
            dataKey="value"
            stroke="#f59e0b"
            fill="#f59e0b"
            fillOpacity={0.2}
            strokeWidth={2}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
