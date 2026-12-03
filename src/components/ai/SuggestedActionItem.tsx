import { isAxiosError } from 'axios';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PROPOSED_ACTION_STRINGS as S } from '@/components/proposedAction/proposedActionStrings';
import { proposedActionService } from '@/services/proposedActionService';
import { SuggestedActionRow } from './SuggestedActionRow';

const HTTP_NOT_FOUND = 404;
const noteClass = 'text-stone-500 dark:text-stone-400';

/** Loads one suggestion by id and keeps its latest status while the chat is open. */
export function SuggestedActionItem({ id }: { id: string }) {
  const queryClient = useQueryClient();
  // Deliberately outside the ['proposed-actions'] root: confirming one action
  // invalidates that whole root, which would refetch every row in the list.
  const queryKey = ['assistant-suggestion', id];
  const { data, error, refetch } = useQuery({ queryKey, queryFn: () => proposedActionService.get(id) });

  if (data) {
    return (
      <SuggestedActionRow
        action={data}
        onResolved={(action) => queryClient.setQueryData(queryKey, action)}
        onError={() => void queryClient.invalidateQueries({ queryKey })}
      />
    );
  }
  if (isAxiosError(error) && error.response?.status === HTTP_NOT_FOUND) {
    return <p className={noteClass}>{S.unavailable}</p>;
  }
  if (error) {
    return (
      <p role="alert" className="text-destructive">
        Could not load this suggestion.{' '}
        <button type="button" onClick={() => void refetch()} className="cursor-pointer font-semibold underline">
          Try again
        </button>
      </p>
    );
  }
  return <p className={noteClass}>Loading…</p>;
}
