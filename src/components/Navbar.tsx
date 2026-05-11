import { Link, useLocation } from "react-router";
import {
  Brain,
  Database,
  Search,
  GitMerge,
  Activity,
  Table2,
} from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
  { path: "/", label: "全景视图", icon: Activity },
  { path: "/ingest", label: "记忆录入", icon: Database },
  { path: "/search", label: "记忆检索", icon: Search },
  { path: "/evolution", label: "进化控制台", icon: GitMerge },
  { path: "/table", label: "数据对照", icon: Table2 },
];

export function Navbar() {
  const location = useLocation();

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 h-16 border-b border-gray-200 bg-white/80 backdrop-blur-xl">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4">
        <div className="flex items-center gap-3">
          <Brain className="h-7 w-7 text-amber-500" />
          <span className="text-lg font-bold tracking-wide text-gray-900">
            NEXUS<span className="text-amber-500">MEMORY</span>
          </span>
        </div>
        <div className="flex items-center gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all duration-200",
                  isActive
                    ? "bg-gray-100 text-gray-900"
                    : "text-gray-500 hover:bg-gray-50 hover:text-gray-700"
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
