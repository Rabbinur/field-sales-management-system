import { NextRequest, NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/context";
import { connectToDatabase } from "@/lib/db/mongodb";
import { Membership, User } from "@/models";
import { resolveTenantScope } from "@/lib/auth/tenant";
import { AuthError } from "@/lib/auth/errors";

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json(
        { success: false, error: "Authentication required", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }

    await connectToDatabase();

    const { searchParams } = new URL(req.url);
    const dealershipId = searchParams.get("dealershipId") || undefined;

    const scope = resolveTenantScope(auth, dealershipId);

    const memberships = await Membership.find({
      businessId: scope.businessId,
      dealershipId: scope.dealershipFilter,
      role: "SALES_REPRESENTATIVE",
      status: "ACTIVE",
    }).lean();

    const userIds = memberships.map((m) => m.userId);
    const users = await User.find({ _id: { $in: userIds }, status: "ACTIVE" })
      .select("name email")
      .lean();

    const userMap = new Map(users.map((u) => [u._id.toString(), u]));

    const salesReps = memberships
      .map((m) => {
        const userIdStr = m.userId.toString();
        const u = userMap.get(userIdStr);
        if (!u) return null;
        return {
          id: userIdStr,
          userId: userIdStr,
          name: u.name,
          email: u.email,
          dealershipId: m.dealershipId,
        };
      })
      .filter(Boolean);

    return NextResponse.json({
      success: true,
      data: salesReps,
      salesReps,
    });
  } catch (error: any) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { success: false, error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    console.error("List sales reps API error:", error);
    return NextResponse.json(
      { success: false, error: "An internal server error occurred.", code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}
