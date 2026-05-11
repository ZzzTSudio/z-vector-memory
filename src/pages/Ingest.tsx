import { useState, useCallback } from "react";
import { Navbar } from "@/components/Navbar";
import { AgentSelector } from "@/components/memory/AgentSelector";
import { trpc } from "@/providers/trpc";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { Sparkles, Database, ArrowRight, Loader2, CheckCircle, Merge } from "lucide-react";

export default function Ingest() {
  const [agentId, setAgentId] = useState("default-agent");
  const [rawText, setRawText] = useState("");
  const [initialWeight, setInitialWeight] = useState([50]);
  const [result, setResult] = useState<{ memoryId: number; coreContent: string; memoryCat: string; memoryCoef: number; merged?: boolean } | null>(null);

  const utils = trpc.useUtils();
  const writeMutation = trpc.memory.write.useMutation({
    onSuccess: (data) => {
      setResult(data);
      utils.memory.list.invalidate({ agentId });
      utils.memory.stats.invalidate({ agentId });
    },
  });

  const handleSubmit = useCallback(() => {
    if (!rawText.trim()) return;
    setResult(null);
    writeMutation.mutate({ agentId, rawText: rawText.trim(), initialWeight: initialWeight[0] });
  }, [rawText, agentId, initialWeight, writeMutation]);

  const catColor = (cat: string) => {
    if (cat === "deep") return "text-amber-700 border-amber-200 bg-amber-50";
    if (cat === "middle") return "text-cyan-700 border-cyan-200 bg-cyan-50";
    return "text-violet-700 border-violet-200 bg-violet-50";
  };

  const catLabel = (cat: string) => {
    if (cat === "deep") return "深层记忆";
    if (cat === "middle") return "中层记忆";
    return "浅层记忆";
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pt-24 pb-12">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">记忆录入与提炼</h1>
            <p className="mt-1 text-sm text-gray-500">将原始文本提炼为核心记忆，注入Agent的记忆库</p>
          </div>
          <AgentSelector agentId={agentId} onAgentChange={setAgentId} />
        </div>

        <div className="grid grid-cols-2 gap-6">
          {/* Left: Raw Input */}
          <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center gap-2">
              <Database className="h-4 w-4 text-cyan-600" />
              <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-500">原始输入</h3>
            </div>
            <Textarea
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="输入需要记忆的原始文本内容..."
              className="min-h-[300px] resize-none border-gray-200 bg-gray-50/50 text-gray-900 placeholder:text-gray-400 focus:border-cyan-400 focus:ring-cyan-400/20"
            />
            <div className="mt-4 rounded-lg border border-cyan-200 bg-cyan-50 p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-cyan-700">初始权重 ({initialWeight[0]})</span>
                <span className="text-xs text-gray-500">
                  {initialWeight[0] >= 75 ? "深层" : initialWeight[0] >= 40 ? "中层" : "浅层"}
                </span>
              </div>
              <Slider value={initialWeight} onValueChange={setInitialWeight} min={0} max={100} step={1} className="w-full" />
              <div className="mt-2 flex justify-between text-xs text-gray-400">
                <span>0</span><span>50</span><span>100</span>
              </div>
            </div>
          </div>

          {/* Right: Result */}
          <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-500" />
              <h3 className="text-sm font-semibold uppercase tracking-wider text-gray-500">提炼结果</h3>
            </div>

            {!result && !writeMutation.isPending && (
              <div className="flex min-h-[300px] items-center justify-center text-sm text-gray-400">在左侧输入文本并点击固化记忆</div>
            )}

            {writeMutation.isPending && (
              <div className="flex min-h-[300px] flex-col items-center justify-center gap-3">
                <Loader2 className="h-8 w-8 animate-spin text-amber-500" />
                <div className="text-center">
                  <p className="text-sm text-gray-700">正在提炼核心内容...</p>
                  <p className="mt-1 text-xs text-gray-400">LLM 提炼 → Embedding → 向量存储</p>
                </div>
              </div>
            )}

            {result && (
              <div className="space-y-4">
                <div className={cn("rounded-lg border p-4", catColor(result.memoryCat))}>
                  <div className="flex items-center gap-2 mb-2">
                    {result.merged ? <Merge className="h-4 w-4" /> : <CheckCircle className="h-4 w-4" />}
                    <span className="text-sm font-semibold">{result.merged ? "记忆已合并" : "记忆已固化"}</span>
                    <span className="ml-auto font-mono text-xs opacity-60">#{result.memoryId}</span>
                  </div>
                  <p className="text-sm leading-relaxed">{result.coreContent}</p>
                  <div className="mt-3 flex items-center gap-4">
                    <span className="text-xs font-medium">{catLabel(result.memoryCat)}</span>
                    <span className="text-xs opacity-60">评分: {result.memoryCoef}</span>
                  </div>
                </div>

                <div className="rounded-lg border border-gray-100 bg-gray-50 p-4">
                  <h4 className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-400">数据流向</h4>
                  <div className="flex items-center gap-2 text-xs flex-wrap">
                    <span className="rounded bg-white px-2 py-1 text-gray-500 shadow-sm border border-gray-100">原始文本</span>
                    <ArrowRight className="h-3 w-3 text-gray-300" />
                    <span className="rounded bg-amber-50 px-2 py-1 text-amber-700 border border-amber-100">LLM 提炼</span>
                    <ArrowRight className="h-3 w-3 text-gray-300" />
                    <span className="rounded bg-cyan-50 px-2 py-1 text-cyan-700 border border-cyan-100">Embedding</span>
                    <ArrowRight className="h-3 w-3 text-gray-300" />
                    <span className="rounded bg-violet-50 px-2 py-1 text-violet-700 border border-violet-100">Qdrant + MySQL</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex justify-center">
          <Button
            onClick={handleSubmit}
            disabled={!rawText.trim() || writeMutation.isPending}
            className="h-12 px-8 bg-gray-900 text-white font-semibold hover:bg-gray-800 disabled:opacity-50"
          >
            {writeMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
            {writeMutation.isPending ? "处理中..." : "固化记忆"}
          </Button>
        </div>
      </main>
    </div>
  );
}
