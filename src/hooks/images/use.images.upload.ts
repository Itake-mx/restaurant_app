import { useState } from 'react';
import { useErrorHandler } from '../use.error.handler';
import { imagesService } from '../../service/images.service';

const restaurantImages = (restaurantId: string, category: string) => {
  if (!restaurantId || !/^[a-zA-Z0-9_-]+$/.test(restaurantId)) {
    throw new Error('A restaurant ID is required for restaurant images.');
  }
  return `general/restaurants/${restaurantId}/images/${category}`;
};

export const FILES_PATHS = {
  RestaurantUsers: (restaurantId?: string) => restaurantId ? restaurantImages(restaurantId, 'users') : 'general/users',
  RestaurantsLogo: (restaurantId: string) => restaurantImages(restaurantId, 'logo'),
  RestaurantsBanner: (restaurantId: string) => restaurantImages(restaurantId, 'banners'),
  Products: (restaurantId: string) => restaurantImages(restaurantId, 'products'),
  RestaurantCoupons: (restaurantId?: string) => restaurantId ? restaurantImages(restaurantId, 'coupons') : 'general/coupons',
  Drivers: (restaurantId: string) => restaurantImages(restaurantId, 'drivers'),
} as const;

export const useImagesUpload = () => {
  const [isUploading, setIsUploading] = useState(false);
  const { handleError } = useErrorHandler();

  const uploadFile = async (file: File, path: string): Promise<string | null> => {
    setIsUploading(true);
    try {
      const url = await imagesService.upload(file, path);
      return url;
    } catch (error) {
      handleError(error);
      return null;
    } finally {
      setIsUploading(false);
    }
  };



  return { uploadFile, isUploading };
};
