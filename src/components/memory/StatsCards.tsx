import { trpc } from "@/providers/trpc";
import { Brain, TrendingUp, Zap, Layers } from "lucide-react";

interface StatsCardsProps {
  agentId: string;
}

export function StatsCards({ agentId }: StatsCardsProps) {
  const { data: stats } = trpc.memory.stats.useQuery({ agentId });

  const cards = [
    {
      label: "总记忆数",
      value: stats?.total ?? 0,
      icon: Brain,
      color: "text-amber-500",
      bg: "bg-amber-50",
      border: "border-amber-200",
    },
    {
      label: "平均评分",
      value: stats?.avgCoef ?? 0,
      icon: TrendingUp,
      color: "text-cyan-600",
      bg: "bg-cyan-50",
      border: "border-cyan-200",
    },
    {
      label: "深层记忆",
      value: stats?.deep ?? 0,
      icon: Layers,
      color: "text-amber-600",
      bg: "bg-amber-50",
      border: "border-amber-200",
    },
    {
      label: "浅层记忆",
      value: stats?.shallow ?? 0,
      icon: Zap,
      color: "text-violet-500",
      bg: "bg-violet-50",
      border: "border-violet-200",
    },
  ];

  return (
    <div className="grid grid-cols-4 gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className={`rounded-xl border ${card.border} ${card.bg} p-4`}
          >
            <div className="flex items-center justify-between">
              <div className={`rounded-lg bg-white p-2 shadow-sm`}>
                <Icon className={`h-5 w-5 ${card.color}`} />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-bold text-gray-900 tabular-nums">
                {card.value}
              </div>
              <div className="mt-1 text-xs font-medium uppercase tracking-wider text-gray-500">
                {card.label}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
