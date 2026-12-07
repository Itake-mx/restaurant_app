import type { ApiResponse } from "../data/models/api/api.types";
import type { User } from "../data/models/user/user";
import axiosClient from "./api/axiosClient";


export interface CreateUserDto {
  firstName: string;
  lastName: string;
  username?: string; 
  email?: string;    
  phone: string;    
  password: string;
  roleId: number;
  profileImageUrl: string;
  userAccessType?: string;
  restaurantId?: string | null;
}

export interface UpdateUserDto extends Partial<CreateUserDto> {
  status?: string;
}

export interface AdminUpdateUserDto {
  firstName?: string;
  lastName?: string | null;
  username?: string | null;
  email?: string | null;
  phone?: string;
  password?: string;
  roleId?: number;
  status?: string;
  profileImageUrl?: string | null;
  restaurantId?: string | null;
}


export const userService = {
  async updateAsSuperAdmin(id: string, data: AdminUpdateUserDto): Promise<User> {
    const { firstName, lastName, username, email, phone, password, roleId, status, profileImageUrl, restaurantId } = data;
    const response = await axiosClient.patch<unknown, ApiResponse<User>>(`/users/${encodeURIComponent(id)}/admin`, { firstName, lastName, username, email, phone, password, roleId, status, profileImageUrl, restaurantId });
    return response.data;
  },
  
  async getAll(): Promise<User[]> {
    const response = await axiosClient.get<unknown, ApiResponse<User[]>>('/users');
    return response.data;
  },

  async getAllByRestaurantId(restaurantId: string): Promise<User[]> {
    const response = await axiosClient.get<unknown, ApiResponse<User[]>>(`/users/restaurant/all/${restaurantId}`);
    return response.data;
  },

  async getUserById(userId: string): Promise<User> {
    const response = await axiosClient.get<unknown, ApiResponse<User>>(`/users/${userId}`);
    return response.data;
  },


  async create(data: CreateUserDto): Promise<User> {
    const response = await axiosClient.post<unknown, ApiResponse<User>>('/users', data);
    return response.data;
  },

  async update(id: string, data: UpdateUserDto): Promise<User> {
    const response = await axiosClient.patch<unknown, ApiResponse<User>>(`/users/${id}`, data);
    return response.data;
  }
};
