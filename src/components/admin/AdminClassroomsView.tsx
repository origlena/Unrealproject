import React, { useState, useEffect } from 'react';
import {
  GraduationCap,
  Users,
  Search,
  Archive,
  RefreshCw,
  Layers,
  UserCheck,
  ShieldCheck,
  AlertCircle,
  ExternalLink,
  Lock,
  Copy,
  Check,
} from 'lucide-react';
import { Classroom, UserProfile } from '../../types';
import { classroomService } from '../../services/classroomService';
import { userService } from '../../services/userService';

interface AdminClassroomsViewProps {
  navigate: (path: string) => void;
}

export const AdminClassroomsView: React.FC<AdminClassroomsViewProps> = ({ navigate }) => {
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [educators, setEducators] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('all');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Promote user modal
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [selectedUserToPromote, setSelectedUserToPromote] = useState<string>('');
  const [promoting, setPromoting] = useState(false);
  const [promoteMessage, setPromoteMessage] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [allC, allE, allU] = await Promise.all([
        classroomService.getAllClassroomsAdmin(),
        userService.getAllEducators(),
        userService.getAllUsers(),
      ]);
      setClassrooms(allC);
      setEducators(allE);
      setAllUsers(allU);
    } catch (err) {
      console.error('Error loading admin classroom data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleToggleStatus = async (classroom: Classroom) => {
    try {
      if (classroom.status === 'active') {
        await classroomService.archiveClassroom(classroom.id);
      } else {
        await classroomService.reactivateClassroom(classroom.id);
      }
      await loadData();
    } catch (err) {
      console.error('Error toggling classroom status:', err);
    }
  };

  const handlePromoteToEducator = async () => {
    if (!selectedUserToPromote) return;
    setPromoting(true);
    setPromoteMessage(null);
    try {
      await userService.updateUserRole(selectedUserToPromote, 'educator');
      setPromoteMessage('User role successfully updated to educator.');
      setSelectedUserToPromote('');
      await loadData();
    } catch (err: any) {
      setPromoteMessage(err.message || 'Failed to update user role.');
    } finally {
      setPromoting(false);
    }
  };

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const filteredClassrooms = classrooms.filter((c) => {
    const matchesSearch =
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.educatorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.joinCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.gradeLevel.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header & Stats */}
      <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
              <GraduationCap className="w-4 h-4" />
              LMS Administration
            </div>
            <h2 className="text-2xl font-extrabold text-stone-900 tracking-tight">
              Classrooms & Educators Oversight
            </h2>
            <p className="text-xs text-stone-500">
              Audit batch cohorts, manage educator permissions, and moderate active classrooms.
            </p>
          </div>

          <button
            onClick={loadData}
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-stone-200 hover:bg-stone-50 rounded-xl text-xs font-semibold text-stone-700 transition-colors cursor-pointer self-start sm:self-center"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh Data
          </button>
        </div>

        {/* Quick KPI stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-stone-100">
          <div className="p-4 bg-stone-50 rounded-xl border border-stone-200">
            <span className="text-xs text-stone-500 font-medium block">Total Classrooms</span>
            <span className="text-2xl font-extrabold text-stone-900">{classrooms.length}</span>
          </div>
          <div className="p-4 bg-stone-50 rounded-xl border border-stone-200">
            <span className="text-xs text-stone-500 font-medium block">Active Classrooms</span>
            <span className="text-2xl font-extrabold text-emerald-600">
              {classrooms.filter((c) => c.status === 'active').length}
            </span>
          </div>
          <div className="p-4 bg-stone-50 rounded-xl border border-stone-200">
            <span className="text-xs text-stone-500 font-medium block">Total Educators</span>
            <span className="text-2xl font-extrabold text-blue-600">{educators.length}</span>
          </div>
          <div className="p-4 bg-stone-50 rounded-xl border border-stone-200">
            <span className="text-xs text-stone-500 font-medium block">Archived Batches</span>
            <span className="text-2xl font-extrabold text-stone-600">
              {classrooms.filter((c) => c.status === 'archived').length}
            </span>
          </div>
        </div>
      </div>

      {/* Promote User to Educator Section */}
      <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4 shadow-2xs">
        <div className="flex items-center gap-2">
          <UserCheck className="w-5 h-5 text-emerald-600" />
          <h3 className="font-bold text-stone-900 text-sm">Assign Educator Role to User</h3>
        </div>
        <p className="text-xs text-stone-500">
          Grant classroom creation and student review privileges to any registered user.
        </p>

        {promoteMessage && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-medium">
            {promoteMessage}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <select
            value={selectedUserToPromote}
            onChange={(e) => setSelectedUserToPromote(e.target.value)}
            className="flex-1 px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-semibold text-stone-800 focus:outline-hidden focus:ring-2 focus:ring-stone-400"
          >
            <option value="">Select a user account...</option>
            {allUsers
              .filter((u) => u.role !== 'admin')
              .map((u) => (
                <option key={u.uid} value={u.uid}>
                  {u.name} ({u.email}) — Current Role: {u.role}
                </option>
              ))}
          </select>

          <button
            onClick={handlePromoteToEducator}
            disabled={promoting || !selectedUserToPromote}
            className="px-5 py-2.5 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
          >
            {promoting ? 'Updating...' : 'Assign Educator Role'}
          </button>
        </div>
      </div>

      {/* Classrooms List & Filters */}
      <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-6 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-stone-900 text-base">Classroom Cohorts Directory</h3>
            <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-stone-100 text-stone-700">
              {filteredClassrooms.length}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                placeholder="Search classroom, educator, code..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-4 py-2 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-stone-400 w-full sm:w-64"
              />
            </div>

            <div className="flex border border-stone-200 rounded-xl overflow-hidden text-xs">
              <button
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1.5 font-semibold cursor-pointer ${
                  statusFilter === 'all' ? 'bg-stone-900 text-white' : 'bg-stone-50 text-stone-600'
                }`}
              >
                All
              </button>
              <button
                onClick={() => setStatusFilter('active')}
                className={`px-3 py-1.5 font-semibold cursor-pointer ${
                  statusFilter === 'active' ? 'bg-stone-900 text-white' : 'bg-stone-50 text-stone-600'
                }`}
              >
                Active
              </button>
              <button
                onClick={() => setStatusFilter('archived')}
                className={`px-3 py-1.5 font-semibold cursor-pointer ${
                  statusFilter === 'archived' ? 'bg-stone-900 text-white' : 'bg-stone-50 text-stone-600'
                }`}
              >
                Archived
              </button>
            </div>
          </div>
        </div>

        {/* Table */}
        {filteredClassrooms.length === 0 ? (
          <div className="py-12 text-center text-xs text-stone-500">
            No classrooms match the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-stone-700">
              <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase tracking-wider font-bold">
                <tr>
                  <th className="p-3.5">Classroom</th>
                  <th className="p-3.5">Educator</th>
                  <th className="p-3.5">Join Code</th>
                  <th className="p-3.5">Students</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredClassrooms.map((c) => (
                  <tr key={c.id} className="hover:bg-stone-50/60 transition-colors">
                    <td className="p-3.5 font-bold text-stone-900">
                      <div>{c.name}</div>
                      <div className="text-2xs font-normal text-stone-500">
                        {c.gradeLevel} • {c.session}
                      </div>
                    </td>
                    <td className="p-3.5">
                      <div className="font-semibold text-stone-800">{c.educatorName}</div>
                      {c.educatorEmail && (
                        <div className="text-2xs text-stone-400">{c.educatorEmail}</div>
                      )}
                    </td>
                    <td className="p-3.5 font-mono font-bold">
                      <div className="flex items-center gap-1.5">
                        <span>{c.joinCode}</span>
                        <button
                          onClick={() => copyCode(c.joinCode)}
                          className="text-stone-400 hover:text-stone-800 cursor-pointer"
                        >
                          {copiedCode === c.joinCode ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="p-3.5 font-semibold text-stone-900">
                      {c.studentCount || 0}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-2xs font-semibold ${
                          c.status === 'active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-stone-200 text-stone-600'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="p-3.5 text-right space-x-2">
                      <button
                        onClick={() => navigate(`/educator/${c.id}`)}
                        className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 rounded-lg text-xs font-semibold text-stone-700 transition-colors cursor-pointer"
                      >
                        Open Portal
                      </button>
                      <button
                        onClick={() => handleToggleStatus(c)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          c.status === 'active'
                            ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                            : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        {c.status === 'active' ? 'Archive' : 'Reactivate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
