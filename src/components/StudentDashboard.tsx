import React, { useEffect, useState } from 'react';
import {
  BedDouble,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  History,
  Home,
  ArrowRightLeft,
  DoorOpen,
  Receipt,
  UploadCloud,
  Eye,
  Printer,
  CreditCard,
  Building,
  ShieldCheck,
  AlertCircle,
  FileText,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type {
  AllocationRecord,
  ApplicationRecord,
  AuthMeResponse,
  FeeReceiptRecord,
  HallRecord,
  SemesterRecord,
  StudentRecord,
  TransferRequestRecord,
  VacancyRequestRecord,
} from '../types/portal.ts';
import { PortalShell, type NavSectionItem } from './PortalShell.tsx';

interface StudentOverviewPayload {
  student: StudentRecord;
  semesters: SemesterRecord[];
  halls: HallRecord[];
  applications: ApplicationRecord[];
  allocations: AllocationRecord[];
  waitingList: Array<{ id: number; rankPosition: number; score: number; status: string; semesterCode: string }>;
  transfers: TransferRequestRecord[];
  vacancies: VacancyRequestRecord[];
  feeReceipts?: FeeReceiptRecord[];
}

interface StudentDashboardProps {
  profile: AuthMeResponse;
  onRefreshProfile: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

const STUDENT_NAV: NavSectionItem[] = [
  { id: 'overview', label: 'Overview & Offer', icon: Home },
  { id: 'clearance', label: 'Hostel Fee Clearance', icon: Receipt },
  { id: 'apply', label: 'Apply for Hostel', icon: ClipboardList },
  { id: 'requests', label: 'Transfers & Vacancy', icon: ArrowRightLeft },
  { id: 'history', label: 'Accommodation History', icon: History },
];

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  profile,
  onRefreshProfile,
  onSignOut,
}) => {
  const [section, setSection] = useState('overview');
  const [data, setData] = useState<StudentOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Application Form State
  const [selectedSemesterId, setSelectedSemesterId] = useState<number | ''>('');
  const [preferredHallId, setPreferredHallId] = useState<number | ''>('');
  const [preferredRoomType, setPreferredRoomType] = useState<'Single' | 'Double' | 'Shared'>('Double');
  const [preferredRoommateRegNo, setPreferredRoommateRegNo] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Confirmation Dialog for Offer Accept/Decline
  const [confirmModal, setConfirmModal] = useState<{
    allocation: AllocationRecord;
    decision: 'Accept' | 'Decline';
  } | null>(null);

  // Transfer & Vacancy Modals
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferAllocId, setTransferAllocId] = useState<number | ''>('');
  const [transferHallId, setTransferHallId] = useState<number | ''>('');
  const [transferRoomType, setTransferRoomType] = useState<'Single' | 'Double' | 'Shared'>('Double');
  const [transferCategory, setTransferCategory] = useState('General Preference');
  const [transferReason, setTransferReason] = useState('');

  const [vacancyModalOpen, setVacancyModalOpen] = useState(false);
  const [vacancyAllocId, setVacancyAllocId] = useState<number | ''>('');
  const [vacateDate, setVacateDate] = useState(
    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  );
  const [vacateReason, setVacateReason] = useState('');

  // Fee Receipt Form & Viewer State
  const [receiptRef, setReceiptRef] = useState('');
  const [receiptAmount, setReceiptAmount] = useState<number | ''>(8000);
  const [receiptDate, setReceiptDate] = useState(new Date().toISOString().slice(0, 10));
  const [receiptChannel, setReceiptChannel] = useState('M-Pesa Paybill 400222');
  const [receiptSemesterId, setReceiptSemesterId] = useState<number | ''>('');
  const [receiptRemarks, setReceiptRemarks] = useState('');
  const [receiptImageBase64, setReceiptImageBase64] = useState<string | null>(null);
  const [submittingReceipt, setSubmittingReceipt] = useState(false);
  const [previewReceiptModal, setPreviewReceiptModal] = useState<FeeReceiptRecord | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const payload = await apiFetch<StudentOverviewPayload>('/api/student/overview');
      setData(payload);
      const openSem =
        payload.semesters.find((s) => s.isWindowCurrentlyOpen) ?? payload.semesters[0];
      if (openSem && !selectedSemesterId) {
        setSelectedSemesterId(openSem.id);
      }
      if (openSem && !receiptSemesterId) {
        setReceiptSemesterId(openSem.id);
      }
      if (payload.halls[0] && !preferredHallId) {
        setPreferredHallId(payload.halls[0].id);
        setTransferHallId(payload.halls[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load student portal.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleMarkNotificationRead = async (id: number) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'POST' });
    await onRefreshProfile();
  };

  const handleApplicationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/student/applications', {
        method: 'POST',
        body: JSON.stringify({
          semesterId: selectedSemesterId,
          preferredHallId,
          preferredRoomType,
          preferredRoommateRegNo: preferredRoommateRegNo.trim() || undefined,
        }),
      });
      setSuccess('Your accommodation application has been submitted and logged.');
      setPreferredRoommateRegNo('');
      await Promise.all([loadData(), onRefreshProfile()]);
      setSection('overview');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Application failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRespondToOffer = async () => {
    if (!confirmModal) return;
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/student/allocations/${confirmModal.allocation.id}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision: confirmModal.decision }),
      });
      setSuccess(
        confirmModal.decision === 'Accept'
          ? 'Allocation offer confirmed! Your bed space is secured.'
          : 'Allocation offer declined. The bed space has been released to the waiting list.',
      );
      setConfirmModal(null);
      await Promise.all([loadData(), onRefreshProfile()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to respond to allocation offer.');
      setConfirmModal(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/student/transfers', {
        method: 'POST',
        body: JSON.stringify({
          currentAllocationId: transferAllocId,
          preferredHallId: transferHallId,
          preferredRoomType: transferRoomType,
          reasonCategory: transferCategory,
          reason: transferReason,
        }),
      });
      setSuccess('Transfer request submitted for Accommodation Officer review.');
      setTransferModalOpen(false);
      setTransferReason('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transfer request failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVacancySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/student/vacancies', {
        method: 'POST',
        body: JSON.stringify({
          allocationId: vacancyAllocId,
          requestedVacateDate: vacateDate,
          reason: vacateReason,
        }),
      });
      setSuccess('Early vacancy request submitted. Bed space remains occupied until officer verification.');
      setVacancyModalOpen(false);
      setVacateReason('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Vacancy request failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReceiptFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setError('Receipt image must be under 4MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      const result = uploadEvent.target?.result as string;
      setReceiptImageBase64(result);
    };
    reader.readAsDataURL(file);
  };

  const handleReceiptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmittingReceipt(true);
    try {
      await apiFetch('/api/student/fee-receipts', {
        method: 'POST',
        body: JSON.stringify({
          semesterId: receiptSemesterId || activeSemester?.id || undefined,
          transactionReference: receiptRef.trim(),
          amountPaid: Number(receiptAmount),
          paymentDate: receiptDate,
          paymentChannel: receiptChannel,
          receiptImageRef: receiptImageBase64 || undefined,
          remarks: receiptRemarks.trim() || undefined,
        }),
      });
      setSuccess(
        'Hostel fee payment receipt submitted successfully! The Accommodation Office has been notified and will verify your clearance hold.',
      );
      setReceiptRef('');
      setReceiptRemarks('');
      setReceiptImageBase64(null);
      await Promise.all([loadData(), onRefreshProfile()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Receipt submission failed.');
    } finally {
      setSubmittingReceipt(false);
    }
  };

  const activeSemester =
    data?.semesters.find((s) => s.isActive) ?? data?.semesters[0] ?? null;
  const activeOffer = data?.allocations.find(
    (a) => a.status === 'Reserved' || a.status === 'Confirmed',
  );
  const confirmedAllocations =
    data?.allocations.filter((a) => a.status === 'Confirmed') ?? [];

  return (
    <PortalShell
      profile={profile}
      navItems={STUDENT_NAV}
      activeSection={section}
      onSelectSection={setSection}
      onMarkNotificationRead={handleMarkNotificationRead}
      onSignOut={onSignOut}
      semesterLabel={activeSemester?.code ?? null}
    >
      {error && (
        <div
          role="alert"
          className="mb-5 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-red-700 hover:text-red-900">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {success && (
        <div className="mb-5 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span>{success}</span>
          <button type="button" onClick={() => setSuccess(null)} className="text-emerald-700 hover:text-emerald-900">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {loading || !data ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[1, 2, 3].map((k) => (
            <div key={k} className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Student Academic & SIS Summary Strip */}
          <section className="surface-3d rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <div className="text-xs font-medium text-slate-500">
                  University SIS Academic &amp; Clearance Profile
                </div>
                <h2 className="mt-0.5 font-display text-xl font-extrabold text-slate-900 heading-3d-hero">
                  {profile.user.fullName}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                  <span className="font-mono-tabular font-semibold text-slate-800">
                    {data.student.registrationNumber}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{data.student.programme}</span>
                  <span aria-hidden="true">·</span>
                  <span>Year {data.student.yearOfStudy}</span>
                  <span aria-hidden="true">·</span>
                  <span>{data.student.gender}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="card-3d rounded-lg border border-slate-200/80 bg-slate-50/90 px-3 py-2">
                  <div className="text-slate-500">Home Sub-County</div>
                  <div className="mt-0.5 font-semibold text-slate-900">
                    {data.student.homeSubCounty}
                  </div>
                </div>
                <div className="card-3d rounded-lg border border-slate-200/80 bg-slate-50/90 px-3 py-2">
                  <div className="text-slate-500">Campus Distance</div>
                  <div className="kpi-value-3d mt-0.5 font-mono-tabular font-semibold text-slate-900">
                    {data.student.distanceKm} km
                  </div>
                </div>
                <div className="card-3d rounded-lg border border-slate-200/80 bg-slate-50/90 px-3 py-2">
                  <div className="text-slate-500">Fees Clearance</div>
                  <div
                    className={`mt-0.5 font-semibold ${
                      data.student.feesCleared ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {data.student.feesCleared ? 'Cleared' : 'Pending Hold'}
                  </div>
                </div>
                <div className="card-3d rounded-lg border border-slate-200/80 bg-slate-50/90 px-3 py-2">
                  <div className="text-slate-500">Conduct Clearance</div>
                  <div
                    className={`mt-0.5 font-semibold ${
                      data.student.conductCleared ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {data.student.conductCleared ? 'Cleared' : 'Disciplinary Hold'}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {section === 'overview' && (
            <>
              {/* Fee Clearance Quick Action Card when Pending */}
              {!data.student.feesCleared && (
                <div className="surface-3d mb-5 flex flex-col gap-3 rounded-xl border border-amber-300 bg-gradient-to-r from-amber-50/95 via-orange-50/90 to-amber-50/95 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
                      <Receipt className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-amber-900">
                          Hostel Fee Clearance Hold Active
                        </span>
                        <span className="rounded bg-amber-200/80 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          Action Required
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-amber-800">
                        Under Kisii University regulations, bed spaces cannot be allocated until accommodation fees are verified. Submit your M-Pesa transaction code or bank slip to remove this hold.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('clearance')}
                    className="btn-3d shrink-0 rounded-lg bg-gradient-to-b from-amber-700 to-amber-800 px-4 py-2 text-xs font-bold text-white shadow-sm hover:from-amber-800 hover:to-amber-900"
                  >
                    Clear Fees &amp; Upload Slip
                  </button>
                </div>
              )}

              {/* Active Allocation Offer or Application Window CTA */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <section className="surface-3d rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="font-display text-lg font-bold text-slate-900">
                        Current Semester Accommodation Status
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {activeSemester ? activeSemester.name : 'No active semester window'}
                      </p>
                    </div>
                    <BedDouble className="h-5 w-5 text-blue-700 shrink-0" />
                  </div>

                  {activeOffer ? (
                    <div className="mt-5 space-y-4">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <div>
                          <div className="text-xs text-slate-500">Hall</div>
                          <div className="mt-0.5 font-semibold text-slate-900">
                            {activeOffer.hallName}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">Room &amp; Bed</div>
                          <div className="mt-0.5 font-mono-tabular font-semibold text-slate-900">
                            {activeOffer.roomNumber} · {activeOffer.bedSpace}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">Allocation Score</div>
                          <div className="mt-0.5 font-mono-tabular font-semibold text-slate-900">
                            {activeOffer.allocationScore}%
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-500">Status</div>
                          <div
                            className={`mt-0.5 font-semibold ${
                              activeOffer.status === 'Confirmed'
                                ? 'text-emerald-700'
                                : 'text-blue-700'
                            }`}
                          >
                            {activeOffer.status}
                          </div>
                        </div>
                      </div>

                      {activeOffer.status === 'Reserved' ? (
                        <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-start gap-2.5 text-xs text-amber-900">
                            <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                            <div>
                              <div className="font-semibold">
                                Confirmation Required Before Deadline
                              </div>
                              <div className="mt-0.5 font-mono-tabular">
                                Deadline:{' '}
                                {new Date(activeOffer.confirmationDeadline).toLocaleString()}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmModal({ allocation: activeOffer, decision: 'Accept' })
                              }
                              className="btn-3d rounded-lg bg-gradient-to-b from-blue-600 to-blue-700 px-4 py-2 text-xs font-semibold text-white hover:from-blue-700 hover:to-blue-800"
                            >
                              Accept Offer
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmModal({ allocation: activeOffer, decision: 'Decline' })
                              }
                              className="btn-3d-secondary rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Decline Offer
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs text-emerald-900">
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                            <span>
                              Confirmed on{' '}
                              {activeOffer.confirmedAt
                                ? new Date(activeOffer.confirmedAt).toLocaleString()
                                : ''}
                              . Present your student ID to the Hall Caretaker upon check-in.
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setTransferAllocId(activeOffer.id);
                                setTransferModalOpen(true);
                              }}
                              className="btn-3d-secondary rounded-lg border border-emerald-300 bg-white px-3 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-50"
                            >
                              Request Transfer
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setVacancyAllocId(activeOffer.id);
                                setVacancyModalOpen(true);
                              }}
                              className="btn-3d-secondary rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Request Early Vacancy
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-5">
                      {data.applications.some((a) => a.semesterId === activeSemester?.id) ? (
                        <div>
                          <div className="text-sm font-semibold text-slate-900">
                            Application Submitted for {activeSemester?.code}
                          </div>
                          <p className="mt-1 text-xs text-slate-600">
                            Status:{' '}
                            <span className="font-semibold text-blue-700">
                              {
                                data.applications.find((a) => a.semesterId === activeSemester?.id)
                                  ?.status
                              }
                            </span>
                            {data.waitingList[0]
                              ? ` · Waiting List Rank #${data.waitingList[0].rankPosition}`
                              : ''}
                          </p>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <div className="text-sm font-semibold text-slate-900">
                              No Active Bed Allocation Yet
                            </div>
                            <p className="mt-1 text-xs text-slate-600">
                              {activeSemester?.isWindowCurrentlyOpen
                                ? `Application window for ${activeSemester.name} is open.`
                                : 'No application window is currently open.'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSection('apply')}
                            className="btn-3d rounded-lg bg-gradient-to-b from-[#13325C] to-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:from-[#183E73] hover:to-[#10294D] shrink-0"
                          >
                            Apply for Accommodation
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* Compatible Halls Availability Summary */}
                <section className="surface-3d rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Eligible Halls &amp; Live Availability
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Filtered by your recorded gender policy ({data.student.gender})
                  </p>

                  <div className="mt-4 space-y-3">
                    {data.halls.map((hall) => (
                      <div
                        key={hall.id}
                        className="card-3d rounded-lg border border-slate-200 bg-slate-50/75 p-3.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900">
                            {hall.name} ({hall.code})
                          </span>
                          <span className="font-mono-tabular font-semibold text-blue-700">
                            {hall.availableBeds} / {hall.capacity} beds free
                          </span>
                        </div>
                        <p className="mt-1 text-slate-600">{hall.description}</p>
                        <div className="mt-1.5 text-[11px] text-slate-500">
                          Policy: {hall.genderPolicy} · Room types:{' '}
                          {hall.roomTypes?.join(', ') || 'Standard'}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* Current Applications Table */}
              <section className="surface-3d rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="font-display text-base font-bold text-slate-900">
                  My Applications
                </h3>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2.5 pr-4">Application ID</th>
                        <th className="py-2.5 pr-4">Semester</th>
                        <th className="py-2.5 pr-4">Preferred Hall</th>
                        <th className="py-2.5 pr-4">Room Type</th>
                        <th className="py-2.5 pr-4">Roommate Pref.</th>
                        <th className="py-2.5 pr-4">Eligibility</th>
                        <th className="py-2.5 pr-4 text-right">Score</th>
                        <th className="py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {data.applications.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-500">
                            No accommodation applications submitted yet.
                          </td>
                        </tr>
                      ) : (
                        data.applications.map((app) => (
                          <tr key={app.id} className="hover:bg-slate-50">
                            <td className="py-3 pr-4 font-mono-tabular font-semibold text-slate-900">
                              {app.applicationCode}
                            </td>
                            <td className="py-3 pr-4 text-slate-700">{app.semesterCode}</td>
                            <td className="py-3 pr-4 text-slate-700">{app.preferredHallName}</td>
                            <td className="py-3 pr-4 text-slate-700">{app.preferredRoomType}</td>
                            <td className="py-3 pr-4 font-mono-tabular text-slate-600">
                              {app.preferredRoommateRegNo || 'None'}
                            </td>
                            <td className="py-3 pr-4">
                              <span
                                className={`font-semibold ${
                                  app.eligibilityStatus === 'Eligible'
                                    ? 'text-emerald-700'
                                    : 'text-red-700'
                                }`}
                              >
                                {app.eligibilityStatus}
                              </span>
                            </td>
                            <td className="py-3 pr-4 text-right font-mono-tabular font-semibold text-slate-900">
                              {app.computedScore !== null ? `${app.computedScore}%` : 'Pending'}
                            </td>
                            <td className="py-3 font-semibold text-blue-700">{app.status}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}

          {section === 'clearance' && (
            <div className="space-y-6">
              {/* SIS Clearance Verification Status Banner */}
              <section className="surface-3d rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        data.student.feesCleared
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {data.student.feesCleared ? (
                        <ShieldCheck className="h-6 w-6" />
                      ) : (
                        <AlertCircle className="h-6 w-6" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                          Official Student Information System (SIS) Status
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-xs font-bold ${
                            data.student.feesCleared
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-900 border border-amber-300'
                          }`}
                        >
                          {data.student.feesCleared ? 'FEES CLEARED' : 'PENDING CLEARANCE HOLD'}
                        </span>
                      </div>
                      <h3 className="mt-1 font-display text-lg font-bold text-slate-900 heading-3d-hero">
                        {data.student.feesCleared
                          ? 'Hostel Accommodation Fees Cleared — Room Allocation Unrestricted'
                          : 'Accommodation Fee Clearance Hold Active — Submission Required'}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600">
                        {data.student.feesCleared
                          ? 'Your hostel accommodation payments have been verified and officially cleared by the Accommodation Office. Your eligibility for room allocation, room-swaps, and room check-in is in good standing.'
                          : 'Under Kisii University Accommodation Regulations, applicants must settle prescribed semester room rates via approved university payment channels and submit the bank slip/M-Pesa transaction reference for verification before room offers can be allocated.'}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <div className="text-xs text-slate-500">Academic Registration</div>
                    <div className="font-mono-tabular text-sm font-bold text-slate-900">
                      {data.student.registrationNumber}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      Year {data.student.yearOfStudy} · {data.student.programme}
                    </div>
                  </div>
                </div>
              </section>

              {/* Two-Column Grid: Upload Form + Prescribed Fee Schedule & Bank Accounts */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Upload Form (7 Cols) */}
                <section className="surface-3d rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h4 className="font-display text-base font-bold text-slate-900">
                        Upload Hostel Payment Slip / Receipt
                      </h4>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Submit your M-Pesa transaction code or bank deposit reference for officer clearance
                      </p>
                    </div>
                    <CreditCard className="h-5 w-5 text-blue-700 shrink-0" />
                  </div>

                  <form onSubmit={handleReceiptSubmit} className="mt-5 space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Transaction Reference Number *
                        </label>
                        <input
                          type="text"
                          required
                          value={receiptRef}
                          onChange={(e) => setReceiptRef(e.target.value.toUpperCase())}
                          placeholder="e.g. QJD72847LK or REF-KCB-9921"
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono-tabular uppercase text-slate-900 shadow-inner focus:border-blue-600 focus:outline-none"
                        />
                        <span className="text-[11px] text-slate-500">
                          Found on your M-Pesa SMS or stamped bank deposit voucher.
                        </span>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Payment Channel *
                        </label>
                        <select
                          required
                          value={receiptChannel}
                          onChange={(e) => setReceiptChannel(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-inner focus:border-blue-600 focus:outline-none"
                        >
                          <option value="M-Pesa Paybill 400222">M-Pesa Paybill 400222 (Account: Reg No)</option>
                          <option value="Kenya Commercial Bank (KCB)">Kenya Commercial Bank - KCB Kisii Branch</option>
                          <option value="Co-operative Bank of Kenya">Co-operative Bank - Kisii Branch</option>
                          <option value="Equity Bank Collection">Equity Bank - Collection Account</option>
                          <option value="Direct University Cashier">Kisii University Finance Cashier Office</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Amount Paid (KES) *
                      </label>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          required
                          value={receiptAmount}
                          onChange={(e) =>
                            setReceiptAmount(e.target.value === '' ? '' : Number(e.target.value))
                          }
                          placeholder="e.g. 8000"
                          className="w-44 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono-tabular font-bold text-slate-900 shadow-inner focus:border-blue-600 focus:outline-none"
                        />
                        <span className="text-xs text-slate-500">Quick Fill:</span>
                        <button
                          type="button"
                          onClick={() => setReceiptAmount(6500)}
                          className="btn-3d-secondary rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          KES 6,500 (Shared)
                        </button>
                        <button
                          type="button"
                          onClick={() => setReceiptAmount(8000)}
                          className="btn-3d-secondary rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          KES 8,000 (Double)
                        </button>
                        <button
                          type="button"
                          onClick={() => setReceiptAmount(12000)}
                          className="btn-3d-secondary rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          KES 12,000 (Single)
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Payment Date *
                        </label>
                        <input
                          type="date"
                          required
                          value={receiptDate}
                          onChange={(e) => setReceiptDate(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-inner focus:border-blue-600 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Applicable Semester Window *
                        </label>
                        <select
                          required
                          value={receiptSemesterId}
                          onChange={(e) => setReceiptSemesterId(Number(e.target.value))}
                          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-inner focus:border-blue-600 focus:outline-none"
                        >
                          {data.semesters.map((sem) => (
                            <option key={sem.id} value={sem.id}>
                              {sem.name} ({sem.code})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Attach Bank Slip / Payment Voucher Image (Optional, Recommended)
                      </label>
                      <div className="mt-1.5 flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50/60 p-4 text-center hover:bg-slate-50">
                        {receiptImageBase64 ? (
                          <div className="flex flex-col items-center gap-2">
                            <img
                              src={receiptImageBase64}
                              alt="Receipt slip preview"
                              className="max-h-36 rounded border border-slate-200 object-contain shadow-sm"
                            />
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-emerald-700">
                                Slip attached successfully
                              </span>
                              <button
                                type="button"
                                onClick={() => setReceiptImageBase64(null)}
                                className="text-xs text-red-600 underline hover:text-red-800"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <UploadCloud className="h-8 w-8 text-slate-400" />
                            <p className="mt-1 text-xs text-slate-600">
                              Click to browse or drag and drop your slip screenshot / photo (PNG, JPG, PDF)
                            </p>
                            <label className="btn-3d-secondary mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                              <span>Browse Image File</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={handleReceiptFileChange}
                                className="hidden"
                              />
                            </label>
                          </>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Student Remarks / Payment Notes (Optional)
                      </label>
                      <input
                        type="text"
                        value={receiptRemarks}
                        onChange={(e) => setReceiptRemarks(e.target.value)}
                        placeholder="e.g. Paid full room fee for semester 1 allocation"
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 shadow-inner focus:border-blue-600 focus:outline-none"
                      />
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={submittingReceipt}
                        className="btn-3d w-full rounded-lg bg-gradient-to-b from-[#13325C] to-[#0B1F3A] py-2.5 text-xs font-bold text-white shadow-md hover:from-[#183E73] hover:to-[#10294D] disabled:opacity-60"
                      >
                        {submittingReceipt ? 'Submitting Receipt...' : 'Submit Payment Receipt for Verification'}
                      </button>
                    </div>
                  </form>
                </section>

                {/* Official Guidelines & Bank Accounts (5 Cols) */}
                <section className="space-y-4 lg:col-span-5">
                  {/* Approved Bank Accounts Card */}
                  <div className="surface-3d rounded-xl border border-slate-200 bg-white p-5">
                    <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
                      <Building className="h-4 w-4 text-blue-700" />
                      <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-900">
                        Approved University Payment Accounts
                      </h4>
                    </div>

                    <div className="mt-3 space-y-3 text-xs">
                      {/* M-Pesa Paybill */}
                      <div className="card-3d rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-emerald-950">M-Pesa Paybill (Safaricom)</span>
                          <span className="rounded bg-emerald-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            Instant
                          </span>
                        </div>
                        <div className="mt-1.5 space-y-0.5 text-slate-700">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Business No:</span>
                            <span className="font-mono-tabular font-bold text-slate-900">400222</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Account No:</span>
                            <span className="font-mono-tabular font-bold text-slate-900">
                              {data.student.registrationNumber}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* KCB */}
                      <div className="card-3d rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <div className="font-bold text-slate-900">Kenya Commercial Bank (KCB)</div>
                        <div className="mt-1 space-y-0.5 text-slate-700">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Account No:</span>
                            <span className="font-mono-tabular font-bold text-slate-900">1109755359</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Account Name:</span>
                            <span className="font-semibold text-slate-800">Kisii University Collection</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Branch:</span>
                            <span>Kisii Main Branch</span>
                          </div>
                        </div>
                      </div>

                      {/* Co-op Bank */}
                      <div className="card-3d rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <div className="font-bold text-slate-900">Co-operative Bank of Kenya</div>
                        <div className="mt-1 space-y-0.5 text-slate-700">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Account No:</span>
                            <span className="font-mono-tabular font-bold text-slate-900">01129012345600</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Account Name:</span>
                            <span className="font-semibold text-slate-800">Kisii University Accommodation</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Branch:</span>
                            <span>Kisii Branch</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Prescribed Accommodation Fee Schedule */}
                  <div className="surface-3d rounded-xl border border-slate-200 bg-white p-5">
                    <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2.5">
                      Prescribed Semester Accommodation Rates
                    </h4>
                    <div className="mt-3 divide-y divide-slate-100 text-xs">
                      <div className="flex items-center justify-between py-2">
                        <div>
                          <div className="font-bold text-slate-900">Single Room (1 Bed)</div>
                          <div className="text-[11px] text-slate-500">Private exclusive study room</div>
                        </div>
                        <div className="font-mono-tabular font-bold text-blue-800">KES 12,000</div>
                      </div>
                      <div className="flex items-center justify-between py-2">
                        <div>
                          <div className="font-bold text-slate-900">Double Room (2 Beds)</div>
                          <div className="text-[11px] text-slate-500">Shared two-occupant suite</div>
                        </div>
                        <div className="font-mono-tabular font-bold text-blue-800">KES 8,000</div>
                      </div>
                      <div className="flex items-center justify-between py-2">
                        <div>
                          <div className="font-bold text-slate-900">Shared Room (Quad, 4 Beds)</div>
                          <div className="text-[11px] text-slate-500">Subsidized university hostel bed</div>
                        </div>
                        <div className="font-mono-tabular font-bold text-blue-800">KES 6,500</div>
                      </div>
                    </div>
                    <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600">
                      <strong>Verification Policy:</strong> Receipts submitted online are reviewed by the Accommodation Office within 24 operational hours. Retain your original bank voucher for physical hall check-in verification.
                    </div>
                  </div>
                </section>
              </div>

              {/* Receipts History & Status Viewer Table */}
              <section className="surface-3d rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h4 className="font-display text-base font-bold text-slate-900">
                      Payment Receipts History &amp; Clearance Audit
                    </h4>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Track verification decisions, view submitted deposit slips, and generate accommodation vouchers
                    </p>
                  </div>
                  <div className="text-xs font-semibold text-slate-600">
                    Total Uploaded:{' '}
                    <span className="font-mono-tabular font-bold text-slate-900">
                      {data.feeReceipts?.length ?? 0}
                    </span>
                  </div>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2.5 pr-4">Receipt Code</th>
                        <th className="py-2.5 pr-4">Transaction Ref</th>
                        <th className="py-2.5 pr-4">Payment Channel</th>
                        <th className="py-2.5 pr-4 text-right">Amount Paid</th>
                        <th className="py-2.5 pr-4">Payment Date</th>
                        <th className="py-2.5 pr-4">Semester</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 pr-4">Officer Remarks</th>
                        <th className="py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {!data.feeReceipts || data.feeReceipts.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-8 text-center text-slate-500">
                            No payment receipts submitted yet. Use the form above to submit your bank deposit slip or M-Pesa reference.
                          </td>
                        </tr>
                      ) : (
                        data.feeReceipts.map((rcp) => (
                          <tr key={rcp.id} className="hover:bg-slate-50/70">
                            <td className="py-3 pr-4 font-mono-tabular font-bold text-slate-900">
                              {rcp.receiptCode}
                            </td>
                            <td className="py-3 pr-4 font-mono-tabular font-semibold text-slate-800">
                              {rcp.transactionReference}
                            </td>
                            <td className="py-3 pr-4 text-slate-700">{rcp.paymentChannel}</td>
                            <td className="py-3 pr-4 text-right font-mono-tabular font-bold text-slate-900">
                              KES {rcp.amountPaid.toLocaleString()}
                            </td>
                            <td className="py-3 pr-4 font-mono-tabular text-slate-600">
                              {rcp.paymentDate}
                            </td>
                            <td className="py-3 pr-4 text-slate-700">{rcp.semesterCode || '-'}</td>
                            <td className="py-3 pr-4">
                              <span
                                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-bold ${
                                  rcp.status === 'Verified'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : rcp.status === 'Rejected'
                                      ? 'bg-red-100 text-red-800'
                                      : 'bg-amber-100 text-amber-900'
                                }`}
                              >
                                {rcp.status === 'Verified' && <CheckCircle2 className="h-3 w-3" />}
                                {rcp.status === 'Rejected' && <X className="h-3 w-3" />}
                                {rcp.status === 'Under Review' && <CalendarClock className="h-3 w-3" />}
                                {rcp.status}
                              </span>
                            </td>
                            <td className="py-3 pr-4 text-slate-600 max-w-xs truncate">
                              {rcp.officerNotes || rcp.remarks || '-'}
                            </td>
                            <td className="py-3 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setPreviewReceiptModal(rcp)}
                                  className="btn-3d-secondary inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                                  title="View Receipt Slip"
                                >
                                  <Eye className="h-3 w-3" />
                                  <span>Slip</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {section === 'apply' && (
            <section className="surface-3d rounded-xl border border-slate-200 bg-white p-6 max-w-2xl">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Submit Semester Accommodation Application
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                One application per semester is permitted. Straight-line home distance (
                <span className="font-mono-tabular font-semibold">{data.student.distanceKm} km</span>)
                is recorded automatically from your home sub-county.
              </p>

              <form onSubmit={handleApplicationSubmit} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Application Window / Semester
                  </label>
                  <select
                    required
                    value={selectedSemesterId}
                    onChange={(e) => setSelectedSemesterId(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
                  >
                    {data.semesters.map((sem) => (
                      <option key={sem.id} value={sem.id}>
                        {sem.name} ({sem.isWindowCurrentlyOpen ? 'Window Open' : 'Closed'})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Preferred Hall ({data.student.gender} Policy Compatible)
                    </label>
                    <select
                      required
                      value={preferredHallId}
                      onChange={(e) => setPreferredHallId(Number(e.target.value))}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
                    >
                      {data.halls.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name} ({h.genderPolicy} · {h.availableBeds} beds free)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Preferred Room Type
                    </label>
                    <select
                      required
                      value={preferredRoomType}
                      onChange={(e) =>
                        setPreferredRoomType(e.target.value as 'Single' | 'Double' | 'Shared')
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
                    >
                      <option value="Single">Single (Capacity: 1)</option>
                      <option value="Double">Double (Capacity: 2)</option>
                      <option value="Shared">Shared (Capacity: 4)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Preferred Roommate Registration Number (Optional)
                  </label>
                  <input
                    type="text"
                    value={preferredRoommateRegNo}
                    onChange={(e) => setPreferredRoommateRegNo(e.target.value)}
                    placeholder="e.g. KSU/EDU/0118/2023"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Roommate requests are preferences only and are honoured when mutual, eligible,
                    and hall/room capacity permits.
                  </p>
                </div>

                {(!data.student.feesCleared || !data.student.conductCleared) && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    Notice: Your SIS clearance currently shows a hold (
                    {!data.student.feesCleared ? 'Fees Clearance Pending' : 'Conduct Hold'}). You
                    may submit an application, but it will remain ineligible for allocation until
                    cleared.
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-3d rounded-lg bg-gradient-to-b from-[#13325C] to-[#0B1F3A] px-5 py-2.5 text-sm font-semibold text-white hover:from-[#183E73] hover:to-[#10294D] disabled:opacity-60"
                  >
                    {submitting ? 'Submitting...' : 'Submit Accommodation Application'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {section === 'requests' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Transfer &amp; Early Vacancy Requests
                  </h3>
                  <p className="text-xs text-slate-500">
                    Available for students with a confirmed active allocation
                  </p>
                </div>
                {confirmedAllocations.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTransferAllocId(confirmedAllocations[0].id);
                        setTransferModalOpen(true);
                      }}
                      className="btn-3d inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#13325C] to-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white"
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" />
                      New Transfer Request
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setVacancyAllocId(confirmedAllocations[0].id);
                        setVacancyModalOpen(true);
                      }}
                      className="btn-3d-secondary inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <DoorOpen className="h-3.5 w-3.5" />
                      New Early Vacancy
                    </button>
                  </div>
                )}
              </div>

              <section className="surface-3d rounded-xl border border-slate-200 bg-white p-5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  Room Transfer Requests
                </h4>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-4">Request ID</th>
                        <th className="py-2 pr-4">Destination Hall</th>
                        <th className="py-2 pr-4">Category</th>
                        <th className="py-2 pr-4">Reason</th>
                        <th className="py-2 pr-4">Decision</th>
                        <th className="py-2">Officer Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.transfers.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-500">
                            No transfer requests submitted.
                          </td>
                        </tr>
                      ) : (
                        data.transfers.map((tr) => (
                          <tr key={tr.id}>
                            <td className="py-3 pr-4 font-mono-tabular font-semibold">{tr.requestCode}</td>
                            <td className="py-3 pr-4">{tr.preferredHallName} ({tr.preferredRoomType})</td>
                            <td className="py-3 pr-4">{tr.reasonCategory}</td>
                            <td className="py-3 pr-4 max-w-xs truncate">{tr.reason}</td>
                            <td className="py-3 pr-4 font-semibold text-blue-700">{tr.decision}</td>
                            <td className="py-3 text-slate-600">{tr.officerNotes || '-'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="surface-3d rounded-xl border border-slate-200 bg-white p-5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  Early Vacancy Requests
                </h4>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-4">Request ID</th>
                        <th className="py-2 pr-4">Target Vacate Date</th>
                        <th className="py-2 pr-4">Reason</th>
                        <th className="py-2 pr-4">Verification Status</th>
                        <th className="py-2">Officer Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.vacancies.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-500">
                            No early vacancy requests submitted.
                          </td>
                        </tr>
                      ) : (
                        data.vacancies.map((v) => (
                          <tr key={v.id}>
                            <td className="py-3 pr-4 font-mono-tabular font-semibold">{v.requestCode}</td>
                            <td className="py-3 pr-4 font-mono-tabular">{v.requestedVacateDate}</td>
                            <td className="py-3 pr-4">{v.reason}</td>
                            <td className="py-3 pr-4 font-semibold text-blue-700">{v.status}</td>
                            <td className="py-3 text-slate-600">{v.officerNotes || 'Awaiting verification'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {section === 'history' && (
            <section className="surface-3d rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="font-display text-base font-bold text-slate-900">
                Accommodation Allocation History
              </h3>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 pr-4">Allocation ID</th>
                      <th className="py-2.5 pr-4">Semester</th>
                      <th className="py-2.5 pr-4">Hall</th>
                      <th className="py-2.5 pr-4">Room &amp; Bed</th>
                      <th className="py-2.5 pr-4 text-right">Score</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5">Allocated On</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.allocations.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-500">
                          No historical or current allocations found.
                        </td>
                      </tr>
                    ) : (
                      data.allocations.map((alloc) => (
                        <tr key={alloc.id}>
                          <td className="py-3 pr-4 font-mono-tabular font-semibold text-slate-900">
                            {alloc.allocationCode}
                          </td>
                          <td className="py-3 pr-4">{alloc.semesterCode}</td>
                          <td className="py-3 pr-4">{alloc.hallName}</td>
                          <td className="py-3 pr-4 font-mono-tabular">
                            {alloc.roomNumber} · {alloc.bedSpace}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono-tabular">
                            {alloc.allocationScore}%
                          </td>
                          <td className="py-3 pr-4 font-semibold text-blue-700">{alloc.status}</td>
                          <td className="py-3 font-mono-tabular text-slate-600">
                            {new Date(alloc.allocatedAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Confirmation Dialog for Accepting/Declining Allocation */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="surface-3d w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="font-display text-lg font-bold text-slate-900">
              {confirmModal.decision === 'Accept'
                ? 'Confirm Bed Space Reservation'
                : 'Decline Bed Space Offer'}
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              {confirmModal.decision === 'Accept'
                ? `Accepting reserves ${confirmModal.allocation.hallName}, Room ${confirmModal.allocation.roomNumber} (${confirmModal.allocation.bedSpace}) as Confirmed for the semester.`
                : `Declining immediately releases ${confirmModal.allocation.hallName}, Room ${confirmModal.allocation.roomNumber} (${confirmModal.allocation.bedSpace}) to the next eligible waiting-list student.`}
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="btn-3d-secondary rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleRespondToOffer()}
                className={`btn-3d rounded-lg px-4 py-2 text-xs font-semibold text-white ${
                  confirmModal.decision === 'Accept'
                    ? 'bg-gradient-to-b from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800'
                    : 'bg-gradient-to-b from-red-600 to-red-700 hover:from-red-700 hover:to-red-800'
                }`}
              >
                {submitting
                  ? 'Saving...'
                  : confirmModal.decision === 'Accept'
                    ? 'Confirm Acceptance'
                    : 'Confirm Decline'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transfer Request Modal */}
      {transferModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="surface-3d w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Request Room Transfer
              </h3>
              <button
                type="button"
                onClick={() => setTransferModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleTransferSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Preferred Destination Hall
                  </label>
                  <select
                    value={transferHallId}
                    onChange={(e) => setTransferHallId(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {data?.halls.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name} ({h.availableBeds} beds free)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Preferred Room Type
                  </label>
                  <select
                    value={transferRoomType}
                    onChange={(e) =>
                      setTransferRoomType(e.target.value as 'Single' | 'Double' | 'Shared')
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="Single">Single</option>
                    <option value="Double">Double</option>
                    <option value="Shared">Shared</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Reason Category
                </label>
                <select
                  value={transferCategory}
                  onChange={(e) => setTransferCategory(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="General Preference">General Preference</option>
                  <option value="Accessibility">Accessibility / Medical Accommodation</option>
                  <option value="Safety">Personal Safety</option>
                  <option value="Room Repair">Room Repair / Condition</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Detailed Justification
                </label>
                <textarea
                  required
                  minLength={10}
                  rows={3}
                  value={transferReason}
                  onChange={(e) => setTransferReason(e.target.value)}
                  placeholder="Describe why you are requesting a transfer..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setTransferModalOpen(false)}
                  className="btn-3d-secondary rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-3d rounded-lg bg-gradient-to-b from-[#13325C] to-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white"
                >
                  {submitting ? 'Submitting...' : 'Submit Transfer Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Early Vacancy Modal */}
      {vacancyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="surface-3d w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Submit Early Vacancy Notice
              </h3>
              <button
                type="button"
                onClick={() => setVacancyModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleVacancySubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Intended Vacate Date
                </label>
                <input
                  type="date"
                  required
                  value={vacateDate}
                  onChange={(e) => setVacateDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Reason for Early Vacancy
                </label>
                <textarea
                  required
                  minLength={8}
                  rows={3}
                  value={vacateReason}
                  onChange={(e) => setVacateReason(e.target.value)}
                  placeholder="e.g. Academic leave, industrial attachment, or relocation..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setVacancyModalOpen(false)}
                  className="btn-3d-secondary rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-3d rounded-lg bg-gradient-to-b from-[#13325C] to-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white"
                >
                  {submitting ? 'Submitting...' : 'Submit Vacancy Notice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payment Receipt / Voucher Preview Modal */}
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
                    Hostel Accommodation Payment Voucher
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Kisii University Accommodation Finance Clearance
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
                  <div className="text-slate-500">Receipt Voucher Code</div>
                  <div className="font-mono-tabular font-bold text-slate-900">
                    {previewReceiptModal.receiptCode}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Transaction Reference</div>
                  <div className="font-mono-tabular font-bold text-slate-900">
                    {previewReceiptModal.transactionReference}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Student Name</div>
                  <div className="font-semibold text-slate-800">{profile.user.fullName}</div>
                </div>
                <div>
                  <div className="text-slate-500">Registration Number</div>
                  <div className="font-mono-tabular font-semibold text-slate-800">
                    {data?.student.registrationNumber}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Payment Channel</div>
                  <div className="text-slate-800">{previewReceiptModal.paymentChannel}</div>
                </div>
                <div>
                  <div className="text-slate-500">Amount Paid</div>
                  <div className="font-mono-tabular font-bold text-blue-800">
                    KES {previewReceiptModal.amountPaid.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Payment Date</div>
                  <div className="font-mono-tabular">{previewReceiptModal.paymentDate}</div>
                </div>
                <div>
                  <div className="text-slate-500">Verification Status</div>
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

              {previewReceiptModal.officerNotes && (
                <div className="rounded-lg border border-slate-200 bg-white p-3 text-slate-700">
                  <strong>Accommodation Officer Note:</strong> {previewReceiptModal.officerNotes}
                </div>
              )}

              {previewReceiptModal.receiptImageRef ? (
                <div>
                  <div className="font-semibold text-slate-700 mb-1">Attached Bank Slip / Screenshot:</div>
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
                  No physical slip image was attached during submission. Transaction reference was entered directly.
                </div>
              )}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-3d-secondary inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Voucher</span>
              </button>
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
      )}
    </PortalShell>
  );
};
