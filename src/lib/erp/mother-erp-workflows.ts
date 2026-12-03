import crypto from "crypto";
import { AuthContext } from "@/types/auth";
import { ERPService } from "./erp-service";
import { MotherERPProvider } from "./providers/mother-erp-provider";
import { MotherERPHttpClient } from "./providers/mother-erp-http";
import { ERPIntegrationError } from "@/types/erp/errors";
import { AuditService } from "@/lib/audit/audit-service";
import { resolveTenantScope } from "@/lib/auth/tenant";

async function getClientForAuth(
  auth: AuthContext,
  requestedDealershipId?: string
): Promise<{ client: MotherERPHttpClient; businessId: string; dealershipId: string; correlationId: string }> {
  const scope = resolveTenantScope(auth, requestedDealershipId);
  const dealershipId =
    typeof scope.dealershipFilter === "string"
      ? scope.dealershipFilter
      : scope.dealershipFilter.$in[0] || "DEFAULT";
  const provider = await ERPService.getProvider(scope.businessId, dealershipId);

  if (!(provider instanceof MotherERPProvider)) {
    throw new ERPIntegrationError({
      message: "Active ERP provider is not MotherERPProvider.",
      category: "PROVIDER_UNAVAILABLE",
      statusCode: 503,
      isTransient: false,
    });
  }

  return {
    client: provider.getClient(),
    businessId: scope.businessId,
    dealershipId,
    correlationId: `fsms-${crypto.randomUUID()}`,
  };
}

export class MotherERPWorkflows {
  public static async createCustomer(
    auth: AuthContext,
    input: {
      name: string;
      shopName: string;
      phone: string;
      address?: string;
      creditLimit?: number;
      dealershipId?: string;
    }
  ) {
    const { client, businessId, dealershipId, correlationId } = await getClientForAuth(
      auth,
      input.dealershipId
    );
    const result = await client.request<{ customerId: string; customerCode: string; isNew: boolean }>(
      "/api/v1/integrations/field-sales/customers",
      {
        method: "POST",
        correlationId,
        body: {
          name: input.name,
          shopName: input.shopName,
          phone: input.phone,
          address: input.address,
          creditLimit: input.creditLimit ?? 0,
          dealershipId,
          businessId,
          salesmanId: auth.role === "SALES_REPRESENTATIVE" ? auth.user.id : undefined,
        },
      }
    );

    await AuditService.recordSafely({
      businessId,
      dealershipId,
      actorUserId: auth.user.id,
      actorName: auth.user.name,
      actorRole: auth.role,
      eventCategory: "ERP",
      action: result.isNew ? "ERP_CUSTOMER_CREATED" : "ERP_CUSTOMER_LINKED",
      resourceType: "Customer",
      resourceId: result.customerId,
      description: `Customer ${result.customerCode} ${result.isNew ? "created in" : "linked to"} Mother ERP`,
      correlationId,
      afterSnapshot: { customerCode: result.customerCode, isNew: result.isNew },
    });

    return result;
  }

  public static async updateCustomer(
    auth: AuthContext,
    customerId: string,
    input: {
      name?: string;
      shopName?: string;
      phone?: string;
      address?: string;
      creditLimit?: number;
      dealershipId?: string;
    }
  ) {
    const { client, businessId, dealershipId, correlationId } = await getClientForAuth(
      auth,
      input.dealershipId
    );
    const result = await client.request<Record<string, unknown>>(
      `/api/v1/integrations/field-sales/customers/${encodeURIComponent(customerId)}`,
      {
        method: "PATCH",
        correlationId,
        body: { ...input, dealershipId },
      }
    );

    await AuditService.recordSafely({
      businessId,
      dealershipId,
      actorUserId: auth.user.id,
      actorName: auth.user.name,
      actorRole: auth.role,
      eventCategory: "ERP",
      action: "ERP_CUSTOMER_UPDATED",
      resourceType: "Customer",
      resourceId: customerId,
      description: `Updated customer ${customerId} in Mother ERP`,
      correlationId,
    });

    return result;
  }

  public static async getCustomerProfile(
    auth: AuthContext,
    customerId: string,
    dealershipIdParam?: string
  ) {
    const { client, dealershipId, correlationId } = await getClientForAuth(auth, dealershipIdParam);
    return client.request<Record<string, unknown>>(
      `/api/v1/integrations/field-sales/customers/${encodeURIComponent(customerId)}?dealershipId=${encodeURIComponent(dealershipId)}`,
      { correlationId }
    );
  }

  public static async listOrders(
    auth: AuthContext,
    query: { dealershipId?: string; status?: string; page?: number; limit?: number }
  ) {
    const { client, dealershipId, correlationId } = await getClientForAuth(auth, query.dealershipId);
    const params = new URLSearchParams();
    params.set("dealershipId", dealershipId);
    if (query.status) params.set("status", query.status);
    if (query.page) params.set("page", String(query.page));
    if (query.limit) params.set("limit", String(query.limit));
    return client.request<Record<string, unknown>>(
      `/api/v1/integrations/field-sales/orders?${params.toString()}`,
      { correlationId }
    );
  }

  public static async getOrder(auth: AuthContext, orderId: string) {
    const { client, correlationId } = await getClientForAuth(auth);
    return client.request<Record<string, unknown>>(
      `/api/v1/integrations/field-sales/orders/${encodeURIComponent(orderId)}`,
      { correlationId }
    );
  }

  public static async updateOrder(
    auth: AuthContext,
    orderId: string,
    input: { items: Array<{ sku?: string; variantId?: string; quantity: number }>; notes?: string; reason?: string }
  ) {
    const { client, businessId, dealershipId, correlationId } = await getClientForAuth(auth);
    const updated = await client.request<Record<string, unknown>>(
      `/api/v1/integrations/field-sales/orders/${encodeURIComponent(orderId)}`,
      {
        method: "PATCH",
        correlationId,
        body: { ...input, actorId: auth.user.id },
      }
    );

    await AuditService.recordSafely({
      businessId,
      dealershipId,
      actorUserId: auth.user.id,
      actorName: auth.user.name,
      actorRole: auth.role,
      eventCategory: "ERP",
      action: "ERP_ORDER_UPDATED",
      resourceType: "Order",
      resourceId: orderId,
      description: `Updated Mother ERP order ${orderId}`,
      correlationId,
      afterSnapshot: { reason: input.reason || "Order updated" },
    });

    return updated;
  }

  public static async cancelOrder(auth: AuthContext, orderId: string, reason: string) {
    const { client, businessId, dealershipId, correlationId } = await getClientForAuth(auth);
    const cancelled = await client.request<Record<string, unknown>>(
      `/api/v1/integrations/field-sales/orders/${encodeURIComponent(orderId)}/cancel`,
      {
        method: "POST",
        correlationId,
        body: { reason },
      }
    );

    await AuditService.recordSafely({
      businessId,
      dealershipId,
      actorUserId: auth.user.id,
      actorName: auth.user.name,
      actorRole: auth.role,
      eventCategory: "ERP",
      action: "ERP_ORDER_CANCELLED",
      resourceType: "Order",
      resourceId: orderId,
      description: `Cancelled Mother ERP order ${orderId}`,
      correlationId,
      afterSnapshot: { reason },
    });

    return cancelled;
  }

  public static async listCollections(
    auth: AuthContext,
    query: { customerId?: string; orderId?: string; dealershipId?: string }
  ) {
    const { client, dealershipId, correlationId } = await getClientForAuth(auth, query.dealershipId);
    const params = new URLSearchParams();
    params.set("dealershipId", dealershipId);
    if (query.customerId) params.set("customerId", query.customerId);
    if (query.orderId) params.set("orderId", query.orderId);
    return client.request<unknown>(
      `/api/v1/integrations/field-sales/collections?${params.toString()}`,
      { correlationId }
    );
  }

  public static async recordCollection(
    auth: AuthContext,
    input: {
      orderId?: string;
      customerId?: string;
      dealershipId?: string;
      amount: number;
      paymentMethod?: "cash";
      transactionReference?: string;
      notes?: string;
      idempotencyKey: string;
    }
  ) {
    const { client, businessId, dealershipId, correlationId } = await getClientForAuth(
      auth,
      input.dealershipId
    );
    const isSalesRep = auth.role === "SALES_REPRESENTATIVE";
    const recorded = await client.request<Record<string, unknown>>(
      "/api/v1/integrations/field-sales/collections",
      {
        method: "POST",
        correlationId,
        body: {
          orderId: input.orderId,
          customerId: input.customerId,
          dealershipId,
          salesmanId: isSalesRep ? auth.user.id : undefined,
          collectorId: auth.user.id,
          collectorRole: isSalesRep ? "salesman" : "deliveryman",
          amount: input.amount,
          paymentMethod: input.paymentMethod || "cash",
          transactionReference: input.transactionReference,
          notes: input.notes,
          idempotencyKey: input.idempotencyKey,
        },
      }
    );

    await AuditService.recordSafely({
      businessId,
      dealershipId,
      actorUserId: auth.user.id,
      actorName: auth.user.name,
      actorRole: auth.role,
      eventCategory: "ERP",
      action: "ERP_COLLECTION_RECORDED",
      resourceType: "Collection",
      resourceId: String(recorded.collectionId || input.idempotencyKey),
      description: `Recorded cash collection of ${input.amount} in Mother ERP`,
      correlationId,
      afterSnapshot: { amount: input.amount, status: recorded.status },
    });

    return recorded;
  }

  public static async verifyCollection(auth: AuthContext, collectionId: string) {
    const { client, businessId, dealershipId, correlationId } = await getClientForAuth(auth);
    const verified = await client.request<Record<string, unknown>>(
      `/api/v1/integrations/field-sales/collections/${encodeURIComponent(collectionId)}/verify`,
      {
        method: "POST",
        correlationId,
        body: {
          verifierId: auth.user.id,
          verifierRole: auth.role,
        },
      }
    );

    await AuditService.recordSafely({
      businessId,
      dealershipId,
      actorUserId: auth.user.id,
      actorName: auth.user.name,
      actorRole: auth.role,
      eventCategory: "ERP",
      action: "ERP_COLLECTION_VERIFIED",
      resourceType: "Collection",
      resourceId: collectionId,
      description: `Verified cash collection ${collectionId} in Mother ERP`,
      correlationId,
    });

    return verified;
  }
}
