import type {
  AuditLogEntry,
  Department,
  InspectionPhoto,
  InspectionRecord,
  KaizenCase,
  KaizenPriority,
  KaizenStatus,
  PhotoKind,
  PublicBootstrapInfo,
  PublicUser,
  SystemSettings,
} from '../shared/types';

// Keep auth token strictly in memory (never in localStorage/sessionStorage)
let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function getPhotoUrl(filename: string): string {
  const token = authToken ? encodeURIComponent(authToken) : '';
  return `/api/photos/${encodeURIComponent(filename)}?token=${token}`;
}

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;
  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  const res = await fetch(path, { ...options, headers });
  let payload: Record<string, unknown> = {};
  try {
    payload = (await res.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }
  if (!res.ok) {
    throw new ApiError(
      typeof payload.error === 'string' ? payload.error : `Request failed (${res.status})`,
      res.status,
      payload
    );
  }
  return payload as T;
}

export const api = {
  bootstrap: () => request<PublicBootstrapInfo>('/api/bootstrap'),

  setupAdmin: (password: string) =>
    request<{ token: string; user: PublicUser }>('/api/auth/setup-admin', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  login: (username: string, password: string) =>
    request<{ token: string; user: PublicUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  getSettings: () => request<{ settings: SystemSettings }>('/api/settings'),
  updateSettings: (patch: Partial<SystemSettings>) =>
    request<{ settings: SystemSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  getDepartments: () => request<{ departments: Department[] }>('/api/departments'),
  createDepartment: (data: { code: string; nameTh: string; nameJa: string; zone: 'A' | 'B' | 'C' }) =>
    request<{ department: Department }>('/api/departments', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateDepartment: (id: string, data: Partial<Department>) =>
    request<{ department: Department }>(`/api/departments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  uploadPhoto: (dataUrl: string, kind: PhotoKind, caption = '') =>
    request<{ photo: InspectionPhoto }>('/api/uploads', {
      method: 'POST',
      body: JSON.stringify({ dataUrl, kind, caption }),
    }),

  getInspections: (params?: { year?: number }) => {
    const qs = params?.year ? `?year=${params.year}` : '';
    return request<{ inspections: InspectionRecord[] }>(`/api/inspections${qs}`);
  },
  createInspection: (payload: {
    departmentId: string;
    inspectionDate: string;
    items: Array<{ criterionId: number; score: number; remark: string; photos: InspectionPhoto[] }>;
    overallNote: string;
    correctiveAction: string;
    dueDate: string | null;
    signatureDataUrl: string | null;
  }) =>
    request<{ inspection: InspectionRecord }>('/api/inspections', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateInspection: (
    id: string,
    payload: {
      items: Array<{ criterionId: number; score: number; remark: string; photos: InspectionPhoto[] }>;
      overallNote: string;
      correctiveAction: string;
      dueDate: string | null;
      signatureDataUrl?: string | null;
    }
  ) =>
    request<{ inspection: InspectionRecord }>(`/api/inspections/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  reviewInspection: (id: string, decision: 'approved' | 'returned', comment: string) =>
    request<{ inspection: InspectionRecord }>(`/api/inspections/${encodeURIComponent(id)}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, comment }),
    }),
  deleteInspection: (id: string) =>
    request<{ ok: boolean }>(`/api/inspections/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  adminGetUsers: () => request<{ users: PublicUser[] }>('/api/admin/users'),
  adminCreateUser: (data: { empCode: string; displayNameTh: string; displayNameJa: string }) =>
    request<{ user: PublicUser }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  adminUpdateUser: (
    id: string,
    data: { active?: boolean; displayNameTh?: string; displayNameJa?: string; newPassword?: string }
  ) =>
    request<{ user: PublicUser }>(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  adminGetLogs: () => request<{ logs: AuditLogEntry[] }>('/api/admin/logs'),
  adminLoadDemoData: () => request<{ ok: boolean; count: number }>('/api/admin/demo-data', { method: 'POST' }),
  adminClearDemoData: () => request<{ ok: boolean; count: number }>('/api/admin/demo-data', { method: 'DELETE' }),

  getKaizenCases: (params?: { year?: number }) => {
    const qs = params?.year ? `?year=${params.year}` : '';
    return request<{ cases: KaizenCase[] }>(`/api/kaizen${qs}`);
  },
  createKaizenCase: (payload: {
    departmentId: string;
    locationDetail: string;
    criterionId: number | null;
    linkedInspectionId?: string | null;
    priority: KaizenPriority;
    status?: KaizenStatus;
    problemTitle: string;
    problemDescription: string;
    reportedDate: string;
    reporterName: string;
    beforePhotos: InspectionPhoto[];
    dueDate: string | null;
    solutionDescription: string;
    preventiveAction: string;
    resolvedDate: string | null;
    supervisorName: string;
    afterPhotos: InspectionPhoto[];
  }) =>
    request<{ caseItem: KaizenCase }>('/api/kaizen', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateKaizenCase: (
    id: string,
    payload: Partial<{
      departmentId: string;
      locationDetail: string;
      criterionId: number | null;
      priority: KaizenPriority;
      status: KaizenStatus;
      problemTitle: string;
      problemDescription: string;
      reportedDate: string;
      reporterName: string;
      beforePhotos: InspectionPhoto[];
      dueDate: string | null;
      solutionDescription: string;
      preventiveAction: string;
      resolvedDate: string | null;
      supervisorName: string;
      afterPhotos: InspectionPhoto[];
    }>
  ) =>
    request<{ caseItem: KaizenCase }>(`/api/kaizen/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  reviewKaizenCase: (id: string, decision: 'closed' | 'in_progress', executiveNote: string) =>
    request<{ caseItem: KaizenCase }>(`/api/kaizen/${encodeURIComponent(id)}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, executiveNote }),
    }),
  deleteKaizenCase: (id: string) =>
    request<{ ok: boolean }>(`/api/kaizen/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
