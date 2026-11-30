import { AuthContext } from "@/types/auth";
import {
  CreateVisitInput,
  CheckInInput,
  CheckOutInput,
  CancelVisitInput,
  VisitQueryInput,
  VisitDTO,
} from "@/types/field-operations";
import { VisitCreationService } from "./visit-creation";
import { VisitExecutionService } from "./visit-execution";
import { VisitQueryService } from "./visit-query-service";

export class VisitService {
  public static async createVisit(auth: AuthContext, input: CreateVisitInput): Promise<VisitDTO> {
    return VisitCreationService.createVisit(auth, input);
  }

  public static async checkIn(auth: AuthContext, visitId: string, input: CheckInInput): Promise<VisitDTO> {
    return VisitExecutionService.checkIn(auth, visitId, input);
  }

  public static async checkOut(auth: AuthContext, visitId: string, input: CheckOutInput): Promise<VisitDTO> {
    return VisitExecutionService.checkOut(auth, visitId, input);
  }

  public static async cancelVisit(auth: AuthContext, visitId: string, input: CancelVisitInput): Promise<VisitDTO> {
    return VisitExecutionService.cancelVisit(auth, visitId, input);
  }

  public static async listVisits(auth: AuthContext, query: VisitQueryInput) {
    return VisitQueryService.listVisits(auth, query);
  }

  public static async getVisitById(auth: AuthContext, visitId: string): Promise<VisitDTO> {
    return VisitQueryService.getVisitById(auth, visitId);
  }
}
