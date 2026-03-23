import React, { useState } from 'react';
import { User, Mail, Lock, Shield, Loader2, Save, Settings as SettingsIcon, Users, ChevronRight, LogOut, Book, Plus, MapPin, Calendar, Camera, Globe, Briefcase } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../contexts/AuthContext';
import { useTranslation } from 'react-i18next';

interface ProfileViewProps {
  onOpenUserManagement: () => void;
  onOpenCategoryManagement: () => void;
  onOpenArtistManagement: () => void;
  onOpenAddSongbook: () => void;
  onOpenAdminSettings: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({ 
  onOpenUserManagement,
  onOpenCategoryManagement,
  onOpenArtistManagement,
  onOpenAddSongbook,
  onOpenAdminSettings
}) => {
  const { user, login, logout } = useAuth();
  const { t, i18n } = useTranslation();
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [city, setCity] = useState(user?.city || '');
  const [age, setAge] = useState(user?.age?.toString() || '');
  const [country, setCountry] = useState(user?.country || '');
  const [roleInJumas, setRoleInJumas] = useState(user?.roleInJumas || '');
  const [photoUrl, setPhotoUrl] = useState(user?.photoUrl || '');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        setMessage({ type: 'error', text: 'A imagem deve ter no máximo 2MB.' });
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setPhotoUrl(reader.result as string);
        setMessage(null);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          name, 
          email, 
          city, 
          age: age ? parseInt(age) : null, 
          country,
          roleInJumas,
          photoUrl,
          password: password || undefined 
        })
      });

      const data = await res.json();

      if (res.ok) {
        login(data.user);
        setMessage({ type: 'success', text: t('profile.successUpdate') });
        setPassword('');
      } else {
        setMessage({ type: 'error', text: data.error || t('common.error') });
      }
    } catch (error) {
      setMessage({ type: 'error', text: t('profile.errorConnection') });
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    logout();
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-2xl mx-auto w-full pb-32 md:pb-8"
    >
      <div className="bg-bg-elevated rounded-3xl shadow-xl border border-border-color overflow-hidden">
        <div className="p-6 border-b border-border-color flex items-center gap-3 bg-bg-secondary/50">
          <div className="p-2 bg-jumas-green/10 text-jumas-green rounded-xl">
            <SettingsIcon size={24} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-text-primary">{t('profile.title')}</h2>
            <p className="text-xs text-text-secondary">{t('profile.subtitle')}</p>
          </div>
        </div>

        <div className="p-6 md:p-8">
          <form onSubmit={handleSubmit} className="space-y-6">
            {message && (
              <div className={`p-4 rounded-2xl text-sm font-medium ${
                message.type === 'success' ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'
              }`}>
                {message.text}
              </div>
            )}

            <div className="flex flex-col md:flex-row items-center gap-8 mb-4">
              <div 
                onClick={() => fileInputRef.current?.click()}
                className="relative group cursor-pointer"
              >
                <div className="w-32 h-32 rounded-full overflow-hidden bg-bg-secondary border-4 border-jumas-green/30 flex items-center justify-center shadow-lg">
                  {photoUrl ? (
                    <img 
                      src={photoUrl} 
                      alt="Profile" 
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                      onError={() => setPhotoUrl('')}
                    />
                  ) : (
                    <User size={56} className="text-text-secondary" />
                  )}
                </div>
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity rounded-full flex items-center justify-center">
                  <Camera size={24} className="text-white" />
                </div>
              </div>
              
              <div className="flex-1 w-full space-y-4">
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handlePhotoUpload} 
                  accept="image/*" 
                  className="hidden" 
                />
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <label className="text-xs font-bold text-text-secondary uppercase">{t('profile.photo')}</label>
                    <button 
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-[10px] font-bold text-jumas-green uppercase hover:underline"
                    >
                      {t('profile.upload')}
                    </button>
                  </div>
                  <div className="relative">
                    <Camera className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" size={18} />
                    <input
                      type="text"
                      value={photoUrl}
                      onChange={(e) => setPhotoUrl(e.target.value)}
                      placeholder={t('profile.photoPlaceholder')}
                      className="w-full bg-bg-secondary border border-border-color rounded-xl pl-10 pr-4 py-2.5 text-text-primary focus:ring-2 focus:ring-jumas-green/50 outline-none transition-all text-sm"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-text-secondary uppercase ml-1">{t('profile.fullName')}</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" size={18} />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-bg-secondary border border-border-color rounded-xl pl-10 pr-4 py-2.5 text-text-primary focus:ring-2 focus:ring-jumas-green/50 outline-none transition-all"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-text-secondary uppercase ml-1">{t('profile.email')}</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" size={18} />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-bg-secondary border border-border-color rounded-xl pl-10 pr-4 py-2.5 text-text-primary focus:ring-2 focus:ring-jumas-green/50 outline-none transition-all"
                    required
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-text-secondary uppercase ml-1">{t('profile.city')}</label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" size={18} />
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder={t('profile.cityPlaceholder')}
                    className="w-full bg-bg-secondary border border-border-color rounded-xl pl-10 pr-4 py-2.5 text-text-primary focus:ring-2 focus:ring-jumas-green/50 outline-none transition-all"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-text-secondary uppercase ml-1">{t('profile.age')}</label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" size={18} />
                  <input
                    type="number"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder={t('profile.agePlaceholder')}
                    className="w-full bg-bg-secondary border border-border-color rounded-xl pl-10 pr-4 py-2.5 text-text-primary focus:ring-2 focus:ring-jumas-green/50 outline-none transition-all"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-text-secondary uppercase ml-1">{t('profile.country')}</label>
                <div className="relative">
                  <Globe className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" size={18} />
                  <input
                    type="text"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder={t('profile.countryPlaceholder')}
                    className="w-full bg-bg-secondary border border-border-color rounded-xl pl-10 pr-4 py-2.5 text-text-primary focus:ring-2 focus:ring-jumas-green/50 outline-none transition-all"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-text-secondary uppercase ml-1">{t('profile.roleInJumas')}</label>
                <div className="relative">
                  <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" size={18} />
                  <input
                    type="text"
                    value={roleInJumas}
                    onChange={(e) => setRoleInJumas(e.target.value)}
                    placeholder={t('profile.rolePlaceholder')}
                    className="w-full bg-bg-secondary border border-border-color rounded-xl pl-10 pr-4 py-2.5 text-text-primary focus:ring-2 focus:ring-jumas-green/50 outline-none transition-all"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-text-secondary uppercase ml-1">{t('profile.newPassword')}</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" size={18} />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('profile.passwordPlaceholder')}
                  className="w-full bg-bg-secondary border border-border-color rounded-xl pl-10 pr-4 py-2.5 text-text-primary focus:ring-2 focus:ring-jumas-green/50 outline-none transition-all"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-jumas-green hover:bg-jumas-green/90 text-white font-bold py-3.5 rounded-xl transition-all shadow-lg shadow-jumas-green/20 flex items-center justify-center gap-2 text-base"
            >
              {loading ? <Loader2 className="animate-spin" size={20} /> : <Save size={20} />}
              {t('profile.saveChanges')}
            </button>
          </form>

          <div className="mt-12 pt-8 border-t border-border-color space-y-8">
            {user?.role === 'admin' && (
              <div>
                <h3 className="text-xs font-bold text-text-secondary uppercase mb-4 ml-1 tracking-widest">{t('profile.adminArea')}</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    onClick={onOpenUserManagement}
                    className="flex items-center justify-between p-4 bg-jumas-green/5 hover:bg-jumas-green/10 border border-jumas-green/20 rounded-2xl transition-all group"
                  >
                    <div className="flex items-center gap-3 text-jumas-green">
                      <Users size={20} />
                      <span className="font-bold text-sm">{t('profile.manageUsers')}</span>
                    </div>
                    <Shield size={18} className="text-jumas-green opacity-50 group-hover:opacity-100 transition-opacity" />
                  </button>

                  <button
                    onClick={onOpenCategoryManagement}
                    className="flex items-center justify-between p-4 bg-bg-secondary/50 hover:bg-bg-secondary border border-border-color rounded-2xl transition-all group"
                  >
                    <div className="flex items-center gap-3 text-text-primary">
                      <SettingsIcon size={20} />
                      <span className="font-bold text-sm">{t('profile.manageCategories')}</span>
                    </div>
                    <ChevronRight size={18} className="text-text-secondary opacity-50 group-hover:opacity-100 transition-opacity" />
                  </button>

                  <button
                    onClick={onOpenArtistManagement}
                    className="flex items-center justify-between p-4 bg-bg-secondary/50 hover:bg-bg-secondary border border-border-color rounded-2xl transition-all group"
                  >
                    <div className="flex items-center gap-3 text-text-primary">
                      <User size={20} />
                      <span className="font-bold text-sm">{t('profile.manageArtists')}</span>
                    </div>
                    <ChevronRight size={18} className="text-text-secondary opacity-50 group-hover:opacity-100 transition-opacity" />
                  </button>

                  <button
                    onClick={onOpenAddSongbook}
                    className="flex items-center justify-between p-4 bg-bg-secondary/50 hover:bg-bg-secondary border border-border-color rounded-2xl transition-all group"
                  >
                    <div className="flex items-center gap-3 text-text-primary">
                      <Book size={20} />
                      <span className="font-bold text-sm">{t('profile.newSongbook')}</span>
                    </div>
                    <Plus size={18} className="text-text-secondary opacity-50 group-hover:opacity-100 transition-opacity" />
                  </button>

                  <button
                    onClick={onOpenAdminSettings}
                    className="flex items-center justify-between p-4 bg-bg-secondary/50 hover:bg-bg-secondary border border-border-color rounded-2xl transition-all group"
                  >
                    <div className="flex items-center gap-3 text-text-primary">
                      <SettingsIcon size={20} />
                      <span className="font-bold text-sm">{t('profile.appSettings')}</span>
                    </div>
                    <ChevronRight size={18} className="text-text-secondary opacity-50 group-hover:opacity-100 transition-opacity" />
                  </button>
                </div>
              </div>
            )}

            <div>
              <h3 className="text-xs font-bold text-text-secondary uppercase mb-4 ml-1 tracking-widest">{t('profile.language')}</h3>
              <div className="flex gap-3 mb-8">
                <button
                  onClick={() => i18n.changeLanguage('pt')}
                  className={`flex-1 flex justify-center items-center gap-2 p-3 rounded-2xl border transition-all ${
                    i18n.language.startsWith('pt') 
                      ? 'bg-jumas-green/10 border-jumas-green text-jumas-green font-bold' 
                      : 'bg-bg-secondary/50 border-border-color text-text-secondary hover:bg-bg-secondary hover:text-text-primary'
                  }`}
                >
                  <span className="text-xl">🇧🇷</span> Português
                </button>
                <button
                  onClick={() => i18n.changeLanguage('es')}
                  className={`flex-1 flex justify-center items-center gap-2 p-3 rounded-2xl border transition-all ${
                    i18n.language.startsWith('es') 
                      ? 'bg-jumas-green/10 border-jumas-green text-jumas-green font-bold' 
                      : 'bg-bg-secondary/50 border-border-color text-text-secondary hover:bg-bg-secondary hover:text-text-primary'
                  }`}
                >
                  <span className="text-xl">🇪🇸</span> Español
                </button>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold text-text-secondary uppercase mb-4 ml-1 tracking-widest">{t('profile.session')}</h3>
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-3 p-4 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 rounded-2xl transition-all font-bold text-sm"
              >
                <LogOut size={20} />
                {t('profile.logout')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
