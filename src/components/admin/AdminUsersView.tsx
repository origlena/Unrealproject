import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  Ban,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShoppingBag,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { Project } from '../../types';

export interface AdminUserSummaryItem {
  id: string;
  email: string | null;
  phone: string | null;
  name: string;
  authProvider: 'email_otp' | 'email_link' | 'email_password' | 'whatsapp_otp';
  role: 'customer' | 'educator' | 'admin';
  isBlocked: boolean;
  lastLoginAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  ordersCount: number;
  labsCount: number;
}

interface AdminUsersSummaryStats {
  totalUsers: number;
  emailOtpCount: number;
  linkOrPasswordCount: number;
  whatsappOtpCount: number;
  blockedCount: number;
}

interface AdminUserDetailPayload {
  user: Omit<AdminUserSummaryItem, 'ordersCount' | 'labsCount'>;
  addresses: any[];
  orders: Array<{
    id: string;
    orderNumber: string;
    totalAmount: number;
    paymentStatus: string;
    orderStatus: string;
    createdAt: string | null;
    itemCount: number;
  }>;
  entitlements: Array<{
    projectId: string;
    projectSlug: string;
    projectTitle: string;
    granted: boolean;
    grantedAt: string | null;
    source: string;
    sourceOrderId: string | null;
  }>;
  submissions: Array<{
    id: string;
    projectSlug: string | null;
    projectTitle: string;
    status: string;
    createdAt: string | null;
  }>;
  certificates: Array<{
    id: string;
    projectTitle: string;
    projectSlug: string | null;
    issuedAt: string | null;
    status: string;
  }>;
}

type FilterChip = 'all' | 'email_otp' | 'link' | 'whatsapp_otp' | 'admin' | 'blocked';

interface AdminUsersViewProps {
  projects?: Project[];
  currentAdminId?: string | null;
}

const PAGE_SIZE = 25;

const PROVIDER_META: Record<
  AdminUserSummaryItem['authProvider'],
  { label: string; badgeClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  email_otp: {
    label: 'Email OTP',
    badgeClass: 'bg-[#EEF6EC] text-[#0D5C23] border-[#CBE2C8]',
    icon: Mail,
  },
  email_link: {
    label: 'Email Link',
    badgeClass: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
    icon: Mail,
  },
  email_password: {
    label: 'Email / Pass',
    badgeClass: 'bg-[#F3F4F6] text-[#374151] border-[#E5E7EB]',
    icon: Mail,
  },
  whatsapp_otp: {
    label: 'WhatsApp OTP',
    badgeClass: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
    icon: MessageCircle,
  },
};

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function isSyntheticEmail(email: string | null | undefined): boolean {
  return Boolean(email && /^wa_\d+@phone\.craftolearn\.local$/i.test(email));
}

export const AdminUsersView: React.FC<AdminUsersViewProps> = ({
  projects = [],
  currentAdminId = null,
}) => {
  const [users, setUsers] = useState<AdminUserSummaryItem[]>([]);
  const [summary, setSummary] = useState<AdminUsersSummaryStats>({
    totalUsers: 0,
    emailOtpCount: 0,
    linkOrPasswordCount: 0,
    whatsappOtpCount: 0,
    blockedCount: 0,
  });
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterChip>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Drawer state
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminUserDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Edit controls inside drawer
  const [roleDraft, setRoleDraft] = useState<'customer' | 'educator' | 'admin'>('customer');
  const [savingRole, setSavingRole] = useState(false);
  const [togglingBlock, setTogglingBlock] = useState(false);
  const [grantProjectId, setGrantProjectId] = useState('');
  const [updatingEntitlement, setUpdatingEntitlement] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<AdminUserDetailPayload['user'] | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setOffset(0);
    }, 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  };

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      params.set('limit', String(PAGE_SIZE));
      params.set('offset', String(offset));
      if (debouncedSearch) params.set('search', debouncedSearch);

      if (activeFilter === 'email_otp') params.set('provider', 'email_otp');
      else if (activeFilter === 'link') params.set('provider', 'link');
      else if (activeFilter === 'whatsapp_otp') params.set('provider', 'whatsapp_otp');
      else if (activeFilter === 'admin') params.set('role', 'admin');
      else if (activeFilter === 'blocked') params.set('status', 'blocked');

      const res = await apiRequest<{
        ok: boolean;
        summary: AdminUsersSummaryStats;
        total: number;
        users: AdminUserSummaryItem[];
      }>(`/api/admin/users?${params.toString()}`, { authRequired: true });

      setUsers(Array.isArray(res?.users) ? res.users : []);
      setTotal(Number(res?.total || 0));
      if (res?.summary) {
        setSummary(res.summary);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, [activeFilter, debouncedSearch, offset]);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  const openUserDetail = async (userId: string) => {
    setSelectedUserId(userId);
    setDetail(null);
    setDetailError(null);
    setDetailLoading(true);
    try {
      const res = await apiRequest<AdminUserDetailPayload & { ok: boolean }>(
        `/api/admin/users/${encodeURIComponent(userId)}`,
        { authRequired: true }
      );
      setDetail({
        user: res.user,
        addresses: Array.isArray(res.addresses) ? res.addresses : [],
        orders: Array.isArray(res.orders) ? res.orders : [],
        entitlements: Array.isArray(res.entitlements) ? res.entitlements : [],
        submissions: Array.isArray(res.submissions) ? res.submissions : [],
        certificates: Array.isArray(res.certificates) ? res.certificates : [],
      });
      setRoleDraft(res.user.role);
    } catch (err: any) {
      setDetailError(err?.message || 'Unable to load user profile.');
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetail = () => {
    setSelectedUserId(null);
    setDetail(null);
    setDetailError(null);
    setGrantProjectId('');
  };

  const handleSaveRole = async () => {
    if (!detail) return;
    try {
      setSavingRole(true);
      const res = await apiRequest<{ ok: boolean; user: AdminUserDetailPayload['user'] }>(
        `/api/admin/users/${encodeURIComponent(detail.user.id)}`,
        {
          method: 'PATCH',
          authRequired: true,
          body: JSON.stringify({ role: roleDraft }),
        }
      );
      setDetail((prev) => (prev ? { ...prev, user: res.user } : null));
      showToast('success', `Updated role to ${res.user.role}.`);
      void fetchUsers();
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to update role.');
    } finally {
      setSavingRole(false);
    }
  };

  const handleToggleBlock = async () => {
    if (!detail) return;
    const nextBlocked = !detail.user.isBlocked;
    try {
      setTogglingBlock(true);
      const res = await apiRequest<{ ok: boolean; user: AdminUserDetailPayload['user'] }>(
        `/api/admin/users/${encodeURIComponent(detail.user.id)}`,
        {
          method: 'PATCH',
          authRequired: true,
          body: JSON.stringify({ isBlocked: nextBlocked }),
        }
      );
      setDetail((prev) => (prev ? { ...prev, user: res.user } : null));
      showToast(
        'success',
        nextBlocked ? 'User account blocked.' : 'User account unblocked.'
      );
      void fetchUsers();
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to update account status.');
    } finally {
      setTogglingBlock(false);
    }
  };

  const handleEntitlementAction = async (
    action: 'grant' | 'revoke',
    projectId: string,
    projectSlug?: string,
    title?: string
  ) => {
    if (!detail || !projectId) return;
    try {
      setUpdatingEntitlement(true);
      await apiRequest(
        `/api/admin/users/${encodeURIComponent(detail.user.id)}/entitlements`,
        {
          method: 'POST',
          authRequired: true,
          body: JSON.stringify({ action, projectId, projectSlug, title }),
        }
      );
      showToast(
        'success',
        action === 'grant' ? 'Digital Lab access granted.' : 'Digital Lab access revoked.'
      );
      setGrantProjectId('');
      await openUserDetail(detail.user.id);
      void fetchUsers();
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to update lab entitlement.');
    } finally {
      setUpdatingEntitlement(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      setDeleteError(null);
      await apiRequest(`/api/admin/users/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
        authRequired: true,
      });
      setDeleteTarget(null);
      closeDetail();
      showToast('success', 'User account deleted permanently.');
      void fetchUsers();
    } catch (err: any) {
      setDeleteError(
        err?.message ||
          'Unable to delete user. If linked orders exist, please Block the user instead.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleCopyId = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      showToast('success', 'User ID copied to clipboard.');
    } catch {
      showToast('error', 'Could not copy ID.');
    }
  };

  const availableProjects = useMemo(
    () =>
      projects
        .filter((p) => p && (p.id || p.slug))
        .map((p) => ({
          id: String(p.id || p.slug),
          slug: String(p.slug || p.id),
          title: String(p.title || p.slug || 'Project Kit'),
        })),
    [projects]
  );

  const isSelfSelected = Boolean(detail && currentAdminId && detail.user.id === currentAdminId);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;

  const summaryCards = [
    { label: 'Total Users', value: summary.totalUsers, tone: 'bg-white border-[#E1EAE1] text-[#111C15]' },
    { label: 'Email OTP', value: summary.emailOtpCount, tone: 'bg-[#EEF6EC] border-[#CBE2C8] text-[#0D5C23]' },
    { label: 'Link / Pass', value: summary.linkOrPasswordCount, tone: 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155]' },
    { label: 'WhatsApp OTP', value: summary.whatsappOtpCount, tone: 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]' },
    { label: 'Blocked', value: summary.blockedCount, tone: 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]' },
  ];

  const filterChips: Array<{ id: FilterChip; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'email_otp', label: 'Email OTP' },
    { id: 'link', label: 'Link' },
    { id: 'whatsapp_otp', label: 'WhatsApp' },
    { id: 'admin', label: 'Admin' },
    { id: 'blocked', label: 'Blocked' },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[#111C15] tracking-tight flex items-center gap-2">
            <Users className="w-5 h-5 text-[#0D5C23]" />
            <span>Users &amp; Accounts</span>
          </h1>
          <p className="text-xs text-[#5B6B60] mt-0.5">
            Unified view of Email OTP, Email Link, Password, and WhatsApp OTP accounts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void fetchUsers()}
          disabled={loading}
          className="h-9 px-3.5 rounded-xl border border-[#E1EAE1] bg-white hover:bg-[#F7FAF6] text-xs font-bold text-[#111C15] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Inline Toast */}
      {toast && (
        <div
          role="status"
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            toast.type === 'success'
              ? 'bg-[#EEF6EC] border-[#CBE2C8] text-[#0D5C23]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="p-0.5 hover:opacity-70 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Summary KPI Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {summaryCards.map((card) => (
          <div
            key={card.label}
            className={`rounded-2xl border px-4 py-3 flex flex-col justify-between ${card.tone}`}
          >
            <span className="text-[11px] font-bold uppercase tracking-wider opacity-75">
              {card.label}
            </span>
            <span className="text-2xl font-extrabold font-mono mt-1">{card.value}</span>
          </div>
        ))}
      </div>

      {/* Search & Filter Chips */}
      <div className="bg-white border border-[#E1EAE1] rounded-2xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8A998E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by name, email, phone, or user ID..."
              className="w-full h-10 pl-10 pr-8 rounded-xl border border-[#E1EAE1] bg-[#F7FAF6] focus:bg-white focus:border-[#0D5C23] focus:outline-hidden text-xs text-[#111C15]"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8A998E] hover:text-[#111C15] cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {filterChips.map((chip) => {
            const active = activeFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  setActiveFilter(chip.id);
                  setOffset(0);
                }}
                className={`h-8 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0D5C23] text-white'
                    : 'bg-[#F7FAF6] text-[#5B6B60] hover:bg-[#EEF6EC] hover:text-[#0D5C23] border border-[#E1EAE1]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Table / List */}
      <div className="bg-white border border-[#E1EAE1] rounded-2xl overflow-hidden">
        {error ? (
          <div className="p-8 text-center space-y-2">
            <AlertCircle className="w-6 h-6 text-[#C81E1E] mx-auto" />
            <p className="text-xs font-semibold text-[#C81E1E]">{error}</p>
            <button
              type="button"
              onClick={() => void fetchUsers()}
              className="h-8 px-3 rounded-lg bg-[#0D5C23] text-white text-xs font-bold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : loading ? (
          <div className="p-10 flex flex-col items-center justify-center gap-2 text-[#5B6B60]">
            <Loader2 className="w-5 h-5 animate-spin text-[#0D5C23]" />
            <span className="text-xs font-medium">Loading user accounts...</span>
          </div>
        ) : users.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Users className="w-7 h-7 text-[#8A998E] mx-auto" />
            <p className="text-sm font-bold text-[#111C15]">No matching users found</p>
            <p className="text-xs text-[#5B6B60]">
              Try clearing your search or switching the account filter.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E1EAE1] bg-[#F7FAF6] text-[10px] font-bold uppercase tracking-wider text-[#5B6B60]">
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-3">Provider</th>
                    <th className="py-3 px-3">Role</th>
                    <th className="py-3 px-3 text-center">Orders</th>
                    <th className="py-3 px-3 text-center">Labs</th>
                    <th className="py-3 px-3">Last Login</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF4EE] text-xs">
                  {users.map((u) => {
                    const prov = PROVIDER_META[u.authProvider] || PROVIDER_META.email_password;
                    const ProvIcon = prov.icon;
                    return (
                      <tr
                        key={u.id}
                        onClick={() => void openUserDetail(u.id)}
                        className="hover:bg-[#F7FAF6] transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4">
                          <div className="font-bold text-[#111C15]">{u.name}</div>
                          <div className="text-[11px] text-[#5B6B60]">
                            {!isSyntheticEmail(u.email) && u.email ? u.email : ''}
                            {!isSyntheticEmail(u.email) && u.email && u.phone ? ' · ' : ''}
                            {u.phone || ''}
                            {(!u.email || isSyntheticEmail(u.email)) && !u.phone
                              ? u.id.slice(0, 12) + '…'
                              : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${prov.badgeClass}`}
                          >
                            <ProvIcon className="w-3 h-3" />
                            <span>{prov.label}</span>
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                              u.role === 'admin'
                                ? 'bg-[#0D5C23] text-white'
                                : u.role === 'educator'
                                ? 'bg-[#FEF3C7] text-[#92400E]'
                                : 'bg-[#EEF4EE] text-[#374151]'
                            }`}
                          >
                            {u.role === 'admin' && <Shield className="w-2.5 h-2.5" />}
                            {u.role}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-bold text-[#111C15]">
                          {u.ordersCount}
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-bold text-[#0D5C23]">
                          {u.labsCount}
                        </td>
                        <td className="py-3 px-3 text-[#5B6B60] whitespace-nowrap">
                          {formatShortDate(u.lastLoginAt || u.createdAt)}
                        </td>
                        <td className="py-3 px-3">
                          {u.isBlocked ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] text-[10px] font-bold">
                              <Ban className="w-3 h-3" />
                              Blocked
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EEF6EC] text-[#0D5C23] border border-[#CBE2C8] text-[10px] font-bold">
                              Active
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void openUserDetail(u.id);
                            }}
                            className="h-7 px-2.5 rounded-lg border border-[#E1EAE1] bg-white hover:bg-[#EEF6EC] hover:text-[#0D5C23] text-[11px] font-bold text-[#111C15] cursor-pointer"
                          >
                            Manage
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-[#EEF4EE]">
              {users.map((u) => {
                const prov = PROVIDER_META[u.authProvider] || PROVIDER_META.email_password;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => void openUserDetail(u.id)}
                    className="w-full text-left p-4 hover:bg-[#F7FAF6] space-y-2 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-[#111C15] truncate">{u.name}</div>
                        <div className="text-[11px] text-[#5B6B60] truncate">
                          {!isSyntheticEmail(u.email) && u.email ? u.email : u.phone || u.id}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${
                          u.isBlocked
                            ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                            : 'bg-[#EEF6EC] text-[#0D5C23] border-[#CBE2C8]'
                        }`}
                      >
                        {u.isBlocked ? 'Blocked' : 'Active'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
                      <span className={`px-2 py-0.5 rounded-full border ${prov.badgeClass}`}>
                        {prov.label}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#EEF4EE] text-[#111C15] uppercase">
                        {u.role}
                      </span>
                      <span className="text-[#5B6B60]">
                        {u.ordersCount} orders · {u.labsCount} labs
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Pagination */}
            {total > PAGE_SIZE && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-[#E1EAE1] bg-[#F7FAF6] text-xs">
                <span className="text-[#5B6B60]">
                  Showing <strong className="text-[#111C15]">{offset + 1}</strong>–
                  <strong className="text-[#111C15]">{Math.min(offset + PAGE_SIZE, total)}</strong>{' '}
                  of <strong className="text-[#111C15]">{total}</strong>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={offset === 0}
                    onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_SIZE))}
                    className="h-8 px-2.5 rounded-lg border border-[#E1EAE1] bg-white hover:bg-[#EEF6EC] disabled:opacity-40 cursor-pointer inline-flex items-center gap-1 font-bold"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Prev
                  </button>
                  <span className="px-2 font-mono text-[11px] text-[#5B6B60]">
                    {currentPage}/{totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={offset + PAGE_SIZE >= total}
                    onClick={() => setOffset((prev) => prev + PAGE_SIZE)}
                    className="h-8 px-2.5 rounded-lg border border-[#E1EAE1] bg-white hover:bg-[#EEF6EC] disabled:opacity-40 cursor-pointer inline-flex items-center gap-1 font-bold"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* 360° User Detail Slide-Over Drawer */}
      {selectedUserId && (
        <div className="fixed inset-0 z-[80] flex justify-end">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={closeDetail}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="User details"
            className="relative z-10 w-full max-w-lg h-full bg-[#F7FAF6] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 bg-white border-b border-[#E1EAE1] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-extrabold text-[#111C15] truncate">
                  {detail?.user.name || 'User Profile'}
                </h2>
                <p className="text-[11px] text-[#5B6B60] truncate">
                  360° account overview &amp; access controls
                </p>
              </div>
              <button
                type="button"
                onClick={closeDetail}
                className="p-2 rounded-xl hover:bg-[#F7FAF6] text-[#5B6B60] cursor-pointer"
                aria-label="Close user drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {detailLoading ? (
                <div className="py-16 flex flex-col items-center gap-2 text-[#5B6B60]">
                  <Loader2 className="w-5 h-5 animate-spin text-[#0D5C23]" />
                  <span className="text-xs">Loading 360° profile...</span>
                </div>
              ) : detailError || !detail ? (
                <div className="p-6 bg-white border border-[#FECACA] rounded-2xl text-center space-y-2">
                  <AlertCircle className="w-5 h-5 text-[#B91C1C] mx-auto" />
                  <p className="text-xs text-[#B91C1C] font-semibold">
                    {detailError || 'User profile not found.'}
                  </p>
                </div>
              ) : (
                <>
                  {/* Account Identity */}
                  <div className="bg-white border border-[#E1EAE1] rounded-2xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${
                          (PROVIDER_META[detail.user.authProvider] || PROVIDER_META.email_password)
                            .badgeClass
                        }`}
                      >
                        {(PROVIDER_META[detail.user.authProvider] || PROVIDER_META.email_password).label}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${
                          detail.user.isBlocked
                            ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                            : 'bg-[#EEF6EC] text-[#0D5C23] border-[#CBE2C8]'
                        }`}
                      >
                        {detail.user.isBlocked ? 'Blocked' : 'Active'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-[#8A998E]">Email</span>
                        <div className="font-semibold text-[#111C15] break-all">
                          {detail.user.email && !isSyntheticEmail(detail.user.email)
                            ? detail.user.email
                            : 'Phone-only account'}
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-[#8A998E]">Phone</span>
                        <div className="font-semibold text-[#111C15]">
                          {detail.user.phone || '—'}
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-[#8A998E]">Joined</span>
                        <div className="font-semibold text-[#111C15]">
                          {formatShortDate(detail.user.createdAt)}
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-[#8A998E]">Last Login</span>
                        <div className="font-semibold text-[#111C15]">
                          {formatShortDate(detail.user.lastLoginAt)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#EEF4EE]">
                      <span className="font-mono text-[10px] text-[#5B6B60] truncate">
                        ID: {detail.user.id}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyId(detail.user.id)}
                        className="p-1.5 rounded-lg hover:bg-[#F7FAF6] text-[#5B6B60] cursor-pointer"
                        title="Copy User ID"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Role & Account Status Controls */}
                  <div className="bg-white border border-[#E1EAE1] rounded-2xl p-4 space-y-3">
                    <h3 className="text-xs font-extrabold text-[#111C15] uppercase tracking-wider">
                      Role &amp; Access Control
                    </h3>
                    {isSelfSelected && (
                      <p className="text-[11px] bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] rounded-lg px-2.5 py-1.5">
                        You are viewing your own admin account. Self-demotion, blocking, and deletion are disabled for safety.
                      </p>
                    )}

                    <div className="flex items-center gap-2">
                      <select
                        value={roleDraft}
                        onChange={(e) =>
                          setRoleDraft(e.target.value as 'customer' | 'educator' | 'admin')
                        }
                        disabled={savingRole || isSelfSelected}
                        className="flex-1 h-9 px-3 rounded-xl border border-[#E1EAE1] bg-[#F7FAF6] text-xs font-bold text-[#111C15] focus:outline-hidden focus:border-[#0D5C23] disabled:opacity-60"
                      >
                        <option value="customer">Customer</option>
                        <option value="educator">Educator</option>
                        <option value="admin">Admin</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleSaveRole()}
                        disabled={savingRole || isSelfSelected || roleDraft === detail.user.role}
                        className="h-9 px-4 rounded-xl bg-[#0D5C23] hover:bg-[#084218] text-white text-xs font-bold disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5"
                      >
                        {savingRole && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Save Role</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2 border-t border-[#EEF4EE]">
                      <button
                        type="button"
                        onClick={() => void handleToggleBlock()}
                        disabled={togglingBlock || isSelfSelected}
                        className={`flex-1 h-9 px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                          detail.user.isBlocked
                            ? 'bg-[#EEF6EC] border-[#CBE2C8] text-[#0D5C23] hover:bg-[#E0F0DC]'
                            : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C] hover:bg-[#FEE2E2]'
                        }`}
                      >
                        {togglingBlock ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : detail.user.isBlocked ? (
                          <UserCheck className="w-3.5 h-3.5" />
                        ) : (
                          <Ban className="w-3.5 h-3.5" />
                        )}
                        <span>{detail.user.isBlocked ? 'Unblock User' : 'Block User'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null);
                          setDeleteTarget(detail.user);
                        }}
                        disabled={isSelfSelected}
                        className="h-9 px-3.5 rounded-xl border border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-[#B91C1C] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>

                  {/* Manual Digital Lab Entitlements */}
                  <div className="bg-white border border-[#E1EAE1] rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-extrabold text-[#111C15] uppercase tracking-wider flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-[#0D5C23]" />
                        <span>Digital Labs ({detail.entitlements.length})</span>
                      </h3>
                    </div>

                    <div className="flex gap-2">
                      <select
                        value={grantProjectId}
                        onChange={(e) => setGrantProjectId(e.target.value)}
                        disabled={updatingEntitlement}
                        className="flex-1 h-9 px-3 rounded-xl border border-[#E1EAE1] bg-[#F7FAF6] text-xs text-[#111C15] focus:outline-hidden focus:border-[#0D5C23]"
                      >
                        <option value="">Select kit lab to grant...</option>
                        {availableProjects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!grantProjectId || updatingEntitlement}
                        onClick={() => {
                          const found = availableProjects.find((p) => p.id === grantProjectId);
                          if (found) {
                            void handleEntitlementAction('grant', found.id, found.slug, found.title);
                          }
                        }}
                        className="h-9 px-3.5 rounded-xl bg-[#0D5C23] hover:bg-[#084218] text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Grant</span>
                      </button>
                    </div>

                    {detail.entitlements.length === 0 ? (
                      <p className="text-xs text-[#5B6B60] italic">No unlocked Digital Labs yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {detail.entitlements.map((ent) => (
                          <div
                            key={`${ent.projectId}-${ent.projectSlug}`}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F7FAF6] border border-[#E1EAE1]"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#111C15] truncate">
                                {ent.projectTitle}
                              </div>
                              <div className="text-[10px] text-[#5B6B60]">
                                {ent.source} · {formatShortDate(ent.grantedAt)}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={updatingEntitlement}
                              onClick={() =>
                                void handleEntitlementAction(
                                  'revoke',
                                  ent.projectId,
                                  ent.projectSlug,
                                  ent.projectTitle
                                )
                              }
                              className="h-7 px-2.5 rounded-lg border border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-[#B91C1C] text-[10px] font-bold shrink-0 cursor-pointer disabled:opacity-50"
                            >
                              Revoke
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Recent Orders */}
                  <div className="bg-white border border-[#E1EAE1] rounded-2xl p-4 space-y-2.5">
                    <h3 className="text-xs font-extrabold text-[#111C15] uppercase tracking-wider flex items-center gap-1.5">
                      <ShoppingBag className="w-3.5 h-3.5 text-[#0D5C23]" />
                      <span>Orders ({detail.orders.length})</span>
                    </h3>
                    {detail.orders.length === 0 ? (
                      <p className="text-xs text-[#5B6B60] italic">No orders placed yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {detail.orders.slice(0, 8).map((ord) => (
                          <div
                            key={ord.id}
                            className="flex items-center justify-between gap-2 text-xs p-2.5 rounded-xl bg-[#F7FAF6] border border-[#E1EAE1]"
                          >
                            <div className="min-w-0">
                              <div className="font-mono font-bold text-[#111C15]">
                                {ord.orderNumber}
                              </div>
                              <div className="text-[10px] text-[#5B6B60]">
                                {formatShortDate(ord.createdAt)} · {ord.itemCount} item(s)
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono font-bold text-[#0D5C23]">
                                ₹{ord.totalAmount.toLocaleString('en-IN')}
                              </div>
                              <div className="text-[10px] uppercase font-bold text-[#5B6B60]">
                                {ord.paymentStatus}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Addresses, Submissions & Certificates */}
                  <div className="bg-white border border-[#E1EAE1] rounded-2xl p-4 space-y-3">
                    <h3 className="text-xs font-extrabold text-[#111C15] uppercase tracking-wider flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#0D5C23]" />
                      <span>Addresses ({detail.addresses.length})</span>
                    </h3>
                    {detail.addresses.length === 0 ? (
                      <p className="text-xs text-[#5B6B60] italic">No saved addresses.</p>
                    ) : (
                      <div className="space-y-2">
                        {detail.addresses.slice(0, 4).map((addr: any, idx: number) => (
                          <div
                            key={addr.id || idx}
                            className="text-[11px] p-2.5 rounded-xl bg-[#F7FAF6] border border-[#E1EAE1] text-[#374151]"
                          >
                            <div className="font-bold text-[#111C15]">
                              {addr.full_name || addr.data?.fullName || 'Recipient'}{' '}
                              {addr.phone || addr.data?.phone ? `· ${addr.phone || addr.data?.phone}` : ''}
                            </div>
                            <div>
                              {[
                                addr.address_line1 || addr.data?.addressLine1,
                                addr.city || addr.data?.city,
                                addr.state || addr.data?.state,
                                addr.pincode || addr.data?.pincode,
                              ]
                                .filter(Boolean)
                                .join(', ')}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-white border border-[#E1EAE1] rounded-2xl p-4 space-y-2.5">
                    <h3 className="text-xs font-extrabold text-[#111C15] uppercase tracking-wider flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 text-[#0D5C23]" />
                      <span>
                        Submissions ({detail.submissions.length}) &amp; Certificates (
                        {detail.certificates.length})
                      </span>
                    </h3>
                    {detail.certificates.length > 0 && (
                      <div className="space-y-1.5">
                        {detail.certificates.map((cert) => (
                          <div
                            key={cert.id}
                            className="flex items-center justify-between text-[11px] p-2 rounded-lg bg-[#EEF6EC] border border-[#CBE2C8]"
                          >
                            <span className="font-bold text-[#0D5C23] truncate">
                              {cert.projectTitle}
                            </span>
                            <span className="font-mono text-[10px] text-[#0D5C23] shrink-0">
                              {cert.id}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    {detail.submissions.length > 0 && (
                      <div className="space-y-1.5">
                        {detail.submissions.slice(0, 6).map((sub) => (
                          <div
                            key={sub.id}
                            className="flex items-center justify-between text-[11px] p-2 rounded-lg bg-[#F7FAF6] border border-[#E1EAE1]"
                          >
                            <span className="font-semibold text-[#111C15] truncate">
                              {sub.projectTitle}
                            </span>
                            <span className="text-[10px] uppercase font-bold text-[#5B6B60] shrink-0">
                              {sub.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    {detail.submissions.length === 0 && detail.certificates.length === 0 && (
                      <p className="text-xs text-[#5B6B60] italic">
                        No build submissions or certificates yet.
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => !deleting && setDeleteTarget(null)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-10 w-full max-w-md bg-white border border-[#E1EAE1] rounded-2xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FEF2F2] text-[#B91C1C] flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-[#111C15]">Delete User Account?</h3>
                <p className="text-xs text-[#5B6B60]">
                  You are about to permanently remove{' '}
                  <strong className="text-[#111C15]">{deleteTarget.name}</strong>. This deletes
                  their Supabase Auth login and profile. If they have past orders, use{' '}
                  <strong>Block User</strong> instead.
                </p>
              </div>
            </div>

            {deleteError && (
              <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                {deleteError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="h-9 px-4 rounded-xl border border-[#E1EAE1] bg-white text-xs font-bold text-[#111C15] cursor-pointer disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="h-9 px-4 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete Permanently</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
