import { connectToDatabase } from "@/lib/db/mongodb";
import { Visit } from "@/models";
import { AuthContext } from "@/types/auth";
import { CheckInInput, CheckOutInput, CancelVisitInput, VisitDTO } from "@/types/field-operations";
import { resolveTenantScope } from "@/lib/auth/tenant";
import { ForbiddenError, NotFoundError, ConflictError, ValidationError } from "@/lib/auth/errors";
import { VisitQueryService } from "./visit-query-service";

export class VisitExecutionService {
  public static async checkIn(auth: AuthContext, visitId: string, input: CheckInInput): Promise<VisitDTO> {
    await connectToDatabase();
    const scope = resolveTenantScope(auth);

    const existing = await Visit.findOne({
      visitId,
      businessId: scope.businessId,
      dealershipId: scope.dealershipFilter,
    });
    if (!existing) throw new NotFoundError(`Visit '${visitId}' was not found in your authorized territory.`);

    // Strict SR restriction: Field visit check-in must ONLY be executed by the assigned Sales Representative
    if (auth.role !== "SALES_REPRESENTATIVE") {
      throw new ForbiddenError("Only the assigned Sales Representative can perform visit check-in.");
    }
    if (existing.srId !== auth.user.id) {
      throw new ForbiddenError("You cannot check in to a visit assigned to another Sales Representative.");
    }

    if (existing.status !== "PLANNED") {
      if (existing.status === "IN_PROGRESS") {
        throw new ConflictError(`Visit '${visitId}' is already checked in and in progress.`);
      }
      throw new ValidationError(`Cannot check in to visit '${visitId}'. Current status is '${existing.status}' (expected 'PLANNED').`);
    }

    const activeVisit = await Visit.findOne({
      srId: existing.srId,
      status: "IN_PROGRESS",
      _id: { $ne: existing._id },
    }).lean();
    if (activeVisit) {
      throw new ConflictError(
        `Sales Representative already has an active visit in progress ('${activeVisit.visitId}'). Check out from that visit before starting a new one.`
      );
    }

    const now = new Date();
    try {
      const updated = await Visit.findOneAndUpdate(
        {
          visitId,
          status: "PLANNED",
          businessId: existing.businessId,
          dealershipId: existing.dealershipId,
        },
        {
          $set: {
            status: "IN_PROGRESS",
            checkIn: {
              timestamp: now,
              latitude: input.latitude ?? null,
              longitude: input.longitude ?? null,
              accuracy: input.accuracy ?? null,
              verified: input.latitude !== null && input.latitude !== undefined,
            },
            updatedBy: auth.user.id,
          },
        },
        { returnDocument: "after" }
      );

      if (!updated) {
        const recheck = await Visit.findOne({ visitId }).lean();
        if (recheck?.status === "IN_PROGRESS") {
          throw new ConflictError(`Visit '${visitId}' was already checked in by a concurrent request.`);
        }
        throw new ConflictError(`Concurrent check-in conflict on visit '${visitId}'. Current status: '${recheck?.status}'.`);
      }

      return VisitQueryService.getVisitById(auth, updated.visitId);
    } catch (err: any) {
      if (err.code === 11000 || err.message?.includes("unique_active_visit_per_sr")) {
        throw new ConflictError("Sales Representative already has an active visit in progress. Concurrency constraint prevented duplicate active visits.");
      }
      throw err;
    }
  }

  public static async checkOut(auth: AuthContext, visitId: string, input: CheckOutInput): Promise<VisitDTO> {
    await connectToDatabase();
    const scope = resolveTenantScope(auth);

    const existing = await Visit.findOne({
      visitId,
      businessId: scope.businessId,
      dealershipId: scope.dealershipFilter,
    });
    if (!existing) throw new NotFoundError(`Visit '${visitId}' was not found in your authorized territory.`);

    // Strict SR restriction: Field visit check-out must ONLY be executed by the assigned Sales Representative
    if (auth.role !== "SALES_REPRESENTATIVE") {
      throw new ForbiddenError("Only the assigned Sales Representative can perform visit check-out.");
    }
    if (existing.srId !== auth.user.id) {
      throw new ForbiddenError("You cannot check out of a visit assigned to another Sales Representative.");
    }

    if (existing.status === "COMPLETED") {
      return VisitQueryService.getVisitById(auth, existing.visitId);
    }

    if (existing.status !== "IN_PROGRESS") {
      throw new ValidationError(`Cannot check out of visit '${visitId}'. Current status is '${existing.status}' (expected 'IN_PROGRESS').`);
    }

    const checkoutTime = new Date();
    const checkinTime = existing.checkIn?.timestamp || existing.createdAt;
    const durationMs = checkoutTime.getTime() - new Date(checkinTime).getTime();
    const durationMinutes = Math.max(1, Math.round(durationMs / 60000));

    const updated = await Visit.findOneAndUpdate(
      {
        visitId,
        status: "IN_PROGRESS",
        businessId: existing.businessId,
        dealershipId: existing.dealershipId,
      },
      {
        $set: {
          status: "COMPLETED",
          checkOut: {
            timestamp: checkoutTime,
            latitude: input.latitude ?? null,
            longitude: input.longitude ?? null,
            accuracy: input.accuracy ?? null,
          },
          durationMinutes,
          ...(input.notes ? { notes: input.notes.trim() } : {}),
          ...(input.outcome ? { outcome: input.outcome } : {}),
          updatedBy: auth.user.id,
        },
      },
      { returnDocument: "after" }
    );

    if (!updated) {
      const recheck = await Visit.findOne({ visitId }).lean();
      if (recheck?.status === "COMPLETED") {
        return VisitQueryService.getVisitById(auth, recheck.visitId);
      }
      throw new ConflictError(`Concurrent check-out conflict on visit '${visitId}'. Current status: '${recheck?.status}'.`);
    }

    return VisitQueryService.getVisitById(auth, updated.visitId);
  }

  public static async cancelVisit(auth: AuthContext, visitId: string, input: CancelVisitInput): Promise<VisitDTO> {
    await connectToDatabase();
    const scope = resolveTenantScope(auth);

    const existing = await Visit.findOne({
      visitId,
      businessId: scope.businessId,
      dealershipId: scope.dealershipFilter,
    });
    if (!existing) throw new NotFoundError(`Visit '${visitId}' was not found in your authorized territory.`);

    if (auth.role === "SALES_REPRESENTATIVE" && existing.srId !== auth.user.id) {
      throw new ForbiddenError("You cannot cancel a visit assigned to another Sales Representative.");
    }

    if (existing.status === "COMPLETED") {
      throw new ValidationError("Completed visits cannot be cancelled.");
    }

    const updated = await Visit.findOneAndUpdate(
      {
        visitId,
        status: { $in: ["PLANNED", "IN_PROGRESS"] },
        businessId: existing.businessId,
        dealershipId: existing.dealershipId,
      },
      {
        $set: {
          status: "CANCELLED",
          cancellationReason: input.cancellationReason.trim(),
          updatedBy: auth.user.id,
        },
      },
      { returnDocument: "after" }
    );

    if (!updated) {
      throw new ConflictError(`Cannot cancel visit '${visitId}'. Current status is '${existing.status}'.`);
    }

    return VisitQueryService.getVisitById(auth, updated.visitId);
  }
}
