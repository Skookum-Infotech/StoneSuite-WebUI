import { useState, useEffect, type ReactNode } from "react";
import { TAB_LIST_CLASS, tabClass } from '@/components/ui/tabStyles';
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { crmService } from "@/services/crmService";
import { userService } from "@/services/tenantServices";
import { lookupService } from "@/services/lookupService";
import { apiErrorMessage } from "@/api/tenantClient";
import { Spinner, ErrorNote, Badge } from "@/components/tenant/ui";
import { DeleteRecordDialog } from "@/components/crm/DeleteRecordDialog";
import { CrmRecordDetail } from "@/components/crm/CrmRecordDetail";
import { CrmDetailSidebar } from "@/components/crm/CrmDetailSidebar";
import { MoveStageButton } from "@/components/crm/MoveStageButton";
import { ConvertRecordButton } from "@/components/crm/ConvertRecordButton";
import { PendingConversionButton } from "@/components/crm/PendingConversionButton";
import { CRM_WORKFLOW_ROUTES } from "@/components/crm/crmWorkflowRoutes";
import { ApprovalCard, type ApprovalStatus } from "@/components/crm/ApprovalCard";
import { ApprovalBanner } from "@/components/tenant/ApprovalBanner";
import { RejectRecordDialog } from "@/components/crm/RejectRecordDialog";
import { ModernSection } from "@/components/crm/FormPrimitives";
import {
  AuditContent,
  FilesContent,
} from "@/components/crm/CrmSubTabsPanel";
import { ActivityLogPanel } from "@/components/crm/ActivityLogPanel";
import { useBreadcrumbStore } from "@/store/useBreadcrumbStore";
import { CrmPageHeader } from "@/pages/crm/components/CrmPageHeader";
import { HubSpotSyncBadge } from "@/components/tenant/HubSpotSyncBadge";
import { SalesforceSyncBadge } from "@/components/tenant/SalesforceSyncBadge";
import { readonlyCls, fieldLabelCls, resolveStatusColor } from "@/components/crm/formUtils";
import { useSalesforceOpenSync } from "@/hooks/useSalesforceOpenSync";
import { useUserPermissions } from "@/hooks/useUserPermissions";
import {
  CRM_PENDING_CONVERSION_STATUS,
  canConvertCrmRecord,
  canMarkPendingConversion,
} from "@/lib/crmStatusFlow";
import { recordApprovalState, type StatusInfo, type WorkflowRecord } from "@/types/tenant";
import { useInitialTab } from '@/hooks/useInitialTab';

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "files", label: "Files" },
  { key: "audit", label: "Audit" },
  { key: "activity", label: "Activity" },
] as const;

type Tab = (typeof TABS)[number]["key"];

export default function ProspectViewPage() {
  useSalesforceOpenSync("prospect");
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<Tab>(useInitialTab<Tab>('overview'));
  const { hasPermission, isLoading: permissionsLoading } = useUserPermissions();
  const canEdit = permissionsLoading || hasPermission("prospect", "update");
  // Marking Pending Conversion is a status transition on this prospect, and
  // Convert mints a Customer — so the backend checks prospect:transition for the
  // first, and prospect:create on this prospect plus customer:create on the
  // target for the second. Gate each button on exactly that.
  const canMarkPending = permissionsLoading || hasPermission("prospect", "transition");
  const canConvert = permissionsLoading || (hasPermission("prospect", "create") && hasPermission("customer", "create"));

  const {
    data: record,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["crm-record", id],
    queryFn: () => crmService.getRecord(id, "prospect"),
    enabled: Boolean(id),
  });

  const { data: statusData } = useQuery({
    queryKey: ["crm-statuses-workflow", "prospect"],
    queryFn: () => crmService.getWorkflowStatuses("prospect"),
    staleTime: 10 * 60 * 1000,
  });

  const { data: users = [] } = useQuery({ queryKey: ['assignable-users'], queryFn: userService.listAssignableUsers });

  const { data: lookups } = useQuery({
    queryKey: ["crm-lookups"],
    queryFn: lookupService.getCrmLookups,
    staleTime: 10 * 60 * 1000,
  });

  const approve = useMutation({
    mutationFn: () => crmService.approveRecord(id, "prospect"),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["crm-record", id] }),
  });

  // Header status change (MoveStageButton runs its own mutation) — mirrors the
  // Edit page's transition handling. The server no longer moves a prospect
  // into another stage this way (a customer comes from Convert to Customer),
  // so the stage-change branch below only guards a response that says
  // otherwise.
  const handleStatusChanged = (updated: WorkflowRecord) => {
    queryClient.invalidateQueries({ queryKey: ["crm-record", id] });
    // The Edit page's dropdown's legal next moves depend on the status just set.
    queryClient.invalidateQueries({ queryKey: ["crm-transitions", id] });
    queryClient.invalidateQueries({ queryKey: ["crm-records", "prospect"] });
    const newType = updated.workflowId?.toLowerCase();
    if (newType && newType !== "prospect" && CRM_WORKFLOW_ROUTES[newType]) {
      queryClient.invalidateQueries({ queryKey: ["crm-records", newType] });
      navigate(`${CRM_WORKFLOW_ROUTES[newType]}/${updated.id}`);
    }
  };

  // Marking Pending Conversion changes the status, so refresh the record, the
  // dropdown's options (they depend on the status) and the list.
  const handleMarkedPending = () => {
    queryClient.invalidateQueries({ queryKey: ["crm-record", id] });
    queryClient.invalidateQueries({ queryKey: ["crm-transitions", id] });
    queryClient.invalidateQueries({ queryKey: ["crm-records", "prospect"] });
  };

  // Lands on the customer the conversion made — or, when the prospect had
  // already been converted, the one an earlier conversion made (see
  // crmService.convertRecord).
  const handleConverted = (converted: WorkflowRecord) => {
    const type = converted.workflowId.toLowerCase();
    queryClient.invalidateQueries({ queryKey: ["crm-records", type] });
    navigate(`${CRM_WORKFLOW_ROUTES[type] || CRM_WORKFLOW_ROUTES.customer}/${converted.id}`);
  };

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
        <Spinner label="Loading prospect…" />
      </div>
    );
  if (error || !record)
    return (
      <div className="p-6">
        <ErrorNote>{apiErrorMessage(error, "Failed to load prospect.")}</ErrorNote>
      </div>
    );

  const currentRecord = record;
  const statusInfo = statusMap.get(record.currentStateId);
  const cf = record.coreFields;
  const company = String(cf.customer_name ?? "(unnamed)");

  // The approval overlay is authoritative from the server — see
  // crmService.getRecord / types/tenant.ts's CrmApproval. `gated` (pending or
  // rejected) drives the banner; `approvalStatus` drives the sidebar card and
  // list-style badges. Falls back to "not_required" whenever there are no
  // active approvers configured (approval.requiredApprovals === 0), even if
  // the stored approval_status core field is still "pending" — the backend
  // never clears that column when the last approver is removed, only the
  // live requiredApprovals/gated signals do (see relational_approval.go).
  const approval = record.approval;
  const recordApproval = recordApprovalState(record);
  const approvalStatus: ApprovalStatus =
    recordApproval === "none" || !approval || approval.requiredApprovals === 0
      ? "not_required"
      : recordApproval;
  const approverNames = (approval?.approvers ?? []).map((a) => a.name);

  // At most one header action applies at a time: a prospect being worked is
  // first marked Pending Conversion, and only then can it be converted into a
  // customer. Both are hidden while the prospect awaits approval.
  const pendingConversionStateId = statusData?.statuses.find(
    (s) => s.stateKey === CRM_PENDING_CONVERSION_STATUS,
  )?.stateId;
  let headerAction: ReactNode = null;
  if (
    canMarkPending && pendingConversionStateId
    && canMarkPendingConversion("prospect", statusInfo?.stateKey, approval?.gated)
  ) {
    headerAction = (
      <PendingConversionButton recordId={id} toStateId={pendingConversionStateId} onMarked={handleMarkedPending} />
    );
  } else if (canConvert && canConvertCrmRecord("prospect", statusInfo?.stateKey, approval?.gated)) {
    headerAction = <ConvertRecordButton recordId={id} sourceKey="prospect" onConverted={handleConverted} />;
  }

  async function handleExportPdf() {
    setExportPdfError(undefined);
    setExportingPdf(true);
    try {
      const { exportCrmRecordToPdf } = await import("@/lib/crmPdfExport");
      await exportCrmRecordToPdf({
        recordType: "prospect",
        title: company,
        recordNumber: currentRecord.recordNumber,
        statusLabel: statusInfo?.statusLabel,
        ownerName: users.find((u) => u.id === currentRecord.ownerUserId)?.fullName,
        createdAt: currentRecord.createdAt,
        updatedAt: currentRecord.updatedAt,
        coreFields: cf,
        customFields: currentRecord.customFields,
        lookups,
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
        backLabel="Prospects"
        onBack={() => navigate("/crm/prospect")}
        icon={Users}
        iconBg="bg-workflow-prospect-bg"
        iconColor="text-workflow-prospect-text"
        title={company}
        subtitle="Prospect"
        recordNumber={record.recordNumber}
        statusBadge={(
          <>
            {statusInfo && <Badge color={resolveStatusColor(statusInfo.stateKey, statusInfo.color)}>{statusInfo.statusLabel}</Badge>}
            <HubSpotSyncBadge entityType="prospect" recordId={id} />
            <SalesforceSyncBadge entityType="prospect" recordId={id} />
          </>
        )}
        actions={(
          <>
            {canMarkPending && (
              <MoveStageButton
                workflowKey="prospect"
                recordId={id}
                currentStateId={record.currentStateId}
                gated={approval?.gated}
                onChanged={handleStatusChanged}
              />
            )}
            {headerAction}
          </>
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
              workflowKey="prospect"
              onRejected={() => queryClient.invalidateQueries({ queryKey: ["crm-record", id] })}
            />
          )}
        />
      )}

      {/* Tab bar */}
      <div className="flex shrink-0 border-b border-stone-200 bg-white px-5 3xl:px-12 4xl:px-16 py-2.5">
        <div role="tablist" className={TAB_LIST_CLASS}>
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={tabClass(activeTab === tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Two-column body — stacks on mobile, side-by-side on lg+ */}
      <div className="flex flex-col lg:flex-row gap-6 px-4 py-4 sm:px-5 sm:py-5 3xl:px-12 3xl:py-8 3xl:gap-10 4xl:px-16 4xl:py-10 4xl:gap-14">

        {/* Left column — main content */}
        <div className="flex-1 space-y-3 min-w-0">
          {activeTab === "overview" && (
            <>
              <CrmRecordDetail coreFields={cf} users={users} />
              {Object.keys(record.customFields).length > 0 && (
                <ModernSection title="Custom Fields" index={0} defaultCollapsed>
                  <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                    {Object.entries(record.customFields).map(([key, value]) => (
                      <div key={key} className="space-y-1.5">
                        <label className={fieldLabelCls}>{key}</label>
                        <div className={readonlyCls}>
                          {String(value ?? "") || <span className="text-stone-500">—</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                </ModernSection>
              )}
            </>
          )}

          {activeTab === "files" && (
            <FilesContent ref={null} recordId={id} readOnly={false} />
          )}

          {activeTab === "audit" && (
            <AuditContent recordId={id} workflowKey="prospect" />
          )}

          {activeTab === "activity" && (
            <ActivityLogPanel recordId={id} workflowKey="prospect" />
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
            onEdit={canEdit ? () => navigate(`/crm/prospect/${id}/edit`) : undefined}
            onUploadFile={() => navigate(`/crm/prospect/${id}/edit`, { state: { initialTab: "files" } })}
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
            deleteSlot={(
              <DeleteRecordDialog
                recordId={id}
                workflowKey="prospect"
                label={`Prospect — ${company}`}
                onDeleted={() => {
                  queryClient.invalidateQueries({ queryKey: ["crm-records", "prospect"] });
                  navigate("/crm/prospect");
                }}
              />
            )}
          />
        </div>
      </div>
    </div>
  );
}
