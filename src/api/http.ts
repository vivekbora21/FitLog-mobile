import { Platform } from 'react-native';
import Constants from 'expo-constants';
import {
  validateApiPayload,
  type ApiErrorResponse,
} from '@fitlog/shared';
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  saveTokens,
  setAccessToken,
} from '../lib/secureStore';
import { getDeviceTimezone } from '../lib/timezone';

function resolveDefaultApiUrl(): string {
  const configuredUrl = process.env.EXPO_PUBLIC_API_URL;
  if (configuredUrl && configuredUrl.startsWith('https://')) {
    return configuredUrl.replace(/\/$/, '');
  }

  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.location?.hostname) {
      return `http://${window.location.hostname}:8000/api`;
    }
    return 'http://localhost:8000/api';
  }

  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as unknown as { manifest2?: { extra?: { expoClient?: { hostUri?: string } } } })
      .manifest2?.extra?.expoClient?.hostUri;
  if (hostUri) {
    const hostIp = hostUri.split(':')[0];
    if (hostIp && hostIp !== 'localhost' && hostIp !== '127.0.0.1') {
      return `http://${hostIp}:8000/api`;
    }
  }

  if (configuredUrl && !configuredUrl.includes('10.0.2.2')) {
    return configuredUrl.replace(/\/$/, '');
  }

  return Platform.OS === 'android' ? 'http://10.0.2.2:8000/api' : 'http://localhost:8000/api';
}

const DEFAULT_API_URL = resolveDefaultApiUrl();
const OFFLINE_MESSAGE =
  "You're offline or the server can't be reached. Check your connection and try again.";
const TIMEOUT_MESSAGE =
  'The server is taking too long to respond. Please try again in a moment.';

function isNetworkError(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 0 || err.status === 408);
}

export class ApiError extends Error {
  status: number;
  data: ApiErrorResponse;

  constructor(message: string, status: number, data: ApiErrorResponse = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

function flattenError(value: unknown): string {
  if (Array.isArray(value)) {
    return value.length > 0 ? flattenError(value[0]) : '';
  }
  if (value && typeof value === 'object') {
    const values = Object.values(value as Record<string, unknown>);
    return values.length > 0 ? flattenError(values[0]) : '';
  }
  return value == null ? '' : String(value);
}

export function extractErrorMessage(err: unknown): string {
  if (!err) return 'An unexpected error occurred. Please try again.';
  if (typeof err === 'string') return err;
  if (err instanceof ApiError) {
    if (isNetworkError(err)) return err.message;
    if (err.status >= 500) return 'Something went wrong on our side. Please try again shortly.';
  }
  const obj = err as { data?: ApiErrorResponse; message?: string };
  if (obj.data) {
    if (obj.data.detail) return flattenError(obj.data.detail);
    if (obj.data.message) return flattenError(obj.data.message);
    if (obj.data.non_field_errors) return flattenError(obj.data.non_field_errors);
    const firstKey = Object.keys(obj.data)[0];
    if (firstKey) {
      const message = flattenError(obj.data[firstKey]);
      if (message) return `${firstKey}: ${message}`;
    }
  }
  if (obj.message) return obj.message;
  return 'Failed to communicate with server.';
}

export function unwrapList<T>(data: T[] | { results?: T[] } | null | undefined): T[] {
  if (Array.isArray(data)) return data;
  return data?.results ?? [];
}

export type PageResponse<T> = T[] | { results?: T[]; next?: string | null };
export type UnauthorizedHandler = () => void;

export class HttpTransport {
  private baseUrl: string = DEFAULT_API_URL;
  private unauthorizedHandler: UnauthorizedHandler | null = null;
  private isRefreshing = false;
  private refreshSubscribers: ((token: string | null) => void)[] = [];

  constructor() {
    this.baseUrl = resolveDefaultApiUrl();
  }

  setBaseUrl(url: string) {
    this.baseUrl = url.replace(/\/$/, '');
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  onUnauthorized(handler: UnauthorizedHandler) {
    this.unauthorizedHandler = handler;
  }

  private onTokenRefreshed(token: string | null) {
    this.refreshSubscribers.forEach((cb) => cb(token));
    this.refreshSubscribers = [];
  }

  private addRefreshSubscriber(cb: (token: string | null) => void) {
    this.refreshSubscribers.push(cb);
  }

  async requestRaw(
    endpoint: string,
    options: RequestInit = {},
    isRetry = false,
  ): Promise<Response> {
    const formattedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const url = `${this.baseUrl}${formattedEndpoint}`;
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-API-Version': '1',
      ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers as Record<string, string>),
    };

    const token = await getAccessToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    if (!headers['X-Timezone']) {
      const tz = getDeviceTimezone();
      if (tz) headers['X-Timezone'] = tz;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    let response: Response;
    try {
      response = await fetch(url, {
        ...options,
        headers,
        signal: controller.signal,
      });
    } catch (networkError: unknown) {
      if (__DEV__) console.warn(`[api] ${options.method ?? 'GET'} ${url} failed:`, networkError);
      if ((networkError as { name?: string })?.name === 'AbortError') {
        throw new ApiError(TIMEOUT_MESSAGE, 408, {});
      }
      throw new ApiError(OFFLINE_MESSAGE, 0, {});
    } finally {
      clearTimeout(timeoutId);
    }

    if (response.status === 401 && !isRetry) {
      if (endpoint.includes('/auth/login/')) {
        let errData: ApiErrorResponse = {};
        try {
          errData = (await response.json()) as ApiErrorResponse;
        } catch {}
        throw new ApiError('Invalid email or password.', 401, errData);
      }

      const refreshToken = await getRefreshToken();
      if (!refreshToken) {
        await clearTokens();
        if (this.unauthorizedHandler) this.unauthorizedHandler();
        throw new ApiError('Authentication expired. Please log in again.', 401);
      }

      if (this.isRefreshing) {
        return new Promise<Response>((resolve, reject) => {
          this.addRefreshSubscriber(async (newToken) => {
            if (!newToken) {
              return reject(new ApiError('Could not refresh session.', 401));
            }
            try {
              const retryHeaders = { ...headers, Authorization: `Bearer ${newToken}` };
              const retryController = new AbortController();
              const retryTimeoutId = setTimeout(() => retryController.abort(), 10000);
              let retryRes: Response;
              try {
                retryRes = await fetch(url, {
                  ...options,
                  headers: retryHeaders,
                  signal: retryController.signal,
                });
              } catch (networkError: unknown) {
                if ((networkError as { name?: string })?.name === 'AbortError') {
                  return reject(new ApiError(TIMEOUT_MESSAGE, 408, {}));
                }
                return reject(new ApiError(OFFLINE_MESSAGE, 0, {}));
              } finally {
                clearTimeout(retryTimeoutId);
              }
              if (!retryRes.ok) {
                const errData = (await retryRes.json().catch(() => ({}))) as ApiErrorResponse;
                return reject(new ApiError(`API Error: ${retryRes.status}`, retryRes.status, errData));
              }
              resolve(retryRes);
            } catch (err) {
              reject(err);
            }
          });
        });
      }

      this.isRefreshing = true;

      let refreshResponse: Response;
      try {
        refreshResponse = await fetch(`${this.baseUrl}/auth/refresh/`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-API-Version': '1',
          },
          body: JSON.stringify({ refresh: refreshToken }),
        });
      } catch {
        this.isRefreshing = false;
        this.onTokenRefreshed(null);
        throw new ApiError(OFFLINE_MESSAGE, 0, {});
      }

      try {
        if (refreshResponse.status >= 500) {
          this.isRefreshing = false;
          this.onTokenRefreshed(null);
          throw new ApiError(
            `Server error while refreshing session: ${refreshResponse.status}`,
            refreshResponse.status,
          );
        }
        if (!refreshResponse.ok) {
          throw new Error('Refresh token invalid');
        }

        const refreshData = (await refreshResponse.json()) as { access: string; refresh?: string };
        await setAccessToken(refreshData.access);
        if (refreshData.refresh) {
          await saveTokens(refreshData.access, refreshData.refresh);
        }

        this.onTokenRefreshed(refreshData.access);
        this.isRefreshing = false;
        return this.requestRaw(endpoint, options, true);
      } catch (err) {
        this.isRefreshing = false;
        this.onTokenRefreshed(null);
        if (err instanceof ApiError && err.status >= 500) {
          throw err;
        }
        await clearTokens();
        if (this.unauthorizedHandler) this.unauthorizedHandler();
        throw new ApiError('Session expired. Please log in again.', 401);
      }
    }

    if (!response.ok) {
      let errorBody: ApiErrorResponse = {};
      try {
        errorBody = (await response.json()) as ApiErrorResponse;
      } catch {}
      const message =
        extractErrorMessage({ data: errorBody }) || `Request failed with status ${response.status}`;
      throw new ApiError(message, response.status, errorBody);
    }

    return response;
  }

  async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const response = await this.requestRaw(endpoint, options);
    if (response.status === 204) {
      return {} as T;
    }
    return validateApiPayload<T>(await response.json());
  }

  async get<T>(endpoint: string, params?: Record<string, unknown>): Promise<T> {
    let url = endpoint;
    if (params) {
      const searchParams = new URLSearchParams();
      Object.entries(params).forEach(([key, val]) => {
        if (val !== undefined && val !== null) {
          searchParams.append(key, String(val));
        }
      });
      const qs = searchParams.toString();
      if (qs) url += `?${qs}`;
    }
    return this.request<T>(url, { method: 'GET' });
  }

  async post<T>(endpoint: string, body?: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async put<T>(endpoint: string, body?: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async patch<T>(endpoint: string, body?: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'PATCH',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async delete<T>(endpoint: string): Promise<T> {
    return this.request<T>(endpoint, { method: 'DELETE' });
  }

  async getAllPages<T>(endpoint: string, params: Record<string, unknown> = {}): Promise<T[]> {
    const all: T[] = [];
    let page = 1;
    for (;;) {
      const data = await this.get<PageResponse<T>>(endpoint, { ...params, page });
      if (Array.isArray(data)) {
        all.push(...data);
        break;
      }
      all.push(...(data.results ?? []));
      if (!data.next) break;
      page += 1;
    }
    return all;
  }
}
