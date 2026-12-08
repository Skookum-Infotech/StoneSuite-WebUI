import { useId } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { fieldCls } from '@/components/crm/formUtils';
import { Select } from '@/components/ui/select';
import { RAMP_OWNERS_KEY, RAMP_STATUS_KEY } from '@/lib/rampQuery';
import { rampService } from '@/services/rampService';
import type { RampStatus } from '@/types/ramp';

interface RampVendorOwnerRowProps {
  status: RampStatus;
  canConfigure: boolean;
}

const OWNERS_STALE_MS = 5 * 60 * 1000;

/** Who in Ramp owns the vendors StoneSuite adds there. */
export function RampVendorOwnerRow({ status, canConfigure }: RampVendorOwnerRowProps) {
  const qc = useQueryClient();
  const descId = useId();
  const owners = useQuery({
    queryKey: RAMP_OWNERS_KEY,
    queryFn: rampService.vendorOwners,
    enabled: canConfigure,
    staleTime: OWNERS_STALE_MS,
    retry: false,
  });
  const setOwner = useMutation({
    mutationFn: (userId: string) => rampService.setVendorOwner(userId),
    onSuccess: (next) => {
      qc.setQueryData(RAMP_STATUS_KEY, next);
      toast.success(next.vendorOwnerName ? `${next.vendorOwnerName} will own new Ramp vendors.` : 'New Ramp vendors will have no owner.');
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'Could not set the vendor owner.')),
  });

  const chosen = status.vendorOwnerId ?? '';
  const people = owners.data ?? [];
  // The chosen person may have been deactivated in Ramp since: keep showing the name.
  const chosenIsListed = people.some((p) => p.id === chosen);

  return (
    <div className="rounded-lg border border-stone-200 px-4 py-3 dark:border-stone-800">
      <p className="text-sm font-semibold text-stone-900 dark:text-white">Vendor owner</p>
      <p id={descId} className="mt-0.5 text-xs text-stone-500">
        Ramp asks for a vendor&apos;s owner before its bill can be created. This person owns the vendors StoneSuite adds
        to Ramp from now on. For a vendor already there, set the owner in Ramp.
      </p>
      {!canConfigure && (
        <p className="mt-2 text-xs text-stone-900 dark:text-white">{status.vendorOwnerName || 'Not chosen'}</p>
      )}
      {canConfigure && owners.isError && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {apiErrorMessage(owners.error, "Could not load Ramp's users.")}
        </p>
      )}
      {canConfigure && !owners.isError && (
        <Select
          value={chosen}
          onChange={(e) => setOwner.mutate(e.target.value)}
          disabled={owners.isPending || setOwner.isPending}
          className={`${fieldCls} mt-2 max-w-md`}
          aria-label="Vendor owner"
          aria-describedby={descId}
        >
          <option value="">No owner</option>
          {chosen && !chosenIsListed && <option value={chosen}>{status.vendorOwnerName || chosen}</option>}
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.email && p.email !== p.name ? `${p.name} (${p.email})` : p.name}
            </option>
          ))}
        </Select>
      )}
    </div>
  );
}
