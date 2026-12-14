import React, { useEffect, useState } from 'react';
import { Building, ClipboardCheck, AlertTriangle, Plus, Search, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type {
  AuthMeResponse,
  DamageRecordItem,
  HallRecord,
  InspectionRecord,
  RoomRecord,
  SemesterRecord,
} from '../types/portal.ts';
import { PortalShell, type NavSectionItem } from './PortalShell.tsx';

interface CaretakerDashboardPayload {
  activeSemester: SemesterRecord | null;
  halls: HallRecord[];
  rooms: RoomRecord[];
  inspections: InspectionRecord[];
  damages: DamageRecordItem[];
}

interface CaretakerDashboardProps {
  profile: AuthMeResponse;
  onRefreshProfile: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

const CARETAKER_NAV: NavSectionItem[] = [
  { id: 'rooms', label: 'Assigned Halls & Occupancy', icon: Building },
  { id: 'inspections', label: 'Inspection History', icon: ClipboardCheck },
  { id: 'damages', label: 'Damage Observations', icon: AlertTriangle },
];

export const CaretakerDashboard: React.FC<CaretakerDashboardProps> = ({
  profile,
  onRefreshProfile,
  onSignOut,
}) => {
  const [section, setSection] = useState('rooms');
  const [data, setData] = useState<CaretakerDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Inspection Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [roomId, setRoomId] = useState<number | ''>('');
  const [inspectionType, setInspectionType] = useState('Routine');
  const [conditionRating, setConditionRating] = useState<'Good' | 'Fair' | 'Poor' | 'Damaged'>('Good');
  const [maintenanceStatus, setMaintenanceStatus] = useState('None Required');
  const [notes, setNotes] = useState('');
  const [damageObservations, setDamageObservations] = useState('');
  const [damageSeverity, setDamageSeverity] = useState<'Minor' | 'Moderate' | 'Severe'>('Moderate');
  const [responsibleAllocationId, setResponsibleAllocationId] = useState<number | ''>('');
  const [evidenceRef, setEvidenceRef] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<CaretakerDashboardPayload>('/api/caretaker/dashboard');
      setData(res);
      if (res.rooms[0] && !roomId) {
        setRoomId(res.rooms[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load caretaker portal.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleEvidenceFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 350000) {
      setError('Inspection evidence image must be under 350 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setEvidenceRef(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleRecordInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/caretaker/inspections', {
        method: 'POST',
        body: JSON.stringify({
          roomId,
          inspectionType,
          conditionRating,
          maintenanceStatus,
          notes,
          damageObservations: damageObservations.trim() || undefined,
          damageSeverity,
          responsibleAllocationId: responsibleAllocationId || undefined,
          evidenceRef: evidenceRef || undefined,
        }),
      });
      setSuccess('Room condition inspection saved and room status updated.');
      setModalOpen(false);
      setNotes('');
      setDamageObservations('');
      setEvidenceRef('');
      setResponsibleAllocationId('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record inspection.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedRoomObj = data?.rooms.find((r) => r.id === Number(roomId));
  const filteredRooms =
    data?.rooms.filter((r) => {
      const q = search.toLowerCase();
      return (
        r.roomNumber.toLowerCase().includes(q) ||
        (r.hallName ?? '').toLowerCase().includes(q) ||
        r.conditionRating.toLowerCase().includes(q)
      );
    }) ?? [];

  return (
    <PortalShell
      profile={profile}
      navItems={CARETAKER_NAV}
      activeSection={section}
      onSelectSection={setSection}
      onMarkNotificationRead={async (id) => {
        await apiFetch(`/api/notifications/${id}/read`, { method: 'POST' });
        await onRefreshProfile();
      }}
      onSignOut={onSignOut}
      semesterLabel={data?.activeSemester?.code ?? null}
    >
      {error && (
        <div
          role="alert"
          className="mb-5 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {success && (
        <div className="mb-5 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <span>{success}</span>
          <button type="button" onClick={() => setSuccess(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {loading || !data ? (
        <div className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ) : (
        <div className="space-y-6">
          {/* Assigned Halls Strip */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-3">
              {data.halls.map((h) => (
                <div key={h.id} className="card-3d rounded-xl border border-slate-200 bg-white px-4 py-3">
                  <div className="text-xs text-slate-500">Assigned Hall · {h.genderPolicy}</div>
                  <div className="font-display text-sm font-bold text-slate-900 heading-3d-hero">
                    {h.name} ({h.code})
                  </div>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="btn-3d inline-flex items-center gap-2 rounded-lg bg-gradient-to-b from-[#13325C] to-[#0B1F3A] px-4 py-2.5 text-xs font-semibold text-white hover:from-[#183E73] hover:to-[#10294D] shrink-0"
            >
              <Plus className="h-4 w-4" />
              Record Room Inspection
            </button>
          </div>

          {section === 'rooms' && (
            <section className="surface-3d rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Assigned Rooms &amp; Current Occupancy
                  </h2>
                  <p className="text-xs text-slate-500">
                    Inspect room readiness, occupancy, and condition ratings
                  </p>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter rooms..."
                    className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 pr-4">Room</th>
                      <th className="py-2.5 pr-4">Hall</th>
                      <th className="py-2.5 pr-4">Type</th>
                      <th className="py-2.5 pr-4">Service Status</th>
                      <th className="py-2.5 pr-4">Condition</th>
                      <th className="py-2.5 pr-4">Current Occupants</th>
                      <th className="py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRooms.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="py-3 pr-4 font-mono-tabular font-semibold text-slate-900">
                          {r.roomNumber}
                        </td>
                        <td className="py-3 pr-4">{r.hallName}</td>
                        <td className="py-3 pr-4">
                          {r.roomType} ({r.capacity} beds)
                        </td>
                        <td className="py-3 pr-4">
                          <span
                            className={`font-semibold ${
                              r.serviceStatus === 'In Service' ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {r.serviceStatus}
                          </span>
                        </td>
                        <td className="py-3 pr-4 font-semibold">{r.conditionRating}</td>
                        <td className="py-3 pr-4">
                          {r.occupants && r.occupants.length > 0 ? (
                            <div className="space-y-0.5">
                              {r.occupants.map((occ) => (
                                <div key={occ.allocationCode}>
                                  {occ.bedSpace}: {occ.studentName} ({occ.registrationNumber}) ·{' '}
                                  <span className="text-blue-700">{occ.status}</span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-400">Vacant</span>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setRoomId(r.id);
                              setConditionRating(r.conditionRating);
                              setModalOpen(true);
                            }}
                            className="font-semibold text-blue-700 hover:underline"
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {section === 'inspections' && (
            <section className="surface-3d rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-display text-base font-bold text-slate-900">
                Room Condition Inspection History
              </h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 pr-4">Inspection ID</th>
                      <th className="py-2.5 pr-4">Room</th>
                      <th className="py-2.5 pr-4">Type</th>
                      <th className="py-2.5 pr-4">Condition</th>
                      <th className="py-2.5 pr-4">Maintenance</th>
                      <th className="py-2.5 pr-4">Notes &amp; Evidence</th>
                      <th className="py-2.5">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.inspections.map((insp) => (
                      <tr key={insp.id}>
                        <td className="py-3 pr-4 font-mono-tabular font-semibold">
                          {insp.inspectionCode}
                        </td>
                        <td className="py-3 pr-4">
                          {insp.hallName} · {insp.roomNumber}
                        </td>
                        <td className="py-3 pr-4">{insp.inspectionType}</td>
                        <td className="py-3 pr-4 font-semibold">{insp.conditionRating}</td>
                        <td className="py-3 pr-4">{insp.maintenanceStatus}</td>
                        <td className="py-3 pr-4 max-w-xs">
                          <div>{insp.notes}</div>
                          {insp.evidenceRef && (
                            <img
                              src={insp.evidenceRef}
                              alt="Inspection evidence"
                              className="mt-2 h-14 w-20 rounded-md border border-slate-200 object-cover"
                            />
                          )}
                        </td>
                        <td className="py-3 font-mono-tabular text-slate-600">
                          {new Date(insp.inspectedAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {section === 'damages' && (
            <section className="surface-3d rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-display text-base font-bold text-slate-900">
                Recorded Damage Observations
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Linked to room inspections and responsible allocations for officer &amp; finance
                review (no financial charges are generated in this system).
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 pr-4">Damage ID</th>
                      <th className="py-2.5 pr-4">Room</th>
                      <th className="py-2.5 pr-4">Severity</th>
                      <th className="py-2.5 pr-4">Description</th>
                      <th className="py-2.5 pr-4">Finance Export</th>
                      <th className="py-2.5">Recorded On</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.damages.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-500">
                          No room damage records logged for your assigned halls.
                        </td>
                      </tr>
                    ) : (
                      data.damages.map((d) => (
                        <tr key={d.id}>
                          <td className="py-3 pr-4 font-mono-tabular font-semibold">{d.damageCode}</td>
                          <td className="py-3 pr-4">
                            {d.hallName} · {d.roomNumber}
                          </td>
                          <td className="py-3 pr-4 font-semibold text-red-700">{d.severity}</td>
                          <td className="py-3 pr-4">{d.description}</td>
                          <td className="py-3 pr-4">
                            {d.exportedToFinance ? 'Exported' : 'Pending Review'}
                          </td>
                          <td className="py-3 font-mono-tabular text-slate-600">
                            {new Date(d.recordedAt).toLocaleDateString()}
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

      {/* Record Inspection Modal */}
      {modalOpen && data && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="surface-3d max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Record Room Condition Inspection
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRecordInspection} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Room</label>
                  <select
                    required
                    value={roomId}
                    onChange={(e) => setRoomId(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {data.rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.roomNumber} ({r.hallName})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Inspection Type
                  </label>
                  <select
                    value={inspectionType}
                    onChange={(e) => setInspectionType(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="Pre-Occupation">Pre-Occupation Readiness</option>
                    <option value="Vacate">Student Vacate Inspection</option>
                    <option value="End-of-Semester">End-of-Semester</option>
                    <option value="Routine">Routine Check</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Condition Rating
                  </label>
                  <select
                    value={conditionRating}
                    onChange={(e) =>
                      setConditionRating(
                        e.target.value as 'Good' | 'Fair' | 'Poor' | 'Damaged',
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="Good">Good</option>
                    <option value="Fair">Fair</option>
                    <option value="Poor">Poor</option>
                    <option value="Damaged">Damaged</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Maintenance Status
                  </label>
                  <select
                    value={maintenanceStatus}
                    onChange={(e) => setMaintenanceStatus(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="None Required">None Required</option>
                    <option value="Minor Attention">Minor Attention</option>
                    <option value="Requires Out-of-Service">Requires Out-of-Service Review</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Inspection Notes
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Describe fixtures, furniture, locks, and cleanliness..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {(conditionRating === 'Poor' || conditionRating === 'Damaged') && (
                <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/70 p-3.5">
                  <div className="text-xs font-semibold text-amber-900">
                    Damage Record Linkage
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Damage Observations
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={damageObservations}
                      onChange={(e) => setDamageObservations(e.target.value)}
                      placeholder="Specific damage details for officer & finance review..."
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Severity
                      </label>
                      <select
                        value={damageSeverity}
                        onChange={(e) =>
                          setDamageSeverity(e.target.value as 'Minor' | 'Moderate' | 'Severe')
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="Minor">Minor</option>
                        <option value="Moderate">Moderate</option>
                        <option value="Severe">Severe</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Responsible Allocation (Optional)
                      </label>
                      <select
                        value={responsibleAllocationId}
                        onChange={(e) =>
                          setResponsibleAllocationId(
                            e.target.value ? Number(e.target.value) : '',
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="">General / Unattributed</option>
                        {selectedRoomObj?.occupants?.map((occ) => (
                          <option key={occ.allocationId} value={occ.allocationId}>
                            {occ.allocationCode} · {occ.studentName}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Attach Supporting Evidence Image (Optional, max 350 KB)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleEvidenceFile}
                  className="mt-1 block w-full text-xs text-slate-600"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="btn-3d-secondary rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-3d rounded-lg bg-gradient-to-b from-[#13325C] to-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white"
                >
                  {submitting ? 'Saving...' : 'Save Inspection Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PortalShell>
  );
};
