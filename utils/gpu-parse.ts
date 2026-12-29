import { GPUResource } from "@/types/types";

// MIG slice types carry their profile, e.g. 1g.5gb or a100_3g.20gb
export const isMigType = (type: string) => type.includes("g.");

export const parseGPUResources = (
  gres: string | null,
  gresUsed: string
): { resources: GPUResource[]; gpuUsed: number; gpuTotal: number; isMIG: boolean } => {
  const resources: GPUResource[] = [];
  let isMIG = false;

  const addResource = (
    type: string,
    gpuTotal: number,
    gpuUsed: number,
    shardTotal: number = 0,
    shardUsed: number = 0
  ) => {
    const resource = resources.find((r) => r.type === type);
    if (resource) {
      // If this resource already exists, only add the new totals
      resource.total += gpuTotal;
      resource.used += gpuUsed;
      resource.shardsTotal = Math.max(resource.shardsTotal, shardTotal);
      resource.shardsUsed += shardUsed;
    } else {
      // If this is a new resource, add it
      resources.push({
        type,
        total: gpuTotal,
        used: gpuUsed,
        shardsTotal: shardTotal,
        shardsUsed: shardUsed,
      });
    }
  };

  const parseGRES = (gresString: string | null, isUsed: boolean) => {
    if (!gresString) return;

    // name[:type][:no_consume]:count, then (S:sockets), (IDX:gpus) or shard
    // details. Untyped GRES has no type, or (null) in older Slurm releases.
    const regex = /(?:^|,)\s*(gpu|shard)(?::(\(null\)|[^:,()\s]+))?(?::no_consume)?:(\d+)(?=[(,\s]|$)/g;
    let match;
    while ((match = regex.exec(gresString)) !== null) {
      const [, type, gpuType, valueStr] = match;
      const value = parseInt(valueStr, 10);

      if (type === "gpu" && gpuType && isMigType(gpuType)) {
        isMIG = true;
      }

      // Untyped GPUs and their shards share one entry
      const resourceType = !gpuType || gpuType === "(null)" ? "GPU" : gpuType;

      if (type === "shard") {
        const shardTotal = value;
        const shardUsed = isUsed ? shardTotal : 0;
        addResource(resourceType, 0, 0, shardTotal, shardUsed);
      } else {
        addResource(resourceType, isUsed ? 0 : value, isUsed ? value : 0);
      }
    }
  };

  parseGRES(gres, false);
  parseGRES(gresUsed, true);

  let gpuTotal = 0;
  let gpuUsed = 0;
  let gpuUtilizationPercentage = 0;

  resources.forEach((resource) => {
    gpuTotal += resource.total;

    // Only perform shard calculations if shards exist
    if (resource.shardsTotal > 0) {
      const shardsPerGPU =
        resource.total > 0 ? resource.shardsTotal / resource.total : 0;

      // Calculate remaining shards after full GPU usage
      const remainingShardsTotal =
        resource.shardsTotal - resource.used * shardsPerGPU;
      const remainingShardsUsed = Math.min(
        resource.shardsUsed,
        remainingShardsTotal
      );

      const adjustedGpuUsed =
        resource.used +
        (shardsPerGPU > 0 ? remainingShardsUsed / shardsPerGPU : 0);
      gpuUsed += adjustedGpuUsed;

      gpuUtilizationPercentage += (adjustedGpuUsed / resource.total) * 100;
    } else {
      // Handle non-shard cases
      gpuUsed += resource.used;
      gpuUtilizationPercentage += (resource.used / resource.total) * 100;
    }
  });

  return { resources, gpuUsed, gpuTotal, isMIG };
};
