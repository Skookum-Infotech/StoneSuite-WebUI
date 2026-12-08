import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Pencil, X } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { inventoryBundleService } from '@/services/inventoryBundleService';
import { apiErrorMessage } from '@/api/tenantClient';
import { useModalDialog } from '@/hooks/useModalDialog';
import { fieldCls, fieldLabelCls, textareaCls } from '@/components/crm/formUtils';
import { ModalShell } from '@/components/ui/ModalShell';
import { buildBundleUpdate, type BundleEdits } from '@/lib/bundleEdit';
import type { Bundle } from '@/types/inventory';

const MAX_CODE_LENGTH = 50;

type Props = {
  bundle: Bundle;
  /** Why the code can't be changed; the field is editable when omitted. */
  codeLock?: string;
  onClose: () => void;
};

export function EditBundleDialog({ bundle, codeLock, onClose }: Props) {
  const contentRef = useModalDialog(onClose);
  const queryClient = useQueryClient();
  const [edits, setEdits] = useState<BundleEdits>({
    code: bundle.code,
    blockId: bundle.blockId ?? '',
    lot: bundle.lot ?? '',
    notes: bundle.notes ?? '',
  });
  const set = (field: keyof BundleEdits, value: string) => setEdits((prev) => ({ ...prev, [field]: value }));

  const { mutate: save, isPending, error } = useMutation({
    mutationFn: () => inventoryBundleService.updateBundle(bundle.id, buildBundleUpdate(bundle, edits)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory-bundle', bundle.id] });
      queryClient.invalidateQueries({ queryKey: ['inventory-bundles'] });
      toast.success('Bundle updated.');
      onClose();
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    save();
  };

  return createPortal(
    <ModalShell className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-labelledby="edit-bundle-title" onDismiss={() => !isPending && onClose()}>
      <div ref={contentRef} tabIndex={-1} className="mx-4 w-full max-w-sm rounded-xl bg-white p-6 shadow-2xl outline-none">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent"><Pencil className="size-4 text-accent-foreground" /></div>
            <h3 id="edit-bundle-title" className="text-sm font-bold text-stone-900">Edit Bundle</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-stone-400 hover:bg-stone-100"><X className="size-4" /></button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="edit-bundle-code" className={fieldLabelCls}>Code *</label>
              <input id="edit-bundle-code" type="text" value={edits.code} onChange={(e) => set('code', e.target.value)} disabled={Boolean(codeLock)} maxLength={MAX_CODE_LENGTH} className={fieldCls} aria-label="Bundle code" aria-describedby={codeLock ? 'edit-bundle-code-hint' : undefined} required />
              {codeLock && <p id="edit-bundle-code-hint" className="text-2xs text-stone-500">{codeLock}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="edit-bundle-block" className={fieldLabelCls}>Block ID</label>
                <input id="edit-bundle-block" type="text" value={edits.blockId} onChange={(e) => set('blockId', e.target.value)} className={fieldCls} aria-label="Block ID" />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="edit-bundle-lot" className={fieldLabelCls}>Lot</label>
                <input id="edit-bundle-lot" type="text" value={edits.lot} onChange={(e) => set('lot', e.target.value)} className={fieldCls} aria-label="Lot" />
              </div>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="edit-bundle-notes" className={fieldLabelCls}>Notes</label>
              <textarea id="edit-bundle-notes" value={edits.notes} onChange={(e) => set('notes', e.target.value)} rows={3} className={textareaCls} aria-label="Notes" />
            </div>
          </div>

          {error && <p role="alert" className="mt-3 text-xs text-destructive">{apiErrorMessage(error, 'Failed to update bundle.')}</p>}

          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={onClose} disabled={isPending} className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={isPending || !edits.code.trim()} className="rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-stone-950 hover:bg-brand-hover disabled:opacity-50 active:scale-95 transition-all">
              {isPending ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </ModalShell>,
    document.body,
  );
}
