import React from 'react';
import {  useLocation, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useLayoutStore } from '../../store/layout.store';
import { useAuthStore } from '../../store/auth.store';
import { useAppStore } from '../../store/app.store';
import AnatomyText from '../anatomy/AnatomyText';
import { getMenuForRole, ROLES, type UserRole } from '../../config/roles';
import { useTranslation } from 'react-i18next';
import { useLogout } from '../../hooks/auth/use.logout';
import ManageCategoriesSection from '../../pages/restaurants/components/ManageCategoriesSection';
import ManageRestaurantSettingsSection from '../../pages/restaurants/components/ManageRestaurantSettingsSection';
import BrandLogo from '../common/BrandLogo';

interface SidebarProps {
  mobile?: boolean;
  onNavigate?: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({ mobile = false, onNavigate }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { isSidebarCollapsed } = useLayoutStore();
  const {logout, isLoading} = useLogout();

  const handleLogout = async() => {
    await logout();
    onNavigate?.();
  };

  const handleNavigate = (path: string) => {
    navigate(path);
    onNavigate?.();
  };
  
  const { activeRestaurant } = useAppStore();
  const user = useAuthStore((state) => state.user);

  const menuItems = user 
    ? getMenuForRole(user.role.name as UserRole, !!activeRestaurant) 
    : [];

  const activePath = menuItems
    .filter(({ path }) => location.pathname === path || location.pathname.startsWith(`${path}/`))
    .sort((a, b) => b.path.length - a.path.length)[0]?.path;
  const isActive = (path: string) => path === activePath;

  const getSidebarTitle = () => {
    if (activeRestaurant) return activeRestaurant.name;
    if (user?.role.name === ROLES.SUPER_ADMIN) return 'Super Admin Panel';
    return t('restaurants.restaurants'); 
  };

  return (
    <div className={`
      h-full flex flex-col transition-all duration-300
      bg-background-sidebar border-r border-border
      ${mobile ? 'w-full' : (isSidebarCollapsed ? 'w-20' : 'w-64')}
    `}>
      
      <div className="h-20 flex items-center justify-center border-b border-border px-4">
        
        {activeRestaurant && activeRestaurant.logoUrl ? (
          <img 
            src={activeRestaurant.logoUrl} 
            alt={activeRestaurant.name}
            className="w-10 h-10 rounded-full object-cover shadow-lg border-2 border-background-card bg-surface-muted shrink-0"
          />
        ) : (
          activeRestaurant ? <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center text-primary-contrast font-bold text-xl shrink-0">{activeRestaurant.name.charAt(0).toUpperCase()}</div> :
          <BrandLogo compact={isSidebarCollapsed && !mobile} className={isSidebarCollapsed && !mobile ? 'h-11 w-11 shrink-0' : 'h-16 w-32 shrink-0'} />
        )}

        {(!isSidebarCollapsed || mobile) && (
          <div className="ml-3 overflow-hidden">
              <AnatomyText.Body className={`${activeRestaurant ? 'text-sm' : 'text-[10px]'} font-bold leading-tight text-text-main`}>
               {getSidebarTitle()}
             </AnatomyText.Body>
             
             {activeRestaurant && (
               <p className="text-[10px] text-text-muted font-medium uppercase tracking-wider truncate">
                 {t('restaurants.restaurants')}
               </p>
             )}
          </div>
        )}
      </div>

      <nav aria-label={t('navigation.main', 'Main navigation')} className="flex-1 py-6 space-y-2 overflow-y-auto px-3">
        {menuItems.map((item) => (
          <button
            key={item.path}
            onClick={() => handleNavigate(item.path)}
            aria-current={isActive(item.path) ? 'page' : undefined}
            title={isSidebarCollapsed && !mobile ? t(item.labelKey, item.label) : undefined}
            className={`
              w-full flex items-center p-3 rounded-xl transition-all duration-200 group
              ${isActive(item.path) 
                ? 'bg-primary text-primary-contrast shadow-md shadow-primary/20'
                : 'text-text-muted hover:bg-background hover:text-text-main'}
              ${isSidebarCollapsed && !mobile ? 'justify-center' : ''}
            `}
          >
            <item.icon aria-hidden="true" className={`w-5 h-5 ${(!isSidebarCollapsed || mobile) ? 'mr-3' : ''}`} />
            
            {(!isSidebarCollapsed || mobile) && (
              <span className="font-medium text-sm">{t(item.labelKey, item.label)}</span>
            )}
          </button>
        ))}
      </nav>

      <div>
        {activeRestaurant && <ManageRestaurantSettingsSection isSidebarCollapsed={isSidebarCollapsed} mobile={mobile}/>}
      </div>

      <div>
        {activeRestaurant && <ManageCategoriesSection isSidebarCollapsed={isSidebarCollapsed} mobile={mobile}  />}
      </div>

      <div className="p-4 border-t border-border">
        <button 
          disabled={isLoading}
          onClick={handleLogout}
          className={`
            w-full flex items-center p-3 rounded-xl text-danger hover:bg-danger-surface transition-colors
            ${isSidebarCollapsed && !mobile ? 'justify-center' : ''}
          `}
        >
          <LogOut aria-hidden="true" className={`w-5 h-5 ${(!isSidebarCollapsed || mobile) ? 'mr-3' : ''}`} />
          {(!isSidebarCollapsed || mobile) && <span className="font-medium text-sm">{t('login.logout')}</span>}
        </button>
        <span className='text text-sm text-text-muted'>{import.meta.env.VITE_APP_VERSION}</span>
      </div>

    </div>
  );
};

export default Sidebar;
