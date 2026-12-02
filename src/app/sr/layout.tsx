import * as React from "react";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/context";
import { SrBottomNav } from "@/features/sr-mobile/components/sr-bottom-nav";
import { SrTopBar } from "@/features/sr-mobile/components/sr-top-bar";
import { OfflineProvider } from "@/features/offline/components/offline-provider";

export default async function SrMobileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await getAuthContext();

  if (!auth) {
    redirect("/login");
  }

  // Ensure user has an SR role or an administrative role inspecting SR workflows
  const allowedRoles = ["SALES_REPRESENTATIVE", "DEALERSHIP_ADMIN", "MOTHER_COMPANY_ADMIN"];
  if (!allowedRoles.includes(auth.role)) {
    redirect("/dashboard");
  }

  const currentUser = {
    id: auth.user.id,
    name: auth.user.name,
    email: auth.user.email,
    role: auth.role,
    dealershipId: auth.membership.dealershipId,
    businessId: auth.membership.businessId,
  };

  return (
    <OfflineProvider currentUser={currentUser}>
      <div className="min-h-screen bg-slate-950 flex justify-center text-slate-100">
        {/* Mobile Smartphone Viewport Shell (Constraint: Max 480px width, responsive down to 360px) */}
        <div className="w-full max-w-md min-h-screen bg-slate-900/90 flex flex-col relative pb-20 border-x border-slate-800/60 shadow-2xl">
          {/* Sticky Top Bar */}
          <SrTopBar currentUser={currentUser} />

          {/* Scrollable Viewport Content */}
          <main className="flex-1 p-4 overflow-y-auto">{children}</main>

          {/* Fixed Mobile Bottom Navigation */}
          <SrBottomNav />
        </div>
      </div>
    </OfflineProvider>
  );
}
