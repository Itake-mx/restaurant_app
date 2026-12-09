import type { ApiResponse } from "../data/models/api/api.types";
import type { User } from "../data/models/user/user";
import axiosClient from "./api/axiosClient";

export interface OwnProfileChanges {
  firstName?: string;
  lastName?: string;
  currentPassword?: string;
  newPassword?: string;
}

export const ownProfileService = {
  async get(signal?: AbortSignal): Promise<User> {
    const response = await axiosClient.get<unknown, ApiResponse<User>>(
      "/users/me",
      { signal },
    );
    return response.data;
  },
  async update(
    changes: OwnProfileChanges,
  ): Promise<{ user: User; passwordChanged: boolean }> {
    const { firstName, lastName, currentPassword, newPassword } = changes;
    const response = await axiosClient.patch<
      unknown,
      ApiResponse<{ user: User; passwordChanged: boolean }>
    >("/users/me", {
      firstName,
      lastName,
      currentPassword,
      newPassword,
    });
    return response.data;
  },
};
