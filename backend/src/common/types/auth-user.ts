export interface AuthUser {
  id: string;
  companyId: string;
  sessionId: string;
  name: string;
  email: string;
  roleCode: string;
  permissions: string[];
  mustChangePassword: boolean;
}

export interface RequestContext {
  ip?: string;
  userAgent?: string;
}
