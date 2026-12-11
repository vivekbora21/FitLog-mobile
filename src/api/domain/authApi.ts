import { clearTokens, getRefreshToken, saveTokens } from '../../lib/secureStore';
import type { User, UserProfile } from '../../types';
import type { HttpTransport } from '../http';

export function createAuthEndpoints(http: HttpTransport) {
  return {
    async login(email: string, password: string): Promise<{ access: string; refresh: string }> {
      const data = await http.post<{ access: string; refresh: string }>('/auth/login/', {
        email: email.trim(),
        password,
      });
      await saveTokens(data.access, data.refresh);
      return data;
    },

    async register(payload: {
      email: string;
      password: string;
      first_name: string;
      last_name: string;
    }): Promise<{ user: User; tokens: { access: string; refresh: string } }> {
      const data = await http.post<{
        user: User;
        tokens: { access: string; refresh: string };
      }>('/auth/register/', {
        ...payload,
        email: payload.email.trim(),
        first_name: payload.first_name.trim(),
        last_name: payload.last_name.trim(),
      });
      await saveTokens(data.tokens.access, data.tokens.refresh);
      return data;
    },

    async getMe(): Promise<User> {
      return http.get<User>('/auth/me/');
    },

    async updateMe(payload: {
      first_name?: string;
      last_name?: string;
      profile?: Partial<
        Pick<
          UserProfile,
          'height_cm' | 'weight_kg' | 'activity_level' | 'fitness_goal' | 'sex' | 'date_of_birth' | 'timezone'
        >
      >;
    }): Promise<User> {
      return http.patch<User>('/auth/me/', payload);
    },

    async logout(): Promise<void> {
      const refresh = await getRefreshToken();
      if (refresh) {
        try {
          await http.post('/auth/logout/', { refresh });
        } catch {
          // Ignore — signing out locally must still succeed without connectivity.
        }
      }
      await clearTokens();
    },

    async changePassword(oldPassword: string, newPassword: string): Promise<void> {
      await http.post('/auth/change-password/', {
        old_password: oldPassword,
        new_password: newPassword,
      });
    },

    async requestPasswordReset(email: string): Promise<void> {
      await http.post('/auth/password-reset/', { email: email.trim() });
    },

    async confirmPasswordReset(email: string, code: string, newPassword: string): Promise<void> {
      await http.post('/auth/password-reset/confirm/', {
        email: email.trim(),
        code: code.trim(),
        new_password: newPassword,
      });
    },

    async deleteAccount(password: string): Promise<void> {
      await http.post('/auth/delete-account/', { password });
      await clearTokens();
    },

    async exportUserDataPdf(): Promise<Uint8Array> {
      const response = await http.requestRaw('/auth/export-data/', {
        method: 'GET',
        headers: { Accept: 'application/pdf' },
      });
      return new Uint8Array(await response.arrayBuffer());
    },
  };
}
