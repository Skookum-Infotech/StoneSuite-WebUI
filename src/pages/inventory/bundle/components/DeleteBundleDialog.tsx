import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { inventoryBundleService } from '@/services/inventoryBundleService';
import { apiErrorMessage } from '@/api/tenantClient';
import { useModalDialog } from '@/hooks/useModalDialog';
import { ModalShell } from '@/components/ui/ModalShell';
import type { Bundle } from '@/types/inventory';

export function DeleteBundleDialog({ bundle, onClose }: { bundle: Bundle; onClose: () => void }) {
  const contentRef = useModalDialog(onClose);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { mutate: del, isPending, error } = useMutation({
    mutationFn: () => inventoryBundleService.deleteBundle(bundle.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory-bundles'] });
      toast.success(`${bundle.code} deleted.`);
      navigate('/inventory/bundle');
    },
  });

  return createPortal(
    <ModalShell className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-labelledby="delete-bundle-title" onDismiss={() => !isPending && onClose()}>
      <div ref={contentRef} tabIndex={-1} className="mx-4 w-full max-w-sm rounded-xl bg-white p-6 shadow-2xl outline-none">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-destructive/10"><AlertTriangle className="size-4 text-destructive" /></div>
            <div>
              <h3 id="delete-bundle-title" className="text-sm font-bold text-stone-900">Delete bundle?</h3>
              <p className="text-xs text-stone-500 mt-0.5">This action cannot be undone.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-stone-400 hover:bg-stone-100"><X className="size-4" /></button>
        </div>
        <p className="text-xs text-stone-600 mb-4"><span className="font-semibold">{bundle.code}</span> will be removed from the bundle list.</p>
        {error && <p role="alert" className="mb-3 text-xs text-destructive">{apiErrorMessage(error, 'Failed to delete bundle.')}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={isPending} className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-50">Cancel</button>
          <button type="button" onClick={() => del()} disabled={isPending} className="rounded-lg bg-destructive px-3 py-1.5 text-xs font-semibold text-white hover:bg-destructive/90 disabled:opacity-50 active:scale-95 transition-all">
            {isPending ? 'Deleting…' : 'Delete Bundle'}
          </button>
        </div>
      </div>
    </ModalShell>,
    document.body,
  );
}
