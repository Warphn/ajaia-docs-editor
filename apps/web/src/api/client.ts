import type { DrawingScene } from '../drawing/model/types';
import type {
  CanvasSnapshot,
  DocumentChanges,
  DocumentDetail,
  DocumentList,
  DocumentSummary,
  DocumentTemplate,
  Share,
  ShareRole,
  Team,
  User,
} from './types';

/** Error returned by the API, carrying its HTTP status and stable error code. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly errorCode: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

async function request<ResponseBody>(method: HttpMethod, path: string, body?: unknown): Promise<ResponseBody> {
  const isFormData = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body && !isFormData ? { 'Content-Type': 'application/json' } : undefined,
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server. Check your connection and try again.');
  }

  if (response.status === 204) {
    return undefined as ResponseBody;
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(
      response.status,
      payload?.error ?? 'UNKNOWN_ERROR',
      payload?.message ?? `Request failed with status ${response.status}.`,
    );
  }
  return payload as ResponseBody;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ user: User }>('POST', '/api/auth/login', { email, password }),
  logout: () => request<void>('POST', '/api/auth/logout'),
  getCurrentUser: () => request<{ user: User }>('GET', '/api/auth/me'),

  getDemoSettings: () => request<{ resetIntervalHours: number | null }>('GET', '/api/demo'),

  listDocuments: () => request<DocumentList>('GET', '/api/documents'),
  createDocument: (input: { title?: string; templateId?: string; teamId?: string } = {}) =>
    request<DocumentDetail>('POST', '/api/documents', input),
  getDocument: (documentId: string) => request<DocumentDetail>('GET', `/api/documents/${documentId}`),
  updateDocument: (documentId: string, changes: DocumentChanges & { version: number }) =>
    request<DocumentDetail>('PATCH', `/api/documents/${documentId}`, changes),
  deleteDocument: (documentId: string) => request<void>('DELETE', `/api/documents/${documentId}`),
  importDocument: ({ file, teamId }: { file: File; teamId?: string | undefined }) => {
    const formData = new FormData();
    formData.append('file', file);
    const query = teamId ? `?teamId=${encodeURIComponent(teamId)}` : '';
    return request<DocumentDetail>('POST', `/api/documents/import${query}`, formData);
  },

  listTeams: () => request<{ teams: Team[] }>('GET', '/api/teams'),
  createTeam: (name: string) => request<Team>('POST', '/api/teams', { name }),
  addTeamMember: (teamId: string, email: string) => request<Team>('POST', `/api/teams/${teamId}/members`, { email }),
  listTeamDocuments: (teamId: string) =>
    request<{ documents: DocumentSummary[] }>('GET', `/api/teams/${teamId}/documents`),

  listShares: (documentId: string) =>
    request<{ shares: Share[] }>('GET', `/api/documents/${documentId}/shares`),
  shareDocument: (documentId: string, email: string, role: ShareRole) =>
    request<Share>('POST', `/api/documents/${documentId}/shares`, { email, role }),
  revokeShare: (documentId: string, userId: string) =>
    request<void>('DELETE', `/api/documents/${documentId}/shares/${userId}`),

  listTemplates: () => request<{ templates: DocumentTemplate[] }>('GET', '/api/templates'),

  getCanvas: (documentId: string) => request<CanvasSnapshot>('GET', `/api/documents/${documentId}/canvas`),
  saveCanvas: (documentId: string, scene: DrawingScene, baseRevision: string | null) =>
    request<CanvasSnapshot>('PUT', `/api/documents/${documentId}/canvas`, { ...scene, baseRevision }),
};
