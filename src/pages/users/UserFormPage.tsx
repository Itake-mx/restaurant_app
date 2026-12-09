import React, { useState, useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import {
  User as UserIcon,
  Mail,
  Phone,
  Shield,
  Lock,
  AtSign,
  Activity,
  Store,
} from "lucide-react";
import AnatomyButton from "../../components/anatomy/AnatomyButton";
import AnatomyRolesSelect from "../../components/anatomy/AnatomyRolesSelect";
import AnatomySelect from "../../components/anatomy/AnatomySelect";
import AnatomyText from "../../components/anatomy/AnatomyText";
import AnatomyTextField from "../../components/anatomy/AnatomyTextField";
import AnatomyTextFieldPassword from "../../components/anatomy/AnatomyTextFieldPassword";
import { ImageUploadInput } from "../../components/common/ImageUploadInput";
import BasePageLayout from "../../components/layout/BaseLayout";
import { FILES_PATHS, useImagesUpload } from "../../hooks/images/use.images.upload";
import { useUsers } from "../../hooks/users/use.users";
import type { UpdateUserDto, CreateUserDto } from "../../service/user.service";
import { useToastStore } from "../../store/toast.store";
import { useAppNavigation } from "../../hooks/navigation/use.app.navigation";
import { useAuthStore } from "../../store/auth.store";
import { useRestaurants } from "../../hooks/restaurants/use.restaurant";
import { isSuperAdmin } from "../../data/models/user/utils/user.utils";
import { useTranslation } from "react-i18next";
import { useAppStore } from "../../store/app.store";
import { formatMxPhone, stripMxPrefix } from "../../utils/format.phone.utils";
import { hasMinimumDigits, isBlank, isStrongPassword, isValidEmail } from "../../utils/validation.utils";
import { ROLES } from '../../config/roles';



const UserFormPage: React.FC = () => {
  const {t} = useTranslation();
  const {goBack} = useAppNavigation();
  const { id } = useParams<{ id: string }>();
  const isEditMode = Boolean(id);
  const { createUser, updateUser, updateUserAsSuperAdmin, getUserById, isCreating, isUpdating, isLoading: isLoadingUser } = useUsers();
  const { restaurants, isLoading: loadingRestaurants } = useRestaurants();
  const { uploadFile, isUploading } = useImagesUpload();
  const addToast = useToastStore((state) => state.addToast);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [roleId, setRoleId] = useState<number | undefined>();
  const [status, setStatus] = useState<string>("active");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageVersion, setImageVersion] = useState(0);
  const currentUser = useAuthStore(state => state.user);
  const canChooseRestaurant = isSuperAdmin(currentUser);
  const isGlobalEdit = isEditMode && canChooseRestaurant;
  const canSetPassword = !isEditMode || canChooseRestaurant;
  const { activeRestaurant } = useAppStore((state) => state);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>(
     canChooseRestaurant ? '' : currentUser?.restaurantId || currentUser?.restaurant?.id || activeRestaurant?.id || ''
  );
  const [isImageUploaded,setIsImageUploaded] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  

  
const hasLoadedData = useRef(false);
  useEffect(() => {
    hasLoadedData.current = false;
  }, [id]);

  useEffect(() => {
    if (isEditMode && id && !hasLoadedData.current) {
      const loadUser = async () => {
        try {
          const user = await getUserById(id);
          if (user) {
            setFirstName(user.firstName || '');
            setLastName(user.lastName || '');
            setUsername(user.username || '');
            setEmail(user.email || "");
            setPhone(stripMxPrefix(user.phone));
            setRoleId(user.role?.id);
            setStatus(user.status || "active");
            setImagePreview(user.profileImageUrl || null);
            if(user.profileImageUrl) {
              setIsImageUploaded(true);
            }
            setSelectedRestaurantId(user.restaurantId || "");
            hasLoadedData.current = true;
          }
        } catch {
          goBack();
        }
      };
      loadUser();
    }
  }, [isEditMode, id, getUserById, goBack]);

  const handleSave = async () => {
    const nextErrors: Record<string, string> = {};
    if (isBlank(firstName)) nextErrors.firstName = t('forms.required');
    if (!isGlobalEdit && isBlank(lastName)) nextErrors.lastName = t('forms.required');
    if (!isGlobalEdit && isBlank(username)) nextErrors.username = t('forms.required');
    if (username.trim() && username.trim().length < 4) nextErrors.username = t('users.validation_username');
    if (email.trim() && !isValidEmail(email)) nextErrors.email = t('forms.invalid_email');
    if (isBlank(phone)) nextErrors.phone = t('forms.required');
    if (roleId === undefined || Number.isNaN(roleId)) nextErrors.roleId = t('users.validation_role');
    if (phone && !hasMinimumDigits(phone, 10)) nextErrors.phone = t('users.validation_phone');
    if (canSetPassword && (!isEditMode || password.length > 0) && !isStrongPassword(password)) {
      nextErrors.password = t('users.validation_password');
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      addToast(t('users.fields_validation'), "error");
      return;
    }
    if (roleId === undefined || Number.isNaN(roleId)) return;

    const restaurantId = canChooseRestaurant
      ? selectedRestaurantId
      : currentUser?.restaurantId || currentUser?.restaurant?.id || activeRestaurant?.id || '';
    if (!canChooseRestaurant && !restaurantId) {
      addToast(t('users.validation_restaurant'), 'error');
      return;
    }

    let finalImageUrl = imagePreview || "";

    if (imageFile && imageFile.size > 0 && !isImageUploaded) {
      const uploadedUrl = await uploadFile(imageFile, FILES_PATHS.RestaurantUsers(restaurantId));
      if (!uploadedUrl) return;
      finalImageUrl = uploadedUrl;
      setImagePreview(finalImageUrl);
      setIsImageUploaded(true);
    } else if (!finalImageUrl && !isEditMode) {
      finalImageUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(`${firstName} ${lastName}`)}&background=random`;
    }

    try {
      if (isEditMode && id) {
        const updatePayload: UpdateUserDto = {
          firstName,
          lastName,
          username,
          email,
          phone: formatMxPhone(phone),
          roleId,
          status,
          profileImageUrl: finalImageUrl,
          restaurantId: restaurantId || null,
        };
        
        if (password && canSetPassword) {
            updatePayload.password = password; 
        }
        if (isGlobalEdit) {
          await updateUserAsSuperAdmin({ id, data: { ...updatePayload, firstName: firstName.trim(), lastName: lastName.trim() || null, username: username.trim() || null, email: email.trim() || null, profileImageUrl: finalImageUrl || null } });
        } else {
          await updateUser({id, data: updatePayload});
        }
      } else {
        const createPayload: CreateUserDto = {
          firstName,
          lastName,
          username,
          email,
          phone: formatMxPhone(phone),
          password,
          roleId,
          profileImageUrl: finalImageUrl,
          ...(restaurantId ? { restaurantId } : {}),
        };
        await createUser(createPayload);
      }
      goBack();
    } catch {
      return;
    }
  };

  const pageTitle = isEditMode ? t('users.edit') : t('users.add');
  const pageSubtitle = isEditMode ? `${t('users.update_details_for')} ${firstName} ${lastName}` : t('users.create_account');
  const isLoading = isCreating || isUploading || isUpdating || isLoadingUser;

  return (
    <BasePageLayout
      title={pageTitle}
      subtitle={pageSubtitle}
      showNavBack={true}
      headerActions={
        <div className="flex gap-3">
          <AnatomyButton onClick={handleSave} disabled={isLoading}>
            {isLoading ? t('common.loading'): isEditMode ? t('common.update') : t('common.save')}
          </AnatomyButton>
        </div>
      }
      isLoading={isLoadingUser}
    >
      <fieldset disabled={isLoading} className="grid min-w-0 w-full grid-cols-1 lg:grid-cols-3 gap-8">
        
        <div className="lg:col-span-2 space-y-6">
          
          <div className="bg-background-card p-6 rounded-3xl shadow-sm border border-border space-y-6">
            <div className="flex items-center gap-2 mb-2">
              <UserIcon className="w-5 h-5 text-text-muted" />
              <AnatomyText.H3 className="mb-0">{t('users.personal_information')}</AnatomyText.H3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <AnatomyTextField
                label={t('users.first_name')}
                placeholder="e.g. Juan"
                value={firstName}
                onChange={(e) => {
                  setFirstName(e.target.value);
                  if (e.target.value.trim()) setFieldErrors((errors) => ({ ...errors, firstName: '' }));
                }}
                error={fieldErrors.firstName}
                required
              />
              <AnatomyTextField
                label={t('users.last_name')}
                placeholder="e.g. Pérez"
                value={lastName}
                onChange={(e) => {
                  setLastName(e.target.value);
                  if (e.target.value.trim()) setFieldErrors((errors) => ({ ...errors, lastName: '' }));
                }}
                error={fieldErrors.lastName}
                required={!isGlobalEdit}
              />

              <AnatomyTextField
                label={t('forms.username')}
                placeholder="e.g. juan.perez"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (e.target.value.trim()) setFieldErrors((errors) => ({ ...errors, username: '' }));
                }}
                error={fieldErrors.username}
                icon={<AtSign className="w-4 h-4 text-text-muted" />}
                required={!isGlobalEdit}
              />

              <AnatomyTextField
                label={t('users.phone_number')}
                prefix="+52"
                placeholder="55 1234 5678"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (e.target.value.length >= 10) setFieldErrors((errors) => ({ ...errors, phone: '' }));
                }}
                error={fieldErrors.phone}
                icon={<Phone className="w-4 h-4 text-text-muted" />}
                required
                maxLength={15}
              />

              <div className="md:col-span-2">
                <div className="flex items-center gap-2 mb-2">
                  <Mail className="w-4 h-4 text-text-muted" />
                  <AnatomyText.Label className="mb-0">
                    {t('users.email_address')}
                  </AnatomyText.Label>
                </div>
                <AnatomyTextField
                  type="email"
                  placeholder="juan@email.com"
                  value={email}
                  helperText={canChooseRestaurant ? t('users.shared_email_help') : undefined}
                  onChange={(e) => setEmail(e.target.value)}
                  error={fieldErrors.email}
                />
              </div>
            </div>
          </div>

          <div className="bg-background-card p-6 rounded-3xl shadow-sm border border-border space-y-6">
            <div className="flex items-center gap-2 mb-2">
              <Shield className="w-5 h-5 text-text-muted" />
              <AnatomyText.H3 className="mb-0">{t('users.role_and_security')}</AnatomyText.H3>
            </div>

            {isGlobalEdit && <AnatomyTextField label={t('users.user_id')} value={id} readOnly disabled />}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                 <AnatomyRolesSelect
                    label={t('users.assigne_role')}
                    value={roleId ?? "select"}
                    onChange={(e) => {
                      const nextRoleId = e.target.value === 'select' ? undefined : Number(e.target.value);
                      setRoleId(nextRoleId);
                      if (nextRoleId !== undefined) setFieldErrors((errors) => ({ ...errors, roleId: '' }));
                    }}
                    error={fieldErrors.roleId}
                    showAllOption={false}
                    valueMode="id"
                    allowedRoles={canChooseRestaurant ? undefined : [ROLES.ADMIN, ROLES.MANAGER]}
                    required
                 />
              </div>

              {isEditMode && <div>
                  <div className="flex items-center gap-2 mb-2">
                      <Activity className="w-4 h-4 text-text-muted" />
                      <AnatomyText.Label className="mb-0">{t('common.status')}</AnatomyText.Label>
                  </div>
                  <AnatomySelect
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    <option value="active">{t('common.status_active')}</option>
                    <option value="inactive">{t('common.status_inactive')}</option>
                    <option value="suspended">{t('common.status_suspended')}</option>
                  </AnatomySelect>
              </div>}

              {canSetPassword && <div className="md:col-span-2">
                <div className="flex items-center gap-2 mb-2">
                  <Lock className="w-4 h-4 text-text-muted" />
                  <AnatomyText.Label className="mb-0">
                    {isEditMode ? t('forms.change_password') : t('forms.password')}
                  </AnatomyText.Label>
                </div>
                <AnatomyTextFieldPassword
                  placeholder={isEditMode ? t('forms.password_description'): "Pass1234!"}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setFieldErrors((errors) => ({ ...errors, password: '' }));
                  }}
                  error={fieldErrors.password}
                  helperText={isEditMode ? t('forms.password_description') : undefined}
                  required={!isEditMode} 
                  maxLength={isGlobalEdit ? 72 : undefined}
                />
              </div>}
            </div>
          </div>

          {canChooseRestaurant && (
            <div className="bg-background-card p-6 rounded-3xl shadow-sm border border-border space-y-4">
              <div className="flex items-center gap-2">
                <Store className="w-5 h-5 text-text-muted" />
                <AnatomyText.H3 className="mb-0">{t('users.restaurant_assignment')}</AnatomyText.H3>
              </div>
              <AnatomySelect
                label={t('users.assigne_restaurant')}
                value={selectedRestaurantId}
                onChange={(e) => setSelectedRestaurantId(e.target.value)}
                disabled={loadingRestaurants || isLoading}
                helperText={t('users.restaurant_optional_help')}
              >
                <option value="">{t('users.no_restaurant')}</option>
                {restaurants.map(rest => (
                  <option key={rest.id} value={rest.id}>{rest.name} - {rest.city}</option>
                ))}
              </AnatomySelect>
            </div>
          )}
        </div>

        <div className="space-y-6">
          <ImageUploadInput
             key={`${imageVersion}:${imagePreview || 'empty-image'}`}
             onFileSelect={(file) => {
                setImageFile(file);
                setIsImageUploaded(false);
             }}
             initialPreview={imagePreview}
             disabled={isLoading}
          />
          {isGlobalEdit && <AnatomyButton variant="secondary" disabled={isLoading} onClick={() => { setImageFile(null); setImagePreview(null); setIsImageUploaded(false); setImageVersion(version => version + 1); }}>{t('users.remove_image')}</AnatomyButton>}
        </div>
        
      </fieldset>
    </BasePageLayout>
  );
};

export default UserFormPage;
