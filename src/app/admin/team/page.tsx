"use client";

import * as React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  UserX,
} from "lucide-react";
import { apiFetch } from "@/adapters/liveApiClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, SelectNative } from "@/components/ui/input";
import { useMounted } from "@/hooks/useMounted";
import { useLogisticsStore } from "@/stores/logisticsStore";

const ROLES = [
  "COMPANY_ADMIN",
  "OPERATIONS_MANAGER",
  "WAREHOUSE_MANAGER",
  "DISPATCHER",
  "AUDITOR",
] as const;

const ROLE_PERM_PREVIEW: Record<string, string[]> = {
  COMPANY_ADMIN: ["team.invite.non_owner", "team.suspend", "warehouses.manage", "fleet.manage", "shipments.write", "exceptions.approve", "audit.read"],
  OPERATIONS_MANAGER: ["shipments.write", "drivers.register", "exceptions.approve", "handovers.manage", "reports.export", "ai.read", "ai.simulate"],
  WAREHOUSE_MANAGER: ["shipments.write", "drivers.register", "handoff.confirm", "exceptions.approve"],
  DISPATCHER: ["shipments.write", "drivers.register", "challenges.issue", "lifecycle.operate"],
  AUDITOR: ["shipments.read", "reports.read", "audit.read", "ai.read"],
};

export default function TeamManagementPage() {
  const mounted = useMounted();
  const integrationMode = useLogisticsStore((s) => s.integrationMode);
  const warehousesStore = useLogisticsStore((s) => s.warehouses);
  const session = useLogisticsStore((s) => s.session);

  const [fullName, setFullName] = React.useState("");
  const [employeeId, setEmployeeId] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [mobile, setMobile] = React.useState("");
  const [department, setDepartment] = React.useState("Operations");
  const [designation, setDesignation] = React.useState("Dispatcher");
  const [role, setRole] = React.useState<string>("DISPATCHER");
  const [selectedWarehouses, setSelectedWarehouses] = React.useState<string[]>([]);
  const [canInviteStaff, setCanInviteStaff] = React.useState(false);
  const [statusFilter, setStatusFilter] = React.useState<string>("ALL");

  const [apiMembers, setApiMembers] = React.useState<Array<Record<string, unknown>>>([]);
  const [apiInvites, setApiInvites] = React.useState<Array<Record<string, unknown>>>([]);
  const [devEmails, setDevEmails] = React.useState<Array<{ id: string; to_email: string; subject: string; action_url?: string }>>([]);
  const [feedback, setFeedback] = React.useState("");

  // Local simulation fallback state when running without live FastAPI backend
  const [simInvites, setSimInvites] = React.useState<
    Array<{ id: string; fullName: string; employeeId: string; email: string; role: string; warehouses: string[]; status: string; createdAt: string }>
  >([]);

  const loadApi = React.useCallback(async () => {
    if (integrationMode !== "api") return;
    try {
      const [teamRes, inboxRes] = await Promise.all([
        apiFetch<{ members: Array<Record<string, unknown>>; invitations: Array<Record<string, unknown>> }>(
          statusFilter === "ALL" ? "/api/team/members" : `/api/team/members?status_filter=${statusFilter}`
        ),
        apiFetch<Array<{ id: string; to_email: string; subject: string; action_url?: string }>>("/api/auth/dev-inbox"),
      ]);
      setApiMembers(teamRes.members);
      setApiInvites(teamRes.invitations);
      setDevEmails(inboxRes);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Failed to load team from API");
    }
  }, [integrationMode, statusFilter]);

  React.useEffect(() => {
    if (integrationMode !== "api") return;
    let active = true;
    Promise.all([
      apiFetch<{ members: Array<Record<string, unknown>>; invitations: Array<Record<string, unknown>> }>(
        statusFilter === "ALL" ? "/api/team/members" : `/api/team/members?status_filter=${statusFilter}`
      ),
      apiFetch<Array<{ id: string; to_email: string; subject: string; action_url?: string }>>("/api/auth/dev-inbox"),
    ])
      .then(([teamRes, inboxRes]) => {
        if (!active) return;
        setApiMembers(teamRes.members);
        setApiInvites(teamRes.invitations);
        setDevEmails(inboxRes);
      })
      .catch((err) => {
        if (active) setFeedback(err instanceof Error ? err.message : "Failed to load team from API");
      });
    return () => {
      active = false;
    };
  }, [integrationMode, statusFilter]);

  if (!mounted) return null;

  const toggleWh = (id: string) => {
    setSelectedWarehouses((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback("");
    if (integrationMode === "api") {
      try {
        const res = await apiFetch<{ invitation_id: string; dev_action_url?: string }>("/api/team/invitations", {
          method: "POST",
          body: JSON.stringify({
            full_name: fullName,
            employee_id: employeeId,
            email,
            mobile: mobile || null,
            department,
            designation,
            role,
            allowed_warehouse_ids: selectedWarehouses,
            can_invite_staff: canInviteStaff,
          }),
        });
        setFeedback(`Invitation ${res.invitation_id} dispatched.${res.dev_action_url ? ` Link: ${res.dev_action_url}` : ""}`);
        setFullName("");
        setEmployeeId("");
        setEmail("");
        await loadApi();
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : "Invitation failed");
      }
    } else {
      setSimInvites((prev) => [
        {
          id: `inv_${Date.now()}`,
          fullName,
          employeeId,
          email,
          role,
          warehouses: selectedWarehouses,
          status: "PENDING",
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      setFeedback(`Simulated single-use invitation created for ${email}. Connect FastAPI (integrationMode="api") for server-enforced persistence.`);
      setFullName("");
      setEmployeeId("");
      setEmail("");
    }
  };

  const previewPerms = [
    ...(ROLE_PERM_PREVIEW[role] || []),
    ...(canInviteStaff && (role === "OPERATIONS_MANAGER" || role === "WAREHOUSE_MANAGER")
      ? ["team.invite.delegated_local"]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-[11px] font-semibold tracking-widest text-sky-400 uppercase">
            Organisation → Team Management
          </span>
          <h1 className="font-display text-3xl font-extrabold">
            Team, Roles &amp; Warehouse Scope
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Invite employees with least-privilege warehouse access, preview effective permissions, and revoke compromised sessions immediately.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/audit-logs">
            <Button variant="outline">Company Audit Logs</Button>
          </Link>
        </div>
      </div>

      {feedback && (
        <div className="rounded-2xl border border-sky-400/35 bg-sky-500/15 p-3.5 text-xs text-sky-100">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Add Employee Form + Live Effective Permissions Preview */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserPlus className="h-4.5 w-4.5 text-sky-400" />
              Add Employee &amp; Preview Permissions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleInvite} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <Input placeholder="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                <Input placeholder="Employee ID (e.g. EMP-104)" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} required />
              </div>
              <Input type="email" placeholder="Official Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              <div className="grid grid-cols-2 gap-2.5">
                <Input placeholder="Mobile (optional)" value={mobile} onChange={(e) => setMobile(e.target.value)} />
                <Input placeholder="Department" value={department} onChange={(e) => setDepartment(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <Input placeholder="Designation" value={designation} onChange={(e) => setDesignation(e.target.value)} />
                <SelectNative value={role} onChange={(e) => setRole(e.target.value)}>
                  {ROLES.map((r) => (
                    <option key={r} value={r}>{r.replace(/_/g, " ")}</option>
                  ))}
                </SelectNative>
              </div>

              <div>
                <div className="mb-1.5 font-semibold text-slate-300">Allowed Warehouses</div>
                <div className="flex flex-wrap gap-1.5">
                  {warehousesStore.map((w) => {
                    const active = selectedWarehouses.includes(w.id);
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => toggleWh(w.id)}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                          active
                            ? "border-sky-400 bg-sky-500/20 text-white"
                            : "border-white/15 bg-white/[0.04] text-slate-400"
                        }`}
                      >
                        {w.city} ({w.code})
                      </button>
                    );
                  })}
                </div>
              </div>

              {(role === "OPERATIONS_MANAGER" || role === "WAREHOUSE_MANAGER") && (
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={canInviteStaff}
                    onChange={(e) => setCanInviteStaff(e.target.checked)}
                  />
                  Delegate local staff invitation authority within assigned warehouses
                </label>
              )}

              {/* Effective Permissions Preview */}
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <div className="flex items-center gap-1.5 font-semibold text-sky-300">
                  <ShieldCheck className="h-3.5 w-3.5" /> Effective Permissions Preview
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {previewPerms.map((p) => (
                    <span key={p} className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] text-sky-200">
                      {p}
                    </span>
                  ))}
                </div>
              </div>

              <Button type="submit" variant="primary" className="w-full">
                Send Single-Use Activation Link
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Active Members, Invitations & Dev Email Inbox */}
        <div className="space-y-6 lg:col-span-7">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Directory &amp; Invitations</CardTitle>
              <div className="flex gap-1.5 text-xs">
                {["ALL", "ACTIVE", "PENDING", "SUSPENDED", "EXPIRED"].map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setStatusFilter(f)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      statusFilter === f
                        ? "bg-sky-500 text-white"
                        : "bg-white/[0.06] text-slate-400"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {integrationMode === "api" ? (
                <>
                  {apiMembers.map((m) => (
                    <div
                      key={String(m.id)}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-3"
                    >
                      <div>
                        <div className="font-semibold text-white">
                          {String(m.full_name)} ({String(m.employee_id)})
                        </div>
                        <div className="text-slate-400">
                          {String(m.email)} • {String(m.role)} • {String(m.status)}
                        </div>
                      </div>
                      <div className="flex gap-1.5">
                        {m.status === "ACTIVE" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              await apiFetch(`/api/team/members/${m.id}/status`, {
                                method: "PATCH",
                                body: JSON.stringify({ status: "SUSPENDED", reason: "Admin action" }),
                              });
                              await loadApi();
                            }}
                          >
                            <UserX className="h-3.5 w-3.5" /> Suspend
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              await apiFetch(`/api/team/members/${m.id}/status`, {
                                method: "PATCH",
                                body: JSON.stringify({ status: "ACTIVE", reason: "Reactivated" }),
                              });
                              await loadApi();
                            }}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Reactivate
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                  {apiInvites.map((inv) => (
                    <div
                      key={String(inv.id)}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/20 bg-amber-500/5 p-3"
                    >
                      <div>
                        <div className="font-semibold text-amber-200">
                          Invite: {String(inv.full_name)} ({String(inv.email)})
                        </div>
                        <div className="text-slate-400">
                          {String(inv.role)} • Status: {String(inv.status)}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          await apiFetch(`/api/team/invitations/${inv.id}/resend`, { method: "POST" });
                          await loadApi();
                        }}
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Resend
                      </Button>
                    </div>
                  ))}
                </>
              ) : (
                <>
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                    <div className="font-semibold text-white">{session?.name || "Nithish"}</div>
                    <div className="text-slate-400">{session?.email} • {session?.role} • ACTIVE (Demo Session)</div>
                  </div>
                  {simInvites.map((inv) => (
                    <div key={inv.id} className="rounded-xl border border-sky-400/25 bg-sky-500/10 p-3">
                      <div className="font-semibold text-sky-200">
                        {inv.fullName} ({inv.employeeId}) — {inv.role}
                      </div>
                      <div className="text-slate-300">{inv.email} • Status: {inv.status}</div>
                    </div>
                  ))}
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Mail className="h-4 w-4 text-sky-400" />
                Development Local Email Inbox
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {devEmails.length === 0 ? (
                <p className="text-slate-400">
                  No local emails logged in this view yet. Invitations sent in API mode appear here with single-use activation links.
                </p>
              ) : (
                devEmails.slice(0, 8).map((e) => (
                  <div key={e.id} className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                    <div className="font-semibold text-white">{e.subject}</div>
                    <div className="text-slate-400">To: {e.to_email}</div>
                    {e.action_url && (
                      <Link href={e.action_url} className="mt-1 inline-block font-mono text-sky-300 underline">
                        Open {e.action_url}
                      </Link>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
