"use client";

import * as React from "react";
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle,
  Loader2,
  Building2,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useLoginMutation } from "@/redux";

const DEMO_ACCOUNTS = [
  {
    roleLabel: "Super Admin",
    email: "superadmin@field-sales.test",
    password: "SuperAdmin@Secure2026!",
    badgeVariant: "destructive" as const,
    scopeDesc: "Infrastructure Diagnostics",
  },
  {
    roleLabel: "Mother Co. Admin",
    email: "motheradmin@field-sales.test",
    password: "MotherAdmin@Secure2026!",
    badgeVariant: "default" as const,
    scopeDesc: "Multi-Dealership Scope",
  },
  {
    roleLabel: "Dealership Admin",
    email: "dealershipadmin@field-sales.test",
    password: "DealerAdmin@Secure2026!",
    badgeVariant: "secondary" as const,
    scopeDesc: "Dhaka Central (dlr-1)",
  },
  {
    roleLabel: "Sales Representative",
    email: "sr@field-sales.test",
    password: "SalesRep@Secure2026!",
    badgeVariant: "outline" as const,
    scopeDesc: "Assigned Outlet Territory",
  },
];

export default function LoginPage() {
  const [login] = useLoginMutation();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setErrorMessage("Please enter both email and password.");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const data = await login({ email, password }).unwrap();

      if (!data.success) {
        setErrorMessage(data.error || "Authentication failed. Please verify credentials.");
        setIsLoading(false);
        return;
      }

      // Successful login -> Redirect to role-appropriate screen
      if (data.user?.role === "SALES_REPRESENTATIVE") {
        window.location.href = "/sr/home";
      } else {
        window.location.href = "/dashboard";
      }
    } catch (err: any) {
      setErrorMessage(err?.data?.error || "Authentication failed. Please verify credentials.");
      setIsLoading(false);
    }
  };

  const handleSelectDemoAccount = (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setErrorMessage(null);
  };

  return (
    <div className="min-h-screen w-full flex flex-col justify-center items-center bg-slate-50 px-4 py-8 sm:px-6 lg:px-8">
      {/* Brand Header */}
      <div className="sm:mx-auto sm:w-full sm:max-w-md mb-6 flex items-center gap-3">
        <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-sky-400 border border-slate-800 shrink-0">
          <Building2 className="h-5 w-5" strokeWidth={1.75} />
        </div>
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            <span>Field Sales Operations</span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Field Sales Management
          </h1>
        </div>
      </div>

      {/* Main Login Card */}
      <Card className="w-full max-w-md shadow-xs border-slate-200 bg-white rounded-2xl">
        <CardHeader className="space-y-1 pb-4">
          <CardTitle className="text-lg font-semibold text-slate-900">
            Sign in to workspace
          </CardTitle>
          <CardDescription className="text-xs text-slate-500">
            Multi-dealership field sales and order capture console
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Error Alert Banner */}
          {errorMessage && (
            <div
              role="alert"
              className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs animate-in fade-in duration-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email Field */}
            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="block text-xs font-semibold text-slate-700"
              >
                Work Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  disabled={isLoading}
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-9 text-xs h-9 bg-slate-50 border-slate-200 focus-visible:bg-white"
                />
              </div>
            </div>

            {/* Password Field */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Password
                </label>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  disabled={isLoading}
                  placeholder="••••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-9 pr-9 text-xs h-9 bg-slate-50 border-slate-200 focus-visible:bg-white"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 focus:outline-none"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <Button
              type="submit"
              disabled={isLoading}
              className="w-full h-11 text-sm font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-xl transition-colors"
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                "Sign in"
              )}
            </Button>
          </form>

          {/* Development Quick-Select Section */}
          <div className="pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" strokeWidth={1.75} />
                Test accounts
              </span>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => handleSelectDemoAccount(acc.email, acc.password)}
                  className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition-colors text-left group"
                >
                  <div className="flex flex-col">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-medium text-slate-800">
                        {acc.roleLabel}
                      </span>
                      <span className="text-[11px] text-slate-400">({acc.scopeDesc})</span>
                    </div>
                    <span className="text-[11px] text-slate-500 font-mono">
                      {acc.email}
                    </span>
                  </div>
                  <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-slate-700 transition-colors" strokeWidth={1.75} />
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Security Footer Notice */}
      <footer className="mt-6 text-center text-xs text-slate-500 max-w-sm">
        Multi-tenant session isolation enabled
      </footer>
    </div>
  );
}
