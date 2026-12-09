import { Check } from 'lucide-react';
import type { ReactNode } from 'react';

interface IntegrationGuideStepProps {
  number: number;
  title: string;
  done?: boolean;
  children: ReactNode;
}

/** One step of the setup guide; its number turns into a tick once the step is done. */
export function IntegrationGuideStep({ number, title, done = false, children }: IntegrationGuideStepProps) {
  return (
    <li className="flex gap-3">
      <span
        className={`flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
          done ? 'bg-emerald-600 text-white' : 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-200'
        }`}
      >
        {done ? <Check className="size-3.5" aria-label="Done" /> : number}
      </span>
      <div className="min-w-0 flex-1 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
        <h3 className="pt-0.5 font-semibold text-stone-950 dark:text-white">{title}</h3>
        {children}
      </div>
    </li>
  );
}
