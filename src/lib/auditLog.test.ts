import { describe, it, expect } from 'vitest'
import {
  buildAuditParams,
  hasActiveFilters,
  activityOf,
  actorLabel,
  formatAuditTime,
  dayStartRfc3339,
  dayEndRfc3339,
  humanizeToken,
  resourceLabel,
  UNKNOWN_ACTOR_LABEL,
  AUDIT_PAGE_SIZE,
  AUDIT_RESOURCES,
  AUDIT_ACTIONS,
} from './auditLog'
import { EMPTY_AUDIT_FILTERS, type AuditEntry } from '@/types/audit'

function entry(overrides: Partial<AuditEntry> = {}): AuditEntry {
  return {
    id: 'e1',
    actorUserId: null,
    actorEmail: '',
    recordNumber: '',
    action: 'update',
    resource: 'refund',
    resourceId: 'r1',
    details: null,
    createdAt: '2026-07-01T12:00:00Z',
    ...overrides,
  }
}

describe('buildAuditParams', () => {
  it('always includes the page size limit and nothing else when unfiltered', () => {
    expect(buildAuditParams(EMPTY_AUDIT_FILTERS, '')).toEqual({ limit: AUDIT_PAGE_SIZE })
  })

  it('includes only the filters that are set', () => {
    const params = buildAuditParams(
      { ...EMPTY_AUDIT_FILTERS, resource: 'refund', search: ' RF-1 ' },
      '',
    )
    expect(params).toEqual({ limit: AUDIT_PAGE_SIZE, resource: 'refund', q: 'RF-1', tz: expect.any(String) })
  })

  it.each([
    ['created', 'create', 'update'],
    ['updated', 'transition', 'create'],
    ['deleted', 'delete', 'create'],
  ])('sends the actions behind the %s activity', (activity, included, excluded) => {
    const actions = buildAuditParams({ ...EMPTY_AUDIT_FILTERS, activity }, '').action?.split(',')
    expect(actions).toContain(included)
    expect(actions).not.toContain(excluded)
  })

  it('forwards the cursor unchanged — never constructs or mutates it', () => {
    const opaque = 'MjAyNi0wNy0wMVQxMjowMDowMFp8YWJj'
    const params = buildAuditParams(EMPTY_AUDIT_FILTERS, opaque)
    expect(params.cursor).toBe(opaque)
  })

  it('converts from/to day inputs to RFC3339 day-start/day-end instants in local time', () => {
    // The instants are anchored to the browser's local timezone (the day
    // input represents a local calendar day), so the expected value is
    // derived the same way rather than hardcoding a UTC offset.
    const params = buildAuditParams(
      { ...EMPTY_AUDIT_FILTERS, from: '2026-07-01', to: '2026-07-02' },
      '',
    )
    expect(params.from).toBe(new Date('2026-07-01T00:00:00.000').toISOString())
    expect(params.to).toBe(new Date('2026-07-02T23:59:59.999').toISOString())
  })
})

describe('hasActiveFilters', () => {
  it('is false for the empty filter set', () => {
    expect(hasActiveFilters(EMPTY_AUDIT_FILTERS)).toBe(false)
  })

  it('is true when any single field is set', () => {
    expect(hasActiveFilters({ ...EMPTY_AUDIT_FILTERS, actor: 'u1' })).toBe(true)
  })
})

describe('dayStartRfc3339 / dayEndRfc3339', () => {
  it('returns undefined for a blank day', () => {
    expect(dayStartRfc3339('')).toBeUndefined()
    expect(dayEndRfc3339('')).toBeUndefined()
  })

  it('returns undefined for an unparseable day', () => {
    expect(dayStartRfc3339('not-a-date')).toBeUndefined()
  })
})

describe('activityOf', () => {
  it.each([
    ['create', 'created'],
    ['convert', 'created'],
    ['delete', 'deleted'],
    ['update', 'updated'],
    ['transition', 'updated'],
    ['something_new', 'updated'],
  ])('activityOf(%p) -> %p', (action, expected) => {
    expect(activityOf(action)).toBe(expected)
  })
})

describe('actorLabel', () => {
  it('shows the email, or System when there is none', () => {
    expect(actorLabel(entry({ actorEmail: 'a@example.com' }))).toBe('a@example.com')
    expect(actorLabel(entry())).toBe(UNKNOWN_ACTOR_LABEL)
  })
})

describe('formatAuditTime', () => {
  it('writes the day first with a 12-hour clock', () => {
    expect(formatAuditTime(new Date(2026, 11, 9, 19, 13).toISOString())).toBe('09-12-2026, 07:13 PM')
    expect(formatAuditTime(new Date(2026, 0, 5, 0, 4).toISOString())).toBe('05-01-2026, 12:04 AM')
  })

  it('returns an unparseable value unchanged', () => {
    expect(formatAuditTime('nope')).toBe('nope')
  })
})

describe('humanizeToken', () => {
  it.each([
    ['sales_order', 'Sales Order'],
    ['refund', 'Refund'],
    ['credit_memo', 'Credit Memo'],
    ['attachment.upload', 'Attachment Upload'],
    ['', ''],
  ])('humanizeToken(%p) -> %p', (input, expected) => {
    expect(humanizeToken(input)).toBe(expected)
  })
})

describe('resourceLabel', () => {
  it('returns the curated label for a known resource', () => {
    expect(resourceLabel('sales_order')).toBe('Sales Order')
    expect(resourceLabel('record_attachment')).toBe('Attachment')
  })

  it('falls back to a humanized token for an unlisted resource', () => {
    expect(resourceLabel('new_module')).toBe('New Module')
  })
})

describe('audit filter options', () => {
  it.each([
    ['resource', AUDIT_RESOURCES],
    ['action', AUDIT_ACTIONS],
  ])('has no duplicate %s values', (_name, options) => {
    const values = options.map((o) => o.value)
    expect(new Set(values).size).toBe(values.length)
  })

  it.each(['employee', 'accounting_period', 'install_appointment', 'document_send', 'record_email'])(
    'offers the audited resource %s',
    (value) => {
      expect(AUDIT_RESOURCES.map((r) => r.value)).toContain(value)
    },
  )

  it.each(['reject', 'post', 'void', 'record_payment', 'document.sent', 'gl_lock'])(
    'offers the audited action %s',
    (value) => {
      expect(AUDIT_ACTIONS.map((a) => a.value)).toContain(value)
    },
  )
})
