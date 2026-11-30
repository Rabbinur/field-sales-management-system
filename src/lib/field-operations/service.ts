import { OutletService } from "./outlet-service";
import { BeatService } from "./beat-service";
import { RouteService } from "./route-service";
import { VisitService } from "./visit-service";
import { SrDashboardService } from "./sr-dashboard-service";
import {
  mapOutletToDTO,
  mapBeatToDTO,
  mapRouteToDTO,
  mapVisitToDTO,
} from "./mappers";

export {
  OutletService,
  BeatService,
  RouteService,
  VisitService,
  SrDashboardService,
  mapOutletToDTO,
  mapBeatToDTO,
  mapRouteToDTO,
  mapVisitToDTO,
};

/**
 * FieldOperationsService Facade
 * Delegates domain tasks to specialized, single-responsibility services.
 * All files remain strictly under 300 lines while maintaining 100% backward compatibility.
 */
export class FieldOperationsService {
  // Outlet Operations
  public static createOutlet = OutletService.createOutlet;
  public static listOutlets = OutletService.listOutlets;
  public static getOutletById = OutletService.getOutletById;
  public static updateOutlet = OutletService.updateOutlet;
  public static deleteOutlet = OutletService.deleteOutlet;
  public static mapOutletToDTO = mapOutletToDTO;

  // Beat Operations
  public static createBeat = BeatService.createBeat;
  public static listBeats = BeatService.listBeats;
  public static getBeatById = BeatService.getBeatById;
  public static updateBeat = BeatService.updateBeat;
  public static deleteBeat = BeatService.deleteBeat;
  public static mapBeatToDTO = mapBeatToDTO;

  // Route Operations
  public static createRoute = RouteService.createRoute;
  public static listRoutes = RouteService.listRoutes;
  public static getRouteById = RouteService.getRouteById;
  public static updateRoute = RouteService.updateRoute;
  public static deleteRoute = RouteService.deleteRoute;
  public static mapRouteToDTO = mapRouteToDTO;

  // Visit Operations
  public static createVisit = VisitService.createVisit;
  public static checkIn = VisitService.checkIn;
  public static checkOut = VisitService.checkOut;
  public static cancelVisit = VisitService.cancelVisit;
  public static listVisits = VisitService.listVisits;
  public static getVisitById = VisitService.getVisitById;
  public static mapVisitToDTO = mapVisitToDTO;

  // SR Dashboard Operations
  public static getSrDashboardSummary = SrDashboardService.getSrDashboardSummary;
}
