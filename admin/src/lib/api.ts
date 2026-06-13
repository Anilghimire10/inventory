import axios, { AxiosError } from 'axios';

const TOKEN_KEY = 'admin_token';

export const getToken = () =>
  typeof window === 'undefined' ? null : localStorage.getItem(TOKEN_KEY);
export const setToken = (t: string) => localStorage.setItem(TOKEN_KEY, t);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error: AxiosError) => {
    if (error.response?.status === 401 && getToken()) {
      clearToken();
      if (!location.pathname.startsWith('/login')) location.href = '/login';
    }
    return Promise.reject(error);
  },
);

export function apiError(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { message?: string | string[] } | undefined;
    if (data?.message) return Array.isArray(data.message) ? data.message.join(', ') : data.message;
    return err.message;
  }
  return 'Something went wrong';
}

const get = async <T>(url: string, params?: object) => (await api.get<T>(url, { params })).data;

// ---- Types ----
export interface AdminInfo { id: string; email: string; name: string }

export interface PlatformStats {
  businesses: number;
  activeBusinesses: number;
  suspendedBusinesses: number;
  users: number;
  products: number;
  totalSalesValue: number;
  totalTransactions: number;
  recentBusinesses: { id: string; name: string; type: string; createdAt: string }[];
}

export interface BusinessRow {
  id: string;
  name: string;
  type: string;
  currency: string;
  isSuspended: boolean;
  createdAt: string;
  _count: { users: number; products: number; sales: number; stores: number };
}

export interface BusinessDetail extends BusinessRow {
  taxId?: string | null;
  _count: { users: number; products: number; sales: number; stores: number; customers: number };
  stores: { id: string; name: string; isActive: boolean }[];
  users: { id: string; name: string; email: string; role: string; isActive: boolean; createdAt: string }[];
  totalSalesValue: number;
  totalTransactions: number;
  recentSales: { id: string; receiptNo: string; total: string; status: string; createdAt: string }[];
}

export interface Paginated<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; pages: number };
}

export const AdminApi = {
  login: async (email: string, password: string) =>
    (await api.post<{ accessToken: string; admin: AdminInfo }>('/admin/auth/login', { email, password })).data,
  me: () => get<AdminInfo>('/admin/auth/me'),
  stats: () => get<PlatformStats>('/admin/stats'),
  businesses: (params?: object) => get<Paginated<BusinessRow>>('/admin/businesses', params),
  business: (id: string) => get<BusinessDetail>(`/admin/businesses/${id}`),
  setSuspended: async (id: string, isSuspended: boolean) =>
    (await api.patch(`/admin/businesses/${id}/suspend`, { isSuspended })).data,
};
