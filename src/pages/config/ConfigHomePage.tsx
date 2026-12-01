import { Link } from 'react-router-dom';
import { Workflow, ShieldCheck, ArrowRight, UsersRound, UserRound, ScrollText, Upload, Building2, Sparkles, Timer, Link2 } from 'lucide-react';
import { PageHeader } from '@/components/tenant/ui';
import { useUserPermissions } from '@/hooks/useUserPermissions';

/**
 * Configuration hub — the place to build/configure the platform, kept
 * separate from the daily workspace. Extensible: add cards here as new
 * builders come online.
 */
interface ConfigSection {
  to: string;
  icon: typeof Workflow;
  title: string;
  description: string;
  /** When set, the card is hidden from users without this resource:action grant. */
  requires?: { resource: string; action: string };
}

const sections: ConfigSection[] = [
  {
    to: '/config/company-profile',
    icon: Building2,
    title: 'Company Info',
    description: "Your own company's name and address — not a customer's or vendor's.",
  },
  {
    to: '/config/workflows',
    icon: Workflow,
    title: 'Workflows',
    description: 'Design record state machines: states, transitions, guards, and custom fields. Enabled workflows show up in the workspace sidebar.',
  },
  {
    to: '/config/roles',
    icon: ShieldCheck,
    title: 'Roles & Access',
    description: 'Compose roles from the permission catalog (resource × action × scope) and control what each user can do.',
  },
  {
    to: '/config/users',
    icon: UsersRound,
    title: 'Users',
    description: 'Invite team members, assign roles, suspend or deactivate accounts, and manage pending invitations.',
  },
  {
    to: '/config/employees',
    icon: UserRound,
    title: 'Employee',
    description: 'Your staff directory — add employees (with or without a login); an active employee also gets a vendor record so expense claims can be paid.',
    requires: { resource: 'employee', action: 'read' },
  },
  {
    to: '/config/audit',
    icon: ScrollText,
    title: 'Audit Log',
    description: 'Browse who did what across the workspace — every create, update, and status change, newest first.',
  },
  {
    to: '/config/import',
    icon: Upload,
    title: 'Import Data',
    description: 'Bulk-create records from a CSV, XLSX, DOCX, or PDF file — stage, review, and commit.',
  },
  {
    to: '/config/ai-assistant',
    icon: Sparkles,
    title: 'StoneSuite Assistant',
    description: 'Turn the AI assistant on or off for your organization.',
  },
  {
    to: '/config/integrations',
    icon: Link2,
    title: 'Integrations',
    description: 'Connect StoneSuite to other tools, such as QuickBooks Online, and manage their sync.',
    requires: { resource: 'integration', action: 'read' },
  },
  {
    to: '/config/automation',
    icon: Timer,
    title: 'Automation',
    description: 'Payment reminders, expiry and approval reminders, and the workspace pause switch.',
    requires: { resource: 'automation', action: 'read' },
  },
];

export default function ConfigHomePage() {
  const { hasPermission } = useUserPermissions();
  const visible = sections.filter((s) => !s.requires || hasPermission(s.requires.resource, s.requires.action));
  return (
    <div className="p-6 3xl:p-10 4xl:p-14">
      <PageHeader
        title="Configuration"
        subtitle="Build and configure your workspace. Changes here drive the dynamic UI everywhere else."
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((s) => {
          const Icon = s.icon;
          return (
            <Link
              key={s.to}
              to={s.to}
              className="group flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-5 transition-colors hover:border-brand dark:border-stone-800 dark:bg-stone-900"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand/20 text-brand-dark">
                <Icon className="size-5" />
              </div>
              <div>
                <h2 className="flex items-center gap-1 text-sm font-bold text-stone-900 dark:text-white">
                  {s.title}
                  <ArrowRight className="size-3.5 -translate-x-1 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
                </h2>
                <p className="mt-1 text-xs text-stone-500">{s.description}</p>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
