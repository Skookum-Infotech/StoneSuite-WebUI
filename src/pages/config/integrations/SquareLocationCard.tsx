import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { ErrorNote } from '@/components/tenant/ui';
import { SQUARE_LOCATIONS_KEY } from '@/lib/squareQuery';
import { squareService } from '@/services/squareService';
import type { SquareStatus } from '@/types/square';

interface SquareLocationCardProps {
  status: SquareStatus;
  canConfigure: boolean;
  onChosen: (next: SquareStatus) => void;
}

const BUTTON =
  'rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50';
const SECONDARY_BUTTON =
  'rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-200 dark:hover:bg-stone-800';
const CARD = 'rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900';

/**
 * Square takes every payment into one location of the account. Shown while none is
 * chosen (an account with several), and on request to move payments elsewhere.
 */
export function SquareLocationCard({ status, canConfigure, onChosen }: SquareLocationCardProps) {
  const needed = !status.locationId;
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState('');
  const showing = needed || open;
  const locationsQ = useQuery({ queryKey: SQUARE_LOCATIONS_KEY, queryFn: squareService.getLocations, enabled: showing && canConfigure });
  const choose = useMutation({
    mutationFn: (id: string) => squareService.setLocation(id),
    onSuccess: (next) => {
      setOpen(false);
      onChosen(next);
      toast.success('Square location saved.');
    },
  });

  if (!needed && !canConfigure) return null;
  if (!showing) {
    return (
      <section aria-label="Square location" className={`${CARD} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h2 className="text-sm font-semibold text-stone-950 dark:text-white">Payment location</h2>
          <p className="mt-1 text-xs text-stone-500">Square takes each payment into one location of your account.</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Change location"
          className={`${SECONDARY_BUTTON} inline-flex items-center gap-1.5`}
        >
          <MapPin className="size-3.5" aria-hidden="true" />
          Change location
        </button>
      </section>
    );
  }

  const locations = locationsQ.data ?? [];
  return (
    <section aria-label="Square location" className={CARD}>
      <h2 className="text-sm font-semibold text-stone-950 dark:text-white">Choose a location</h2>
      <p className="mt-1 text-xs text-stone-500">
        Square takes each payment into one location of your account.
        {needed && ' No payment links are made until you choose one.'}
      </p>
      {locationsQ.isLoading && <p className="mt-3 text-xs text-stone-500">Loading locations…</p>}
      {locationsQ.error && <ErrorNote>{apiErrorMessage(locationsQ.error, 'Could not load your Square locations.')}</ErrorNote>}
      <fieldset className="mt-3 space-y-2">
        <legend className="sr-only">Square locations</legend>
        {locations.map((l) => (
          <label key={l.id} className="flex items-center gap-2 text-xs text-stone-800 dark:text-stone-200">
            <input
              type="radio"
              name="square-location"
              value={l.id}
              checked={(picked || status.locationId) === l.id}
              onChange={() => setPicked(l.id)}
              aria-label={`${l.name} (${l.currency})`}
            />
            {l.name} <span className="text-stone-500">({l.currency})</span>
          </label>
        ))}
      </fieldset>
      {choose.error && <ErrorNote>{apiErrorMessage(choose.error, 'Could not save the location.')}</ErrorNote>}
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          disabled={choose.isPending || !picked || picked === status.locationId}
          onClick={() => choose.mutate(picked)}
          aria-label="Save location"
          className={BUTTON}
        >
          {choose.isPending ? 'Saving…' : 'Save location'}
        </button>
        {!needed && (
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Cancel"
            className={SECONDARY_BUTTON}
          >
            Cancel
          </button>
        )}
      </div>
    </section>
  );
}
