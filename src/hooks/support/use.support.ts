import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  supportService,
  type SupportFilters,
  type SupportUpdate,
} from "../../service/support.service";
import { queryKeys } from "../../config/query.keys";
import { useErrorHandler } from "../use.error.handler";
import { useToastStore } from "../../store/toast.store";
import { useAuthStore } from "../../store/auth.store";
import { useAppStore } from "../../store/app.store";
import { ROLES } from "../../config/roles";
import { AppError } from "../../data/models/api/api.types";

export function useSupport(filters: SupportFilters, id?: string) {
  const client = useQueryClient();
  const { t } = useTranslation();
  const { handleError } = useErrorHandler();
  const addToast = useToastStore((state) => state.addToast);
  const role = useAuthStore((state) => state.user?.role.name);
  const restaurant = useAppStore((state) => state.activeRestaurant);
  const allowed = role === ROLES.SUPER_ADMIN && !restaurant;
  const list = useQuery({
    queryKey: queryKeys.support.list(filters),
    queryFn: ({ signal }) => supportService.list(filters, signal),
    enabled: allowed && !id,
  });
  const detail = useQuery({
    queryKey: queryKeys.support.detail(id),
    queryFn: ({ signal }) => supportService.detail(id!, signal),
    enabled: allowed && Boolean(id),
  });
  const update = useMutation({
    mutationFn: (data: SupportUpdate) => {
      if (!allowed || !id) throw new Error(t("support.system_only"));
      return supportService.update(id, data);
    },
    onSuccess: (request) => {
      client.setQueryData(queryKeys.support.detail(request.id), request);
      void client.invalidateQueries({ queryKey: queryKeys.support.lists });
      addToast(t("support.saved"), "success");
    },
    onError: (error) => {
      if (error instanceof AppError && error.statusCode === 409) {
        void client.invalidateQueries({
          queryKey: queryKeys.support.detail(id),
        });
        addToast(t("support.conflict"), "warning");
      } else handleError(error);
    },
  });
  return { list, detail, update };
}
