"use client";

import * as React from "react";
import type { OfflineTargetDoc } from "@/types/offline";
import { useOfflineSync } from "@/features/offline/hooks/use-offline-sync";
import { Target } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function SrTargetsCard() {
  const { db, user, isReady } = useOfflineSync();
  const [targets, setTargets] = React.useState<OfflineTargetDoc[]>([]);

  React.useEffect(() => {
    if (!db || !isReady) return;
    const sub = db.targets
      .find({ selector: { srId: user.id, isDeleted: false } })
      .$.subscribe((docs) => {
        setTargets(docs.map((d) => d.toJSON() as OfflineTargetDoc));
      });
    return () => sub.unsubscribe();
  }, [db, isReady, user.id]);

  if (targets.length === 0) return null;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
          <Target className="w-3.5 h-3.5 text-blue-400" />
          My Assigned Targets ({targets.length})
        </h3>
        <span className="text-[10px] text-slate-500">Server-authoritative snapshot</span>
      </div>
      <div className="space-y-2">
        {targets.map((t) => {
          const pct = Math.min(100, t.achievementPercentage || 0);
          return (
            <div key={t.targetId} className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-white">{t.targetName}</div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    {t.periodStart} → {t.periodEnd}
                  </div>
                </div>
                <Badge variant="outline" className="text-[10px]">{t.status}</Badge>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">
                  {t.achievedValue.toLocaleString()} / {t.targetValue.toLocaleString()} {t.unit}
                </span>
                <span className="font-bold text-blue-400">{t.achievementPercentage.toFixed(1)}%</span>
              </div>
              <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-blue-500 rounded-full" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
