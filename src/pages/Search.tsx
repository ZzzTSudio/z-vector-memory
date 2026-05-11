import { useState } from "react";
import { Navbar } from "@/components/Navbar";
import { AgentSelector } from "@/components/memory/AgentSelector";
import { trpc } from "@/providers/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import {
  Search as SearchIcon,
  Loader2,
  ChevronRight,
  FileText,
  BarChart3,
  X,
  Settings2,
} from "lucide-react";

export default function Search() {
  const [agentId, setAgentId] = useState("default-agent");
  const [query, setQuery] = useState("");
  const [selectedMemory, setSelectedMemory] = useState<number | null>(null);
  const [showThresholds, setShowThresholds] = useState(false);

  // Threshold state (0-1 range)
  const [deepThreshold, setDeepThreshold] = useState([0.30]);
  const [middleThreshold, setMiddleThreshold] = useState([0.25]);
  const [shallowThreshold, setShallowThreshold] = useState([0.20]);

  const searchQuery = trpc.memory.search.useQuery(
    {
      agentId,
      query,
      totalLimit: 7,
      deepThreshold: deepThreshold[0],
      middleThreshold: middleThreshold[0],
      shallowThreshold: shallowThreshold[0],
    },
    { enabled: false }
  );

  const { data: memoryDetail } = trpc.memory.getById.useQuery(
    { id: selectedMemory! },
    { enabled: !!selectedMemory }
  );

  const handleSearch = () => {
    if (!query.trim()) return;
    searchQuery.refetch();
  };

  const catConfig = {
    deep: {
      label: "深层记忆",
      color: "text-amber-600",
      bg: "bg-amber-50",
      border: "border-amber-200",
      bar: "bg-amber-500",
      dot: "bg-amber-500",
    },
    middle: {
      label: "中层记忆",
      color: "text-cyan-600",
      bg: "bg-cyan-50",
      border: "border-cyan-200",
      bar: "bg-cyan-500",
      dot: "bg-cyan-500",
    },
    shallow: {
      label: "浅层记忆",
      color: "text-violet-600",
      bg: "bg-violet-50",
      border: "border-violet-200",
      bar: "bg-violet-500",
      dot: "bg-violet-500",
    },
  };

  const groupedResults = {
    deep: searchQuery.data?.memories.filter((m) => m.memoryCat === "deep") || [],
    middle: searchQuery.data?.memories.filter((m) => m.memoryCat === "middle") || [],
    shallow: searchQuery.data?.memories.filter((m) => m.memoryCat === "shallow") || [],
  };

  const thresholds = searchQuery.data?.thresholds;

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pt-24 pb-12">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">记忆检索与回溯</h1>
            <p className="mt-1 text-sm text-gray-500">
              分层召回：深层4条 + 中层2条 + 浅层1条
            </p>
          </div>
          <AgentSelector agentId={agentId} onAgentChange={setAgentId} />
        </div>

        {/* Search Terminal */}
        <div className="mb-6">
          <div className="flex items-center gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <SearchIcon className="h-5 w-5 text-cyan-600" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              placeholder="输入查询语句，模拟Agent的当前思考..."
              className="flex-1 border-0 bg-transparent text-lg text-gray-900 placeholder:text-gray-400 focus-visible:ring-0 focus-visible:ring-offset-0"
            />
            <Button
              onClick={handleSearch}
              disabled={searchQuery.isFetching || !query.trim()}
              className="h-10 bg-gray-900 text-white font-semibold hover:bg-gray-800"
            >
              {searchQuery.isFetching ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <SearchIcon className="mr-2 h-4 w-4" />
              )}
              检索
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => setShowThresholds(!showThresholds)}
              className={cn(
                "h-10 w-10 border-gray-200 transition-colors",
                showThresholds && "bg-gray-100 border-gray-300"
              )}
            >
              <Settings2 className="h-4 w-4 text-gray-600" />
            </Button>
          </div>
        </div>

        {/* Threshold Settings Panel */}
        {showThresholds && (
          <div className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-700">
                召回率阈值设置
              </h3>
              <p className="text-xs text-gray-400">
                每层只保留相似度 score ≥ 阈值的结果
              </p>
            </div>
            <div className="grid grid-cols-3 gap-8">
              {/* Deep Threshold */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                  <span className="text-sm font-medium text-gray-700">深层阈值</span>
                  <span className="ml-auto font-mono text-sm font-bold text-amber-600">
                    {deepThreshold[0].toFixed(2)}
                  </span>
                </div>
                <Slider
                  value={deepThreshold}
                  onValueChange={setDeepThreshold}
                  min={0}
                  max={1}
                  step={0.01}
                />
                <div className="flex justify-between text-xs text-gray-400">
                  <span>0.00</span>
                  <span>0.50</span>
                  <span>1.00</span>
                </div>
                {thresholds && (
                  <p className="text-xs text-gray-400">
                    上次检索实际使用: {thresholds.deep.toFixed(2)}
                  </p>
                )}
              </div>

              {/* Middle Threshold */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-cyan-500" />
                  <span className="text-sm font-medium text-gray-700">中层阈值</span>
                  <span className="ml-auto font-mono text-sm font-bold text-cyan-600">
                    {middleThreshold[0].toFixed(2)}
                  </span>
                </div>
                <Slider
                  value={middleThreshold}
                  onValueChange={setMiddleThreshold}
                  min={0}
                  max={1}
                  step={0.01}
                />
                <div className="flex justify-between text-xs text-gray-400">
                  <span>0.00</span>
                  <span>0.50</span>
                  <span>1.00</span>
                </div>
                {thresholds && (
                  <p className="text-xs text-gray-400">
                    上次检索实际使用: {thresholds.middle.toFixed(2)}
                  </p>
                )}
              </div>

              {/* Shallow Threshold */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-violet-500" />
                  <span className="text-sm font-medium text-gray-700">浅层阈值</span>
                  <span className="ml-auto font-mono text-sm font-bold text-violet-600">
                    {shallowThreshold[0].toFixed(2)}
                  </span>
                </div>
                <Slider
                  value={shallowThreshold}
                  onValueChange={setShallowThreshold}
                  min={0}
                  max={1}
                  step={0.01}
                />
                <div className="flex justify-between text-xs text-gray-400">
                  <span>0.00</span>
                  <span>0.50</span>
                  <span>1.00</span>
                </div>
                {thresholds && (
                  <p className="text-xs text-gray-400">
                    上次检索实际使用: {thresholds.shallow.toFixed(2)}
                  </p>
                )}
              </div>
            </div>

            {/* Threshold Presets */}
            <div className="mt-4 flex items-center gap-2 border-t border-gray-100 pt-4">
              <span className="text-xs text-gray-500">快速预设:</span>
              <button
                onClick={() => { setDeepThreshold([0.30]); setMiddleThreshold([0.25]); setShallowThreshold([0.20]); }}
                className="rounded-md border border-gray-200 px-2.5 py-1 text-xs text-gray-600 hover:bg-gray-50"
              >
                默认 (0.30/0.25/0.20)
              </button>
              <button
                onClick={() => { setDeepThreshold([0.50]); setMiddleThreshold([0.40]); setShallowThreshold([0.30]); }}
                className="rounded-md border border-gray-200 px-2.5 py-1 text-xs text-gray-600 hover:bg-gray-50"
              >
                严格 (0.50/0.40/0.30)
              </button>
              <button
                onClick={() => { setDeepThreshold([0.15]); setMiddleThreshold([0.10]); setShallowThreshold([0.05]); }}
                className="rounded-md border border-gray-200 px-2.5 py-1 text-xs text-gray-600 hover:bg-gray-50"
              >
                宽松 (0.15/0.10/0.05)
              </button>
            </div>
          </div>
        )}

        {/* Results Funnel */}
        {searchQuery.data && (
          <div className="grid grid-cols-12 gap-6">
            {/* Layered Results */}
            <div className="col-span-7 space-y-4">
              {(["deep", "middle", "shallow"] as const).map((layer) => {
                const cfg = catConfig[layer];
                const results = groupedResults[layer];
                const passed =
                  layer === "deep"
                    ? searchQuery.data.deepPassed
                    : layer === "middle"
                    ? searchQuery.data.middlePassed
                    : searchQuery.data.shallowPassed;
                const target = layer === "deep" ? 4 : layer === "middle" ? 2 : 1;

                return (
                  <div
                    key={layer}
                    className={cn(
                      "rounded-xl border p-4",
                      cfg.border,
                      cfg.bg
                    )}
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${cfg.dot}`} />
                        <span className={`text-sm font-semibold ${cfg.color}`}>
                          {cfg.label}
                        </span>
                        <span className="rounded-full bg-white px-2 py-0.5 text-xs text-gray-500 shadow-sm">
                          目标: {target} | 通过阈值: {passed}
                        </span>
                      </div>
                    </div>
                    <div className="space-y-2">
                      {results.map((mem) => (
                        <ResultCard
                          key={mem.id}
                          memory={mem}
                          color={layer}
                          onClick={() => setSelectedMemory(mem.id)}
                        />
                      ))}
                      {results.length === 0 && (
                        <div className="rounded border border-dashed border-gray-300 bg-white/50 px-3 py-2 text-xs text-gray-400">
                          该层无记忆通过阈值 (≥{layer === "deep" ? deepThreshold[0] : layer === "middle" ? middleThreshold[0] : shallowThreshold[0]})
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Source Trace Panel */}
            <div className="col-span-5">
              <div className="sticky top-24 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-gray-500" />
                    <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-500">
                      原文溯源
                    </h3>
                  </div>
                  {selectedMemory && (
                    <button
                      onClick={() => setSelectedMemory(null)}
                      className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {selectedMemory && memoryDetail ? (
                  <div className="space-y-4">
                    <div>
                      <span className="text-xs font-medium text-gray-500">核心内容</span>
                      <p className="mt-1 text-sm leading-relaxed text-gray-700">
                        {memoryDetail.coreContent}
                      </p>
                    </div>
                    <div className="border-t border-gray-100 pt-4">
                      <span className="text-xs font-medium text-gray-500">完整原文</span>
                      <div className="mt-2 max-h-[300px] overflow-y-auto rounded-lg border border-gray-100 bg-gray-50 p-3">
                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-gray-600">
                          {memoryDetail.fullContent}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-gray-500">
                      <span>评分: {memoryDetail.memoryCoef}</span>
                      <span>召回: {memoryDetail.recallCount}次</span>
                      <span className={memoryDetail.memoryCat === "deep" ? "text-amber-600" : memoryDetail.memoryCat === "middle" ? "text-cyan-600" : "text-violet-600"}>
                        {memoryDetail.memoryCat === "deep" ? "深层" : memoryDetail.memoryCat === "middle" ? "中层" : "浅层"}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="py-12 text-center text-sm text-gray-400">
                    <BarChart3 className="mx-auto mb-2 h-8 w-8 text-gray-300" />
                    点击左侧记忆查看完整原文
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function ResultCard({
  memory,
  color,
  onClick,
}: {
  memory: { id: number; coreContent: string; memoryCat: string; memoryCoef: number; qdrantScore: number; recallCount: number };
  color: string;
  onClick: () => void;
}) {
  const colorMap: Record<string, { border: string; hover: string; score: string; text: string }> = {
    deep: { border: "border-amber-200", hover: "hover:border-amber-400", score: "text-amber-600", text: "text-gray-700" },
    middle: { border: "border-cyan-200", hover: "hover:border-cyan-400", score: "text-cyan-600", text: "text-gray-700" },
    shallow: { border: "border-violet-200", hover: "hover:border-violet-400", score: "text-violet-600", text: "text-gray-700" },
  };
  const c = colorMap[color] || colorMap.shallow;

  return (
    <button
      onClick={onClick}
      className={cn("w-full rounded-lg border bg-white p-3 text-left transition-all shadow-sm", c.border, c.hover)}
    >
      <div className="flex items-start justify-between gap-2">
        <p className={`flex-1 truncate text-sm ${c.text}`}>{memory.coreContent}</p>
        <ChevronRight className="h-4 w-4 flex-shrink-0 text-gray-300" />
      </div>
      <div className="mt-2 flex items-center gap-3">
        <span className={`font-mono text-xs font-bold ${c.score}`}>
          {(memory.qdrantScore * 100).toFixed(1)}%
        </span>
        <span className="text-xs text-gray-400">评分: {memory.memoryCoef}</span>
        <span className="text-xs text-gray-400">召回: {memory.recallCount}</span>
      </div>
    </button>
  );
}
