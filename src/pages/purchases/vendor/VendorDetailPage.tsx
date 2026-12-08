import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building, Upload, Pencil, FileDown, Loader2, UserRound } from 'lucide-react';
import { vendorService } from '@/services/vendorService';
import { lookupService } from '@/services/lookupService';
import { apiErrorMessage } from '@/api/tenantClient';
import { Spinner, ErrorNote, Badge } from '@/components/tenant/ui';
import { FilesContent } from '@/components/crm/CrmSubTabsPanel';
import { CrmPageHeader } from '@/pages/crm/components/CrmPageHeader';
import { useBreadcrumbStore } from '@/store/useBreadcrumbStore';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { TAB_LIST_CLASS, tabClass } from '@/components/ui/tabStyles';
import { VENDOR_STATUS_COLORS, type Vendor } from '@/types/vendor';
import type { PurchasesPdfSection } from '@/lib/purchasesPdfExport';
import { VendorOverviewTab } from './components/VendorOverviewTab';
import { VendorAuditTab } from './components/VendorAuditTab';
import { VendorTransactionsTab } from './components/transactions/VendorTransactionsTab';
import { VENDOR_TABS, useVendorTab } from './components/vendorTabs';
import { DeleteVendorDialog } from './components/DeleteVendorDialog';
import { DangerZoneCard } from '@/components/tenant/DangerZoneCard';
import { RampSyncBadge } from '@/components/tenant/RampSyncBadge';
import { formatDateValue } from '@/lib/dateUtils';

function fmtDate(iso?: string): string {
  if (!iso) return '—';
  return formatDateValue(iso, undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function VendorDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useVendorTab();
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportPdfError, setExportPdfError] = useState<string>();

  const { hasPermission, isLoading: permissionsLoading } = useUserPermissions();
  const canEdit = permissionsLoading || hasPermission('vendor', 'update');
  const canDelete = permissionsLoading || hasPermission('vendor', 'delete');

  const { data: vendor, isLoading, error } = useQuery({
    queryKey: ['vendor', id],
    queryFn: () => vendorService.getVendor(id),
    enabled: Boolean(id),
  });

  const { data: lookups } = useQuery({
    queryKey: ['crm-lookups'],
    queryFn: lookupService.getCrmLookups,
    staleTime: 10 * 60 * 1000,
  });

  const setLabel = useBreadcrumbStore((s) => s.setLabel);
  const clearLabel = useBreadcrumbStore((s) => s.clearLabel);
  useEffect(() => {
    if (vendor?.displayName) {
      setLabel(id, vendor.displayName);
      return () => clearLabel(id);
    }
  }, [id, vendor?.displayName, setLabel, clearLabel]);

  if (isLoading) return <div className="p-6"><Spinner label="Loading vendor…" /></div>;
  if (error || !vendor)
    return <div className="p-6"><ErrorNote>{apiErrorMessage(error, 'Failed to load vendor.')}</ErrorNote></div>;

  const color = VENDOR_STATUS_COLORS[vendor.status] ?? '#a8a29e';
  const country = vendor.nationalityCountryId !== null && vendor.nationalityCountryId !== undefined
    ? lookups?.countries.find((c) => c.id === vendor.nationalityCountryId)
    : undefined;
  const countryName = country?.name;
  const state = lookups?.states.find((s) => s.id === vendor.stateId);
  const region = { state: state?.name, country: lookups?.countries.find((c) => c.id === state?.countryId)?.name };

  async function handleExportPdf() {
    if (!vendor) return;
    setExportPdfError(undefined);
    setExportingPdf(true);
    try {
      const { exportPurchasesRecordToPdf } = await import('@/lib/purchasesPdfExport');
      const isPerson = vendor.vendorType !== 'Organization';
      await exportPurchasesRecordToPdf({
        recordType: 'vendor',
        title: vendor.displayName || 'Vendor',
        recordNumber: vendor.vendorNumber,
        statusLabel: vendor.status,
        issueDate: fmtDate(vendor.createdAt),
        issueDateLabel: 'Created',
        dueDate: fmtDate(vendor.updatedAt),
        dueDateLabel: 'Updated',
        sections: isPerson ? [
          {
            title: 'Personal Identity',
            rows: [
              ['Vendor Type', vendor.vendorType],
              ['Honorific Prefix', vendor.honorificPrefix || ''],
              ['First Name', vendor.givenName || ''],
              ['Middle Name', vendor.additionalName || ''],
              ['Last Name', vendor.familyName || ''],
              ['Honorific Suffix', vendor.honorificSuffix || ''],
              ['Job Title', vendor.jobTitle || ''],
            ],
          },
          {
            title: 'Personal Details',
            rows: [
              ['Gender', vendor.gender || ''],
              ['Nationality', countryName || ''],
              ['Personal Height', vendor.height || ''],
              ['Net Worth', vendor.netWorth || ''],
            ],
          },
          ...vendorSharedSections(vendor, region),
        ] : [
          {
            title: 'Company Details',
            rows: [
              ['Vendor Type', vendor.vendorType],
              ['Legal Business Name', vendor.legalName || ''],
              ['Company Registration Info / Certification', vendor.registrationInfo || ''],
              ['DUNS Number', vendor.dunsNumber || ''],
              ['Department / Sub-organization', vendor.department || ''],
            ],
          },
          {
            title: 'Company Lifecycle',
            rows: [
              ['Founding Date', vendor.foundingDate ? fmtDate(vendor.foundingDate) : ''],
              ['Founding Location', vendor.foundingLocation || ''],
              ['Dissolution Date', vendor.dissolutionDate ? fmtDate(vendor.dissolutionDate) : ''],
            ],
          },
          ...vendorSharedSections(vendor, region),
          {
            title: 'Accepted Payment Methods',
            rows: [['Methods', (vendor.acceptedPaymentMethods ?? []).join(', ')]],
          },
          {
            title: 'Compliance Policies',
            rows: [
              ['Ethics Policy', vendor.compliancePolicies?.ethicsPolicyUrl || ''],
              ['Diversity Policy', vendor.compliancePolicies?.diversityPolicyUrl || ''],
              ['Corrections Policy', vendor.compliancePolicies?.correctionsPolicyUrl || ''],
              ['Actionable Feedback Policy', vendor.compliancePolicies?.actionableFeedbackPolicyUrl || ''],
            ],
          },
        ],
      });
    } catch (err) {
      setExportPdfError(apiErrorMessage(err, 'Failed to export PDF.'));
    } finally {
      setExportingPdf(false);
    }
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-stone-50">
      <CrmPageHeader
        backLabel="Vendors"
        onBack={() => navigate('/purchases/vendor')}
        icon={Building}
        title={vendor.displayName || 'Vendor'}
        subtitle={vendor.vendorType}
        recordNumber={vendor.vendorNumber}
        statusBadge={(
          <>
            <Badge color={color}>{vendor.status}</Badge>
            <RampSyncBadge entityType="vendor" recordId={id} />
          </>
        )}
      />

      {/* Tab bar */}
      <div className="flex shrink-0 overflow-x-auto overflow-y-hidden border-b border-stone-200 bg-white px-5 3xl:px-12 4xl:px-16 modal-scrollbar py-2.5">
        <div role="tablist" className={TAB_LIST_CLASS}>
          {VENDOR_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={tabClass(activeTab === tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 px-4 py-4 sm:px-5 sm:py-5 3xl:px-12 3xl:py-8 3xl:gap-10 4xl:px-16 4xl:py-10 4xl:gap-14">
        {/* Left column */}
        <div className="flex-1 space-y-3 min-w-0">
          {activeTab === 'overview' && <VendorOverviewTab vendor={vendor} countryName={countryName} countryCode={country?.code} region={region} />}
          {activeTab === 'transactions' && <VendorTransactionsTab vendorId={id} />}
          {activeTab === 'audit' &&<VendorAuditTab vendorId={id} />}
          {activeTab === 'files' && <FilesContent ref={null} recordId={id} readOnly={false} />}

          <div className="h-6" />
        </div>

        {/* Right sidebar */}
        <div className="lg:w-72 lg:shrink-0 lg:sticky lg:top-[4.5rem] lg:h-fit lg:self-start">
          <div className="rounded-xl border border-stone-200 bg-white shadow-sm p-4 space-y-3 mb-4">
            <p className="text-xs font-semibold text-stone-500">Quick Actions</p>
            <div className="space-y-0.5">
              {vendor.vendorType !== 'Employee' && (
              <button
                type="button"
                onClick={() => navigate(`/purchases/vendor/${id}/edit`, { state: { initialTab: 'files' } })}
                className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
              >
                <Upload className="size-4 text-stone-400 shrink-0" />
                Upload file
              </button>
              )}
              {canEdit && vendor.vendorType !== 'Employee' && (
                <button
                  type="button"
                  onClick={() => navigate(`/purchases/vendor/${id}/edit`)}
                  className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
                >
                  <Pencil className="size-4 text-stone-400 shrink-0" />
                  Edit vendor
                </button>
              )}
              {vendor.vendorType === 'Employee' && vendor.employeeId && (
                <button
                  type="button"
                  onClick={() => navigate(`/config/employees/${vendor.employeeId}`)}
                  aria-label="Open this vendor's employee record"
                  className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left"
                >
                  <UserRound className="size-4 text-stone-400 shrink-0" />
                  Open employee
                </button>
              )}
              <button
                type="button"
                onClick={handleExportPdf}
                disabled={exportingPdf}
                className="flex items-center gap-2.5 hover:bg-stone-50 rounded-lg px-3 py-2 cursor-pointer text-xs text-stone-700 w-full transition-colors text-left disabled:opacity-60 disabled:cursor-not-allowed"
                aria-label="Export as PDF"
              >
                {exportingPdf ? <Loader2 className="size-4 text-stone-400 shrink-0 animate-spin" /> : <FileDown className="size-4 text-stone-400 shrink-0" />}
                {exportingPdf ? 'Exporting…' : 'Export PDF'}
              </button>
            </div>
            {exportPdfError && (
              <p role="alert" className="text-2xs text-destructive">{exportPdfError}</p>
            )}
          </div>

          <div className="rounded-xl border border-stone-200 bg-white shadow-sm p-4 space-y-3 mb-4">
            <p className="text-xs font-semibold text-stone-500">Status</p>
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Status</span>
              <Badge color={color}>{vendor.status}</Badge>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Vendor Type</span>
              <span className="text-stone-700">{vendor.vendorType}</span>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-stone-100 text-xs">
              <span className="text-stone-500">Created</span>
              <span className="text-stone-700">{fmtDate(vendor.createdAt)}</span>
            </div>
            <div className="flex justify-between items-center py-2 text-xs">
              <span className="text-stone-500">Updated</span>
              <span className="text-stone-700">{fmtDate(vendor.updatedAt)}</span>
            </div>
          </div>

          {canDelete && (
            <DangerZoneCard>
              <DeleteVendorDialog
                vendorId={id}
                label={vendor.displayName}
                onDeleted={() => {
                  queryClient.invalidateQueries({ queryKey: ['vendors'] });
                  navigate('/purchases/vendor');
                }}
              />
            </DangerZoneCard>
          )}
        </div>
      </div>
    </div>
  );
}

/** Sections shared by both vendorType branches of the PDF export — mirrors
 *  VendorOverviewTab's "Contact & Location" / "Business Identifiers" /
 *  "Brand & Recognition" sections, which render regardless of Person vs.
 *  Organization. */
function vendorSharedSections(vendor: Vendor, region: { state?: string; country?: string }): PurchasesPdfSection[] {
  return [
    {
      title: 'Contact & Location',
      rows: [
        ['Email Address', vendor.email || ''],
        ['Fax Number', vendor.faxNumber || ''],
        ['Physical Address', vendor.physicalAddress || ''],
        ['Country', region.country || ''],
        ['State / Province', region.state || ''],
        ['Contact Type', vendor.contactPoint?.contactType || ''],
        ['Contact Telephone', vendor.contactPoint?.telephone || ''],
        ['Contact Email', vendor.contactPoint?.email || ''],
      ],
    },
    {
      title: 'Business Identifiers',
      rows: [
        ['Global Location Number (GLN)', vendor.globalLocationNumber || ''],
        ['ISIC V4 Code', vendor.isicV4Code || ''],
      ],
    },
    {
      title: 'Brand & Recognition',
      rows: [
        ['Associated Brands', (vendor.associatedBrands ?? []).join(', ')],
        ['Awards Won', vendor.awardsWon || ''],
      ],
    },
    {
      title: 'Commerce & Funding',
      rows: [
        ['Funding / Funder Information', vendor.funder || ''],
        ['Offer Catalog Link', vendor.hasOfferCatalogUrl || ''],
        ['Point of Sale (POS) Locations', vendor.pointOfSaleLocations || ''],
      ],
    },
  ];
}
