import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuditRow } from './AuditRow';
import type { AuditEntry } from '@/types/audit';

const entry: AuditEntry = {
  id: 'e1',
  actorUserId: 'u1',
  actorEmail: 'a@example.com',
  recordNumber: 'SORD-4',
  action: 'document.sent',
  resource: 'document_send',
  resourceId: 'send-1',
  details: { workflowKey: 'sales_order', recordId: 'order-1', to: ['c@example.com'] },
  createdAt: '2026-12-10T12:00:00Z',
};

describe('AuditRow', () => {
  it('links an emailed entry to the document it sent', () => {
    render(
      <MemoryRouter>
        <table>
          <tbody>
            <AuditRow entry={entry} columns={6} expanded={false} onToggle={() => {}} />
          </tbody>
        </table>
      </MemoryRouter>,
    );
    expect(screen.getByRole('link').getAttribute('href')).toBe('/sales/sales_order/order-1?tab=audit');
    expect(screen.getByText('Sales Order')).toBeInTheDocument();
    expect(screen.getByText('Sent')).toBeInTheDocument();
  });
});
