import { useRef, useEffect, useCallback } from "react";
import { trpc } from "@/providers/trpc";

interface MemoryNebulaProps {
  agentId: string;
}

interface Node {
  x: number;
  y: number;
  vx: number;
  vy: number;
  cat: string;
  coef: number;
  id: number;
  coreContent: string;
}

const CAT_COLORS: Record<string, { r: number; g: number; b: number }> = {
  deep: { r: 245, g: 158, b: 11 },
  middle: { r: 6, g: 182, b: 212 },
  shallow: { r: 139, g: 92, b: 246 },
};

export function MemoryNebula({ agentId }: MemoryNebulaProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nodesRef = useRef<Node[]>([]);
  const mouseRef = useRef({ x: 0, y: 0 });
  const animRef = useRef<number>(0);
  const tooltipRef = useRef<{ show: boolean; x: number; y: number; text: string }>({
    show: false, x: 0, y: 0, text: "",
  });

  const { data: memories } = trpc.memory.list.useQuery({
    agentId,
    limit: 100,
  });

  useEffect(() => {
    if (!memories || memories.length === 0) return;
    const nodes: Node[] = memories.map((mem, i) => ({
      x: Math.cos((i / memories.length) * Math.PI * 2) * 200 + 400,
      y: Math.sin((i / memories.length) * Math.PI * 2) * 200 + 300,
      vx: 0,
      vy: 0,
      cat: mem.memoryCat,
      coef: mem.memoryCoef,
      id: mem.id,
      coreContent: mem.coreContent.slice(0, 30) + "...",
    }));
    nodesRef.current = nodes;
  }, [memories]);

  const animate = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const nodes = nodesRef.current;

    ctx.clearRect(0, 0, w, h);

    // Background grid
    ctx.strokeStyle = "rgba(0,0,0,0.04)";
    ctx.lineWidth = 1;
    const gridSize = 40;
    for (let x = 0; x < w; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const centerX = w / 2;
    const centerY = h / 2;

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      node.vx += (centerX - node.x) * 0.0003;
      node.vy += (centerY - node.y) * 0.0003;

      for (let j = i + 1; j < nodes.length; j++) {
        const other = nodes[j];
        const dx = node.x - other.x;
        const dy = node.y - other.y;
        const dist = Math.sqrt(dx * dx + dy * dy) + 1;
        const force = 2000 / (dist * dist);
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        node.vx += fx;
        node.vy += fy;
        other.vx -= fx;
        other.vy -= fy;

        if (dist < 150) {
          const alpha = 1 - dist / 150;
          ctx.strokeStyle = `rgba(0,0,0,${alpha * 0.08})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(node.x, node.y);
          ctx.lineTo(other.x, other.y);
          ctx.stroke();
        }
      }

      node.vx *= 0.95;
      node.vy *= 0.95;
      node.x += node.vx;
      node.y += node.vy;

      node.x = Math.max(20, Math.min(w - 20, node.x));
      node.y = Math.max(20, Math.min(h - 20, node.y));
    }

    for (const node of nodes) {
      const color = CAT_COLORS[node.cat] || CAT_COLORS.shallow;
      const radius = node.cat === "deep" ? 12 : node.cat === "middle" ? 8 : 5;
      const glow = node.coef / 100;

      const gradient = ctx.createRadialGradient(
        node.x, node.y, 0,
        node.x, node.y, radius * (2 + glow * 2)
      );
      gradient.addColorStop(0, `rgba(${color.r},${color.g},${color.b},${0.6 * glow})`);
      gradient.addColorStop(1, `rgba(${color.r},${color.g},${color.b},0)`);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(node.x, node.y, radius * (2 + glow * 2), 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(${color.r},${color.g},${color.b},1)`;
      ctx.beginPath();
      ctx.arc(node.x, node.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    const tooltip = tooltipRef.current;
    if (tooltip.show && tooltip.text) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
      ctx.strokeStyle = "rgba(0,0,0,0.1)";
      ctx.lineWidth = 1;
      const tw = Math.min(ctx.measureText(tooltip.text).width + 20, 280);
      const th = 30;
      const tx = Math.min(tooltip.x, w - tw - 10);
      const ty = tooltip.y - th - 10;
      ctx.beginPath();
      ctx.roundRect(tx, ty, tw, th, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#374151";
      ctx.font = "12px sans-serif";
      ctx.fillText(tooltip.text.slice(0, 40), tx + 10, ty + 20);
    }

    animRef.current = requestAnimationFrame(animate);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = canvas.offsetWidth * 2;
    canvas.height = canvas.offsetHeight * 2;
    const ctx = canvas.getContext("2d");
    if (ctx) ctx.scale(2, 2);

    animRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animRef.current);
  }, [animate]);

  const handleMouseMove = (e: React.MouseEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    mouseRef.current = { x, y };

    const nodes = nodesRef.current;
    let found = false;
    for (const node of nodes) {
      const dx = x - node.x;
      const dy = y - node.y;
      if (dx * dx + dy * dy < 225) {
        tooltipRef.current = { show: true, x, y, text: node.coreContent };
        found = true;
        break;
      }
    }
    if (!found) {
      tooltipRef.current.show = false;
    }
  };

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-gray-500">
        记忆分布星云图
      </h3>
      <canvas
        ref={canvasRef}
        onMouseMove={handleMouseMove}
        className="h-[400px] w-full cursor-crosshair rounded-lg bg-gray-50"
      />
      <div className="mt-3 flex items-center justify-center gap-6">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-amber-500" />
          <span className="text-xs text-gray-500">深层</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-cyan-500" />
          <span className="text-xs text-gray-500">中层</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-violet-500" />
          <span className="text-xs text-gray-500">浅层</span>
        </div>
      </div>
    </div>
  );
}
