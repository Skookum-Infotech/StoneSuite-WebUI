import { tenantClient } from '@/api/tenantClient';
import type { SquareConnectInput, SquareLocation, SquareStatus } from '@/types/square';

const BASE = '/tenant/integrations/square';

type StatusResponse = { success: boolean; status: SquareStatus };

export const squareService = {
  getStatus: () => tenantClient.get<StatusResponse>(BASE).then((r) => r.data.status),
  // The server checks the token with Square first and saves nothing if Square refuses it.
  connect: (input: SquareConnectInput) => tenantClient.post<StatusResponse>(BASE, input).then((r) => r.data.status),
  check: () => tenantClient.post<StatusResponse>(`${BASE}/check`).then((r) => r.data.status),
  getLocations: () =>
    tenantClient.get<{ success: boolean; locations: SquareLocation[] }>(`${BASE}/locations`).then((r) => r.data.locations),
  setLocation: (locationId: string) =>
    tenantClient.put<StatusResponse>(`${BASE}/location`, { locationId }).then((r) => r.data.status),
  disconnect: () => tenantClient.post<StatusResponse>(`${BASE}/disconnect`).then((r) => r.data.status),
};
