import { useState } from "react";
import { Bot, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";

interface AgentSelectorProps {
  agentId: string;
  onAgentChange: (id: string) => void;
}

export function AgentSelector({ agentId, onAgentChange }: AgentSelectorProps) {
  const [newAgent, setNewAgent] = useState("");
  const [isAdding, setIsAdding] = useState(false);

  return (
    <div className="flex items-center gap-3">
      <Bot className="h-5 w-5 text-cyan-600" />
      {isAdding ? (
        <div className="flex items-center gap-2">
          <Input
            value={newAgent}
            onChange={(e) => setNewAgent(e.target.value)}
            placeholder="输入Agent ID"
            className="h-8 w-48 border-gray-200 bg-white text-gray-900 placeholder:text-gray-400"
            onKeyDown={(e) => {
              if (e.key === "Enter" && newAgent.trim()) {
                onAgentChange(newAgent.trim());
                setIsAdding(false);
                setNewAgent("");
              }
            }}
            autoFocus
          />
          <button
            onClick={() => {
              if (newAgent.trim()) {
                onAgentChange(newAgent.trim());
                setIsAdding(false);
                setNewAgent("");
              }
            }}
            className="rounded-lg p-1.5 text-cyan-600 hover:bg-cyan-50"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <button
          onClick={() => setIsAdding(true)}
          className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-700 shadow-sm transition-colors hover:border-gray-300 hover:bg-gray-50"
        >
          {agentId || "选择Agent"}
        </button>
      )}
    </div>
  );
}
