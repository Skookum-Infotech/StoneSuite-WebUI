import { useId } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { describeRampWebhook, type RampWebhookTone } from '@/lib/rampWebhook';
import { RAMP_STATUS_KEY } from '@/lib/rampQuery';
import { rampService } from '@/services/rampService';
import type { RampStatus } from '@/types/ramp';

interface RampWebhookRowProps {
  status: RampStatus;
  canConfigure: boolean;
}

const TONE_CLASS: Record<RampWebhookTone, string> = {
  ok: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  waiting: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
  off: 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300',
  error: 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300',
};

/** Whether Ramp posts its bill changes to StoneSuite as they happen, and the button that sets that up. */
export function RampWebhookRow({ status, canConfigure }: RampWebhookRowProps) {
  const qc = useQueryClient();
  const labelId = useId();
  const descId = useId();
  const webhook = describeRampWebhook(status.webhook);
  const lastEventAt = status.webhook?.lastEventAt;

  const setUp = useMutation({
    mutationFn: () => rampService.setUpWebhook(),
    onSuccess: (next) => {
      qc.setQueryData(RAMP_STATUS_KEY, next);
      const state = next.webhook?.state;
      if (state === 'active' || state === 'pending') {
        toast.success('Ramp webhook set up.');
      } else {
        toast.error(describeRampWebhook(next.webhook).detail);
      }
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'Could not set up the Ramp webhook.')),
  });

  return (
    <div className="flex items-start justify-between gap-4 rounded-lg border border-stone-200 px-4 py-3 dark:border-stone-800">
      <div className="min-w-0">
        <p id={labelId} className="flex flex-wrap items-center gap-2 text-sm font-semibold text-stone-900 dark:text-white">
          Instant updates from Ramp
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${TONE_CLASS[webhook.tone]}`}>
            {webhook.label}
          </span>
        </p>
        <p id={descId} className="mt-0.5 text-xs text-stone-500">
          {webhook.detail}
          {lastEventAt && ` Last event: ${new Date(lastEventAt).toLocaleString()}.`}
        </p>
      </div>
      {canConfigure && webhook.canSetUp && (
        <button
          type="button"
          onClick={() => setUp.mutate()}
          disabled={setUp.isPending}
          aria-label="Set up the Ramp webhook"
          aria-describedby={descId}
          className="shrink-0 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50 dark:border-stone-700 dark:text-stone-200 dark:hover:bg-stone-800"
        >
          {setUp.isPending ? 'Setting up…' : status.webhook?.state === 'active' ? 'Set up again' : 'Set up webhook'}
        </button>
      )}
    </div>
  );
}
