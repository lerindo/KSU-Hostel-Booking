import React from 'react';
import type { OfficerDashboardPayload } from '../types/portal.ts';

interface AnalyticsChartsProps {
  analytics: OfficerDashboardPayload['analytics'];
}

export const AnalyticsCharts: React.FC<AnalyticsChartsProps> = ({ analytics }) => {
  const maxTrendValue = Math.max(
    1,
    ...analytics.applicationTrendsBySemester.flatMap((t) => [t.applications, t.confirmed]),
  );
  const totalRoomConditions = Math.max(
    1,
    analytics.roomConditionDistribution.reduce((s, r) => s + r.count, 0),
  );
  const totalAllocDist = Math.max(
    1,
    analytics.allocationStatusDistribution.reduce((s, a) => s + a.count, 0),
  );

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      {/* 1. Occupancy & Availability by Hall */}
      <section className="surface-3d rounded-xl border border-slate-200/85 bg-white/92 backdrop-blur-md p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Occupancy &amp; Availability by Hall
            </h3>
            <p className="text-xs text-slate-500">
              Confirmed beds vs reserved unconfirmed holds vs remaining capacity
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#0B1F3A]" /> Confirmed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-blue-500" /> Reserved
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-slate-200" /> Available
            </span>
          </div>
        </div>

        <div className="space-y-4">
          {analytics.occupancyByHall.map((hall) => {
            const cap = Math.max(1, hall.capacity);
            const confPct = (hall.confirmed / cap) * 100;
            const resPct = (hall.reserved / cap) * 100;
            const availPct = Math.max(0, 100 - confPct - resPct);
            return (
              <div key={hall.hallId} className="space-y-1.5">
                <div className="flex items-baseline justify-between text-sm">
                  <div className="font-medium text-slate-900">
                    {hall.hallName}{' '}
                    <span className="text-xs font-normal text-slate-500">
                      · {hall.genderPolicy}
                    </span>
                  </div>
                  <div className="font-mono-tabular text-xs text-slate-600">
                    {hall.confirmed} confirmed · {hall.reserved} reserved · {hall.available} free /{' '}
                    {hall.capacity} beds ({hall.occupancyRate}%)
                  </div>
                </div>
                <div className="flex h-3.5 w-full overflow-hidden rounded-md bg-slate-200/80 shadow-inner">
                  <div
                    style={{ width: `${confPct}%` }}
                    className="bar-3d bg-gradient-to-b from-[#163B6E] to-[#0B1F3A] transition-all"
                    title={`Confirmed: ${hall.confirmed}`}
                  />
                  <div
                    style={{ width: `${resPct}%` }}
                    className="bar-3d bg-gradient-to-b from-blue-400 to-blue-600 transition-all"
                    title={`Reserved: ${hall.reserved}`}
                  />
                  <div
                    style={{ width: `${availPct}%` }}
                    className="bg-slate-200/80 transition-all"
                    title={`Available: ${hall.available}`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Application Trends by Semester */}
      <section className="surface-3d rounded-xl border border-slate-200/85 bg-white/92 backdrop-blur-md p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Application &amp; Allocation Trends by Semester
            </h3>
            <p className="text-xs text-slate-500">
              Total applications submitted compared with confirmed bed allocations
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-blue-600" /> Applications
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" /> Confirmed
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 pt-2">
          {analytics.applicationTrendsBySemester.map((sem) => {
            const appHeight = Math.round((sem.applications / maxTrendValue) * 120);
            const confHeight = Math.round((sem.confirmed / maxTrendValue) * 120);
            return (
              <div
                key={sem.semesterCode}
                className="card-3d flex flex-col justify-end rounded-lg border border-slate-200/80 bg-slate-50/85 p-4"
              >
                <div className="flex h-[132px] items-end justify-center gap-4 border-b border-slate-200 pb-2">
                  <div className="flex flex-col items-center gap-1">
                    <span className="font-mono-tabular text-xs font-semibold text-blue-700">
                      {sem.applications}
                    </span>
                    <div
                      style={{ height: `${Math.max(8, appHeight)}px` }}
                      className="bar-3d w-8 rounded-t-sm bg-gradient-to-r from-blue-500 via-blue-600 to-blue-800"
                    />
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <span className="font-mono-tabular text-xs font-semibold text-emerald-700">
                      {sem.confirmed}
                    </span>
                    <div
                      style={{ height: `${Math.max(8, confHeight)}px` }}
                      className="bar-3d w-8 rounded-t-sm bg-gradient-to-r from-emerald-500 via-emerald-600 to-emerald-800"
                    />
                  </div>
                </div>
                <div className="mt-2.5 text-center">
                  <div className="font-mono-tabular text-xs font-semibold text-slate-900">
                    {sem.semesterCode}
                  </div>
                  <div className="truncate text-[11px] text-slate-500">{sem.semesterName}</div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Allocation Status Distribution */}
      <section className="surface-3d rounded-xl border border-slate-200/85 bg-white/92 backdrop-blur-md p-5">
        <h3 className="font-display text-base font-semibold text-slate-900">
          Allocation Status Distribution
        </h3>
        <p className="mb-4 text-xs text-slate-500">
          Current semester allocation lifecycle breakdown
        </p>
        <div className="space-y-3">
          {analytics.allocationStatusDistribution.map((item) => {
            const pct = Math.round((item.count / totalAllocDist) * 100);
            const barColor =
              item.status === 'Confirmed'
                ? 'bg-emerald-600'
                : item.status === 'Reserved'
                  ? 'bg-blue-600'
                  : item.status === 'Expired' || item.status === 'Declined'
                    ? 'bg-amber-500'
                    : 'bg-slate-400';
            return (
              <div key={item.status} className="grid grid-cols-12 items-center gap-3 text-sm">
                <div className="col-span-3 font-medium text-slate-700">{item.status}</div>
                <div className="col-span-7 h-3 overflow-hidden rounded-full bg-slate-200/80 shadow-inner">
                  <div style={{ width: `${pct}%` }} className={`bar-3d h-full ${barColor}`} />
                </div>
                <div className="col-span-2 text-right font-mono-tabular text-xs text-slate-700">
                  {item.count} ({pct}%)
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Room Condition & Waiting-List Statistics */}
      <section className="surface-3d rounded-xl border border-slate-200/85 bg-white/92 backdrop-blur-md p-5">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Room Condition Ratings
            </h3>
            <p className="mb-4 text-xs text-slate-500">Latest caretaker inspection ratings</p>
            <div className="space-y-2.5">
              {analytics.roomConditionDistribution.map((cond) => {
                const pct = Math.round((cond.count / totalRoomConditions) * 100);
                const color =
                  cond.condition === 'Good'
                    ? 'bg-emerald-600'
                    : cond.condition === 'Fair'
                      ? 'bg-blue-500'
                      : cond.condition === 'Poor'
                        ? 'bg-amber-500'
                        : 'bg-red-600';
                return (
                  <div key={cond.condition} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-slate-700">{cond.condition}</span>
                      <span className="font-mono-tabular text-slate-600">
                        {cond.count} rooms ({pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-200/80 shadow-inner">
                      <div style={{ width: `${pct}%` }} className={`bar-3d h-full ${color}`} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Waiting-List Statistics
            </h3>
            <p className="mb-4 text-xs text-slate-500">Ordered queue &amp; offer conversion</p>
            <dl className="grid grid-cols-2 gap-3">
              <div className="card-3d rounded-lg border border-slate-200/80 bg-white p-3">
                <dt className="text-xs text-slate-500">Waiting</dt>
                <dd className="kpi-value-3d mt-1 font-mono-tabular text-lg font-bold text-slate-900">
                  {analytics.waitingListStats.waiting}
                </dd>
              </div>
              <div className="card-3d rounded-lg border border-slate-200/80 bg-white p-3">
                <dt className="text-xs text-slate-500">Offered</dt>
                <dd className="kpi-value-3d mt-1 font-mono-tabular text-lg font-bold text-blue-700">
                  {analytics.waitingListStats.offered}
                </dd>
              </div>
              <div className="card-3d rounded-lg border border-slate-200/80 bg-white p-3">
                <dt className="text-xs text-slate-500">Converted</dt>
                <dd className="kpi-value-3d mt-1 font-mono-tabular text-lg font-bold text-emerald-700">
                  {analytics.waitingListStats.converted}
                </dd>
              </div>
              <div className="card-3d rounded-lg border border-slate-200/80 bg-white p-3">
                <dt className="text-xs text-slate-500">Avg. Score</dt>
                <dd className="kpi-value-3d mt-1 font-mono-tabular text-lg font-bold text-slate-900">
                  {analytics.waitingListStats.averageScore}%
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>
    </div>
  );
};
