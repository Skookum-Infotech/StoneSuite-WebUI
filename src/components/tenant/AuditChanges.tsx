import { diffSnapshots } from '@/lib/auditDiff';
import { activityOf } from '@/lib/auditLog';
import { useReferenceNames } from '@/hooks/useReferenceNames';

interface Props {
  oldValue?: Record<string, unknown>;
  newValue?: Record<string, unknown>;
  action: string;
}

/** Shows the changed fields of one save as a Field / Old Value / New Value table. */
export function AuditChanges({ oldValue, newValue, action }: Props) {
  const names = useReferenceNames();
  const activity = activityOf(action);
  const changes = diffSnapshots(
    oldValue ?? (activity === 'created' ? {} : undefined),
    newValue ?? (activity === 'deleted' ? {} : undefined),
    names,
  );
  if (changes.length === 0) {
    const missingOld = !oldValue && newValue && activity === 'updated';
    return (
      <p className="text-2xs italic text-stone-500">
        {missingOld ? 'Previous values were not recorded.' : 'No field changes recorded.'}
      </p>
    );
  }
  return (
    <table
      className="w-full border border-stone-200 bg-white text-left text-2xs"
      aria-label="Changed fields"
    >
      <thead className="bg-stone-50 uppercase tracking-wider text-stone-500">
        <tr>
          <th className="px-3 py-2 font-semibold">Field</th>
          <th className="px-3 py-2 font-semibold">Old Value</th>
          <th className="px-3 py-2 font-semibold">New Value</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-stone-100">
        {changes.map((c) => (
          <tr key={c.field} className="align-top text-stone-800">
            <td className="px-3 py-2 font-medium">{c.label}</td>
            <td className="px-3 py-2 break-all">{c.from}</td>
            <td className="px-3 py-2 break-all">{c.to}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
