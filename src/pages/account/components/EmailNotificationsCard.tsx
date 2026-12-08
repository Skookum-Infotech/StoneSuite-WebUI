import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, BellRing, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { notificationPreferenceService } from '@/services/notificationPreferenceService'
import { apiErrorMessage } from '@/api/tenantClient'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import type { NotificationPreferences } from '@/types/notificationPreferences'

const PREFERENCES_KEY = ['notification-preferences'] as const
const SAVE_FALLBACK = "We couldn't save your email notification setting."

// Account Settings > Notifications. Whether notifications are also emailed, saved as soon as it is
// toggled. Account emails (password reset, sign-in code, invitation) are addressed by email only, so
// stonesuite-notify never applies this preference to them.
export function EmailNotificationsCard() {
  const queryClient = useQueryClient()
  const saved = useQuery({ queryKey: PREFERENCES_KEY, queryFn: () => notificationPreferenceService.get() })

  const save = useMutation({
    mutationFn: (emailEnabled: boolean) => notificationPreferenceService.setEmailEnabled(emailEnabled),
    onMutate: async (emailEnabled) => {
      await queryClient.cancelQueries({ queryKey: PREFERENCES_KEY })
      const previous = queryClient.getQueryData<NotificationPreferences>(PREFERENCES_KEY)
      if (previous) {
        queryClient.setQueryData<NotificationPreferences>(PREFERENCES_KEY, {
          effective: { ...previous.effective, emailEnabled },
          overrides: { ...previous.overrides, emailEnabled },
        })
      }
      return { previous }
    },
    onSuccess: (_, emailEnabled) => {
      toast.success(emailEnabled ? 'Email notifications are on.' : 'Email notifications are off.')
    },
    onError: (error, _, context) => {
      queryClient.setQueryData(PREFERENCES_KEY, context?.previous)
      toast.error(apiErrorMessage(error, SAVE_FALLBACK))
    },
  })

  return (
    <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
      <div className="border-b border-stone-100 bg-stone-50/60 px-4 py-4 sm:px-6 sm:py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand/20 text-brand-dark">
            <BellRing className="size-4.5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-stone-900">Email notifications</h2>
            <p className="mt-0.5 text-xs text-stone-500">Choose whether your notifications also reach your inbox</p>
          </div>
        </div>
      </div>

      <div className="px-4 py-4 sm:px-6 sm:py-6">
        {saved.isPending ? (
          <div className="flex items-center gap-2 py-4 text-xs text-stone-500">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Loading…
          </div>
        ) : !saved.data ? (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-red-100 bg-red-50 px-4 py-3.5">
            <p className="flex items-center gap-2 text-xs text-destructive">
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              We couldn&apos;t load your email notification setting.
            </p>
            <Button type="button" variant="outline" onClick={() => saved.refetch()} className="h-8 rounded-lg px-3 text-xs">
              Try again
            </Button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p id="email-notifications-label" className="text-xs font-bold text-stone-900">Email me my notifications</p>
              <p id="email-notifications-hint" className="mt-1 text-xs text-stone-500">
                When this is off, notifications still appear in the app but are not emailed to you. Password resets,
                sign-in codes and invitations are always emailed.
              </p>
            </div>
            <Switch
              checked={saved.data.effective.emailEnabled}
              disabled={save.isPending}
              onCheckedChange={(enabled) => save.mutate(enabled)}
              aria-labelledby="email-notifications-label"
              aria-describedby="email-notifications-hint"
            />
          </div>
        )}
      </div>
    </div>
  )
}
