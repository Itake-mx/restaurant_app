import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useErrorHandler } from '../use.error.handler';
import { useToastStore } from '../../store/toast.store';
import { userService, type CreateUserDto, type UpdateUserDto, type AdminUpdateUserDto } from '../../service/user.service';
import { useAuthStore } from '../../store/auth.store';
import type { User } from '../../data/models/user/user';
import { useAppStore } from '../../store/app.store';
import { queryKeys } from '../../config/query.keys';
import { isSuperAdmin } from '../../data/models/user/utils/user.utils';

export const useUsers = (restaurantIdOverride?: string) => {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  const addToast = useToastStore((state) => state.addToast);
  const { user } = useAuthStore((state) => state);
  const { activeRestaurant } = useAppStore((state) => state);

  const effectiveRestaurantId = restaurantIdOverride || (isSuperAdmin(user) ? undefined : activeRestaurant?.id);

  const queryKey = queryKeys.users.list(effectiveRestaurantId);

  const { 
    data: users = [], 
    isLoading, 
    isError,
  } = useQuery({
    queryKey: queryKey,
    queryFn: async () => {

      if (effectiveRestaurantId) {
         return userService.getAllByRestaurantId(effectiveRestaurantId);
      }

      return user ? userService.getAll() : [];
    },
    enabled: true, 
  });

  const getUserById = async (id: string): Promise<User | null> => {
    const cachedUsers = queryClient.getQueryData<User[]>(queryKey);
    const foundUser = cachedUsers?.find((u) => u.id === id);

    if (foundUser) {
      return foundUser;
    }

    try {
      return await userService.getUserById(id);
    } catch (error) {
      handleError(error);
      return null;
    }
  };

  const createMutation = useMutation({
    mutationFn: (data: CreateUserDto) => {
      const finalData = { ...data };
      if (!isSuperAdmin(user) && activeRestaurant?.id && !finalData.restaurantId) {
          finalData.restaurantId = activeRestaurant.id;
      }
      return userService.create(finalData);
    },
    onSuccess: () => {
      addToast('Usuario creado correctamente', 'success');
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
    },
    onError: handleError,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateUserDto }) => 
      userService.update(id, data),
    onSuccess: () => {
      addToast('Usuario actualizado', 'success');
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
    },
    onError: handleError,
  });

  const adminUpdateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: AdminUpdateUserDto }) => {
      if (!isSuperAdmin(useAuthStore.getState().user)) throw new Error('Only super administrators can edit all accounts.');
      return userService.updateAsSuperAdmin(id, data);
    },
    onSuccess: (updated, variables) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.drivers.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.restaurants.all });
      const session = useAuthStore.getState();
      if (session.user?.id === updated.id) {
        if (variables.data.password || updated.status !== 'active' || updated.role.id !== session.user.role.id || updated.phone !== session.user.phone) session.logout();
        else useAuthStore.setState({ user: updated });
      }
      addToast('Usuario actualizado', 'success');
    },
    onError: handleError,
  });

  return {
    // Data
    users,
    isLoading,
    isError,

    // Actions
    createUser: createMutation.mutateAsync,
    updateUser: updateMutation.mutateAsync,
    updateUserAsSuperAdmin: adminUpdateMutation.mutateAsync,
    getUserById,
    
    // States
    isCreating: createMutation.isPending,
    isUpdating: updateMutation.isPending || adminUpdateMutation.isPending,
  };
};
