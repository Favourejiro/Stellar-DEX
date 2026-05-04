"use client";

interface Hop {
  poolId: string;
  poolType: string;
  assetIn: string;
  assetOut: string;
}

interface Props {
  hops: Hop[];
  routeLabel: string;
}

export function RouteVisualizer({ hops, routeLabel }: Props) {
  if (!hops.length) return null;

  return (
    <div className="mt-3 rounded-lg bg-gray-900 border border-gray-800 p-3 text-xs">
      <p className="text-gray-400 mb-2">Route</p>
      <div className="flex items-center gap-1 flex-wrap">
        {hops.map((hop, i) => (
          <span key={hop.poolId} className="flex items-center gap-1">
            <span className="bg-gray-800 rounded px-2 py-0.5 text-gray-200">
              {hop.assetIn}
            </span>
            <span className="text-gray-500 text-[10px]">
              via{" "}
              <span
                className={
                  hop.poolType === "sdex"
                    ? "text-blue-400"
                    : "text-purple-400"
                }
              >
                {hop.poolId.split(":")[0].toUpperCase()}
              </span>
            </span>
            {i === hops.length - 1 && (
              <>
                <span className="text-gray-500">→</span>
                <span className="bg-gray-800 rounded px-2 py-0.5 text-gray-200">
                  {hop.assetOut}
                </span>
              </>
            )}
          </span>
        ))}
      </div>
      <p className="mt-1 text-gray-500">{routeLabel}</p>
    </div>
  );
}
