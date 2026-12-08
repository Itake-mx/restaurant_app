import { User, Lock } from 'lucide-react';
import AnatomyTextField from '../../components/anatomy/AnatomyTextField';
import AnatomyButton from '../../components/anatomy/AnatomyButton';
import { useState } from 'react';
import AnatomyText from '../../components/anatomy/AnatomyText';
import { useLogin } from '../../hooks/auth/use.login';
import AnatomyTextFieldPassword from '../../components/anatomy/AnatomyTextFieldPassword';
import LanguageSwitcher from '../../components/common/LanguageSwitcher';
import ThemeToggle from '../../components/common/ThemeToggle';
import { useTranslation } from 'react-i18next';
import { useDeviceInfo } from '../../hooks/device/use.device';
import BrandLogo from '../../components/common/BrandLogo';
import { APP_NAME, BRAND_ASSETS } from '../../config/brand';
import { Link } from 'react-router-dom';


const LoginPage: React.FC = () => {
  const { login, isLoading } = useLogin(); 
  const deviceInfo = useDeviceInfo();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const { t } = useTranslation();


  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (!username.trim() || !password) return;
    const model = deviceInfo?.device.model 
      ? `${deviceInfo.device.vendor || ''} ${deviceInfo.device.model}`.trim()
      : `${deviceInfo?.browser.name} on ${deviceInfo?.os.name}`;

    const payload = {
      username,
      password,
      osName: deviceInfo?.os.name || 'Unknown',
      osVersion: deviceInfo?.os.version || 'Unknown',
      deviceModel: model || 'Unknown',
      appVersion: import.meta.env.VITE_APP_VERSION || '1.0.0',
      buildNumber: import.meta.env.VITE_BUILD_NUMBER || '1',
    };

    login(payload);
  };

  return (
    <div className="flex h-screen w-full font-sans overflow-hidden">
      <div className="w-full lg:w-1/2 flex flex-col justify-between items-center p-8 lg:p-16 overflow-y-auto">
        <div className="w-full flex justify-center pt-10">
          <BrandLogo className="h-24 w-52" />
        </div>

        <div className="w-full max-w-md flex flex-col items-center text-center space-y-6">
          <div className="space-y-2">
            <AnatomyText.H1>
              {t('login.login')}
            </AnatomyText.H1>

            <div className="flex items-center justify-center gap-2">
              <LanguageSwitcher />
              <ThemeToggle />
            </div>
            
            <AnatomyText.Subtitle className="max-w-xs mx-auto">
              {t('login.login_description', { appName: APP_NAME })}
            </AnatomyText.Subtitle>
          </div>

          <form className="w-full space-y-5 mt-6" onSubmit={handleLogin} noValidate>
            
            <AnatomyTextField 
              label={t('forms.username')} 
              placeholder={t('forms.username_placeholder')} 
              icon={<User />}
              required 
              value={username}
              error={submitted && !username.trim() ? t('forms.required') : undefined}
              autoComplete="username"
              onChange={(e) => setUsername(e.target.value)}
            />

            <AnatomyTextFieldPassword 
              label={t('forms.password')}
              type="password"
              placeholder={t('forms.password_placeholder')} 
              icon={<Lock />}
              required
              value={password}
              error={submitted && !password ? t('forms.required') : undefined}
              autoComplete="current-password"
              onChange={(e) => setPassword(e.target.value)}
            />

            <div className="w-full flex justify-start">
              <Link to="/forgot-password" className="text-sm font-semibold text-primary hover:underline">
                {t('forms.forgot_password')} 
              </Link>
            </div>

            <AnatomyButton 
              type="submit" 
              variant="primary" 
              className="mt-4"
              isLoading={isLoading}
              fullWidth={true}
            >
              {t('login.login')} 
            </AnatomyButton>

          </form>
        </div>

        {/* Footer */}
        <div className="pb-4 pt-8">
          <AnatomyText.Link className="text-text-muted font-normal hover:text-text-main hover:no-underline">
            {t('common.need_help')} 
          </AnatomyText.Link>
          <a href="/delete-account" className="mt-3 block text-sm text-text-muted underline">{t('delete_account.title')}</a>
        </div>
      </div>

      {/* RIGHT SIDE */}
      <div className="hidden lg:flex w-1/2 relative items-center justify-center bg-brand-forest p-16 overflow-hidden">
        <div aria-hidden="true" className="absolute -bottom-48 -right-48 h-[38rem] w-[38rem] rounded-full border-[70px] border-brand-lime/20" />
        <img
          src={BRAND_ASSETS.logoDark}
          alt={APP_NAME}
          className="relative w-full max-w-xl object-contain"
        />
      </div>
    </div>
  );
};

export default LoginPage;
