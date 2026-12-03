import { useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { buildPanelSteps, type WorkflowStageView } from '@/lib/workflowStages';
import { progressStatusColor } from '@/lib/progressStatusColor';
import { STAGE_ICONS } from '@/components/tenant/workflowStageIcons';
import { stagePalette } from '@/components/tenant/workflowStagePalette';

/** One text size for the heading, every step and the more-steps control. */
const PANEL_TEXT = 'text-xs leading-4';
const UPCOMING_RING = '#e0dedb';
const WHITE = '#ffffff';
/** Hex alpha suffixes: a done step's faded ring, its pale fill, and the
 *  connector between two done steps. */
const DONE_RING_ALPHA = '66';
const DONE_FILL_ALPHA = '1f';
const CONNECTOR_ALPHA = '88';

interface WorkflowStagePanelProps {
  stage: WorkflowStageView;
  /** The viewed record's own status; used when the stage is the current page. */
  hereStatusCode: string;
}

/** Panel for one workflow stage: the sub-statuses of its record (all unreached
 *  while it has none), or a short list of records when the stage holds several.
 *  Stays open while the cursor moves into it, so its links and "more steps"
 *  control are reachable. */
export function WorkflowStagePanel({ stage, hereStatusCode }: WorkflowStagePanelProps) {
  const single = stage.records.length === 1 ? stage.records[0] : undefined;
  const statusCode = stage.state === 'here' ? hereStatusCode : (single?.statusCode ?? '');
  const showSteps = stage.state === 'here' || stage.records.length < 2;

  return (
    <div
      role="tooltip"
      className="absolute right-full top-0 z-30 mr-2 w-52 rounded-xl border border-stone-200 bg-white p-3 shadow-md"
    >
      {showSteps ? (
        <SubStatusList
          stage={stage}
          statusCode={statusCode}
          title={single ? `${stage.label} ${single.number}` : stage.label}
          // The record on screen needs no link to itself.
          to={single && stage.state !== 'here' ? `${stage.route}/${single.id}` : undefined}
        />
      ) : (
        <>
          <p className="mb-1.5 text-xs font-semibold text-stone-500">{stage.label} records</p>
          <ul className="space-y-1">
            {stage.records.map((r) => (
              <li key={r.id} className="flex justify-between gap-2 text-xs">
                <Link to={`${stage.route}/${r.id}`} className="font-medium text-stone-900 hover:underline">{r.number}</Link>
                <span className="text-stone-500">{r.status}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {stage.hidden && <p className="mt-1.5 text-2xs text-stone-400">Some records are not shown.</p>}
    </div>
  );
}

interface SubStatusListProps {
  stage: WorkflowStageView;
  statusCode: string;
  title: string;
  /** The record's detail page; the heading is plain text without it. */
  to?: string;
}

/** Sub-statuses as a dot list. Every marker is a 16px circle with its dot
 *  centred: a passed status a faded ring with a dot in its own status colour (the
 *  one its pill uses), the current one a crisp ring with a larger dot, anything
 *  not reached yet an empty grey ring. The connector runs only in the gap between
 *  two circles (8px, touching both), so it never draws inside one. The header
 *  keeps the stage's palette. */
function SubStatusList({ stage, statusCode, title, to }: SubStatusListProps) {
  const [expanded, setExpanded] = useState(false);
  const { steps, hiddenCount } = buildPanelSteps(stage.module, statusCode, stage.window, expanded);
  const pal = stagePalette(stage);
  const Icon = STAGE_ICONS[stage.key];
  return (
    <>
      <div className="mb-1.5 flex items-center gap-1.5">
        <span className="grid size-[18px] place-items-center rounded-[5px]" style={{ backgroundColor: pal.tint }}>
          <Icon className="size-3" style={{ color: pal.ink }} aria-hidden="true" />
        </span>
        <p className={cn(PANEL_TEXT, 'font-semibold')} style={{ color: pal.ink }}>
          {to ? <Link to={to} aria-label={`Open ${title}`} className="underline underline-offset-2">{title}</Link> : title}
        </p>
      </div>
      <ul>
        {steps.map((s, i) => {
          const color = progressStatusColor(stage.module, s.code);
          const reached = s.state !== 'upcoming';
          return (
            <li key={s.code} className={cn('relative flex h-6 items-center gap-2.5', PANEL_TEXT, reached ? 'text-stone-900' : 'text-stone-400')}>
              {(i < steps.length - 1 || hiddenCount > 0) && (
                <span
                  aria-hidden="true"
                  className={cn('absolute left-[7px] top-5 h-2 w-0.5', s.state !== 'done' && 'bg-stone-200')}
                  style={s.state === 'done' ? { backgroundColor: `${color}${CONNECTOR_ALPHA}` } : undefined}
                />
              )}
              <span
                aria-hidden="true"
                className="relative z-10 grid size-4 shrink-0 place-items-center rounded-full border-2"
                style={{
                  borderColor: s.state === 'done' ? `${color}${DONE_RING_ALPHA}` : reached ? color : UPCOMING_RING,
                  backgroundColor: s.state === 'done' ? `${color}${DONE_FILL_ALPHA}` : WHITE,
                }}
              >
                {s.state === 'done' && <span className="size-1.5 rounded-full" style={{ backgroundColor: color }} />}
                {s.state === 'current' && <span className="size-2 rounded-full" style={{ backgroundColor: color }} />}
              </span>
              <span className={cn(s.state === 'current' && 'font-semibold')}>{s.label}</span>
              {s.state === 'current' && <span className="sr-only"> (current)</span>}
            </li>
          );
        })}
        {(hiddenCount > 0 || expanded) && (
          <li className={cn('flex h-6 items-center text-stone-500', PANEL_TEXT)}>
            <button type="button" onClick={() => setExpanded(!expanded)} className="flex items-center gap-2.5 hover:text-stone-900">
              <span aria-hidden="true" className="size-4 shrink-0 rounded-full border-2 border-stone-200 bg-white" />
              {expanded ? 'Show fewer' : `+ ${hiddenCount} more steps`}
            </button>
          </li>
        )}
      </ul>
    </>
  );
}
