"use client";

import * as React from "react";
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  MapPin,
  ArrowRight,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLoginMutation } from "@/redux";

const DEMO_ACCOUNTS = [
  {
    roleLabel: "Super Admin",
    email: "superadmin@field-sales.test",
    password: "SuperAdmin@Secure2026!",
    scopeDesc: "Infrastructure",
  },
  {
    roleLabel: "Mother Co. Admin",
    email: "motheradmin@field-sales.test",
    password: "MotherAdmin@Secure2026!",
    scopeDesc: "All Dealerships",
  },
  {
    roleLabel: "Dealership Admin",
    email: "dealershipadmin@field-sales.test",
    password: "DealerAdmin@Secure2026!",
    scopeDesc: "Dhaka Central",
  },
  {
    roleLabel: "Sales Rep (SR)",
    email: "sr@field-sales.test",
    password: "SalesRep@Secure2026!",
    scopeDesc: "Field Territory",
  },
];

export default function LoginPage() {
  const [login] = useLoginMutation();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [showDemoAccounts, setShowDemoAccounts] = React.useState(true);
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

      if (data.user?.role === "SALES_REPRESENTATIVE") {
        window.location.href = "/sr/home";
      } else {
        window.location.href = "/dashboard";
      }
    } catch (err: unknown) {
      const msg =
        (err as { data?: { error?: string } })?.data?.error ||
        "Authentication failed. Please verify credentials.";
      setErrorMessage(msg);
      setIsLoading(false);
    }
  };

  const handleSelectDemoAccount = (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setErrorMessage(null);
  };

  return (
    <div className="min-h-screen w-full grid lg:grid-cols-12 bg-white">
      {/* Left Visual Panel — Navy #0C1B33 + Ice #E8F0F7 + Neon Yellow #E4FF3A */}
      <aside className="hidden lg:flex lg:col-span-6 flex-col justify-between bg-[#0C1B33] text-[#E8F0F7] p-10 xl:p-14 border-r border-[#1b3157] relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage: "radial-gradient(#E8F0F7 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />

        {/* Brand */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-[#E4FF3A] flex items-center justify-center text-[#0C1B33]">
            <MapPin className="h-4 w-4" strokeWidth={2} />
          </div>
          <span className="text-sm font-semibold tracking-tight text-white">
            Field Sales
          </span>
        </div>

        {/* Center Visual + Short Headline */}
        <div className="relative z-10 max-w-md space-y-6 my-auto">
          <div className="rounded-2xl border border-[#1b3157] bg-[#122544] p-6 shadow-xl">
            <svg
              viewBox="0 0 360 150"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="w-full h-auto"
              aria-hidden="true"
            >
              <path
                d="M28 112 C 95 112, 105 42, 178 42 C 250 42, 260 96, 332 34"
                stroke="#29436e"
                strokeWidth="2"
                strokeDasharray="5 5"
              />
              <path
                d="M28 112 C 95 112, 105 42, 178 42"
                stroke="#E4FF3A"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <circle cx="28" cy="112" r="7" fill="#0C1B33" stroke="#E4FF3A" strokeWidth="2.5" />
              <circle cx="178" cy="42" r="7" fill="#0C1B33" stroke="#E4FF3A" strokeWidth="2.5" />
              <circle cx="332" cy="34" r="7" fill="#0C1B33" stroke="#E8F0F7" strokeWidth="2.5" />
              <text x="16" y="136" fill="#E8F0F7" fontSize="11" fontFamily="system-ui, sans-serif">
                Territory
              </text>
              <text x="155" y="24" fill="#E4FF3A" fontSize="11" fontFamily="system-ui, sans-serif">
                Order Capture
              </text>
              <text x="292" y="18" fill="#E8F0F7" fontSize="11" fontFamily="system-ui, sans-serif">
                ERP Sync
              </text>
            </svg>
          </div>

          <h1 className="text-2xl xl:text-3xl font-semibold tracking-tight text-white leading-snug">
            Field orders, synced to central stock
          </h1>
        </div>

        {/* Quiet Footer */}
        <div className="relative z-10 text-xs text-[#E8F0F7]/70">
          Multi-dealership sales workspace
        </div>
      </aside>

      {/* Right Sign-In Panel — Clean White Background */}
      <main className="lg:col-span-6 flex flex-col justify-center px-6 py-10 sm:px-10 xl:px-14 bg-white">
        <div className="w-full max-w-md mx-auto space-y-6">
          {/* Mobile Brand Header */}
          <div className="flex items-center gap-3 lg:hidden">
            <div className="h-10 w-10 rounded-xl bg-slate-900 text-emerald-400 flex items-center justify-center shrink-0">
              <MapPin className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div>
              <div className="text-base font-semibold tracking-tight text-slate-900">
                Field Sales Management
              </div>
              <div className="text-xs text-slate-500">Order &amp; collection workspace</div>
            </div>
          </div>

          {/* Heading */}
          <div className="space-y-1.5">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              Sign in to workspace
            </h2>
            <p className="text-sm text-slate-500">
              Enter your work credentials to access your dealership console
            </p>
          </div>

          {/* Error Alert Banner */}
          {errorMessage && (
            <div
              role="alert"
              className="flex items-center gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" strokeWidth={1.75} />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="email" className="block text-xs font-medium text-slate-700">
                Work email address
              </label>
              <div className="relative">
                <Mail
                  className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400"
                  strokeWidth={1.75}
                />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  disabled={isLoading}
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-10 h-11 text-sm bg-white border-slate-200 rounded-xl focus-visible:ring-slate-900"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="password" className="block text-xs font-medium text-slate-700">
                Password
              </label>
              <div className="relative">
                <Lock
                  className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400"
                  strokeWidth={1.75}
                />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  disabled={isLoading}
                  placeholder="••••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-10 pr-10 h-11 text-sm bg-white border-slate-200 rounded-xl focus-visible:ring-slate-900"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-700 focus:outline-none"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                  ) : (
                    <Eye className="h-4 w-4" strokeWidth={1.75} />
                  )}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              disabled={isLoading}
              className="w-full h-11 text-sm font-semibold bg-[#0C1B33] hover:bg-[#16294a] text-white rounded-xl transition-colors flex items-center justify-center gap-2 shadow-sm"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <span>Sign in</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                </>
              )}
            </Button>
          </form>

          {/* Staging / Quick Test Accounts */}
          <div className="pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowDemoAccounts((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-medium text-slate-600 hover:text-slate-900 py-1"
            >
              <span>Quick-fill staging accounts</span>
              {showDemoAccounts ? (
                <ChevronUp className="h-4 w-4 text-slate-400" strokeWidth={1.75} />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" strokeWidth={1.75} />
              )}
            </button>

            {showDemoAccounts && (
              <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((acc) => {
                  const isSelected = email === acc.email;
                  return (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => handleSelectDemoAccount(acc.email, acc.password)}
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        isSelected
                          ? "border-slate-900 bg-slate-900/5"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      <div className="text-xs font-medium text-slate-900">{acc.roleLabel}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{acc.scopeDesc}</div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <p className="text-xs text-slate-400 text-center lg:text-left">
            Multi-tenant session isolation enabled
          </p>
        </div>
      </main>
    </div>
  );
}
