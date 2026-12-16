"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { KeyRound, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useLogisticsStore } from "@/stores/logisticsStore";

export default function VerifyAdminOtpPage() {
  const router = useRouter();
  const verifyAuthMfa = useLogisticsStore((s) => s.verifyAuthMfa);
  const [code, setCode] = React.useState("482910");
  const [error, setError] = React.useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyAuthMfa(code)) {
      router.push("/admin/dashboard");
    } else {
      setError("Enter a 4 to 6 digit MFA code.");
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 dark:bg-[#090E1A]">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <KeyRound className="h-5 w-5 text-[#2563EB]" />
            Operator MFA Verification
          </CardTitle>
          <CardDescription>
            Demo MFA step (enter any 4–6 digit code such as 482910 to enter the Control Centre).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="font-mono text-center text-lg tracking-widest"
              maxLength={6}
            />
            {error && <p className="text-[#DC2626]">{error}</p>}
            <Button type="submit" variant="primary" size="lg" className="w-full">
              <ShieldCheck className="h-4 w-4" /> Verify & Open Dashboard
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
