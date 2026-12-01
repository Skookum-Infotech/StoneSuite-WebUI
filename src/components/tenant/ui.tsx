import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * "Back to …" link for the right-hand end of a page header (PageHeader's `action`, or the
 * actions group of a custom header) — never a row of its own above the title, which pushes
 * the header down and breaks its alignment with the rest of the page.
 */
export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium text-brand-dark underline-offset-2 hover:underline"
    >
      <ArrowLeft className="size-3.5" aria-hidden="true" />
      {children}
    </Link>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex items-start justify-between gap-4">
      <div>
        <h1 className="text-xl font-bold text-stone-900 dark:text-white">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-stone-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Badge({
  children,
  color,
  className,
  size = 'default',
}: {
  children: ReactNode;
  color?: string;
  className?: string;
  size?: 'sm' | 'default';
}) {
  // When a hex color is provided (workflow state), tint with it; otherwise use a neutral chip.
  const style = color ? { backgroundColor: `${color}28`, color, borderColor: `${color}70` } : undefined;
  return (
    <span
      style={style}
      className={cn(
        'inline-flex items-center rounded-full border font-semibold whitespace-nowrap',
        size === 'sm'
          ? 'gap-1 px-1.5 py-px text-[10px]'
          : 'gap-1.5 px-2.5 py-0.5 text-label',
        !color && 'border-stone-200 bg-stone-100 text-stone-600 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300',
        className,
      )}
    >
      {color && (
        <span
          className={cn('shrink-0 rounded-full', size === 'sm' ? 'size-1' : 'size-1.5')}
          style={{ backgroundColor: color }}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-2 py-10 text-sm text-stone-500">
      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      {label}
    </div>
  );
}

export function ErrorNote({
  children,
  role = 'alert',
  id,
}: {
  children: ReactNode;
  role?: 'alert' | 'status';
  id?: string;
}) {
  return (
    <div
      id={id}
      role={role}
      className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600 dark:bg-red-950/30">
      {children}
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-stone-300 p-8 text-center text-sm text-stone-500 dark:border-stone-700">
      {children}
    </div>
  );
}
