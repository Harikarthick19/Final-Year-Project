"use client";

import * as React from "react";
import Link from "next/link";
import { Building2, Plus, Shield, ShieldAlert } from "lucide-react";
import { apiFetch } from "@/adapters/liveApiClient";
import { SpatialBackdrop } from "@/components/layout/SpatialBackdrop";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface PlatformOverview {
  operator: string;
  organizations: Array<{
    id: string;
    name: string;
    slug: string;
    region: string;
    subscription_tier: string;
    subscription_status: string;
    active: boolean;
  }>;
  usage: {
    total_organizations: number;
    active_organizations: number;
    total_memberships: number;
    active_sessions: number;
  };
  system_health: { api_status: string; database: string; environment: string };
}

export default function PlatformOperatorPage() {
  const [data, setData] = React.useState<PlatformOverview | null>(null);
  const [auditLogs, setAuditLogs] = React.useState<Array<{ id: string; action: string; summary: string; created_at: string }>>([]);
  const [error, setError] = React.useState("");
  const [name, setName] = React.useState("");
  const [slug, setSlug] = React.useState("");
  const [ownerName, setOwnerName] = React.useState("");
  const [ownerEmail, setOwnerEmail] = React.useState("");
  const [lastInviteUrl, setLastInviteUrl] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      const [ov, logs] = await Promise.all([
        apiFetch<PlatformOverview>("/api/platform/overview"),
        apiFetch<Array<{ id: string; action: string; summary: string; created_at: string }>>("/api/platform/audit-logs"),
      ]);
      setData(ov);
      setAuditLogs(logs);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in as Platform Super Admin to view this console.");
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<PlatformOverview>("/api/platform/overview"),
      apiFetch<Array<{ id: string; action: string; summary: string; created_at: string }>>("/api/platform/audit-logs"),
    ])
      .then(([ov, logs]) => {
        if (!active) return;
        setData(ov);
        setAuditLogs(logs);
        setError("");
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Sign in as Platform Super Admin to view this console.");
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const res = await apiFetch<{ owner_invitation: { dev_action_url?: string } }>("/api/platform/organizations", {
        method: "POST",
        body: JSON.stringify({
          name,
          slug,
          owner_name: ownerName,
          owner_email: ownerEmail,
        }),
      });
      setLastInviteUrl(res.owner_invitation.dev_action_url || null);
      setName("");
      setSlug("");
      setOwnerName("");
      setOwnerEmail("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create company");
    }
  };

  const toggleOrg = async (org: PlatformOverview["organizations"][number]) => {
    await apiFetch(`/api/platform/organizations/${org.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        subscription_tier: org.subscription_tier,
        subscription_status: org.active ? "SUSPENDED" : "ACTIVE",
        active: !org.active,
      }),
    });
    await load();
  };

  return (
    <div className="relative min-h-screen px-4 py-8 sm:px-8">
      <SpatialBackdrop />
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-[11px] font-semibold tracking-widest text-sky-400 uppercase">
              LogiCore Platform Operator Console
            </span>
            <h1 className="font-display text-3xl font-bold">
              Multi-Tenant Organizations &amp; Governance
            </h1>
            <p className="text-xs text-slate-400">
              Platform operators manage companies, owner invitations, subscriptions, and platform health — with zero routine access to tenant cargo, GPS, or employee PII.
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/login">
              <Button variant="outline">Switch Account</Button>
            </Link>
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-amber-400/35 bg-amber-500/15 p-4 text-xs text-amber-200">
            <ShieldAlert className="mb-1 inline h-4 w-4 mr-1.5" />
            {error}
          </div>
        )}

        {data && (
          <>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <Card className="p-4">
                <div className="text-xs text-slate-400">Organizations</div>
                <div className="mt-1 font-display text-2xl font-bold">{data.usage.total_organizations}</div>
              </Card>
              <Card className="p-4">
                <div className="text-xs text-slate-400">Active Companies</div>
                <div className="mt-1 font-display text-2xl font-bold text-emerald-400">{data.usage.active_organizations}</div>
              </Card>
              <Card className="p-4">
                <div className="text-xs text-slate-400">Total Memberships</div>
                <div className="mt-1 font-display text-2xl font-bold">{data.usage.total_memberships}</div>
              </Card>
              <Card className="p-4">
                <div className="text-xs text-slate-400">System Health</div>
                <div className="mt-1 font-display text-lg font-bold text-sky-400">{data.system_health.api_status}</div>
              </Card>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Plus className="h-4 w-4 text-sky-400" />
                    Provision Company &amp; Invite Owner
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleCreateOrg} className="space-y-3 text-xs">
                    <Input placeholder="Company Name" value={name} onChange={(e) => setName(e.target.value)} required />
                    <Input placeholder="Company Slug (e.g. kaveri-cargo)" value={slug} onChange={(e) => setSlug(e.target.value)} required />
                    <Input placeholder="Owner Full Name" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required />
                    <Input type="email" placeholder="Owner Official Email" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} required />
                    <Button type="submit" variant="primary" className="w-full">
                      Create Company &amp; Send Owner Invite
                    </Button>
                  </form>
                  {lastInviteUrl && (
                    <div className="mt-4 rounded-xl border border-sky-400/35 bg-sky-500/15 p-3 text-xs">
                      <div className="font-semibold text-sky-300">Dev Owner Activation Link:</div>
                      <Link href={lastInviteUrl} className="mt-1 block break-all font-mono text-white underline">
                        {lastInviteUrl}
                      </Link>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="lg:col-span-7">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Building2 className="h-4 w-4 text-sky-400" />
                    Registered Companies
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5 text-xs">
                  {data.organizations.map((org) => (
                    <div
                      key={org.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3"
                    >
                      <div>
                        <div className="font-semibold text-white">{org.name}</div>
                        <div className="text-slate-400">
                          {org.slug} • {org.subscription_tier} • {org.active ? "Active" : "Suspended"}
                        </div>
                      </div>
                      <Button variant="outline" size="sm" onClick={() => toggleOrg(org)}>
                        {org.active ? "Suspend" : "Reactivate"}
                      </Button>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Shield className="h-4 w-4 text-emerald-400" />
                  Platform Audit Trail
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {auditLogs.map((l) => (
                  <div key={l.id} className="flex items-center justify-between rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2">
                    <div>
                      <span className="font-mono text-sky-300">{l.action}</span> — {l.summary}
                    </div>
                    <span className="text-slate-400">{new Date(l.created_at).toLocaleString()}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
