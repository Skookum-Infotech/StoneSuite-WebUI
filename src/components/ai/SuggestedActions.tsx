import { SuggestedActionItem } from './SuggestedActionItem';

/** The changes an answer prepared, each waiting for the user's own Confirm or Cancel. */
export function SuggestedActions({ ids }: { ids: string[] }) {
  return (
    <ul
      aria-label="Suggested actions"
      className="divide-y divide-stone-200 rounded-xl border border-stone-200 dark:divide-white/10 dark:border-white/10"
    >
      {ids.map((id) => (
        <li key={id} className="px-3 py-2 text-xs">
          <SuggestedActionItem id={id} />
        </li>
      ))}
    </ul>
  );
}
