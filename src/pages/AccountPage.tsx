import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { orderService } from '../services/orderService';
import { userService } from '../services/userService';
import { certificateService } from '../services/certificateService';
import { Order, Certificate, ShippingAddress } from '../types';
import { ProfileHeader } from '../components/account/ProfileHeader';
import { ProfileTabsNav, AccountTabKey } from '../components/account/ProfileTabsNav';
import { StudentDashboardTab } from '../components/account/StudentDashboardTab';
import { OrdersTab } from '../components/account/OrdersTab';
import { CertificatesTab } from '../components/account/CertificatesTab';
import { WishlistTab } from '../components/account/WishlistTab';
import { CartTab } from '../components/account/CartTab';
import { EditProfileTab } from '../components/account/EditProfileTab';
import { ShowcasesTab } from '../components/account/ShowcasesTab';
import { StudentClassroomsTab } from '../components/account/StudentClassroomsTab';
import { showcaseService } from '../services/showcaseService';
import { classroomService } from '../services/classroomService';
import { EmptyState } from '../components/common/EmptyState';
import { User, RefreshCw } from 'lucide-react';
import { FEATURES } from '../config/features';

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
  const [showcasesCount, setShowcasesCount] = useState(0);
  const [classroomsCount, setClassroomsCount] = useState(0);

  // Active tab state
  const parseTabFromSubview = (sub: string): AccountTabKey => {
    if (FEATURES.ENABLE_EDUCATOR_PORTAL && (sub === 'classroom' || sub === 'classrooms' || sub === 'lms')) return 'classrooms';
    if (FEATURES.ENABLE_MAKER_PROFILES && (sub === 'showcase' || sub === 'showcases' || sub === 'maker')) return 'showcase';
    if (sub === 'orders') return 'orders';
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

  // Profile Save States
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaveSuccess, setProfileSaveSuccess] = useState(false);
  const [profileSaveError, setProfileSaveError] = useState<string | null>(null);

  // Fetch orders and certificates for the logged-in user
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

      if (FEATURES.ENABLE_MAKER_PROFILES) {
        try {
          const userShowcases = await showcaseService.getUserShowcases(currentUser.uid);
          setShowcasesCount(userShowcases.length);
        } catch (err) {
          console.error('Error loading showcases count:', err);
        }
      }

      if (FEATURES.ENABLE_EDUCATOR_PORTAL) {
        try {
          const userEnrollments = await classroomService.getStudentEnrollments(currentUser.uid);
          setClassroomsCount(userEnrollments.length);
        } catch (err) {
          console.error('Error loading classrooms count:', err);
        }
      }
    };

    loadUserData();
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

  // Wait for Firebase Auth to restore session
  if (authLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-24 flex flex-col items-center justify-center gap-3">
        <RefreshCw className="w-6 h-6 animate-spin text-[#111111]" />
        <span className="text-xs font-medium text-[#5C5C56]">Loading your account...</span>
      </div>
    );
  }

  // If user is not authenticated
  if (!currentUser) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16">
        <EmptyState
          icon={User}
          title="Account Sign In Required"
          description="Sign in or register a CraftoLearn account to view your student dashboard, track STEM kit orders, save parts to your wishlist, and manage certificates."
          actionText="Sign In to Account"
          onAction={() => navigate('/login')}
        />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-4">
      {/* 1. Top Profile Hero Card */}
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

      {/* 2. Navigation Tabs */}
      <ProfileTabsNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        ordersCount={orders.length}
        certificatesCount={certificates.length}
        wishlistCount={wishlistCount}
        cartCount={itemCount}
        showcasesCount={showcasesCount}
        classroomsCount={classroomsCount}
      />

      {/* 3. Tab Contents based on selected option */}
      <div className="transition-all">
        {activeTab === 'dashboard' && userProfile && (
          <StudentDashboardTab
            userProfile={userProfile}
            navigate={navigate}
            setActiveTab={setActiveTab}
          />
        )}

        {activeTab === 'classrooms' && userProfile && (
          <StudentClassroomsTab
            userProfile={userProfile}
            navigate={navigate}
            setActiveTab={setActiveTab}
          />
        )}

        {activeTab === 'showcase' && userProfile && (
          <ShowcasesTab
            userProfile={userProfile}
            navigate={navigate}
            setActiveTab={setActiveTab}
          />
        )}

        {activeTab === 'orders' && (
          <OrdersTab
            orders={orders}
            loading={loadingOrders}
            navigate={navigate}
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
