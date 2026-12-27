import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { orderService } from '../services/orderService';
import { userService } from '../services/userService';
import { certificateService } from '../services/certificateService';
import { addressService } from '../services/addressService';
import { Order, Certificate, SavedAddress, ShippingAddress } from '../types';
import { ProfileHeader } from '../components/account/ProfileHeader';
import { ProfileTabsNav, AccountTabKey } from '../components/account/ProfileTabsNav';
import { StudentDashboardTab } from '../components/account/StudentDashboardTab';
import { OrdersTab } from '../components/account/OrdersTab';
import { CertificatesTab } from '../components/account/CertificatesTab';
import { WishlistTab } from '../components/account/WishlistTab';
import { CartTab } from '../components/account/CartTab';
import { EditProfileTab } from '../components/account/EditProfileTab';
import { SavedAddressesTab } from '../components/account/SavedAddressesTab';
import { EmptyState } from '../components/common/EmptyState';
import {
  User,
  RefreshCw,
  Package,
  Heart,
  MapPin,
  Cpu,
  Headphones,
  ChevronRight,
  LogOut,
} from 'lucide-react';

interface AccountPageProps {
  navigate: (path: string) => void;
  subview?: string;
}

export const AccountPage: React.FC<AccountPageProps> = ({ navigate, subview = 'dashboard' }) => {
  const { currentUser, userProfile, logout, isAdmin, loading: authLoading, refreshProfile } = useAuth();
  const { items: cartItems, itemCount, subtotal: cartSubtotal, isSyncing, syncWithAccount } = useCart();
  const { totalCount: wishlistCount } = useWishlist();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [loadingCertificates, setLoadingCertificates] = useState(true);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);

  const parseTabFromSubview = (sub: string): AccountTabKey => {
    if (sub === 'orders') return 'orders';
    if (sub === 'addresses') return 'addresses';
    if (sub === 'certificates') return 'certificates';
    if (sub === 'wishlist' || sub === 'saved') return 'wishlist';
    if (sub === 'cart') return 'cart';
    if (sub === 'edit-profile' || sub === 'profile') return 'edit-profile';
    return 'dashboard';
  };

  const [activeTab, setActiveTab] = useState<AccountTabKey>(parseTabFromSubview(subview));

  useEffect(() => {
    if (subview) {
      setActiveTab(parseTabFromSubview(subview));
    }
  }, [subview]);

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaveSuccess, setProfileSaveSuccess] = useState(false);
  const [profileSaveError, setProfileSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser) {
      setLoadingOrders(false);
      setLoadingCertificates(false);
      return;
    }

    const loadUserData = async () => {
      try {
        setLoadingOrders(true);
        const userOrders = await orderService.getUserOrders(currentUser.uid);
        setOrders(userOrders);
      } catch (err) {
        console.error('Error loading orders:', err);
      } finally {
        setLoadingOrders(false);
      }

      try {
        setLoadingCertificates(true);
        const userCerts = await certificateService.getUserCertificates(currentUser.uid);
        setCertificates(userCerts);
      } catch (err) {
        console.error('Error loading certificates:', err);
      } finally {
        setLoadingCertificates(false);
      }

      try {
        const list = await addressService.getAddresses();
        setSavedAddresses(list);
      } catch {
        // Non-blocking summary fetch
      }
    };

    void loadUserData();
  }, [currentUser]);

  const handleSaveProfile = async (profileData: {
    name: string;
    phone: string;
    bio: string;
    specialization: string;
    gradeLevel: string;
    avatarColor: string;
    shippingAddress?: ShippingAddress;
  }) => {
    if (!currentUser) return;
    setSavingProfile(true);
    setProfileSaveSuccess(false);
    setProfileSaveError(null);

    try {
      await userService.updateUserProfile(currentUser.uid, {
        name: profileData.name,
        phone: profileData.phone,
        bio: profileData.bio,
        specialization: profileData.specialization,
        gradeLevel: profileData.gradeLevel,
        avatarColor: profileData.avatarColor,
        shippingAddress: profileData.shippingAddress,
      });

      await refreshProfile();
      setProfileSaveSuccess(true);
      setTimeout(() => setProfileSaveSuccess(false), 4000);
    } catch (err: any) {
      console.error('Error saving profile:', err);
      setProfileSaveError(err.message || 'Failed to update profile settings.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  if (authLoading) {
    return (
      <div className="bg-[#F5F7F6] min-h-[75vh] flex flex-col items-center justify-center gap-3">
        <RefreshCw className="w-6 h-6 animate-spin text-[#0B5D2A]" />
        <span className="text-xs font-semibold text-[#5A655E]">Loading your account...</span>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="bg-[#F5F7F6] min-h-[75vh] py-16 px-4">
        <div className="max-w-3xl mx-auto">
          <EmptyState
            icon={User}
            title="Account Sign In Required"
            description="Sign in to track your kit orders, manage saved addresses, and access your Digital Labs."
            actionText="Sign In to Account"
            onAction={() => navigate('/login')}
          />
        </div>
      </div>
    );
  }

  const QUICK_MENU = [
    {
      icon: Package,
      label: 'My Orders',
      sub: `${orders.length} total order${orders.length === 1 ? '' : 's'}`,
      onClick: () => setActiveTab('orders'),
    },
    {
      icon: Heart,
      label: 'Wishlist',
      sub: `${wishlistCount} saved item${wishlistCount === 1 ? '' : 's'}`,
      onClick: () => setActiveTab('wishlist'),
    },
    {
      icon: MapPin,
      label: 'Saved Addresses',
      sub: (() => {
        const def = savedAddresses.find((a) => a.isDefault) || savedAddresses[0];
        if (def) {
          return `${def.label}: ${def.city}, ${def.pincode} (${savedAddresses.length} saved)`;
        }
        return userProfile?.shippingAddress?.city
          ? `${userProfile.shippingAddress.city}, ${userProfile.shippingAddress.postalCode || ''}`
          : 'Add a default shipping address';
      })(),
      onClick: () => setActiveTab('addresses'),
    },
    {
      icon: Cpu,
      label: 'Digital Lab',
      sub: 'Step-by-step wiring guides & code',
      onClick: () => navigate('/learn'),
    },
    {
      icon: Headphones,
      label: 'Help & Support',
      sub: 'Contact CraftoLearn team',
      onClick: () => navigate('/contact'),
    },
  ];

  return (
    <div className="bg-[#F5F7F6] min-h-screen">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-5">
        <ProfileHeader
          currentUser={currentUser}
          userProfile={userProfile}
          isAdmin={isAdmin}
          ordersCount={orders.length}
          certificatesCount={certificates.length}
          wishlistCount={wishlistCount}
          cartCount={itemCount}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onLogout={handleLogout}
          navigate={navigate}
        />

        <ProfileTabsNav
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          ordersCount={orders.length}
          certificatesCount={certificates.length}
          wishlistCount={wishlistCount}
          cartCount={itemCount}
        />

        {activeTab === 'dashboard' && (
          <div className="space-y-5">
            {/* Clean Icon Menu Rows */}
            <div className="bg-white rounded-2xl border border-[#E2E8E4] divide-y divide-[#EDF1EE] overflow-hidden">
              {QUICK_MENU.map(({ icon: Icon, label, sub, onClick }) => (
                <button
                  key={label}
                  type="button"
                  onClick={onClick}
                  className="w-full px-4 py-3.5 sm:px-5 flex items-center gap-3.5 text-left hover:bg-[#F5F7F6] transition-colors cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#E8F5EC] text-[#0B5D2A] flex items-center justify-center shrink-0">
                    <Icon className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#111814]">{label}</p>
                    <p className="text-[11px] text-[#5A655E] truncate">{sub}</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#8A948E] shrink-0" />
                </button>
              ))}
              <button
                type="button"
                onClick={handleLogout}
                className="w-full px-4 py-3.5 sm:px-5 flex items-center gap-3.5 text-left hover:bg-[#FEE2E2]/40 transition-colors cursor-pointer"
              >
                <div className="w-9 h-9 rounded-xl bg-[#FEE2E2] text-[#DC2626] flex items-center justify-center shrink-0">
                  <LogOut className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#DC2626]">Logout</p>
                  <p className="text-[11px] text-[#5A655E]">Sign out from this device</p>
                </div>
              </button>
            </div>

            {userProfile && (
              <StudentDashboardTab
                userProfile={userProfile}
                navigate={navigate}
                setActiveTab={setActiveTab as (tab: string) => void}
              />
            )}
          </div>
        )}

        {activeTab === 'orders' && (
          <OrdersTab
            orders={orders}
            loading={loadingOrders}
            navigate={navigate}
          />
        )}

        {activeTab === 'addresses' && (
          <SavedAddressesTab
            defaultUserName={userProfile?.name || currentUser.displayName || ''}
            defaultUserPhone={userProfile?.phone || ''}
            onAddressesChanged={setSavedAddresses}
          />
        )}

        {activeTab === 'certificates' && (
          <CertificatesTab
            certificates={certificates}
            loading={loadingCertificates}
            navigate={navigate}
          />
        )}

        {activeTab === 'wishlist' && (
          <WishlistTab navigate={navigate} />
        )}

        {activeTab === 'cart' && (
          <CartTab
            items={cartItems}
            itemCount={itemCount}
            subtotal={cartSubtotal}
            isSyncing={isSyncing}
            onSync={syncWithAccount}
            navigate={navigate}
          />
        )}

        {activeTab === 'edit-profile' && (
          <EditProfileTab
            currentUser={currentUser}
            userProfile={userProfile}
            isAdmin={isAdmin}
            onSaveProfile={handleSaveProfile}
            saving={savingProfile}
            saveSuccess={profileSaveSuccess}
            saveError={profileSaveError}
          />
        )}
      </div>
    </div>
  );
};
