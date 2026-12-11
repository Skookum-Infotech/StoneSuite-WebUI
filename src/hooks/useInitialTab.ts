import { useSearchParams } from 'react-router-dom';

/**
 * A detail page's starting tab: `audit` when linked with `?tab=audit` (the
 * Audit Log's record links), otherwise `fallback`.
 */
export function useInitialTab<T extends string>(fallback: T): T | 'audit' {
  const [searchParams] = useSearchParams();
  return searchParams.get('tab') === 'audit' ? 'audit' : fallback;
}
