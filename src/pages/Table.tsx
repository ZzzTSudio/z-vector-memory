import { useState } from "react";
import { Navbar } from "@/components/Navbar";
import { AgentSelector } from "@/components/memory/AgentSelector";
import { trpc } from "@/providers/trpc";
import { cn } from "@/lib/utils";
import {
  Table2,
  Database,
  Boxes,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ChevronDown,
  ChevronRight,
  RefreshCw,
} from "lucide-react";

export default function TablePage() {
  const [agentId, setAgentId] = useState("default-agent");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const { data, isLoading, refetch } = trpc.table.list.useQuery({
    agentId,
    limit: 100,
  });

  const syncStats = data?.syncStats;

  const statusBadge = (status: string) => {
    switch (status) {
      case "synced":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700 border border-green-200">
            <CheckCircle2 className="h-3 w-3" /> 同步
          </span>
        );
      case "mismatch":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 border border-amber-200">
            <AlertTriangle className="h-3 w-3" /> 不匹配
          </span>
        );
      case "missing":
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-600 border border-red-200">
            <XCircle className="h-3 w-3" /> 缺失
          </span>
        );
      default:
        return null;
    }
  };

  const catBadge = (cat: string) => {
    const cls =
      cat === "deep"
        ? "bg-amber-50 text-amber-700 border-amber-200"
        : cat === "middle"
        ? "bg-cyan-50 text-cyan-700 border-cyan-200"
        : "bg-violet-50 text-violet-700 border-violet-200";
    return (
      <span className={cn("rounded-full border px-2 py-0.5 text-xs font-medium", cls)}>
        {cat === "deep" ? "深层" : cat === "middle" ? "中层" : "浅层"}
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pt-24 pb-12">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">数据对照表</h1>
            <p className="mt-1 text-sm text-gray-500">
              MySQL 关系数据与 Qdrant 向量数据的映射对照
            </p>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={() => refetch()}
              className="rounded-lg border border-gray-200 bg-white p-2 text-gray-500 shadow-sm hover:bg-gray-50"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <AgentSelector agentId={agentId} onAgentChange={setAgentId} />
          </div>
        </div>

        {/* Sync Stats */}
        {syncStats && (
          <div className="mb-6 grid grid-cols-4 gap-4">
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="text-2xl font-bold text-gray-900">{data?.total ?? 0}</div>
              <div className="mt-1 text-xs text-gray-500">MySQL 记录数</div>
            </div>
            <div className="rounded-xl border border-green-200 bg-green-50 p-4">
              <div className="text-2xl font-bold text-green-700">{syncStats.synced}</div>
              <div className="mt-1 text-xs text-green-600">已同步</div>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <div className="text-2xl font-bold text-amber-700">{syncStats.mismatch}</div>
              <div className="mt-1 text-xs text-amber-600">不匹配</div>
            </div>
            <div className="rounded-xl border border-red-200 bg-red-50 p-4">
              <div className="text-2xl font-bold text-red-600">{syncStats.missing}</div>
              <div className="mt-1 text-xs text-red-500">Qdrant 缺失</div>
            </div>
          </div>
        )}

        {/* Legend */}
        <div className="mb-4 flex items-center gap-6 text-xs text-gray-500">
          <div className="flex items-center gap-4 rounded-lg border border-gray-200 bg-white px-3 py-2 shadow-sm">
            <div className="flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5 text-gray-400" />
              <span>MySQL 关系数据</span>
            </div>
            <span className="text-gray-300">|</span>
            <div className="flex items-center gap-1.5">
              <Boxes className="h-3.5 w-3.5 text-gray-400" />
              <span>Qdrant 向量数据</span>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
          {isLoading ? (
            <div className="py-12 text-center text-sm text-gray-400">加载中...</div>
          ) : data?.rows.length === 0 ? (
            <div className="py-12 text-center text-sm text-gray-400">
              <Table2 className="mx-auto mb-2 h-8 w-8 text-gray-300" />
              暂无数据，请先前往"记忆录入"添加记忆
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50/50">
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-500">状态</th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-500">ID</th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-500">MySQL 核心内容</th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-500">层级</th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-500">评分</th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-500">Qdrant Point ID</th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-500">向量维度</th>
                    <th className="w-10 px-2 py-3"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {data?.rows.map((row) => {
                    const isExpanded = expandedId === row.mysqlId;
                    return (
                      <>
                        <tr
                          key={row.mysqlId}
                          className={cn(
                            "cursor-pointer transition-colors hover:bg-gray-50/50",
                            isExpanded && "bg-gray-50/50"
                          )}
                          onClick={() => setExpandedId(isExpanded ? null : row.mysqlId)}
                        >
                          <td className="px-4 py-3">{statusBadge(row.consistent)}</td>
                          <td className="px-4 py-3 font-mono text-xs text-gray-500">#{row.mysqlId}</td>
                          <td className="px-4 py-3 max-w-xs">
                            <p className="truncate text-gray-700">{row.coreContent}</p>
                          </td>
                          <td className="px-4 py-3">{catBadge(row.memoryCat)}</td>
                          <td className="px-4 py-3 font-mono text-xs text-gray-600">{row.memoryCoef}</td>
                          <td className="px-4 py-3 font-mono text-xs text-gray-400">
                            {row.qdrantPointId ? row.qdrantPointId.slice(0, 16) + "..." : "—"}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-gray-500">
                            {row.vectorDim ?? "—"}
                          </td>
                          <td className="px-2 py-3">
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4 text-gray-400" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-gray-400" />
                            )}
                          </td>
                        </tr>

                        {/* Expanded Detail */}
                        {isExpanded && (
                          <tr>
                            <td colSpan={8} className="border-t border-gray-100 bg-gray-50/30 px-4 py-4">
                              <div className="grid grid-cols-2 gap-6">
                                {/* MySQL Side */}
                                <div className="space-y-3">
                                  <div className="flex items-center gap-2">
                                    <Database className="h-4 w-4 text-gray-500" />
                                    <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                                      MySQL 数据
                                    </h4>
                                  </div>
                                  <div className="space-y-2 text-xs">
                                    <div className="flex justify-between">
                                      <span className="text-gray-500">ID</span>
                                      <span className="font-mono text-gray-700">{row.mysqlId}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-gray-500">层级</span>
                                      <span className="text-gray-700">{row.memoryCat}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-gray-500">评分</span>
                                      <span className="font-mono text-gray-700">{row.memoryCoef}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-gray-500">召回次数</span>
                                      <span className="font-mono text-gray-700">{row.recallCount}</span>
                                    </div>
                                    <div>
                                      <span className="text-gray-500">核心内容</span>
                                      <p className="mt-1 rounded border border-gray-100 bg-white p-2 text-gray-700 leading-relaxed">
                                        {row.coreContent}
                                      </p>
                                    </div>
                                    <div>
                                      <span className="text-gray-500">完整原文</span>
                                      <p className="mt-1 max-h-[150px] overflow-y-auto rounded border border-gray-100 bg-white p-2 text-gray-600 leading-relaxed whitespace-pre-wrap">
                                        {row.fullContent}
                                      </p>
                                    </div>
                                  </div>
                                </div>

                                {/* Qdrant Side */}
                                <div className="space-y-3">
                                  <div className="flex items-center gap-2">
                                    <Boxes className="h-4 w-4 text-gray-500" />
                                    <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                                      Qdrant 向量数据
                                    </h4>
                                  </div>
                                  {row.qdrantPayload ? (
                                    <div className="space-y-2 text-xs">
                                      <div className="flex justify-between">
                                        <span className="text-gray-500">Point ID</span>
                                        <span className="font-mono text-gray-700">{row.qdrantPointId}</span>
                                      </div>
                                      <div className="flex justify-between">
                                        <span className="text-gray-500">Payload agent_id</span>
                                        <span className="text-gray-700">{row.qdrantPayload.agent_id}</span>
                                      </div>
                                      <div className="flex justify-between">
                                        <span className="text-gray-500">Payload memory_cat</span>
                                        <span className="text-gray-700">{row.qdrantPayload.memory_cat}</span>
                                      </div>
                                      <div className="flex justify-between">
                                        <span className="text-gray-500">Payload memory_coef</span>
                                        <span className="font-mono text-gray-700">{row.qdrantPayload.memory_coef}</span>
                                      </div>
                                      <div className="flex justify-between">
                                        <span className="text-gray-500">Payload mysql_id</span>
                                        <span className="font-mono text-gray-700">{row.qdrantPayload.memory_mysql_id}</span>
                                      </div>
                                      <div>
                                        <span className="text-gray-500">向量维度</span>
                                        <span className="ml-2 font-mono text-gray-700">{row.vectorDim} 维</span>
                                      </div>
                                      {row.vectorSample && (
                                        <div>
                                          <span className="text-gray-500">向量前3维采样</span>
                                          <p className="mt-1 font-mono text-gray-600">
                                            [{row.vectorSample.join(", ")}, ...]
                                          </p>
                                        </div>
                                      )}
                                      <div>
                                        <span className="text-gray-500">Payload 摘要</span>
                                        <p className="mt-1 rounded border border-gray-100 bg-white p-2 text-gray-600 leading-relaxed">
                                          {row.qdrantPayload.core_summary}
                                        </p>
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="rounded border border-red-100 bg-red-50 p-3 text-xs text-red-600">
                                      Qdrant 中未找到对应的向量数据
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
