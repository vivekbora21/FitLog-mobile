import type { GymDirectoryEntry, GymMembership } from '../../types';
import { unwrapList, type HttpTransport } from '../http';

export function createGymEndpoints(http: HttpTransport) {
  return {
    async getGymDirectory(search?: string): Promise<GymDirectoryEntry[]> {
      return unwrapList(await http.get('/gyms/directory/', search ? { search } : undefined));
    },

    async joinGym(gymId: string): Promise<GymMembership> {
      return http.post<GymMembership>('/memberships/join/', { gym: gymId });
    },

    async acceptInvitation(token: string): Promise<GymMembership> {
      return http.post<GymMembership>(`/invitations/${token}/accept/`);
    },
  };
}
