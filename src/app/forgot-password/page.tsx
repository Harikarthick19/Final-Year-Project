"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function ForgotPasswordPage() {
  const [email, setEmail] = React.useState("");
  const [sent, setSent] = React.useState(false);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 dark:bg-[#090E1A]">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Reset Operator Password</CardTitle>
          <CardDescription>
            Enter your corporate email to receive a simulated password reset link.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          {sent ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-[#059669]">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4" /> Reset Link Dispatched (Demo)
              </div>
              <p className="mt-1">
                If {email} is registered, a secure reset link has been logged.
              </p>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSent(true);
              }}
              className="space-y-3"
            >
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operator@sarbajira.example"
              />
              <Button type="submit" variant="primary" className="w-full">
                <Mail className="h-4 w-4" /> Send Reset Link
              </Button>
            </form>
          )}
          <Link href="/login" className="block text-center text-[#2563EB] hover:underline">
            ← Back to Sign In
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
