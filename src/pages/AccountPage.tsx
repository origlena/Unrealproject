import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Bell,
  ChevronRight,
  Cpu,
  CreditCard,
  Edit3,
  Headphones,
  Heart,
  LayoutDashboard,
  Loader2,
  LogOut,
  MapPin,
  Package,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  Truck,
  User,
  UserCog,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useNotifications } from '../context/NotificationContext';
import { orderService } from '../services/orderService';
import { userService } from '../services/userService';
import { certificateService } from '../services/certificateService';
import { addressService } from '../services/addressService';
import { paymentService } from '../services/paymentService';
import { Certificate, Order, SavedAddress } from '../types';
import { AccountTabKey } from '../components/account/ProfileTabsNav';
import { StudentDashboardTab } from '../components/account/StudentDashboardTab';
import { OrdersTab, getOrderMilestoneIndex } from '../components/account/OrdersTab';
import { CertificatesTab } from '../components/account/CertificatesTab';
import { WishlistTab } from '../components/account/WishlistTab';
import { CartTab } from '../components/account/CartTab';
import { EditProfileTab } from '../components/account/EditProfileTab';
import { SavedAddressesTab } from '../components/account/SavedAddressesTab';
import { NotificationsTab } from '../components/account/NotificationsTab';
import { EmptyState } from '../components/common/EmptyState';

interface AccountPageProps {
  navigate: (path: string) => void;
  subview?: string;
}

const SUBVIEW_TITLES: Record<AccountTabKey, string> = {
  dashboard: 'Account Hub',
  orders: 'My Orders',
  labs: 'My Guides',
  addresses: 'Saved Addresses',
  wishlist: 'Wishlist',
  notifications: 'Notifications',
  certificates: 'Certificates & Credentials',
  cart: 'Shopping Cart',
  'edit-profile': 'Profile & Security',
};

export const AccountPage: React.FC<AccountPageProps> = ({ navigate, subview = 'dashboard' }) => {
  const { currentUser, userProfile, logout, isAdmin, loading: authLoading, refreshProfile } = useAuth();
  const { items: cartItems, itemCount, subtotal: cartSubtotal, isSyncing, syncWithAccount } = useCart();
  const { totalCount: wishlistCount } = useWishlist();
  const { unreadCount } = useNotifications();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [loadingCertificates, setLoadingCertificates] = useState(true);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);

  const [confirmLogout, setConfirmLogout] = useState(false);
  const [payingOrderId, setPayingOrderId] = useState<string | null>(null);
  const [spotlightError, setSpotlightError] = useState<string | null>(null);

  const parseTabFromSubview = (sub: string): AccountTabKey => {
    if (sub === 'orders') return 'orders';
    if (sub === 'labs') return 'labs';
    if (sub === 'addresses') return 'addresses';
    if (sub === 'certificates') return 'certificates';
    if (sub === 'wishlist' || sub === 'saved') return 'wishlist';
    if (sub === 'notifications') return 'notifications';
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

  const handleSelectTab = (tab: AccountTabKey) => {
    setActiveTab(tab);
    setConfirmLogout(false);
    const targetPath =
      tab === 'dashboard'
        ? '/account'
        : tab === 'edit-profile'
        ? '/account/edit-profile'
        : `/account/${tab}`;
    if (window.location.pathname !== targetPath) {
      window.history.replaceState({}, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveProfile = async (profileData: {
    name: string;
    phone: string;
    bio: string;
    specialization: string;
    gradeLevel: string;
    avatarColor: string;
  }) => {
    if (!currentUser) return;
    setSavingProfile(true);
    setProfileSaveSuccess(false);
    setProfileSaveError(null);

    try {
      const isPhoneVerified = Boolean(userProfile?.phoneVerified && userProfile?.phone);
      await userService.updateUserProfile(currentUser.uid, {
        name: profileData.name,
        ...(isPhoneVerified ? {} : { phone: profileData.phone }),
        bio: profileData.bio,
        specialization: profileData.specialization,
        gradeLevel: profileData.gradeLevel,
        avatarColor: profileData.avatarColor,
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

  const spotlightOrder = useMemo(() => {
    const unpaid = orders.find(
      (o) =>
        o.orderStatus !== 'cancelled' &&
        o.paymentStatus !== 'paid' &&
        o.paymentStatus !== 'verified' &&
        o.paymentStatus !== 'refunded'
    );
    if (unpaid) return unpaid;
    return orders.find(
      (o) => o.orderStatus !== 'delivered' && o.orderStatus !== 'cancelled'
    ) || null;
  }, [orders]);

  const handleSpotlightPay = async (orderId: string) => {
    try {
      setSpotlightError(null);
      setPayingOrderId(orderId);
      const session = await paymentService.initiateUpiPayment(orderId);
      navigate(`/pay/${session.sessionId}`);
    } catch (err: any) {
      setSpotlightError(err?.message || 'Unable to launch UPI session. Try from My Orders.');
    } finally {
      setPayingOrderId(null);
    }
  };

  if (authLoading) {
    return (
      <div className="bg-[#F7FAF6] min-h-[75vh] flex flex-col items-center justify-center gap-3">
        <RefreshCw className="w-6 h-6 animate-spin text-[#0D5C23]" />
        <span className="text-xs font-semibold text-[#5B6B60]">Loading your account...</span>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="bg-[#F7FAF6] min-h-[75vh] py-16 px-4">
        <div className="max-w-3xl mx-auto">
          <EmptyState
            icon={User}
            title="Account Sign In Required"
            description="Sign in to track your kit orders, manage saved addresses, and access your Project Guides."
            actionText="Sign In to Account"
            onAction={() => navigate('/login')}
          />
        </div>
      </div>
    );
  }

  const displayName = userProfile?.name || currentUser.displayName || 'Maker';
  const initial =
    displayName.charAt(0).toUpperCase() || currentUser.email?.charAt(0).toUpperCase() || 'M';

  const defaultAddr = savedAddresses.find((a) => a.isDefault) || savedAddresses[0];
  const addressCountLabel =
    savedAddresses.length > 0
      ? `${savedAddresses.length} saved${defaultAddr ? ` · ${defaultAddr.city}` : ''}`
      : 'Add delivery address';

  const BENTO_CARDS: Array<{
    tab: AccountTabKey;
    label: string;
    value: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      tab: 'orders',
      label: 'My Orders',
      value: `${orders.length} ${orders.length === 1 ? 'Order' : 'Orders'}`,
      icon: Package,
    },
    {
      tab: 'labs',
      label: 'My Guides',
      value: 'Guides & Progress',
      icon: Cpu,
    },
    {
      tab: 'addresses',
      label: 'Saved Addresses',
      value: addressCountLabel,
      icon: MapPin,
    },
    {
      tab: 'wishlist',
      label: 'Wishlist',
      value: `${wishlistCount} ${wishlistCount === 1 ? 'Saved' : 'Saved'}`,
      icon: Heart,
    },
  ];

  const GROUPED_MENU = [
    {
      icon: Bell,
      label: 'Notifications',
      sub: unreadCount > 0 ? `${unreadCount} unread alert${unreadCount === 1 ? '' : 's'}` : 'Order & dispatch updates',
      onClick: () => handleSelectTab('notifications'),
    },
    {
      icon: Award,
      label: 'Certificates & Credentials',
      sub: `${certificates.length} earned certificate${certificates.length === 1 ? '' : 's'}`,
      onClick: () => handleSelectTab('certificates'),
    },
    {
      icon: Truck,
      label: 'Track an Order',
      sub: 'Live courier & delivery lookup',
      onClick: () => navigate('/track-order'),
    },
    {
      icon: ShoppingCart,
      label: 'Shopping Cart',
      sub: `${itemCount} item${itemCount === 1 ? '' : 's'} ready for checkout`,
      onClick: () => handleSelectTab('cart'),
    },
    {
      icon: UserCog,
      label: 'Profile & Security',
      sub: 'Edit name, phone & change password',
      onClick: () => handleSelectTab('edit-profile'),
    },
    {
      icon: Headphones,
      label: 'Help & WhatsApp Support',
      sub: 'Talk directly to CraftoLearn team',
      onClick: () => navigate('/contact'),
    },
  ];

  const SIDEBAR_ITEMS: Array<{
    tab: AccountTabKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { tab: 'dashboard', label: 'Account Overview', icon: LayoutDashboard },
    { tab: 'orders', label: 'My Orders', icon: Package, badge: orders.length },
    { tab: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
    { tab: 'labs', label: 'My Guides', icon: Cpu },
    { tab: 'addresses', label: 'Saved Addresses', icon: MapPin, badge: savedAddresses.length },
    { tab: 'wishlist', label: 'Wishlist', icon: Heart, badge: wishlistCount },
    { tab: 'certificates', label: 'Certificates', icon: Award, badge: certificates.length },
    { tab: 'cart', label: 'Shopping Cart', icon: ShoppingCart, badge: itemCount },
    { tab: 'edit-profile', label: 'Profile & Security', icon: UserCog },
  ];

  const renderProfileCard = (compact = false) => (
    <div className="rounded-2xl bg-white p-4 sm:p-5 border border-[#E1EAE1] shadow-botanical">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-full bg-[#D7F0CE] text-[#0D5C23] font-extrabold text-base flex items-center justify-center shrink-0">
            {initial}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-bold text-[#111C15] truncate">
                {displayName}
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-[#E3F4E0] text-[#0D5C23] text-[10px] font-bold">
                {isAdmin ? 'Admin' : 'Maker'}
              </span>
            </div>
            <p className="text-xs font-mono text-[#5B6B60] truncate mt-0.5">
              {currentUser.email}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleSelectTab('edit-profile')}
          aria-label="Edit profile"
          className="h-8 w-8 rounded-xl bg-[#F7FAF6] hover:bg-[#E3F4E0] border border-[#E1EAE1] text-[#5B6B60] hover:text-[#0D5C23] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
        >
          <Edit3 className="w-3.5 h-3.5" />
        </button>
      </div>

      {!compact && (
        <div className="mt-4 pt-3.5 border-t border-[#E1EAE1] grid grid-cols-3 gap-2 text-center">
          <button
            type="button"
            onClick={() => handleSelectTab('orders')}
            className="p-2.5 rounded-xl bg-[#F7FAF6] hover:border-[#0D5C23]/35 border border-[#E1EAE1] transition-colors cursor-pointer"
          >
            <span className="text-sm font-mono font-bold text-[#111C15] tabular-nums block">
              {orders.length}
            </span>
            <span className="text-[10px] text-[#5B6B60]">Orders</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelectTab('certificates')}
            className="p-2.5 rounded-xl bg-[#F7FAF6] hover:border-[#0D5C23]/35 border border-[#E1EAE1] transition-colors cursor-pointer"
          >
            <span className="text-sm font-mono font-bold text-[#111C15] tabular-nums block">
              {certificates.length}
            </span>
            <span className="text-[10px] text-[#5B6B60]">Certificates</span>
          </button>
          <button
            type="button"
            onClick={() => handleSelectTab('wishlist')}
            className="p-2.5 rounded-xl bg-[#F7FAF6] hover:border-[#0D5C23]/35 border border-[#E1EAE1] transition-colors cursor-pointer"
          >
            <span className="text-sm font-mono font-bold text-[#111C15] tabular-nums block">
              {wishlistCount}
            </span>
            <span className="text-[10px] text-[#5B6B60]">Wishlist</span>
          </button>
        </div>
      )}
    </div>
  );

  const renderActiveSpotlight = () => {
    if (!spotlightOrder) return null;
    const isPaid =
      spotlightOrder.paymentStatus === 'paid' || spotlightOrder.paymentStatus === 'verified';
    const needsPayment =
      !isPaid &&
      spotlightOrder.paymentStatus !== 'refunded' &&
      spotlightOrder.orderStatus !== 'cancelled';
    const displayRef =
      (spotlightOrder as Order & { orderNumber?: string }).orderNumber || spotlightOrder.id;
    const stepIdx = getOrderMilestoneIndex(spotlightOrder);
    const progressPercent = Math.round(((stepIdx + 1) / 5) * 100);

    return (
      <div
        className={`rounded-2xl border p-4 sm:p-5 space-y-3 shadow-botanical ${
          needsPayment
            ? 'bg-[#FEF3C7]/60 border-[#FDE68A]'
            : 'bg-white border-[#E1EAE1]'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  needsPayment
                    ? 'bg-[#FEF3C7] text-[#B45309]'
                    : 'bg-[#E3F4E0] text-[#0D5C23]'
                }`}
              >
                {needsPayment ? 'Payment Action Needed' : 'Active Order'}
              </span>
              <span className="text-xs font-mono font-bold text-[#111C15]">
                #{displayRef}
              </span>
            </div>
            <p className="text-sm font-bold text-[#111C15] truncate">
              {spotlightOrder.items[0]?.productName || 'Hardware Order'}
              {spotlightOrder.items.length > 1 ? ` + ${spotlightOrder.items.length - 1} more` : ''}
            </p>
          </div>

          {needsPayment ? (
            <button
              type="button"
              disabled={payingOrderId === spotlightOrder.id}
              onClick={() => void handleSpotlightPay(spotlightOrder.id)}
              className="h-9 px-4 rounded-xl bg-[#0D5C23] hover:bg-[#084218] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
            >
              {payingOrderId === spotlightOrder.id ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CreditCard className="w-3.5 h-3.5" />
              )}
              <span>Complete UPI Payment</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate(`/track-order/${displayRef}`)}
              className="h-9 px-4 rounded-xl bg-[#E3F4E0] hover:bg-[#D7F0CE] text-[#0D5C23] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <span>Track Order</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="space-y-1">
          <div className="h-1.5 w-full rounded-full bg-[#EEF4EE] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#0D5C23] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <div className="flex justify-between text-[10px] font-semibold text-[#5B6B60]">
            <span>Placed</span>
            <span>Paid</span>
            <span>Packed</span>
            <span>Shipped</span>
            <span>Delivered</span>
          </div>
        </div>

        {spotlightError && (
          <p className="text-xs font-semibold text-[#C81E1E]">{spotlightError}</p>
        )}
      </div>
    );
  };

  const renderLogoutRow = () => (
    <div className="bg-white rounded-2xl border border-[#F8C9C9] overflow-hidden shadow-botanical">
      {!confirmLogout ? (
        <button
          type="button"
          onClick={() => setConfirmLogout(true)}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left bg-[#FEF2F2]/70 hover:bg-[#FDE6E6]/75 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#FDE6E6] text-[#DC2626] flex items-center justify-center shrink-0">
              <LogOut className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#DC2626]">Logout</p>
              <p className="text-[11px] text-[#5B6B60]">Sign out of this device</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#DC2626]" />
        </button>
      ) : (
        <div className="p-3.5 bg-[#FEF2F2] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <p className="text-xs font-bold text-[#DC2626]">
            Sign out of {currentUser.email}?
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmLogout(false)}
              className="h-8 px-3 rounded-lg bg-white border border-[#E1EAE1] text-xs font-bold text-[#111C15] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="h-8 px-3 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-xs font-bold text-white cursor-pointer"
            >
              Confirm Logout
            </button>
          </div>
        </div>
      )}
    </div>
  );

  const renderActiveContent = () => {
    if (activeTab === 'orders') {
      return <OrdersTab orders={orders} loading={loadingOrders} navigate={navigate} />;
    }

    if (activeTab === 'labs') {
      return userProfile ? (
        <StudentDashboardTab
          userProfile={userProfile}
          navigate={navigate}
          setActiveTab={(t) => handleSelectTab(t as AccountTabKey)}
        />
      ) : null;
    }

    if (activeTab === 'addresses') {
      return (
        <SavedAddressesTab
          defaultUserName={userProfile?.name || currentUser.displayName || ''}
          defaultUserPhone={userProfile?.phone || ''}
          onAddressesChanged={setSavedAddresses}
        />
      );
    }

    if (activeTab === 'certificates') {
      return (
        <CertificatesTab
          certificates={certificates}
          loading={loadingCertificates}
          navigate={navigate}
        />
      );
    }

    if (activeTab === 'wishlist') {
      return <WishlistTab navigate={navigate} />;
    }

    if (activeTab === 'notifications') {
      return <NotificationsTab />;
    }

    if (activeTab === 'cart') {
      return (
        <CartTab
          items={cartItems}
          itemCount={itemCount}
          subtotal={cartSubtotal}
          isSyncing={isSyncing}
          onSync={syncWithAccount}
          navigate={navigate}
        />
      );
    }

    if (activeTab === 'edit-profile') {
      return (
        <EditProfileTab
          currentUser={currentUser}
          userProfile={userProfile}
          isAdmin={isAdmin}
          onSaveProfile={handleSaveProfile}
          onPhoneVerified={refreshProfile}
          onOpenSavedAddresses={() => handleSelectTab('addresses')}
          saving={savingProfile}
          saveSuccess={profileSaveSuccess}
          saveError={profileSaveError}
        />
      );
    }

    // Overview Hub
    return (
      <div className="space-y-5 animate-fade-slide-in">
        {renderActiveSpotlight()}

        {/* 2x2 Quick Bento Grid */}
        <div className="grid grid-cols-2 gap-3">
          {BENTO_CARDS.map(({ tab, label, value, icon: Icon }) => (
            <button
              key={tab}
              type="button"
              onClick={() => handleSelectTab(tab)}
              className="group p-4 rounded-2xl bg-white border border-[#E1EAE1] hover:border-[#0D5C23]/40 shadow-botanical text-left transition-all active:scale-[0.985] cursor-pointer flex flex-col justify-between gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="w-9 h-9 rounded-xl bg-[#EEF6EC] text-[#0D5C23] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <ChevronRight className="w-4 h-4 text-[#8A998E] group-hover:text-[#0D5C23] transition-colors" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#111C15] group-hover:text-[#0D5C23] transition-colors">
                  {label}
                </p>
                <p className="text-[11px] text-[#5B6B60] truncate mt-0.5">{value}</p>
              </div>
            </button>
          ))}
        </div>

        {/* Clean Grouped Menu (mobile overview) */}
        <div className="bg-white rounded-2xl border border-[#E1EAE1] divide-y divide-[#E1EAE1] overflow-hidden shadow-botanical lg:hidden">
          {GROUPED_MENU.map(({ icon: Icon, label, sub, onClick }) => (
            <button
              key={label}
              type="button"
              onClick={onClick}
              className="w-full px-4 py-3.5 flex items-center gap-3 text-left hover:bg-[#F7FAF6] transition-colors cursor-pointer"
            >
              <div className="w-9 h-9 rounded-xl bg-[#EEF6EC] text-[#0D5C23] flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#111C15]">{label}</p>
                <p className="text-[11px] text-[#5B6B60] truncate">{sub}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-[#8A998E] shrink-0" />
            </button>
          ))}

          {isAdmin && (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="w-full px-4 py-3.5 flex items-center gap-3 text-left bg-[#EEF6EC]/70 hover:bg-[#E3F4E0] transition-colors cursor-pointer"
            >
              <div className="w-9 h-9 rounded-xl bg-[#0D5C23] text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[#0D5C23]">Admin Dashboard</p>
                <p className="text-[11px] text-[#5B6B60]">Manage inventory, UPI &amp; orders</p>
              </div>
              <ChevronRight className="w-4 h-4 text-[#0D5C23] shrink-0" />
            </button>
          )}
        </div>

        <div className="lg:hidden">{renderLogoutRow()}</div>

        {/* Desktop inline learning summary */}
        <div className="hidden lg:block">
          {userProfile && (
            <StudentDashboardTab
              userProfile={userProfile}
              navigate={navigate}
              setActiveTab={(t) => handleSelectTab(t as AccountTabKey)}
            />
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="bg-[#F7FAF6] min-h-screen animate-fade-slide-in">
      {/* Mobile Sub-view Sticky Back Header */}
      {activeTab !== 'dashboard' && (
        <div className="lg:hidden sticky top-14 z-30 bg-white/95 backdrop-blur-xs border-b border-[#E1EAE1] px-4 h-11 flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleSelectTab('dashboard')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0D5C23] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Account</span>
          </button>
          <span className="text-[#CBD8CC]">/</span>
          <span className="text-xs font-bold text-[#111C15] truncate">
            {SUBVIEW_TITLES[activeTab]}
          </span>
        </div>
      )}

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8">
        {/* Mobile Profile Banner when in Hub Overview */}
        {activeTab === 'dashboard' && <div className="lg:hidden mb-4">{renderProfileCard(false)}</div>}

        <div className="lg:grid lg:grid-cols-12 lg:gap-6 items-start">
          {/* Desktop Sticky Sidebar */}
          <aside className="hidden lg:block lg:col-span-4 space-y-4 sticky top-20">
            {renderProfileCard(false)}

            <nav
              aria-label="Account sections"
              className="bg-white rounded-2xl border border-[#E1EAE1] p-2 space-y-0.5 shadow-botanical"
            >
              {SIDEBAR_ITEMS.map(({ tab, label, icon: Icon, badge }) => {
                const isActive = activeTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => handleSelectTab(tab)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#E3F4E0] text-[#0D5C23]'
                        : 'text-[#5B6B60] hover:bg-[#F7FAF6] hover:text-[#111C15]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#0D5C23]' : 'text-[#0D5C23]/80'}`} />
                      <span className="truncate">{label}</span>
                    </span>
                    {typeof badge === 'number' && badge > 0 && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold tabular-nums ${
                          isActive
                            ? 'bg-[#0D5C23] text-white'
                            : 'bg-[#EEF4EE] text-[#111C15]'
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}

              <div className="my-1.5 border-t border-[#E1EAE1]" />

              <button
                type="button"
                onClick={() => navigate('/track-order')}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold text-[#5B6B60] hover:bg-[#F7FAF6] hover:text-[#111C15] transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Truck className="w-4 h-4 text-[#0D5C23]/80" />
                  <span>Track an Order</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-[#8A998E]" />
              </button>

              <button
                type="button"
                onClick={() => navigate('/contact')}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold text-[#5B6B60] hover:bg-[#F7FAF6] hover:text-[#111C15] transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Headphones className="w-4 h-4 text-[#0D5C23]/80" />
                  <span>Help &amp; Support</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-[#8A998E]" />
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => navigate('/admin')}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold text-[#0D5C23] bg-[#EEF6EC] hover:bg-[#E3F4E0] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Admin Dashboard</span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </nav>

            {renderLogoutRow()}
          </aside>

          {/* Right Main Pane */}
          <div className="lg:col-span-8 animate-fade-slide-in">{renderActiveContent()}</div>
        </div>
      </div>
    </div>
  );
};
