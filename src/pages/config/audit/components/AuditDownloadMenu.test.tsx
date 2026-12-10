import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AuditDownloadMenu } from './AuditDownloadMenu';

describe('AuditDownloadMenu', () => {
  it.each([
    ['Download PDF', 'pdf'],
    ['Download CSV', 'csv'],
  ])('%s asks for that file type', (name, format) => {
    const onDownload = vi.fn();
    render(<AuditDownloadMenu busy={false} onDownload={onDownload} />);
    fireEvent.click(screen.getByRole('button', { name: 'Download audit log' }));
    fireEvent.click(screen.getByRole('button', { name }));
    expect(onDownload).toHaveBeenCalledWith(format);
  });
});
