"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { CheckCircle2, KeyRound, Lock, ShieldCheck, Truck } from "lucide-react";
import { apiFetch } from "@/adapters/liveApiClient";
import { SpatialBackdrop } from "@/components/layout/SpatialBackdrop";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface InviteMeta {
  id: string;
  organization_name: string;
  email: string;
  full_name: string;
  employee_id: string;
  role: string;
  allowed_warehouse_ids: string[];
  already_registered: boolean;
  expires_at: string;
  suggested_mfa_secret: string;
  mfa_provisioning_uri: string;
}

export default function AcceptInvitationPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const [invite, setInvite] = React.useState<InviteMeta | null>(null);
  const [error, setError] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [enableMfa, setEnableMfa] = React.useState(true);
  const [acceptedSecret, setAcceptedSecret] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiFetch<InviteMeta>(`/api/auth/invitations/${params.token}`)
      .then(setInvite)
      .catch((err) => setError(err instanceof Error ? err.message : "Invalid invitation"));
  }, [params.token]);

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const res = await apiFetch<{ ok: boolean; mfa_secret?: string | null }>(
        `/api/auth/invitations/${params.token}/accept`,
        {
          method: "POST",
          body: JSON.stringify({ password, enable_mfa: enableMfa }),
        }
      );
      setAcceptedSecret(res.mfa_secret || "Enabled");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to accept invitation");
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-10">
      <SpatialBackdrop />
      <Card className="w-full max-w-lg">
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#0071E3] to-[#38BDF8] text-white">
              <Truck className="h-4.5 w-4.5" />
            </div>
            <CardTitle>LogiCore Account Activation</CardTitle>
          </div>
          <CardDescription>
            Single-use expiring invitation. Choose your private password and enrol in MFA.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 p-3 text-xs text-rose-300">
              {error}
            </div>
          )}

          {acceptedSecret ? (
            <div className="space-y-4 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-4 text-sm">
              <div className="flex items-center gap-2 font-semibold text-emerald-300">
                <CheckCircle2 className="h-5 w-5" /> Account Activated
              </div>
              <p className="text-xs text-slate-200">
                Your membership is now active. Save your TOTP authenticator secret before signing in:
              </p>
              <code className="block rounded-xl bg-black/40 p-3 font-mono text-xs text-sky-300">
                {acceptedSecret}
              </code>
              <Button variant="primary" className="w-full" onClick={() => router.push("/login")}>
                Proceed to Sign In
              </Button>
            </div>
          ) : invite ? (
            <form onSubmit={handleAccept} className="space-y-4 text-sm">
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-xs space-y-1">
                <div><strong>Company:</strong> {invite.organization_name}</div>
                <div><strong>Name:</strong> {invite.full_name} ({invite.employee_id})</div>
                <div><strong>Email:</strong> {invite.email}</div>
                <div><strong>Assigned Role:</strong> {invite.role}</div>
                <div>
                  <strong>Warehouse Scope:</strong>{" "}
                  {invite.allowed_warehouse_ids.length > 0
                    ? invite.allowed_warehouse_ids.join(", ")
                    : "All company warehouses"}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium">
                  {invite.already_registered ? "Verify Existing Account Password" : "Choose Private Password (min 8 chars)"}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    type="password"
                    minLength={8}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={enableMfa}
                  onChange={(e) => setEnableMfa(e.target.checked)}
                />
                <KeyRound className="h-3.5 w-3.5 text-sky-400" />
                Enrol in TOTP Multi-Factor Authentication (recommended)
              </label>

              <Button type="submit" variant="primary" className="w-full">
                <ShieldCheck className="h-4 w-4" /> Activate Membership
              </Button>
            </form>
          ) : !error ? (
            <p className="text-xs text-slate-400">Validating invitation link...</p>
          ) : (
            <Link href="/login" className="block text-center text-xs text-sky-400 hover:underline">
              Return to Sign In
            </Link>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
