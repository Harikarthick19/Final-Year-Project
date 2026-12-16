"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, SelectNative } from "@/components/ui/input";
import { BRAND_CONFIG } from "@/config/brand";
import { useLogisticsStore } from "@/stores/logisticsStore";
import type { UserRole } from "@/types/logistics";

export default function LoginPage() {
  const router = useRouter();
  const login = useLogisticsStore((s) => s.login);

  const [email, setEmail] = React.useState("priya.natarajan@sarbajira.example");
  const [name, setName] = React.useState("Priya Natarajan");
  const [role, setRole] = React.useState<UserRole>("OPERATIONS_MANAGER");
  const [password, setPassword] = React.useState("••••••••••••");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    login({ email, name, role });
    router.push("/verify-otp");
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F5F7] px-4 dark:bg-[#101114]">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1D1D1F] text-white dark:bg-[#409CFF] dark:text-[#101114]">
              <Truck className="h-4.5 w-4.5" />
            </div>
            <span className="font-display text-base font-bold">
              {BRAND_CONFIG.productName}
            </span>
          </div>
          <CardTitle className="text-2xl">Sign in to Dispatch</CardTitle>
          <CardDescription>
            Access {BRAND_CONFIG.companyName} shipment tracking and driver verification.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4 text-sm">
            <div>
              <label className="mb-1.5 block font-medium">Your Name</label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div>
              <label className="mb-1.5 block font-medium">Work Email</label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block font-medium">Role</label>
              <SelectNative
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
              >
                <option value="ADMIN">Administrator</option>
                <option value="OPERATIONS_MANAGER">Operations Manager</option>
                <option value="DISPATCHER">Warehouse Dispatcher</option>
                <option value="AUDITOR">Compliance Reviewer</option>
              </SelectNative>
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="font-medium">Password</label>
                <Link
                  href="/forgot-password"
                  className="text-xs text-[#0071E3] hover:underline dark:text-[#409CFF]"
                >
                  Forgot password?
                </Link>
              </div>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <Button type="submit" variant="primary" size="lg" className="w-full">
              <Lock className="h-4 w-4" /> Continue
            </Button>

            <div className="pt-2 text-center text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
              <Link href="/track" className="text-[#0071E3] hover:underline dark:text-[#409CFF]">
                Looking to track a parcel? Open Customer Portal →
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
