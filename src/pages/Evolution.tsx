import { useState } from "react";
import { Navbar } from "@/components/Navbar";
import { AgentSelector } from "@/components/memory/AgentSelector";
import { trpc } from "@/providers/trpc";
import { Button } from "@/components/ui/button";
import { Activity, GitMerge, TrendingUp, TrendingDown, Clock, Sparkles, AlertTriangle } from "lucide-react";

export default function Evolution() {
  const [agentId, setAgentId] = useState("default-agent");

  const utils = trpc.useUtils();
  const { data: logs, isLoading } = trpc.memory.logs.useQuery({ agentId, limit: 50 });
  const { data: memories } = trpc.memory.list.useQuery({ agentId, limit: 100 });

  const decayMutation = trpc.memory.decay.useMutation({
    onSuccess: () => {
      utils.memory.logs.invalidate({ agentId });
      utils.memory.list.invalidate({ agentId });
      utils.memory.stats.invalidate({ agentId });
    },
  });

  const operationConfig: Record<string, { icon: typeof Activity; color: string; label: string }> = {
    recall_boost: { icon: TrendingUp, color: "text-cyan-600", label: "评分提升" },
    merge_update: { icon: GitMerge, color: "text-amber-600", label: "记忆合并" },
    cat_upgrade: { icon: TrendingUp, color: "text-green-600", label: "层级晋升" },
    cat_downgrade: { icon: TrendingDown, color: "text-red-500", label: "层级降级" },
    create: { icon: Sparkles, color: "text-violet-600", label: "新建记忆" },
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pt-24 pb-12">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">记忆进化控制台</h1>
            <p className="mt-1 text-sm text-gray-500">监控记忆的自适应更新、评分升降与合并事件</p>
          </div>
          <div className="flex items-center gap-4">
            <Button onClick={() => decayMutation.mutate({ agentId })} disabled={decayMutation.isPending}
              variant="outline" className="border-gray-200 text-gray-600 hover:bg-gray-50">
              <Clock className="mr-2 h-4 w-4" />执行衰减
            </Button>
            <AgentSelector agentId={agentId} onAgentChange={setAgentId} />
          </div>
        </div>

        <div className="grid grid-cols-12 gap-6">
          {/* Live Memory Stream */}
          <div className="col-span-7">
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <Activity className="h-4 w-4 text-cyan-600" />
                <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-500">实时记忆流</h3>
              </div>
              <div className="space-y-1 max-h-[600px] overflow-y-auto pr-1">
                {isLoading && <div className="py-8 text-center text-sm text-gray-400">加载中...</div>}
                {logs?.length === 0 && <div className="py-8 text-center text-sm text-gray-400">暂无进化记录</div>}
                {logs?.map((log) => {
                  const config = operationConfig[log.operation] || { icon: Activity, color: "text-gray-500", label: log.operation };
                  const Icon = config.icon;
                  return (
                    <div key={log.id} className="flex items-start gap-3 rounded-lg border border-gray-100 bg-gray-50/50 p-3 transition-colors hover:border-gray-200">
                      <div className={`mt-0.5 flex-shrink-0 rounded-full p-1 ${config.color.replace("text-", "bg-")}/10`}>
                        <Icon className={`h-3.5 w-3.5 ${config.color}`} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-gray-700">{config.label}</span>
                          <span className="font-mono text-xs text-gray-400">#{log.memoryId}</span>
                        </div>
                        {log.oldCoef !== null && log.newCoef !== null && (
                          <div className="mt-1 flex items-center gap-2">
                            <span className="font-mono text-xs text-gray-400">{log.oldCoef}</span>
                            <span className="text-xs text-gray-300">→</span>
                            <span className={`font-mono text-xs font-bold ${log.newCoef > log.oldCoef ? "text-green-600" : log.newCoef < log.oldCoef ? "text-red-500" : "text-gray-500"}`}>
                              {log.newCoef}
                            </span>
                            {log.oldCat && log.newCat && log.oldCat !== log.newCat && (
                              <span className="text-xs text-gray-400">({log.oldCat} → {log.newCat})</span>
                            )}
                          </div>
                        )}
                        {log.details && <p className="mt-1 truncate text-xs text-gray-400">{log.details}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Panel */}
          <div className="col-span-5 space-y-6">
            {/* Category Distribution */}
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <GitMerge className="h-4 w-4 text-amber-500" />
                <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-500">记忆层级分布</h3>
              </div>
              <div className="space-y-3">
                {memories && (
                  <>
                    <DistributionBar label="深层记忆" count={memories.filter((m) => m.memoryCat === "deep").length} total={memories.length} color="bg-amber-500" textColor="text-amber-600" />
                    <DistributionBar label="中层记忆" count={memories.filter((m) => m.memoryCat === "middle").length} total={memories.length} color="bg-cyan-500" textColor="text-cyan-600" />
                    <DistributionBar label="浅层记忆" count={memories.filter((m) => m.memoryCat === "shallow").length} total={memories.length} color="bg-violet-500" textColor="text-violet-600" />
                  </>
                )}
              </div>
            </div>

            {/* Score Distribution */}
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-green-600" />
                <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-500">评分分布</h3>
              </div>
              <div className="space-y-2">
                {memories?.slice(0, 15).map((mem) => (
                  <div key={mem.id} className="flex items-center gap-3">
                    <span className="w-8 font-mono text-xs text-gray-400">#{mem.id}</span>
                    <div className="flex-1">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
                        <div className={`h-full rounded-full transition-all ${mem.memoryCoef >= 75 ? "bg-amber-500" : mem.memoryCoef >= 40 ? "bg-cyan-500" : "bg-violet-500"}`} style={{ width: `${mem.memoryCoef}%` }} />
                      </div>
                    </div>
                    <span className="w-8 text-right font-mono text-xs text-gray-500">{mem.memoryCoef}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Scoring Rules */}
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-gray-500" />
                <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-500">评分规则</h3>
              </div>
              <div className="space-y-2 text-xs text-gray-500">
                <div className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-cyan-500" /><span>每次召回 +5 分</span></div>
                <div className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-green-500" /><span>记忆合并 +8 分</span></div>
                <div className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-red-400" /><span>每天未使用 -2 分</span></div>
                <div className="mt-3 border-t border-gray-100 pt-2 space-y-1">
                  <div className="flex items-center gap-2"><span className="text-amber-600 font-medium">≥75</span><span>深层</span></div>
                  <div className="flex items-center gap-2"><span className="text-cyan-600 font-medium">40-74</span><span>中层</span></div>
                  <div className="flex items-center gap-2"><span className="text-violet-600 font-medium">&lt;40</span><span>浅层</span></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function DistributionBar({ label, count, total, color, textColor }: { label: string; count: number; total: number; color: string; textColor: string }) {
  const pct = total > 0 ? (count / total) * 100 : 0;
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className={`text-xs font-medium ${textColor}`}>{label}</span>
        <span className="font-mono text-xs text-gray-400">{count} ({pct.toFixed(0)}%)</span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
