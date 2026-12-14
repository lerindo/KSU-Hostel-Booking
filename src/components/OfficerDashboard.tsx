import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Building2,
  ClipboardCheck,
  DatabaseBackup,
  Download,
  FileSpreadsheet,
  ListOrdered,
  Play,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Users,
  Receipt,
  CheckCircle2,
  Eye,
  ShieldCheck,
  AlertCircle,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { AuthMeResponse, FeeReceiptRecord, OfficerDashboardPayload } from '../types/portal.ts';
import { PortalShell, type NavSectionItem } from './PortalShell.tsx';
import { AnalyticsCharts } from './AnalyticsCharts.tsx';

interface OfficerDashboardProps {
  profile: AuthMeResponse;
  onRefreshProfile: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

const OFFICER_NAV: NavSectionItem[] = [
  {
    id: 'analytics',
    label: 'Overview & Analytics',
    icon: BarChart3,
    colorDot: 'bg-emerald-400',
    activeNavClass:
      'nav-item-3d-active border border-emerald-400/50 bg-gradient-to-r from-emerald-800 to-green-700 text-white shadow-md',
  },
  {
    id: 'allocation',
    label: 'Allocation & Waitlist',
    icon: ListOrdered,
    colorDot: 'bg-sky-400',
    activeNavClass:
      'nav-item-3d-active border border-sky-400/50 bg-gradient-to-r from-sky-800 to-blue-700 text-white shadow-md',
  },
  {
    id: 'infrastructure',
    label: 'Halls, Rooms & Windows',
    icon: Building2,
    colorDot: 'bg-amber-400',
    activeNavClass:
      'nav-item-3d-active border border-amber-400/50 bg-gradient-to-r from-amber-800 to-orange-700 text-white shadow-md',
  },
  {
    id: 'requests',
    label: 'Transfer & Eligibility',
    icon: Users,
    colorDot: 'bg-slate-300',
    activeNavClass:
      'nav-item-3d-active border border-slate-300/50 bg-gradient-to-r from-slate-700 to-gray-600 text-white shadow-md',
  },
  {
    id: 'inspections',
    label: 'Inspection & Damage',
    icon: ClipboardCheck,
    colorDot: 'bg-purple-400',
    activeNavClass:
      'nav-item-3d-active border border-purple-400/50 bg-gradient-to-r from-purple-800 to-indigo-700 text-white shadow-md',
  },
  {
    id: 'reports',
    label: 'Reports, Audit & Backup',
    icon: FileSpreadsheet,
    colorDot: 'bg-slate-400',
    activeNavClass:
      'nav-item-3d-active border border-blue-400/30 bg-gradient-to-b from-blue-600 to-blue-700 text-white shadow-md',
  },
];

export const OfficerDashboard: React.FC<OfficerDashboardProps> = ({
  profile,
  onRefreshProfile,
  onSignOut,
}) => {
  const [section, setSection] = useState('analytics');
  const [data, setData] = useState<OfficerDashboardPayload | null>(null);
  const [selectedSemesterId, setSelectedSemesterId] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Filters
  const [appSearch, setAppSearch] = useState('');
  const [roomSearch, setRoomSearch] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [receiptFilter, setReceiptFilter] = useState<'all' | 'Under Review' | 'Verified' | 'Rejected'>('Under Review');
  const [receiptSearch, setReceiptSearch] = useState('');

  // Fee Receipt Modals
  const [previewReceiptModal, setPreviewReceiptModal] = useState<FeeReceiptRecord | null>(null);
  const [rejectReceiptModal, setRejectReceiptModal] = useState<{ receipt: FeeReceiptRecord; notes: string } | null>(null);

  // Confirmation Dialogs
  const [confirmAllocRun, setConfirmAllocRun] = useState(false);

  // Policy Form
  const [policyName, setPolicyName] = useState('2026/2027 Senate Equity Policy');
  const [yearW, setYearW] = useState(40);
  const [distW, setDistW] = useState(30);
  const [prevW, setPrevW] = useState(20);
  const [clearW, setClearW] = useState(10);
  const [confirmH, setConfirmH] = useState(72);

  // Modals: Semester, Hall, Room, Password Reset
  const [semModal, setSemModal] = useState(false);
  const [semCode, setSemCode] = useState('2026/2027-S2');
  const [semName, setSemName] = useState('2026/2027 Academic Year - Semester 2');
  const [semOpen, setSemOpen] = useState(new Date().toISOString().slice(0, 16));
  const [semClose, setSemClose] = useState(
    new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 16),
  );
  const [semHours, setSemHours] = useState(72);

  const [hallModal, setHallModal] = useState(false);
  const [hallCode, setHallCode] = useState('');
  const [hallName, setHallName] = useState('');
  const [hallGender, setHallGender] = useState<'Male' | 'Female' | 'Mixed'>('Mixed');
  const [hallCaretakerId, setHallCaretakerId] = useState<string>('');
  const [hallDesc, setHallDesc] = useState('');

  const [roomModal, setRoomModal] = useState(false);
  const [roomHallId, setRoomHallId] = useState<string>('');
  const [roomNumber, setRoomNumber] = useState('');
  const [roomFloor, setRoomFloor] = useState(1);
  const [roomType, setRoomType] = useState<'Single' | 'Double' | 'Shared'>('Double');

  const [interiorImgErr, setInteriorImgErr] = useState(false);

  // Reports State
  const [reportType, setReportType] = useState('end-of-semester');
  const [reportData, setReportData] = useState<{
    title: string;
    columns: string[];
    rows: Array<Array<string | number>>;
  } | null>(null);

  const loadData = async (semId?: number) => {
    setLoading(true);
    try {
      const qs = semId ? `?semesterId=${semId}` : '';
      const payload = await apiFetch<OfficerDashboardPayload>(`/api/officer/dashboard${qs}`);
      setData(payload);
      const activePolicy = payload.policies.find((p) => p.isActive) ?? payload.policies[0];
      if (activePolicy) {
        setYearW(activePolicy.yearWeight);
        setDistW(activePolicy.distanceWeight);
        setPrevW(activePolicy.previousResidenceWeight);
        setClearW(activePolicy.clearanceWeight);
        setConfirmH(activePolicy.confirmationHours);
      }
      if (payload.halls[0] && !roomHallId) {
        setRoomHallId(String(payload.halls[0].id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load officer dashboard.');
    } finally {
      setLoading(false);
    }
  };

  const loadReport = async (type: string, semId?: number) => {
    try {
      const qs = semId ? `?semesterId=${semId}` : '';
      const dataset = await apiFetch<{
        title: string;
        columns: string[];
        rows: Array<Array<string | number>>;
      }>(`/api/officer/reports/${type}${qs}`);
      setReportData(dataset);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate report.');
    }
  };

  useEffect(() => {
    void loadData(selectedSemesterId);
  }, [selectedSemesterId]);

  useEffect(() => {
    if (section === 'reports') {
      void loadReport(reportType, selectedSemesterId);
    }
  }, [section, reportType, selectedSemesterId]);

  const runAction = async (fn: () => Promise<void>, successMessage: string) => {
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      await fn();
      setSuccess(successMessage);
      await loadData(selectedSemesterId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = () => {
    if (!reportData) return;
    const escape = (val: string | number) => {
      const s = String(val ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [
      reportData.columns.map(escape).join(','),
      ...reportData.rows.map((r) => r.map(escape).join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kisii-${reportType}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeSem = data?.analytics.activeSemester;
  const kpis = data?.analytics.kpis;

  const filteredRanked =
    data?.rankedApplications.filter((a) => {
      const q = appSearch.toLowerCase();
      return (
        a.studentName.toLowerCase().includes(q) ||
        a.registrationNumber.toLowerCase().includes(q) ||
        a.applicationCode.toLowerCase().includes(q) ||
        a.preferredHallName.toLowerCase().includes(q)
      );
    }) ?? [];

  const filteredRooms =
    data?.rooms.filter((r) => {
      const q = roomSearch.toLowerCase();
      return (
        r.roomNumber.toLowerCase().includes(q) ||
        r.roomType.toLowerCase().includes(q) ||
        r.serviceStatus.toLowerCase().includes(q)
      );
    }) ?? [];

  const filteredAudits =
    data?.auditLogs.filter((l) => {
      const q = auditSearch.toLowerCase();
      return (
        l.action.toLowerCase().includes(q) ||
        l.actorEmail.toLowerCase().includes(q) ||
        l.entityId.toLowerCase().includes(q)
      );
    }) ?? [];

  const weightSum = yearW + distW + prevW + clearW;

  const hasPageBackdrop = section === 'analytics' || section === 'allocation';

  return (
    <PortalShell
      profile={profile}
      navItems={OFFICER_NAV}
      activeSection={section}
      onSelectSection={setSection}
      onMarkNotificationRead={async (id) => {
        await apiFetch(`/api/notifications/${id}/read`, { method: 'POST' });
        await onRefreshProfile();
      }}
      onSignOut={onSignOut}
      semesterLabel={activeSem?.code ?? null}
      backgroundImage={hasPageBackdrop ? '/assets/aistudio/image_9e2f5a7b.png' : undefined}
      backgroundAlt="Kisii University Hostel Tower Skyline"
    >
      {error && (
        <div
          role="alert"
          className="no-print mb-5 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {success && (
        <div className="no-print mb-5 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span>{success}</span>
          <button type="button" onClick={() => setSuccess(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {loading || !data || !kpis ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white/90" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Semester Filter & Primary Officer Actions Bar */}
          <div
            className={`surface-3d no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
              hasPageBackdrop
                ? 'border-slate-200/85 bg-white/92 backdrop-blur-md'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex items-center gap-3">
              <label className="text-xs font-semibold text-slate-600">Viewing Semester:</label>
              <select
                value={selectedSemesterId ?? activeSem?.id ?? ''}
                onChange={(e) => setSelectedSemesterId(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900"
              >
                {data.semesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} · {s.name} {s.isActive ? '(Active)' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runAction(async () => {
                    await apiFetch('/api/officer/allocations/expire-overdue', {
                      method: 'POST',
                    });
                  }, 'Overdue reservations swept and released to waiting list.')
                }
                className="btn-3d-secondary inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Sweep Expired Offers
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmAllocRun(true)}
                className="btn-3d inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#13325C] to-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:from-[#183E73] hover:to-[#10294D]"
              >
                <Play className="h-3.5 w-3.5" />
                Execute Allocation Run
              </button>
            </div>
          </div>

          {section === 'analytics' && (
            <>
              {/* 10 KPI Cards */}
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {[
                  { label: 'Total Halls', value: kpis.totalHalls },
                  { label: 'Total Rooms', value: kpis.totalRooms },
                  { label: 'Total Bed Capacity', value: kpis.totalBedCapacity },
                  { label: 'Confirmed Occupied', value: kpis.occupiedBedSpaces, tone: 'text-emerald-700' },
                  { label: 'Available Beds', value: kpis.availableBedSpaces, tone: 'text-blue-700' },
                  { label: 'Pending Applications', value: kpis.pendingApplications },
                  { label: 'Confirmed Allocations', value: kpis.confirmedAllocations },
                  { label: 'Reserved (Unconfirmed)', value: kpis.pendingConfirmations, tone: 'text-amber-700' },
                  { label: 'Waiting-List Students', value: kpis.waitingListStudents },
                  { label: 'Rooms Out of Service', value: kpis.roomsOutOfService, tone: kpis.roomsOutOfService > 0 ? 'text-red-700' : 'text-slate-900' },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="card-3d rounded-xl border border-slate-200/85 bg-white/92 backdrop-blur-md p-4"
                  >
                    <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
                    <div
                      className={`kpi-value-3d mt-1.5 font-mono-tabular text-2xl font-bold ${
                        kpi.tone ?? 'text-slate-900'
                      }`}
                    >
                      {kpi.value}
                    </div>
                  </div>
                ))}
              </div>

              <AnalyticsCharts analytics={data.analytics} />
            </>
          )}

          {section === 'allocation' && (
            <div className="space-y-6">
              {/* Policy Weight Configurator + History */}
              <section className="surface-3d rounded-xl border border-slate-200/85 bg-white/92 backdrop-blur-md p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Allocation Scoring Policy Configuration
                    </h2>
                    <p className="text-xs text-slate-500">
                      Weights must total 100%. Saving creates a new immutable policy version.
                    </p>
                  </div>
                  <div className="font-mono-tabular text-xs font-semibold text-blue-700">
                    Total Weight: {weightSum}%
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runAction(async () => {
                      await apiFetch('/api/officer/policies', {
                        method: 'POST',
                        body: JSON.stringify({
                          name: policyName,
                          yearWeight: yearW,
                          distanceWeight: distW,
                          previousResidenceWeight: prevW,
                          clearanceWeight: clearW,
                          confirmationHours: confirmH,
                        }),
                      });
                    }, 'New allocation policy version saved and activated.');
                  }}
                  className="grid grid-cols-1 gap-4 sm:grid-cols-6 items-end"
                >
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700">Policy Name</label>
                    <input
                      type="text"
                      value={policyName}
                      onChange={(e) => setPolicyName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Year (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={yearW}
                      onChange={(e) => setYearW(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Distance (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={distW}
                      onChange={(e) => setDistW(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Prev. Res (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={prevW}
                      onChange={(e) => setPrevW(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Clearance (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={clearW}
                      onChange={(e) => setClearW(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono-tabular"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Confirmation Deadline (Hours)
                    </label>
                    <input
                      type="number"
                      min={12}
                      max={168}
                      value={confirmH}
                      onChange={(e) => setConfirmH(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono-tabular"
                    />
                  </div>
                  <div className="sm:col-span-4 flex justify-end">
                    <button
                      type="submit"
                      disabled={busy || weightSum !== 100}
                      className="btn-3d inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-blue-600 to-blue-700 px-4 py-2 text-xs font-semibold text-white hover:from-blue-700 hover:to-blue-800 disabled:opacity-50"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      Save New Policy Version
                    </button>
                  </div>
                </form>

                <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
                  Policy Version History:{' '}
                  {data.policies.map((p) => (
                    <span key={p.id} className="mr-3">
                      v{p.version} ({p.yearWeight}/{p.distanceWeight}/{p.previousResidenceWeight}/
                      {p.clearanceWeight}
                      {p.isActive ? ' · Active' : ''})
                    </span>
                  ))}
                </div>
              </section>

              {/* Ranked Eligible & Ineligible Applications */}
              <section className="surface-3d rounded-xl border border-slate-200/85 bg-white/92 backdrop-blur-md p-5">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Ranked Applications Preview
                    </h2>
                    <p className="text-xs text-slate-500">
                      Transparent weighted score breakdown · Equal scores resolved by earliest
                      submission timestamp
                    </p>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={appSearch}
                      onChange={(e) => setAppSearch(e.target.value)}
                      placeholder="Search applicant or reg no..."
                      className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-3">Rank</th>
                        <th className="py-2 pr-3">Applicant</th>
                        <th className="py-2 pr-3">Year &amp; Dist.</th>
                        <th className="py-2 pr-3">Preferred Hall / Roommate</th>
                        <th className="py-2 pr-3">Eligibility</th>
                        <th className="py-2 pr-3 text-right">Breakdown (Y/D/R/C)</th>
                        <th className="py-2 pr-3 text-right">Total Score</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredRanked.map((item, idx) => (
                        <tr key={item.applicationId} className="hover:bg-slate-50/80">
                          <td className="py-3 pr-3 font-mono-tabular font-semibold">#{idx + 1}</td>
                          <td className="py-3 pr-3">
                            <div className="font-semibold text-slate-900">{item.studentName}</div>
                            <div className="font-mono-tabular text-[11px] text-slate-500">
                              {item.registrationNumber} · {item.gender}
                            </div>
                          </td>
                          <td className="py-3 pr-3 font-mono-tabular">
                            Yr {item.yearOfStudy} · {item.distanceKm} km
                            <div className="text-[11px] text-slate-500">
                              {item.previousResident ? 'Prev. resident' : 'New applicant'}
                            </div>
                          </td>
                          <td className="py-3 pr-3">
                            <div>
                              {item.preferredHallName} ({item.preferredRoomType})
                            </div>
                            {item.preferredRoommateRegNo && (
                              <div className="font-mono-tabular text-[11px] text-blue-700">
                                Roommate pref: {item.preferredRoommateRegNo}
                              </div>
                            )}
                          </td>
                          <td className="py-3 pr-3">
                            <span
                              className={`font-semibold ${
                                item.eligible ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              {item.eligible ? 'Eligible' : 'Ineligible'}
                            </span>
                            <div className="text-[11px] text-slate-500">{item.eligibilityNote}</div>
                          </td>
                          <td className="py-3 pr-3 text-right font-mono-tabular text-slate-600">
                            {item.breakdown.yearScore} / {item.breakdown.distanceScore} /{' '}
                            {item.breakdown.previousResidenceScore} /{' '}
                            {item.breakdown.clearanceScore}
                          </td>
                          <td className="py-3 pr-3 text-right font-mono-tabular font-bold text-slate-900">
                            {item.breakdown.totalScore}%
                          </td>
                          <td className="py-3 font-semibold text-blue-700">{item.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Allocations & Ordered Waiting List */}
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <section className="surface-3d rounded-xl border border-slate-200/85 bg-white/92 backdrop-blur-md p-5">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Current Semester Allocations ({data.allocations.length})
                  </h3>
                  <div className="mt-3 max-h-96 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 pr-3">Code</th>
                          <th className="py-2 pr-3">Student</th>
                          <th className="py-2 pr-3">Room &amp; Bed</th>
                          <th className="py-2 pr-3">Status</th>
                          <th className="py-2">Deadline</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.allocations.map((a) => (
                          <tr key={a.id}>
                            <td className="py-2.5 pr-3 font-mono-tabular font-semibold">
                              {a.allocationCode}
                            </td>
                            <td className="py-2.5 pr-3">
                              {a.studentName}
                              <div className="font-mono-tabular text-[11px] text-slate-500">
                                {a.registrationNumber}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 font-mono-tabular">
                              {a.hallName} · {a.roomNumber} ({a.bedSpace})
                            </td>
                            <td className="py-2.5 pr-3 font-semibold text-blue-700">{a.status}</td>
                            <td className="py-2.5 font-mono-tabular text-slate-500">
                              {new Date(a.confirmationDeadline).toLocaleDateString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="surface-3d rounded-xl border border-slate-200/85 bg-white/92 backdrop-blur-md p-5">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Ordered Waiting List ({data.waitingList.length})
                  </h3>
                  <div className="mt-3 max-h-96 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 pr-3">Rank</th>
                          <th className="py-2 pr-3">Student</th>
                          <th className="py-2 pr-3">Preference</th>
                          <th className="py-2 pr-3 text-right">Score</th>
                          <th className="py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.waitingList.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-6 text-center text-slate-500">
                              No students currently waiting.
                            </td>
                          </tr>
                        ) : (
                          data.waitingList.map((w) => (
                            <tr key={w.id}>
                              <td className="py-2.5 pr-3 font-mono-tabular font-bold">
                                #{w.rankPosition}
                              </td>
                              <td className="py-2.5 pr-3">
                                {w.studentName}
                                <div className="font-mono-tabular text-[11px] text-slate-500">
                                  {w.registrationNumber} · {w.gender}
                                </div>
                              </td>
                              <td className="py-2.5 pr-3">
                                {w.preferredHallName} ({w.preferredRoomType})
                              </td>
                              <td className="py-2.5 pr-3 text-right font-mono-tabular font-semibold">
                                {w.score}%
                              </td>
                              <td className="py-2.5 font-semibold text-blue-700">{w.status}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            </div>
          )}

          {section === 'infrastructure' && (
            <div className="space-y-6">
              {/* Semester Application Windows */}
              <section className="surface-3d rounded-xl border border-slate-200 bg-white p-5">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Semester Application Windows
                    </h2>
                    <p className="text-xs text-slate-500">
                      Create, publish, and activate semester booking windows
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSemModal(true)}
                    className="btn-3d rounded-lg bg-gradient-to-b from-[#13325C] to-[#0B1F3A] px-3.5 py-2 text-xs font-semibold text-white"
                  >
                    + New Semester Window
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-4">Code</th>
                        <th className="py-2 pr-4">Semester Name</th>
                        <th className="py-2 pr-4">Application Window</th>
                        <th className="py-2 pr-4">Confirm Hours</th>
                        <th className="py-2 pr-4">Published</th>
                        <th className="py-2 pr-4">Active</th>
                        <th className="py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.semesters.map((s) => (
                        <tr key={s.id}>
                          <td className="py-3 pr-4 font-mono-tabular font-semibold">{s.code}</td>
                          <td className="py-3 pr-4">{s.name}</td>
                          <td className="py-3 pr-4 font-mono-tabular text-slate-600">
                            {new Date(s.applicationOpenAt).toLocaleDateString()} –{' '}
                            {new Date(s.applicationCloseAt).toLocaleDateString()}
                          </td>
                          <td className="py-3 pr-4 font-mono-tabular">
                            {s.confirmationWindowHours}h
                          </td>
                          <td className="py-3 pr-4">{s.isPublished ? 'Published' : 'Draft'}</td>
                          <td className="py-3 pr-4 font-semibold text-blue-700">
                            {s.isActive ? 'Active' : 'Inactive'}
                          </td>
                          <td className="py-3 text-right space-x-3">
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(async () => {
                                  await apiFetch(`/api/officer/semesters/${s.id}`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ isPublished: !s.isPublished }),
                                  });
                                }, `Updated publish status for ${s.code}.`)
                              }
                              className="font-semibold text-blue-700 hover:underline"
                            >
                              {s.isPublished ? 'Unpublish' : 'Publish'}
                            </button>
                            {!s.isActive && (
                              <button
                                type="button"
                                onClick={() =>
                                  void runAction(async () => {
                                    await apiFetch(`/api/officer/semesters/${s.id}`, {
                                      method: 'PATCH',
                                      body: JSON.stringify({ isActive: true, isPublished: true }),
                                    });
                                  }, `Set ${s.code} as active semester.`)
                                }
                                className="font-semibold text-emerald-700 hover:underline"
                              >
                                Set Active
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Residence Halls & Caretaker Assignment */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <section className="surface-3d rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Residence Halls &amp; Caretaker Assignment
                    </h2>
                    <button
                      type="button"
                      onClick={() => setHallModal(true)}
                      className="btn-3d rounded-lg bg-gradient-to-b from-[#13325C] to-[#0B1F3A] px-3.5 py-2 text-xs font-semibold text-white"
                    >
                      + Add Hall
                    </button>
                  </div>
                  <div className="space-y-3">
                    {data.halls.map((h) => (
                      <div
                        key={h.id}
                        className="card-3d flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <div className="font-semibold text-sm text-slate-900">
                            {h.name} ({h.code}) ·{' '}
                            <span className="text-blue-700">{h.genderPolicy} Policy</span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600">{h.description}</p>
                        </div>
                        <div className="shrink-0">
                          <label className="block text-[11px] font-semibold text-slate-500">
                            Assigned Caretaker
                          </label>
                          <select
                            value={h.caretakerId ?? ''}
                            onChange={(e) =>
                              void runAction(async () => {
                                await apiFetch(`/api/officer/halls/${h.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({
                                    caretakerId: e.target.value ? Number(e.target.value) : null,
                                  }),
                                });
                              }, `Updated caretaker assignment for ${h.name}.`)
                            }
                            className="mt-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          >
                            <option value="">Unassigned</option>
                            {data.caretakers.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.fullName} ({c.staffNumber})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="surface-3d rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4 flex flex-col justify-between">
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900">
                      Standard Hostel Room Spec
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Single (1 bed) · Double (2 beds) · Shared (4 beds)
                    </p>
                  </div>
                  {!interiorImgErr ? (
                    <img
                      src="/src/assets/images/hostel_interior_study_1797078157989.jpg"
                      alt="Kisii University Double Hostel Room Interior"
                      referrerPolicy="no-referrer"
                      onError={() => setInteriorImgErr(true)}
                      className="my-4 h-44 w-full rounded-lg object-cover border border-slate-200 shadow-md"
                    />
                  ) : (
                    <div className="my-4 flex h-44 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-xs text-slate-500">
                      Kisii University Residence Standard Room
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setRoomModal(true)}
                    className="btn-3d w-full rounded-lg bg-gradient-to-b from-[#13325C] to-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:from-[#183E73] hover:to-[#10294D]"
                  >
                    + Add New Room to Hall
                  </button>
                </section>
              </div>

              {/* Rooms Inventory */}
              <section className="surface-3d rounded-xl border border-slate-200 bg-white p-5">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Rooms Capacity &amp; Service Status
                  </h2>
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={roomSearch}
                      onChange={(e) => setRoomSearch(e.target.value)}
                      placeholder="Filter rooms..."
                      className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs"
                    />
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-4">Room No.</th>
                        <th className="py-2 pr-4">Hall</th>
                        <th className="py-2 pr-4">Type</th>
                        <th className="py-2 pr-4 text-right">Capacity</th>
                        <th className="py-2 pr-4 text-right">Occupied / Reserved</th>
                        <th className="py-2 pr-4 text-right">Available</th>
                        <th className="py-2 pr-4">Condition</th>
                        <th className="py-2 pr-4">Service Status</th>
                        <th className="py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredRooms.map((r) => {
                        const hallName =
                          data.halls.find((h) => h.id === r.hallId)?.name ?? 'Unknown';
                        return (
                          <tr key={r.id}>
                            <td className="py-2.5 pr-4 font-mono-tabular font-semibold">
                              {r.roomNumber}
                            </td>
                            <td className="py-2.5 pr-4">{hallName}</td>
                            <td className="py-2.5 pr-4">{r.roomType}</td>
                            <td className="py-2.5 pr-4 text-right font-mono-tabular">
                              {r.capacity}
                            </td>
                            <td className="py-2.5 pr-4 text-right font-mono-tabular">
                              {r.confirmedCount ?? 0} / {r.reservedCount ?? 0}
                            </td>
                            <td className="py-2.5 pr-4 text-right font-mono-tabular font-semibold text-blue-700">
                              {r.availableBeds ?? 0}
                            </td>
                            <td className="py-2.5 pr-4">{r.conditionRating}</td>
                            <td className="py-2.5 pr-4">
                              <span
                                className={`font-semibold ${
                                  r.serviceStatus === 'In Service'
                                    ? 'text-emerald-700'
                                    : 'text-red-700'
                                }`}
                              >
                                {r.serviceStatus}
                              </span>
                            </td>
                            <td className="py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  void runAction(async () => {
                                    await apiFetch(`/api/officer/rooms/${r.id}`, {
                                      method: 'PATCH',
                                      body: JSON.stringify({
                                        serviceStatus:
                                          r.serviceStatus === 'In Service'
                                            ? 'Out of Service'
                                            : 'In Service',
                                      }),
                                    });
                                  }, `Updated service status for ${r.roomNumber}.`)
                                }
                                className="font-semibold text-blue-700 hover:underline"
                              >
                                {r.serviceStatus === 'In Service'
                                  ? 'Mark Out of Service'
                                  : 'Return to Service'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {section === 'requests' && (
            <div className="space-y-6">
              {/* Hostel Fee Clearance & Payment Receipts Verification Queue */}
              <section className="surface-3d rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-800">
                      <Receipt className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="font-display text-base font-bold text-slate-900 heading-3d-hero">
                          Hostel Fee Clearance &amp; Payment Receipts Verification
                        </h2>
                        {((data.feeReceipts ?? []).filter((r) => r.status === 'Under Review').length > 0) && (
                          <span className="rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                            {(data.feeReceipts ?? []).filter((r) => r.status === 'Under Review').length} Under Review
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Review uploaded M-Pesa codes and bank deposit vouchers. Verifying a receipt automatically clears the student's SIS fee hold and unlocks room allocation.
                      </p>
                    </div>
                  </div>

                  {/* Filter and Search */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Search student or ref..."
                        value={receiptSearch}
                        onChange={(e) => setReceiptSearch(e.target.value)}
                        className="rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs shadow-inner focus:border-blue-600 focus:outline-none w-44 sm:w-52"
                      />
                    </div>
                    <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                      {(['Under Review', 'Verified', 'Rejected', 'all'] as const).map((filter) => (
                        <button
                          key={filter}
                          type="button"
                          onClick={() => setReceiptFilter(filter)}
                          className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            receiptFilter === filter
                              ? 'bg-white font-bold text-blue-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {filter === 'all' ? 'All' : filter}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2.5 pr-4">Receipt Code</th>
                        <th className="py-2.5 pr-4">Student</th>
                        <th className="py-2.5 pr-4">Payment Channel &amp; Reference</th>
                        <th className="py-2.5 pr-4 text-right">Amount Paid</th>
                        <th className="py-2.5 pr-4">Payment Date</th>
                        <th className="py-2.5 pr-4">Slip Evidence</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 pr-4">Remarks / Notes</th>
                        <th className="py-2.5 text-right">Verification Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {((data.feeReceipts ?? []).filter((r) => {
                        if (receiptFilter !== 'all' && r.status !== receiptFilter) return false;
                        if (!receiptSearch.trim()) return true;
                        const q = receiptSearch.toLowerCase();
                        return (
                          r.receiptCode.toLowerCase().includes(q) ||
                          r.transactionReference.toLowerCase().includes(q) ||
                          (r.studentName && r.studentName.toLowerCase().includes(q)) ||
                          (r.registrationNumber && r.registrationNumber.toLowerCase().includes(q)) ||
                          (r.paymentChannel && r.paymentChannel.toLowerCase().includes(q))
                        );
                      })).length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-8 text-center text-slate-500">
                            No payment receipts found matching current filter ({receiptFilter}).
                          </td>
                        </tr>
                      ) : (
                        (data.feeReceipts ?? [])
                          .filter((r) => {
                            if (receiptFilter !== 'all' && r.status !== receiptFilter) return false;
                            if (!receiptSearch.trim()) return true;
                            const q = receiptSearch.toLowerCase();
                            return (
                              r.receiptCode.toLowerCase().includes(q) ||
                              r.transactionReference.toLowerCase().includes(q) ||
                              (r.studentName && r.studentName.toLowerCase().includes(q)) ||
                              (r.registrationNumber && r.registrationNumber.toLowerCase().includes(q)) ||
                              (r.paymentChannel && r.paymentChannel.toLowerCase().includes(q))
                            );
                          })
                          .map((r) => (
                            <tr key={r.id} className="hover:bg-slate-50/80">
                              <td className="py-3 pr-4 font-mono-tabular font-bold text-slate-900">
                                {r.receiptCode}
                              </td>
                              <td className="py-3 pr-4">
                                <div className="font-semibold text-slate-900">{r.studentName || 'Student'}</div>
                                <div className="font-mono-tabular text-[11px] text-slate-500">
                                  {r.registrationNumber}
                                </div>
                              </td>
                              <td className="py-3 pr-4">
                                <div className="text-slate-800 font-medium">{r.paymentChannel}</div>
                                <div className="font-mono-tabular font-bold text-blue-800 text-[11px]">
                                  {r.transactionReference}
                                </div>
                              </td>
                              <td className="py-3 pr-4 text-right font-mono-tabular font-bold text-slate-900">
                                KES {r.amountPaid.toLocaleString()}
                              </td>
                              <td className="py-3 pr-4 font-mono-tabular text-slate-600">
                                {r.paymentDate}
                              </td>
                              <td className="py-3 pr-4">
                                <button
                                  type="button"
                                  onClick={() => setPreviewReceiptModal(r)}
                                  className="btn-3d-secondary inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                  <Eye className="h-3 w-3" />
                                  <span>{r.receiptImageRef ? 'View Slip' : 'Voucher'}</span>
                                </button>
                              </td>
                              <td className="py-3 pr-4">
                                <span
                                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-bold ${
                                    r.status === 'Verified'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : r.status === 'Rejected'
                                        ? 'bg-red-100 text-red-800'
                                        : 'bg-amber-100 text-amber-900'
                                  }`}
                                >
                                  {r.status === 'Verified' && <CheckCircle2 className="h-3 w-3" />}
                                  {r.status === 'Rejected' && <X className="h-3 w-3" />}
                                  {r.status}
                                </span>
                              </td>
                              <td className="py-3 pr-4 text-slate-600 max-w-xs truncate">
                                {r.officerNotes || r.remarks || '-'}
                              </td>
                              <td className="py-3 text-right">
                                {r.status === 'Under Review' ? (
                                  <div className="flex items-center justify-end gap-2">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void runAction(async () => {
                                          await apiFetch(`/api/officer/fee-receipts/${r.id}/decide`, {
                                            method: 'POST',
                                            body: JSON.stringify({
                                              decision: 'Verified',
                                              officerNotes: 'Payment verified and cleared against university collection account.',
                                            }),
                                          });
                                        }, `Receipt ${r.receiptCode} verified! Fees cleared for ${r.registrationNumber}.`)
                                      }
                                      className="btn-3d rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50"
                                      title="Approve receipt and clear student fees"
                                    >
                                      Verify &amp; Clear Fees
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        setRejectReceiptModal({
                                          receipt: r,
                                          notes: 'Transaction details could not be reconciled with the university bank statement.',
                                        })
                                      }
                                      className="btn-3d-secondary rounded border border-red-300 bg-white px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                                    >
                                      Reject
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-slate-400 font-mono-tabular text-[11px]">
                                    {r.verifiedAt ? new Date(r.verifiedAt).toLocaleDateString() : 'Decided'}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Transfer Requests */}
              <section className="surface-3d rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Accommodation Transfer Requests
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Transfers only change occupancy when destination bed availability permits and
                  never displace waiting-list offers unless Accessibility, Safety, or Room Repair
                  applies.
                </p>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-4">Request ID</th>
                        <th className="py-2 pr-4">Student</th>
                        <th className="py-2 pr-4">Destination</th>
                        <th className="py-2 pr-4">Category &amp; Reason</th>
                        <th className="py-2 pr-4">Decision</th>
                        <th className="py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.transfers.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-500">
                            No transfer requests recorded.
                          </td>
                        </tr>
                      ) : (
                        data.transfers.map((tr) => (
                          <tr key={tr.id}>
                            <td className="py-3 pr-4 font-mono-tabular font-semibold">
                              {tr.requestCode}
                            </td>
                            <td className="py-3 pr-4">
                              {tr.studentName}
                              <div className="font-mono-tabular text-[11px] text-slate-500">
                                {tr.registrationNumber}
                              </div>
                            </td>
                            <td className="py-3 pr-4">
                              {tr.preferredHallName} ({tr.preferredRoomType})
                            </td>
                            <td className="py-3 pr-4 max-w-xs">
                              <span className="font-semibold">{tr.reasonCategory}:</span>{' '}
                              {tr.reason}
                            </td>
                            <td className="py-3 pr-4 font-semibold text-blue-700">{tr.decision}</td>
                            <td className="py-3 text-right space-x-3">
                              {tr.decision === 'Pending' ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void runAction(async () => {
                                        await apiFetch(`/api/officer/transfers/${tr.id}/decide`, {
                                          method: 'POST',
                                          body: JSON.stringify({ decision: 'Approved' }),
                                        });
                                      }, `Transfer ${tr.requestCode} approved.`)
                                    }
                                    className="font-semibold text-emerald-700 hover:underline"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void runAction(async () => {
                                        await apiFetch(`/api/officer/transfers/${tr.id}/decide`, {
                                          method: 'POST',
                                          body: JSON.stringify({ decision: 'Declined' }),
                                        });
                                      }, `Transfer ${tr.requestCode} declined.`)
                                    }
                                    className="font-semibold text-red-700 hover:underline"
                                  >
                                    Decline
                                  </button>
                                </>
                              ) : (
                                <span className="text-slate-400">Completed</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Early Vacancy Verification */}
              <section className="surface-3d rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Early Vacancy Verification Queue
                </h2>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-4">Request ID</th>
                        <th className="py-2 pr-4">Student</th>
                        <th className="py-2 pr-4">Allocated Bed</th>
                        <th className="py-2 pr-4">Vacate Date</th>
                        <th className="py-2 pr-4">Reason</th>
                        <th className="py-2 pr-4">Status</th>
                        <th className="py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.vacancies.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-slate-500">
                            No early vacancy requests recorded.
                          </td>
                        </tr>
                      ) : (
                        data.vacancies.map((v) => (
                          <tr key={v.id}>
                            <td className="py-3 pr-4 font-mono-tabular font-semibold">
                              {v.requestCode}
                            </td>
                            <td className="py-3 pr-4">
                              {v.studentName} ({v.registrationNumber})
                            </td>
                            <td className="py-3 pr-4 font-mono-tabular">
                              {v.hallName} · {v.roomNumber} ({v.bedSpace})
                            </td>
                            <td className="py-3 pr-4 font-mono-tabular">{v.requestedVacateDate}</td>
                            <td className="py-3 pr-4">{v.reason}</td>
                            <td className="py-3 pr-4 font-semibold text-blue-700">{v.status}</td>
                            <td className="py-3 text-right space-x-3">
                              {v.status === 'Pending' ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void runAction(async () => {
                                        await apiFetch(`/api/officer/vacancies/${v.id}/confirm`, {
                                          method: 'POST',
                                          body: JSON.stringify({ decision: 'Confirmed' }),
                                        });
                                      }, `Early vacancy ${v.requestCode} confirmed and bed released.`)
                                    }
                                    className="font-semibold text-emerald-700 hover:underline"
                                  >
                                    Verify &amp; Release Bed
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void runAction(async () => {
                                        await apiFetch(`/api/officer/vacancies/${v.id}/confirm`, {
                                          method: 'POST',
                                          body: JSON.stringify({ decision: 'Declined' }),
                                        });
                                      }, `Vacancy ${v.requestCode} declined.`)
                                    }
                                    className="font-semibold text-red-700 hover:underline"
                                  >
                                    Decline
                                  </button>
                                </>
                              ) : (
                                <span className="text-slate-400">Processed</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Student SIS Eligibility & Clearance */}
              <section className="surface-3d rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Student Eligibility &amp; SIS Clearance Flags
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Only clearance boolean statuses are stored here; financial balances and
                  disciplinary case narratives remain in external university systems.
                </p>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-4">Reg No.</th>
                        <th className="py-2 pr-4">Student</th>
                        <th className="py-2 pr-4">Year / Dist.</th>
                        <th className="py-2 pr-4">Prev. Resident</th>
                        <th className="py-2 pr-4">Fees Clearance</th>
                        <th className="py-2">Conduct Clearance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.students.map((s) => (
                        <tr key={s.id}>
                          <td className="py-2.5 pr-4 font-mono-tabular font-semibold">
                            {s.registrationNumber}
                          </td>
                          <td className="py-2.5 pr-4">
                            {s.fullName}
                            <div className="text-[11px] text-slate-500">
                              {s.programme} · {s.gender}
                            </div>
                          </td>
                          <td className="py-2.5 pr-4 font-mono-tabular">
                            Yr {s.yearOfStudy} · {s.distanceKm} km
                          </td>
                          <td className="py-2.5 pr-4">
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(async () => {
                                  await apiFetch(`/api/officer/students/${s.id}/clearance`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ previousResident: !s.previousResident }),
                                  });
                                }, `Updated prior residence status for ${s.registrationNumber}.`)
                              }
                              className="font-semibold text-slate-700 hover:underline"
                            >
                              {s.previousResident ? 'Yes (Toggle)' : 'No (Toggle)'}
                            </button>
                          </td>
                          <td className="py-2.5 pr-4">
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(async () => {
                                  await apiFetch(`/api/officer/students/${s.id}/clearance`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ feesCleared: !s.feesCleared }),
                                  });
                                }, `Updated fees clearance for ${s.registrationNumber}.`)
                              }
                              className={`font-semibold hover:underline ${
                                s.feesCleared ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              {s.feesCleared ? 'Cleared' : 'Hold (Click to Clear)'}
                            </button>
                          </td>
                          <td className="py-2.5">
                            <button
                              type="button"
                              onClick={() =>
                                void runAction(async () => {
                                  await apiFetch(`/api/officer/students/${s.id}/clearance`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ conductCleared: !s.conductCleared }),
                                  });
                                }, `Updated conduct clearance for ${s.registrationNumber}.`)
                              }
                              className={`font-semibold hover:underline ${
                                s.conductCleared ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              {s.conductCleared ? 'Cleared' : 'Hold (Click to Clear)'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {section === 'inspections' && (
            <div className="space-y-6">
              <section className="surface-3d rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Damage Evidence Records (Finance Review Export)
                </h2>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-4">Damage Code</th>
                        <th className="py-2 pr-4">Hall &amp; Room</th>
                        <th className="py-2 pr-4">Severity</th>
                        <th className="py-2 pr-4">Description</th>
                        <th className="py-2 pr-4">Finance Export</th>
                        <th className="py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.damages.map((d) => (
                        <tr key={d.id}>
                          <td className="py-3 pr-4 font-mono-tabular font-semibold">
                            {d.damageCode}
                          </td>
                          <td className="py-3 pr-4">
                            {d.hallName} · {d.roomNumber}
                          </td>
                          <td className="py-3 pr-4 font-semibold text-red-700">{d.severity}</td>
                          <td className="py-3 pr-4">{d.description}</td>
                          <td className="py-3 pr-4">
                            {d.exportedToFinance ? 'Exported to Finance' : 'Pending'}
                          </td>
                          <td className="py-3 text-right">
                            {!d.exportedToFinance && (
                              <button
                                type="button"
                                onClick={() =>
                                  void runAction(async () => {
                                    await apiFetch(
                                      `/api/officer/damage-records/${d.id}/export-finance`,
                                      { method: 'POST' },
                                    );
                                  }, `Damage record ${d.damageCode} flagged as exported for finance review.`)
                                }
                                className="font-semibold text-blue-700 hover:underline"
                              >
                                Export Evidence
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="surface-3d rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Recent Caretaker Room Inspections
                </h2>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-4">ID</th>
                        <th className="py-2 pr-4">Room</th>
                        <th className="py-2 pr-4">Caretaker</th>
                        <th className="py-2 pr-4">Type</th>
                        <th className="py-2 pr-4">Condition</th>
                        <th className="py-2 pr-4">Maintenance</th>
                        <th className="py-2">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.inspections.map((i) => (
                        <tr key={i.id}>
                          <td className="py-2.5 pr-4 font-mono-tabular font-semibold">
                            {i.inspectionCode}
                          </td>
                          <td className="py-2.5 pr-4">
                            {i.hallName} · {i.roomNumber}
                          </td>
                          <td className="py-2.5 pr-4">{i.caretakerName}</td>
                          <td className="py-2.5 pr-4">{i.inspectionType}</td>
                          <td className="py-2.5 pr-4 font-semibold">{i.conditionRating}</td>
                          <td className="py-2.5 pr-4">{i.maintenanceStatus}</td>
                          <td className="py-2.5">{i.notes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {section === 'reports' && (
            <div className="space-y-6">
              {/* Official Report Generator */}
              <section className="surface-3d rounded-xl border border-slate-200 bg-white p-5">
                <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="text-xs font-semibold text-slate-700">Report Type:</label>
                    <select
                      value={reportType}
                      onChange={(e) => setReportType(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                    >
                      <option value="end-of-semester">End-of-Semester Occupancy</option>
                      <option value="hall-occupancy">Hall Occupancy</option>
                      <option value="room-occupancy">Room Occupancy</option>
                      <option value="allocation-status">Allocation Status</option>
                      <option value="available-beds">Available Bed Spaces</option>
                      <option value="unallocated-students">Unallocated Students</option>
                      <option value="pending-confirmations">Pending Confirmations</option>
                      <option value="inspection-history">Room Inspection History</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      disabled={!reportData}
                      className="btn-3d-secondary inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="btn-3d inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#13325C] to-[#0B1F3A] px-3.5 py-2 text-xs font-semibold text-white hover:from-[#183E73] hover:to-[#10294D]"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print / Save PDF
                    </button>
                  </div>
                </div>

                {reportData && (
                  <div>
                    <div className="mb-3 border-b border-slate-200 pb-2">
                      <div className="text-xs font-semibold text-blue-700">
                        Kisii University · Directorate of Student Accommodation
                      </div>
                      <h3 className="font-display text-lg font-bold text-slate-900">
                        {reportData.title}
                      </h3>
                      <div className="text-[11px] text-slate-500">
                        Generated: {new Date().toLocaleString()}
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500">
                            {reportData.columns.map((col) => (
                              <th key={col} className="py-2 pr-3 font-semibold">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {reportData.rows.length === 0 ? (
                            <tr>
                              <td
                                colSpan={reportData.columns.length}
                                className="py-6 text-center text-slate-500"
                              >
                                No records matched this report criteria.
                              </td>
                            </tr>
                          ) : (
                            reportData.rows.map((row, idx) => (
                              <tr key={idx}>
                                {row.map((cell, cIdx) => (
                                  <td
                                    key={cIdx}
                                    className="py-2.5 pr-3 font-mono-tabular text-slate-800"
                                  >
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </section>

              {/* Backups & 5-Year Retention Policy */}
              <section className="surface-3d no-print rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Operational Backups &amp; 5-Year Academic Retention
                    </h2>
                    <p className="text-xs text-slate-500">
                      Create and restore verified operational snapshots or archive records older
                      than 5 academic years.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runAction(async () => {
                          await apiFetch('/api/officer/backups', { method: 'POST' });
                        }, 'Operational data backup snapshot created.')
                      }
                      className="btn-3d inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#13325C] to-[#0B1F3A] px-3.5 py-2 text-xs font-semibold text-white"
                    >
                      <DatabaseBackup className="h-3.5 w-3.5" />
                      Create Snapshot Backup
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runAction(async () => {
                          await apiFetch('/api/officer/retention/archive', { method: 'POST' });
                        }, '5-academic-year retention check executed and logged.')
                      }
                      className="btn-3d-secondary inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Run 5-Year Retention Archival
                    </button>
                  </div>
                </div>

                {data.backups.length > 0 && (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 pr-4">Backup Code</th>
                          <th className="py-2 pr-4">Type</th>
                          <th className="py-2 pr-4">Record Summary</th>
                          <th className="py-2 pr-4">Created</th>
                          <th className="py-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.backups.map((b) => (
                          <tr key={b.id}>
                            <td className="py-2.5 pr-4 font-mono-tabular font-semibold">
                              {b.backupCode}
                            </td>
                            <td className="py-2.5 pr-4">{b.backupType}</td>
                            <td className="py-2.5 pr-4 font-mono-tabular text-[11px] text-slate-600">
                              {b.recordCounts}
                            </td>
                            <td className="py-2.5 pr-4 font-mono-tabular">
                              {new Date(b.createdAt).toLocaleString()}
                            </td>
                            <td className="py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  void runAction(async () => {
                                    await apiFetch(`/api/officer/backups/${b.id}/restore`, {
                                      method: 'POST',
                                    });
                                  }, `Restored snapshot ${b.backupCode}.`)
                                }
                                className="font-semibold text-blue-700 hover:underline"
                              >
                                Restore Snapshot
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* System Audit Trail */}
              <section className="surface-3d no-print rounded-xl border border-slate-200 bg-white p-5">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      System Audit Trail
                    </h2>
                    <p className="text-xs text-slate-500">
                      Immutable record of allocations, confirmations, transfers, vacancies, and
                      room status changes
                    </p>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="Filter audit logs..."
                      className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs"
                    />
                  </div>
                </div>
                <div className="max-h-96 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-4">Timestamp</th>
                        <th className="py-2 pr-4">Actor</th>
                        <th className="py-2 pr-4">Action</th>
                        <th className="py-2 pr-4">Target Record</th>
                        <th className="py-2">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredAudits.map((log) => (
                        <tr key={log.id}>
                          <td className="py-2.5 pr-4 font-mono-tabular text-slate-600 whitespace-nowrap">
                            {new Date(log.createdAt).toLocaleString()}
                          </td>
                          <td className="py-2.5 pr-4">
                            {log.actorEmail}{' '}
                            <span className="text-slate-400">({log.actorRole})</span>
                          </td>
                          <td className="py-2.5 pr-4 font-mono-tabular font-semibold text-blue-700">
                            {log.action}
                          </td>
                          <td className="py-2.5 pr-4 font-mono-tabular">
                            {log.entityType} · {log.entityId}
                          </td>
                          <td className="py-2.5 font-mono-tabular text-[11px] text-slate-600 max-w-xs truncate">
                            {log.newValue || log.previousValue || '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {/* Confirmation Dialog: Execute Allocation Engine */}
      {confirmAllocRun && activeSem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="surface-3d w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="font-display text-lg font-bold text-slate-900">
              Authorise Automated Allocation Run
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              This will score and rank all submitted applications for{' '}
              <span className="font-semibold">{activeSem.name}</span>, honour mutual eligible
              roommate preferences where capacity permits, reserve beds with a{' '}
              {activeSem.confirmationWindowHours}-hour deadline, and place remaining eligible
              applicants onto the ordered waiting list.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmAllocRun(false)}
                className="btn-3d-secondary rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setConfirmAllocRun(false);
                  void runAction(async () => {
                    const res = await apiFetch<{
                      summary: {
                        allocatedCount: number;
                        waitlistedCount: number;
                        ineligibleCount: number;
                      };
                    }>('/api/officer/allocations/execute', {
                      method: 'POST',
                      body: JSON.stringify({ semesterId: activeSem.id }),
                    });
                    void res;
                  }, 'Automated allocation run completed and notifications sent.');
                }}
                className="btn-3d rounded-lg bg-gradient-to-b from-[#13325C] to-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white"
              >
                Authorise &amp; Execute
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: New Semester */}
      {semModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="surface-3d w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="font-display text-lg font-bold text-slate-900">
              Create Semester Window
            </h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSemModal(false);
                void runAction(async () => {
                  await apiFetch('/api/officer/semesters', {
                    method: 'POST',
                    body: JSON.stringify({
                      code: semCode,
                      name: semName,
                      applicationOpenAt: semOpen,
                      applicationCloseAt: semClose,
                      confirmationWindowHours: semHours,
                      isPublished: true,
                      isActive: false,
                    }),
                  });
                }, `Semester window ${semCode} created.`);
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700">Code</label>
                <input
                  required
                  value={semCode}
                  onChange={(e) => setSemCode(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Name</label>
                <input
                  required
                  value={semName}
                  onChange={(e) => setSemName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Opens</label>
                  <input
                    type="datetime-local"
                    required
                    value={semOpen}
                    onChange={(e) => setSemOpen(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Closes</label>
                  <input
                    type="datetime-local"
                    required
                    value={semClose}
                    onChange={(e) => setSemClose(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Confirmation Deadline (Hours)
                </label>
                <input
                  type="number"
                  min={12}
                  value={semHours}
                  onChange={(e) => setSemHours(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSemModal(false)}
                  className="btn-3d-secondary rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-3d rounded-lg bg-gradient-to-b from-[#13325C] to-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white"
                >
                  Save Semester
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: New Hall */}
      {hallModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="surface-3d w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="font-display text-lg font-bold text-slate-900">Add Residence Hall</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setHallModal(false);
                void runAction(async () => {
                  await apiFetch('/api/officer/halls', {
                    method: 'POST',
                    body: JSON.stringify({
                      code: hallCode,
                      name: hallName,
                      genderPolicy: hallGender,
                      caretakerId: hallCaretakerId || null,
                      description: hallDesc,
                    }),
                  });
                }, `Residence hall ${hallName} created.`);
              }}
              className="mt-4 space-y-3"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Hall Code</label>
                  <input
                    required
                    value={hallCode}
                    onChange={(e) => setHallCode(e.target.value)}
                    placeholder="e.g. KIS"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Gender Policy</label>
                  <select
                    value={hallGender}
                    onChange={(e) => setHallGender(e.target.value as 'Male' | 'Female' | 'Mixed')}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Mixed">Mixed</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Hall Name</label>
                <input
                  required
                  value={hallName}
                  onChange={(e) => setHallName(e.target.value)}
                  placeholder="e.g. Kisii Ridge Hall"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Caretaker</label>
                <select
                  value={hallCaretakerId}
                  onChange={(e) => setHallCaretakerId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">Unassigned</option>
                  {data?.caretakers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Description</label>
                <textarea
                  rows={2}
                  value={hallDesc}
                  onChange={(e) => setHallDesc(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setHallModal(false)}
                  className="btn-3d-secondary rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-3d rounded-lg bg-gradient-to-b from-[#13325C] to-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white"
                >
                  Save Hall
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: New Room */}
      {roomModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="surface-3d w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="font-display text-lg font-bold text-slate-900">Add Room</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setRoomModal(false);
                void runAction(async () => {
                  await apiFetch('/api/officer/rooms', {
                    method: 'POST',
                    body: JSON.stringify({
                      hallId: Number(roomHallId),
                      roomNumber,
                      floor: roomFloor,
                      roomType,
                    }),
                  });
                }, `Room ${roomNumber} added.`);
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700">Hall</label>
                <select
                  value={roomHallId}
                  onChange={(e) => setRoomHallId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  {data?.halls.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Room No.</label>
                  <input
                    required
                    value={roomNumber}
                    onChange={(e) => setRoomNumber(e.target.value)}
                    placeholder="NYM-205"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Floor</label>
                  <input
                    type="number"
                    min={1}
                    value={roomFloor}
                    onChange={(e) => setRoomFloor(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Type</label>
                  <select
                    value={roomType}
                    onChange={(e) =>
                      setRoomType(e.target.value as 'Single' | 'Double' | 'Shared')
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
                  >
                    <option value="Single">Single (1)</option>
                    <option value="Double">Double (2)</option>
                    <option value="Shared">Shared (4)</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRoomModal(false)}
                  className="btn-3d-secondary rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-3d rounded-lg bg-gradient-to-b from-[#13325C] to-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white"
                >
                  Create Room
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fee Payment Slip / Voucher Modal */}
      {previewReceiptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="surface-3d w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-3">
                <img
                  src="/assets/aistudio/image_2d6345d4.png"
                  alt="Kisii University Crest"
                  className="h-10 w-10 object-contain"
                />
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Hostel Payment Voucher Verification
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Accommodation Finance &amp; Student Clearance Review
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewReceiptModal(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div>
                  <div className="text-slate-500">Receipt Code</div>
                  <div className="font-mono-tabular font-bold text-slate-900">
                    {previewReceiptModal.receiptCode}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Transaction Reference</div>
                  <div className="font-mono-tabular font-bold text-blue-800">
                    {previewReceiptModal.transactionReference}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Student Name</div>
                  <div className="font-semibold text-slate-800">{previewReceiptModal.studentName}</div>
                </div>
                <div>
                  <div className="text-slate-500">Registration Number</div>
                  <div className="font-mono-tabular font-semibold text-slate-800">
                    {previewReceiptModal.registrationNumber}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Payment Channel</div>
                  <div className="text-slate-800">{previewReceiptModal.paymentChannel}</div>
                </div>
                <div>
                  <div className="text-slate-500">Amount Paid</div>
                  <div className="font-mono-tabular font-bold text-slate-900">
                    KES {previewReceiptModal.amountPaid.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Payment Date</div>
                  <div className="font-mono-tabular">{previewReceiptModal.paymentDate}</div>
                </div>
                <div>
                  <div className="text-slate-500">Current Status</div>
                  <div
                    className={`font-bold ${
                      previewReceiptModal.status === 'Verified'
                        ? 'text-emerald-700'
                        : previewReceiptModal.status === 'Rejected'
                          ? 'text-red-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {previewReceiptModal.status}
                  </div>
                </div>
              </div>

              {previewReceiptModal.remarks && (
                <div className="rounded-lg border border-slate-200 bg-white p-3 text-slate-700">
                  <strong>Student Remarks:</strong> {previewReceiptModal.remarks}
                </div>
              )}

              {previewReceiptModal.officerNotes && (
                <div className="rounded-lg border border-slate-200 bg-blue-50/60 p-3 text-slate-800">
                  <strong>Officer Review Notes:</strong> {previewReceiptModal.officerNotes}
                </div>
              )}

              {previewReceiptModal.receiptImageRef ? (
                <div>
                  <div className="font-semibold text-slate-700 mb-1">Attached Bank Slip / Photo Evidence:</div>
                  <div className="max-h-64 overflow-auto rounded border border-slate-200 bg-slate-50 p-2 text-center">
                    <img
                      src={previewReceiptModal.receiptImageRef}
                      alt="Payment slip voucher"
                      className="mx-auto max-h-56 object-contain"
                    />
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center text-slate-500">
                  Direct transaction entry. No uploaded slip image attached.
                </div>
              )}
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-3d-secondary inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Voucher</span>
              </button>

              <div className="flex items-center gap-2">
                {previewReceiptModal.status === 'Under Review' && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        const target = previewReceiptModal;
                        setPreviewReceiptModal(null);
                        void runAction(async () => {
                          await apiFetch(`/api/officer/fee-receipts/${target.id}/decide`, {
                            method: 'POST',
                            body: JSON.stringify({
                              decision: 'Verified',
                              officerNotes: 'Verified and approved by Accommodation Officer.',
                            }),
                          });
                        }, `Receipt ${target.receiptCode} verified! Fees cleared for ${target.registrationNumber}.`);
                      }}
                      className="btn-3d rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                    >
                      Verify &amp; Clear Fees
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const target = previewReceiptModal;
                        setPreviewReceiptModal(null);
                        setRejectReceiptModal({
                          receipt: target,
                          notes: 'Payment reference details could not be matched with bank ledger.',
                        });
                      }}
                      className="btn-3d-secondary rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      Reject
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewReceiptModal(null)}
                  className="btn-3d rounded-lg bg-[#13325C] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#183E73]"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reject Receipt Reason Modal */}
      {rejectReceiptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="surface-3d w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-red-800">
                  Reject Payment Receipt
                </h3>
                <p className="text-xs text-slate-500 font-mono-tabular">
                  {rejectReceiptModal.receipt.receiptCode} · {rejectReceiptModal.receipt.registrationNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejectReceiptModal(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                Reason for Rejection (Visible to student) *
              </label>
              <textarea
                rows={3}
                required
                value={rejectReceiptModal.notes}
                onChange={(e) =>
                  setRejectReceiptModal({
                    ...rejectReceiptModal,
                    notes: e.target.value,
                  })
                }
                placeholder="Explain why the receipt cannot be verified..."
                className="w-full rounded-lg border border-slate-300 p-2.5 text-xs text-slate-900 shadow-inner focus:border-red-600 focus:outline-none"
              />
              <p className="text-[11px] text-slate-500">
                The student will be notified and their fee clearance hold will remain active until a valid receipt is submitted.
              </p>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={() => setRejectReceiptModal(null)}
                className="btn-3d-secondary rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || !rejectReceiptModal.notes.trim()}
                onClick={() => {
                  const target = rejectReceiptModal.receipt;
                  const notes = rejectReceiptModal.notes;
                  setRejectReceiptModal(null);
                  void runAction(async () => {
                    await apiFetch(`/api/officer/fee-receipts/${target.id}/decide`, {
                      method: 'POST',
                      body: JSON.stringify({
                        decision: 'Rejected',
                        officerNotes: notes,
                      }),
                    });
                  }, `Payment receipt ${target.receiptCode} rejected.`);
                }}
                className="btn-3d rounded-lg bg-red-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-red-800 disabled:opacity-50"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </PortalShell>
  );
};
