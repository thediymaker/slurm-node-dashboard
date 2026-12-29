import { memo, useMemo } from "react";
import { CardHoverProps, GPUResources } from "@/types/types";
import { cn } from "@/lib/utils";
import { parseGPUResources } from "@/utils/gpu-parse";
import GPUResourcesDisplay from "./gpu-resource";

// The GRES resources grouped the way GPUResourcesDisplay shows them
const toGPUResources = (gres: string, gresUsed: string): GPUResources => {
  const { resources, isMIG } = parseGPUResources(gres, gresUsed);
  const sum = (key: "total" | "used" | "shardsTotal" | "shardsUsed") =>
    resources.reduce((total, r) => total + r[key], 0);

  if (sum("shardsTotal") > 0) {
    return {
      sliceType: "SHARD",
      slices: {
        total: { GPU: sum("total"), SHARD: sum("shardsTotal") },
        used: { GPU: sum("used"), SHARD: sum("shardsUsed") },
      },
    };
  }

  const present = resources.filter((r) => r.total > 0);
  return {
    sliceType: isMIG ? "MIG" : "NOSLICE",
    slices: {
      total: Object.fromEntries(present.map((r) => [r.type, r.total])),
      used: Object.fromEntries(present.map((r) => [r.type, r.used])),
    },
  };
};

interface HoverProps {
  nodeData: CardHoverProps["nodeData"];
  cpuLoad: number;
  // State label and the card's background class, for the dot
  stateLabel: string;
  stateClass: string;
}

const CardHover = memo(({ nodeData, cpuLoad, stateLabel, stateClass }: HoverProps) => {
  const gpuResources = useMemo(
    () => toGPUResources(nodeData.gres, nodeData.gres_used),
    [nodeData.gres, nodeData.gres_used]
  );
  const memUsedGB = (nodeData.alloc_memory / 1024).toFixed(1);
  const memTotalGB = (nodeData.real_memory / 1024).toFixed(1);
  const watts = nodeData.energy?.current_watts?.number ?? 0;
  const chips = [...(nodeData.partitions ?? []), ...(nodeData.features ?? [])];

  return (
    <div className="flex flex-col gap-2.5 text-xs">
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono text-sm font-semibold">{nodeData.hostname}</span>
        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
          <span className={cn("h-2 w-2 rounded-full", stateClass)} />
          {stateLabel}
        </span>
      </div>

      <div className="flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
        <span>
          <span className="text-muted-foreground">CPU </span>
          {nodeData.alloc_cpus}/{nodeData.cpus}
        </span>
        <span>
          <span className="text-muted-foreground">Mem </span>
          {memUsedGB}/{memTotalGB} GB
        </span>
        <span>
          <span className="text-muted-foreground">Load </span>
          {Math.round(cpuLoad * 100)}%
        </span>
        {watts > 0 && (
          <span>
            <span className="text-muted-foreground">Power </span>
            {watts} W
          </span>
        )}
      </div>

      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {chips.map((chip, i) => (
            <span key={`${chip}-${i}`} className="rounded border px-1.5 py-0.5 text-[10px] text-muted-foreground">
              {chip}
            </span>
          ))}
        </div>
      )}

      {nodeData.gres && (
        <div className="border-t pt-2">
          <GPUResourcesDisplay gpuResources={gpuResources} hostname={nodeData.hostname} nodeData={nodeData} />
        </div>
      )}

      {nodeData.reason && (
        <div className="rounded-md border border-yellow-500/30 bg-yellow-500/10 px-2 py-1.5 text-yellow-800 dark:text-yellow-200">
          {nodeData.reason}
        </div>
      )}
    </div>
  );
});
CardHover.displayName = "CardHover";

export default CardHover;
