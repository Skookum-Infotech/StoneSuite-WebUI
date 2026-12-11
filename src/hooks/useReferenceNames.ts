import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { lookupService } from '@/services/lookupService';
import { referenceNames, type ReferenceNames } from '@/lib/auditNames';

const STALE_MS = 5 * 60 * 1000;

/** Names for the references in audit snapshots; empty until loaded or if refused. */
export function useReferenceNames(): ReferenceNames {
  const { data } = useQuery({
    queryKey: ['crm-lookups'],
    queryFn: lookupService.getCrmLookups,
    retry: false,
    staleTime: STALE_MS,
  });
  return useMemo(() => referenceNames(data), [data]);
}
