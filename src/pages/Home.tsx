import { useState, useEffect } from "react";
import { Navbar } from "@/components/Navbar";
import { AgentSelector } from "@/components/memory/AgentSelector";
import { StatsCards } from "@/components/memory/StatsCards";
import { ActivityRadar } from "@/components/memory/ActivityRadar";
import { MemoryNebula } from "@/components/memory/MemoryNebula";
import { trpc } from "@/providers/trpc";
import { Activity, Database } from "lucide-react";

export default function Home() {
  const [agentId, setAgentId] = useState("default-agent");

  const initMutation = trpc.memory.init.useMutation();
  useEffect(() => {
    initMutation.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { data: recentMemories } = trpc.memory.list.useQuery({
    agentId,
    limit: 10,
  });

  const { data: logs } = trpc.memory.logs.useQuery({
    agentId,
    limit: 15,
  });

  const catDot = (cat: string) => {
    if (cat === "deep") return "bg-amber-500";
    if (cat === "middle") return "bg-cyan-500";
    return "bg-violet-500";
  };

  const catText = (cat: string) => {
    if (cat === "deep") return "text-amber-600";
    if (cat === "middle") return "text-cyan-600";
    return "text-violet-600";
  };

  const opDot = (op: string) => {
    if (op === "recall_boost") return "bg-cyan-500";
    if (op === "merge_update") return "bg-amber-500";
    if (op === "cat_upgrade") return "bg-green-500";
    return "bg-violet-500";
  };

  const opLabel = (op: string) => {
    if (op === "recall_boost") return "评分提升";
    if (op === "merge_update") return "记忆合并";
    if (op === "cat_upgrade") return "层级晋升";
    if (op === "cat_downgrade") return "层级降级";
    return "新建记忆";
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pt-24 pb-12">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">记忆全景视图</h1>
            <p className="mt-1 text-sm text-gray-500">
              实时监控Agent记忆状态与分布
            </p>
          </div>
          <AgentSelector agentId={agentId} onAgentChange={setAgentId} />
        </div>

        {/* Stats */}
        <div className="mb-8">
          <StatsCards agentId={agentId} />
        </div>

        {/* Main Grid */}
        <div className="grid grid-cols-12 gap-6">
          {/* Radar + Nebula */}
          <div className="col-span-12 grid grid-cols-2 gap-6">
            <ActivityRadar agentId={agentId} />
            <MemoryNebula agentId={agentId} />
          </div>

          {/* Recent Memories */}
          <div className="col-span-6">
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <Database className="h-4 w-4 text-cyan-600" />
                <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-500">
                  最新记忆
                </h3>
              </div>
              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {recentMemories?.length === 0 && (
                  <div className="py-8 text-center text-sm text-gray-400">
                    暂无记忆数据，请前往"记忆录入"添加
                  </div>
                )}
                {recentMemories?.map((mem) => (
                  <div
                    key={mem.id}
                    className="flex items-start gap-3 rounded-lg border border-gray-100 bg-gray-50/50 p-3 transition-colors hover:border-gray-200"
                  >
                    <div
                      className={`mt-0.5 h-2 w-2 rounded-full flex-shrink-0 ${catDot(mem.memoryCat)}`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-gray-700">
                        {mem.coreContent}
                      </p>
                      <div className="mt-1 flex items-center gap-3">
                        <span className={`text-xs font-medium ${catText(mem.memoryCat)}`}>
                          {mem.memoryCat === "deep" ? "深层" : mem.memoryCat === "middle" ? "中层" : "浅层"}
                        </span>
                        <span className="text-xs text-gray-400">评分: {mem.memoryCoef}</span>
                        <span className="text-xs text-gray-400">召回: {mem.recallCount}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Evolution Logs */}
          <div className="col-span-6">
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <Activity className="h-4 w-4 text-amber-500" />
                <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-500">
                  进化日志
                </h3>
              </div>
              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {logs?.length === 0 && (
                  <div className="py-8 text-center text-sm text-gray-400">暂无进化记录</div>
                )}
                {logs?.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start gap-3 rounded-lg border border-gray-100 bg-gray-50/50 p-3"
                  >
                    <div className={`mt-0.5 h-2 w-2 rounded-full flex-shrink-0 ${opDot(log.operation)}`} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-gray-700">
                        <span className="font-mono text-xs text-gray-400">#{log.memoryId}</span>{" "}
                        {opLabel(log.operation)}
                        {log.oldCoef !== null && log.newCoef !== null && (
                          <span className="ml-2 text-xs text-gray-400">{log.oldCoef} → {log.newCoef}</span>
                        )}
                      </p>
                      {log.details && (
                        <p className="mt-0.5 truncate text-xs text-gray-400">{log.details}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
