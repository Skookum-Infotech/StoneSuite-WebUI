import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { Building2 } from "lucide-react";
import { crmService } from "@/services/crmService";
import { userService } from "@/services/tenantServices";
import { lookupService } from "@/services/lookupService";
import { apiErrorMessage } from "@/api/tenantClient";
import { Spinner, ErrorNote, Badge } from "@/components/tenant/ui";
import { CustomerDeleteButton } from "@/pages/crm/customer/components/CustomerDeleteButton";
import { CrmRecordDetail } from "@/components/crm/CrmRecordDetail";
import { CustomerSummaryStrip } from "./components/transactions/CustomerSummaryStrip";
import { CrmDetailSidebar } from "@/components/crm/CrmDetailSidebar";
import { CustomerStatusActions } from "@/components/crm/CustomerStatusActions";
import { ApprovalCard, type ApprovalStatus } from "@/components/crm/ApprovalCard";
import { ApprovalBanner } from "@/components/tenant/ApprovalBanner";
import { RejectRecordDialog } from "@/components/crm/RejectRecordDialog";
import { ModernSection } from "@/components/crm/FormPrimitives";
import {
  AuditContent,
  FilesContent,
} from "@/components/crm/CrmSubTabsPanel";
import { ActivityLogPanel } from "@/components/crm/ActivityLogPanel";
import { CustomerDetailTabs } from "@/pages/crm/customer/components/CustomerDetailTabs";
import { useCustomerTab } from "@/pages/crm/customer/components/customerTabs";
import { CustomerTransactionsTab } from "@/pages/crm/customer/components/transactions/CustomerTransactionsTab";
import { RecordCommunicationTab } from "@/components/tenant/RecordCommunicationTab";
import { cn } from "@/lib/utils";
import { PortalAccessPanel } from "@/pages/crm/customer/components/PortalAccessPanel";
import { PortalAccessStatusCard } from "@/pages/crm/customer/components/PortalAccessStatusCard";
import { useBreadcrumbStore } from "@/store/useBreadcrumbStore";
import { CrmPageHeader } from "@/pages/crm/components/CrmPageHeader";
import { QuickBooksSyncBadge } from "@/components/tenant/QuickBooksSyncBadge";
import { HubSpotSyncBadge } from "@/components/tenant/HubSpotSyncBadge";
import { SalesforceSyncBadge } from "@/components/tenant/SalesforceSyncBadge";
import { readonlyCls, fieldLabelCls, resolveStatusColor } from "@/components/crm/formUtils";
import { useSalesforceOpenSync } from "@/hooks/useSalesforceOpenSync";
import { useUserPermissions } from "@/hooks/useUserPermissions";
import { recordApprovalState, type StatusInfo } from "@/types/tenant";

export default function CustomerDetailPage() {
  useSalesforceOpenSync("customer");
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useCustomerTab();
  const { hasPermission, isLoading: permissionsLoading } = useUserPermissions();
  const canEdit = permissionsLoading || hasPermission("customer", "update");
  const canChangeStatus = permissionsLoading || hasPermission("customer", "transition");
  const canViewPortalAccess = permissionsLoading || hasPermission("portal_access", "read");

  const {
    data: record,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["crm-record", id],
    queryFn: () => crmService.getRecord(id, "customer"),
    enabled: Boolean(id),
  });

  const { data: statusData } = useQuery({
    queryKey: ["crm-statuses-workflow", "customer"],
    queryFn: () => crmService.getWorkflowStatuses("customer"),
    staleTime: 10 * 60 * 1000,
  });

  const { data: users = [] } = useQuery({
    queryKey: ["assignable-users"],
    queryFn: userService.listAssignableUsers,
  });

  const { data: lookups } = useQuery({
    queryKey: ["crm-lookups"],
    queryFn: lookupService.getCrmLookups,
    staleTime: 10 * 60 * 1000,
  });

  // The customer's status changes with the Quick Action buttons, and approval
  // settles it too (approved -> Active, rejected -> Draft). Either way it decides
  // whether the customer can be used on other records, so besides the record
  // itself the customer list and the Sales customer picker must refetch.
  function refreshCustomer() {
    queryClient.invalidateQueries({ queryKey: ["crm-record", id] });
    queryClient.invalidateQueries({ queryKey: ["crm-records", "customer"] });
    queryClient.invalidateQueries({ queryKey: ["customer-picker"] });
  }

  const approve = useMutation({
    mutationFn: () => crmService.approveRecord(id, "customer"),
    onSuccess: refreshCustomer,
  });

  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportPdfError, setExportPdfError] = useState<string>();

  const statusMap = new Map<string, StatusInfo>(
    (statusData?.statuses ?? []).map((s) => [s.stateId, s]),
  );

  const setLabel = useBreadcrumbStore((s) => s.setLabel);
  const clearLabel = useBreadcrumbStore((s) => s.clearLabel);
  useEffect(() => {
    if (record?.recordNumber) {
      setLabel(id, record.recordNumber);
      return () => clearLabel(id);
    }
  }, [id, record?.recordNumber, setLabel, clearLabel]);

  if (isLoading)
    return (
      <div className="p-6">
        <Spinner label="Loading customer…" />
      </div>
    );
  if (error || !record)
    return (
      <div className="p-6">
        <ErrorNote>
          {apiErrorMessage(error, "Failed to load customer.")}
        </ErrorNote>
      </div>
    );

  const currentRecord = record;
  const statusInfo = statusMap.get(record.currentStateId);
  const cf = record.coreFields;
  const company = String(cf.customer_name ?? "(unnamed)");
  // The portal login is minted for the customer record's own contact email
  // (required at creation) — one customer, one login. The display name mirrors
  // the backend's ContactInfoForInvite: authorized contact, else the company.
  const portalContactEmail = String(cf.customer_contact_email ?? "").trim();
  const portalContactName =
    [cf.customer_authorized_person_fname, cf.customer_authorized_person_lname]
      .map((v) => String(v ?? "").trim())
      .filter(Boolean)
      .join(" ") || company;

  // The approval overlay is authoritative from the server — see
  // crmService.getRecord / types/tenant.ts's CrmApproval. `gated` (pending or
  // rejected) drives the banner; `approvalStatus` drives the sidebar card,
  // portal-eligibility gate, and list-style badges. Falls back to
  // "not_required" whenever there are no active approvers configured
  // (approval.requiredApprovals === 0), even if the stored approval_status
  // core field is still "pending" — the backend never clears that column
  // when the last approver is removed, only the live requiredApprovals/gated
  // signals do (see relational_approval.go).
  const approval = record.approval;
  const recordApproval = recordApprovalState(record);
  const approvalStatus: ApprovalStatus =
    recordApproval === "none" || !approval || approval.requiredApprovals === 0
      ? "not_required"
      : recordApproval;
  // Mirrors the backend's CustomerEligible gate on portal access grants:
  // customer_is_approved is only ever true for 'approved' or 'not_required'
  // (a record with no configured approver auto-approves on entry) — both
  // 'pending' and 'rejected' must block granting a new portal login.
  const customerApproved = approvalStatus === "approved" || approvalStatus === "not_required";
  const approverNames = (approval?.approvers ?? []).map((a) => a.name);

  async function handleExportPdf() {
    setExportPdfError(undefined);
    setExportingPdf(true);
    try {
      const { exportCrmRecordToPdf } = await import("@/lib/crmPdfExport");
      await exportCrmRecordToPdf({
        recordType: "customer",
        title: company,
        recordNumber: currentRecord.recordNumber,
        statusLabel: statusInfo?.statusLabel,
        ownerName: users.find((u) => u.id === currentRecord.ownerUserId)?.fullName,
        createdAt: currentRecord.createdAt,
        updatedAt: currentRecord.updatedAt,
        coreFields: cf,
        customFields: currentRecord.customFields,
        lookups,
        showCustomerBalances: true,
      });
    } catch (err) {
      setExportPdfError(apiErrorMessage(err, "Failed to export PDF."));
    } finally {
      setExportingPdf(false);
    }
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-stone-50">
      <CrmPageHeader
        backLabel="Customers"
        onBack={() => navigate("/crm/customer")}
        icon={Building2}
        iconBg="bg-emerald-100"
        iconColor="text-emerald-600"
        title={company}
        subtitle="Customer"
        recordNumber={record.recordNumber}
        statusBadge={(
          <>
            {statusInfo && <Badge color={resolveStatusColor(statusInfo.stateKey, statusInfo.color)}>{statusInfo.statusLabel}</Badge>}
            <QuickBooksSyncBadge entityType="customer" recordId={id} />
            <HubSpotSyncBadge entityType="customer" recordId={id} />
            <SalesforceSyncBadge entityType="customer" recordId={id} />
          </>
        )}
        actions={canChangeStatus && (
          <CustomerStatusActions
            recordId={id}
            statusCode={statusInfo?.stateKey}
            gated={approval?.gated}
            statuses={statusData?.statuses ?? []}
            onChanged={refreshCustomer}
          />
        )}
      />

      {approval?.gated && (
        <ApprovalBanner
          status={approval.status === "rejected" ? "rejected" : "pending"}
          approverNames={approverNames}
          canApprove={approval.canApprove}
          isOverride={approval.isOverride}
          requiredApprovals={approval.requiredApprovals}
          approvedCount={approval.approvedCount}
          callerAlreadyApproved={approval.callerAlreadyApproved}
          onApprove={() => approve.mutate()}
          approving={approve.isPending}
          rejection={{ byName: approval.rejectedByName, reason: approval.rejectionReason }}
          actions={approval.canReject && (
            <RejectRecordDialog
              recordId={id}
              workflowKey="customer"
              onRejected={refreshCustomer}
            />
          )}
        />
      )}

      <CustomerDetailTabs active={activeTab} onChange={setActiveTab} canViewPortalAccess={canViewPortalAccess} />

      {/* Two-column body — stacks on mobile, side-by-side on lg+ */}
      <div className="flex flex-col lg:flex-row gap-6 px-4 py-4 sm:px-5 sm:py-5 3xl:px-12 3xl:py-8 3xl:gap-10 4xl:px-16 4xl:py-10 4xl:gap-14">

        {/* Left column — main content */}
        {/* The Communication tab fills the column, so its note box can sit at the
            bottom of the screen even when the timeline is empty. */}
        <div className={cn("flex-1 space-y-3 min-w-0", activeTab === "communication" && "flex flex-col")}>
          {activeTab === "overview" && (
            <>
              <CustomerSummaryStrip customerId={id} />
              <CrmRecordDetail coreFields={cf} showCustomerBalances users={users} />
              {Object.keys(record.customFields).length > 0 && (
                <ModernSection title="Custom Fields" index={0} defaultCollapsed>
                  <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                    {Object.entries(record.customFields).map(([key, value]) => (
                      <div key={key} className="space-y-1.5">
                        <label className={fieldLabelCls}>{key}</label>
                        <div className={readonlyCls}>
                          {String(value ?? "") || (
                            <span className="text-stone-500">—</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </ModernSection>
              )}
            </>
          )}

          {activeTab === "transactions" && <CustomerTransactionsTab customerId={id} />}

          {activeTab === "communication" && (
            <RecordCommunicationTab recordId={id} audience="internal" canReply={canEdit} />
          )}

          {activeTab === "portal" && canViewPortalAccess && (
            <PortalAccessPanel
              customerUuid={id}
              customerApproved={customerApproved}
              contactEmail={portalContactEmail}
              contactName={portalContactName}
            />
          )}

          {activeTab === "files" && (
            <FilesContent ref={null} recordId={id} readOnly={false} />
          )}

          {activeTab === "audit" && (
            <AuditContent recordId={id} workflowKey="customer" />
          )}

          {activeTab === "activity" && (
            <ActivityLogPanel recordId={id} workflowKey="customer" />
          )}

          <div className="h-6" />
        </div>

        {/* Right sidebar — full width on mobile, sticky 288px panel on lg+ */}
        <div className="lg:w-72 lg:shrink-0 lg:sticky lg:top-[4.5rem] lg:h-fit lg:self-start">
          <CrmDetailSidebar
            statusInfo={statusInfo}
            ownerUserId={record.ownerUserId}
            users={users}
            createdAt={record.createdAt}
            updatedAt={record.updatedAt}
            onEdit={canEdit ? () => navigate(`/crm/customer/${id}/edit`) : undefined}
            onUploadFile={() => navigate(`/crm/customer/${id}/edit`, { state: { initialTab: "files" } })}
            onExportPdf={handleExportPdf}
            exportingPdf={exportingPdf}
            exportPdfError={exportPdfError}
            approvalSlot={(
              <>
                <ApprovalCard
                  approvers={approval?.approvers ?? []}
                  status={approvalStatus}
                  rejectedByName={approval?.rejectedByName}
                  rejectionReason={approval?.rejectionReason}
                />
                {approve.error && (
                  <div className="mb-4">
                    <ErrorNote>{apiErrorMessage(approve.error, "Failed to approve record.")}</ErrorNote>
                  </div>
                )}
              </>
            )}
            portalAccessSlot={canViewPortalAccess && (
              <PortalAccessStatusCard customerUuid={id} onManage={() => setActiveTab("portal")} />
            )}
            deleteSlot={(
              <CustomerDeleteButton
                recordId={id}
                company={company}
                onManagePortal={() => setActiveTab("portal")}
                onDeleted={() => {
                  queryClient.invalidateQueries({ queryKey: ["crm-records", "customer"] });
                  // Drop this customer's now-orphaned rows from the tenant-wide
                  // portal-user roster (the server already filters them out).
                  queryClient.invalidateQueries({ queryKey: ["portal-users", "tenant"] });
                  navigate("/crm/customer");
                }}
              />
            )}
          />
        </div>
      </div>
    </div>
  );
}
