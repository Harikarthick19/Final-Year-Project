"use client";

import * as React from "react";
import { ShieldCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useMounted } from "@/hooks/useMounted";
import { formatDateTime } from "@/lib/utils";
import { useLogisticsStore } from "@/stores/logisticsStore";

export default function AuditLogsPage() {
  const mounted = useMounted();
  const auditLogs = useLogisticsStore((s) => s.auditLogs);
  const [search, setSearch] = React.useState("");

  if (!mounted) return null;

  const filtered = auditLogs.filter((l) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      l.action.toLowerCase().includes(q) ||
      l.actorName.toLowerCase().includes(q) ||
      l.entityId.toLowerCase().includes(q) ||
      l.summary.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#101828] dark:text-white">
            Security & Operational Audit Logs
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Immutable trail of authentication events, shipment creation, OTP verifications, and driver handover authorizations.
          </p>
        </div>
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter audit logs..."
          className="w-64"
        />
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <ShieldCheck className="h-4 w-4 text-[#059669]" />
            Audit Events ({filtered.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-y border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:border-slate-800 dark:bg-slate-900">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor & Role</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                {filtered.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-3 tabular-nums text-[#64748B]">
                      {formatDateTime(log.timestamp)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{log.actorName}</div>
                      <div className="text-[10px] text-[#64748B]">{log.actorRole}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] font-semibold text-[#2563EB]">
                      {log.action}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px]">
                      {log.entityType}: {log.entityId}
                    </td>
                    <td className="px-4 py-3 text-[#64748B]">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
