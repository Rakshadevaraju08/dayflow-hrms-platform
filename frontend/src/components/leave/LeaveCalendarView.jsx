import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';
import { Card, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { LoadingState } from '../common/LoadingState';
import { ErrorState } from '../common/ErrorState';
import { leaveService } from '../../services/leaveService';
import { cn } from '../../lib/utils';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const shiftMonth = (monthStr, delta) => {
  const [y, m] = monthStr.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

const formatMonthTitle = (monthStr) => {
  const [y, m] = monthStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
};

const TYPE_CHIP_STYLES = {
  PAID: 'bg-brand-100 text-brand-800 border-brand-200',
  SICK: 'bg-amber-100 text-amber-800 border-amber-200',
  UNPAID: 'bg-surface-200 text-surface-800 border-surface-300',
};

export function LeaveCalendarView({ isAdmin = false, refreshTrigger = 0 }) {
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [calendarData, setCalendarData] = useState({ month: '', holidays: [], days: [] });
  const [selectedDay, setSelectedDay] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchCalendar = useCallback((targetMonth) => {
    setError(null);
    return leaveService
      .getCalendar(targetMonth)
      .then((res) => {
        const data = res.data || { month: targetMonth, holidays: [], days: [] };
        setCalendarData(data);
        setSelectedDay((prev) => {
          if (!prev) return null;
          return data.days.find((d) => d.date === prev.date) || null;
        });
      })
      .catch((err) => {
        setError(err.message || 'Failed to load leave calendar.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    let active = true;
    leaveService
      .getCalendar(month)
      .then((res) => {
        if (!active) return;
        const data = res.data || { month, holidays: [], days: [] };
        setCalendarData(data);
        setError(null);
        setSelectedDay((prev) => {
          if (!prev) return null;
          return data.days.find((d) => d.date === prev.date) || null;
        });
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load leave calendar.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [month, refreshTrigger]);

  const handleChangeMonth = (delta) => {
    setLoading(true);
    setMonth((m) => shiftMonth(m, delta));
  };

  const firstDayOffset = calendarData.days?.[0]?.dayOfWeek ?? 0;

  return (
    <div className="space-y-6">
      <Card className="border-transparent shadow-soft bg-white">
        <div className="p-6 border-b border-surface-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <CalendarDays size={20} className="text-brand-600" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold text-surface-900">
                {isAdmin ? 'Organization Leave Calendar' : 'Team Leave Calendar'}
              </h2>
              <p className="text-xs text-surface-500">
                {isAdmin
                  ? 'Approved leaves, weekends, and holidays across the company.'
                  : 'See when teammates have approved time off (names only).'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleChangeMonth(-1)}
              aria-label="Previous month"
            >
              <ChevronLeft size={16} />
            </Button>
            <span className="min-w-[140px] text-center text-sm font-bold text-surface-900">
              {formatMonthTitle(month)}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleChangeMonth(1)}
              aria-label="Next month"
            >
              <ChevronRight size={16} />
            </Button>
          </div>
        </div>

        <CardContent className="p-6">
          {loading ? (
            <LoadingState message="Loading calendar..." />
          ) : error ? (
            <ErrorState
              message={error}
              onRetry={() => {
                setLoading(true);
                fetchCalendar(month);
              }}
            />
          ) : (
            <div className="space-y-6">
              <div className="overflow-x-auto pb-2">
                <div className="min-w-[580px] space-y-2">
                  <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-surface-500 uppercase tracking-wider">
                    {WEEKDAYS.map((day) => (
                      <div key={day} className="py-1">
                        {day}
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-2">
                    {Array.from({ length: firstDayOffset }).map((_, i) => (
                      <div key={`pad-${i}`} className="min-h-[92px] rounded-xl bg-surface-50/40" />
                    ))}

                    {calendarData.days.map((day) => {
                      const dayNum = Number(day.date.slice(-2));
                      const isSelected = selectedDay?.date === day.date;
                      const visibleEntries = day.entries.slice(0, 3);
                      const hiddenCount = day.entries.length - visibleEntries.length;

                      return (
                        <button
                          type="button"
                          key={day.date}
                          onClick={() => setSelectedDay(day)}
                          className={cn(
                            'min-h-[92px] p-2 rounded-xl border text-left transition-all flex flex-col gap-1 align-top focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                            day.isHoliday
                              ? 'bg-purple-50/70 border-purple-200'
                              : day.isWeekend
                              ? 'bg-surface-50 border-surface-100 text-surface-400'
                              : 'bg-white border-surface-200 hover:border-brand-300',
                            isSelected && 'ring-2 ring-brand-500 border-brand-500'
                          )}
                        >
                          <div className="flex items-center justify-between gap-1 w-full">
                            <span
                              className={cn(
                                'text-xs font-bold',
                                day.isWeekend && !day.isHoliday
                                  ? 'text-surface-400'
                                  : 'text-surface-800'
                              )}
                            >
                              {dayNum}
                            </span>
                            {day.entries.length > 0 && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-brand-100 text-brand-700">
                                {day.entries.length}
                              </span>
                            )}
                          </div>

                          {day.isHoliday && (
                            <span className="text-[10px] font-semibold text-purple-700 truncate w-full">
                              {day.holidayName}
                            </span>
                          )}

                          <div className="space-y-1 overflow-hidden w-full">
                            {visibleEntries.map((entry, idx) => (
                              <div
                                key={`${day.date}-${entry.leaveId || entry.name}-${idx}`}
                                className={cn(
                                  'text-[10px] font-semibold px-1.5 py-0.5 rounded border truncate',
                                  entry.leaveType
                                    ? TYPE_CHIP_STYLES[entry.leaveType] || TYPE_CHIP_STYLES.PAID
                                    : 'bg-brand-50 text-brand-800 border-brand-200'
                                )}
                                title={
                                  entry.department
                                    ? `${entry.name} (${entry.department} - ${entry.leaveType})`
                                    : entry.name
                                }
                              >
                                {entry.name}
                              </div>
                            ))}
                            {hiddenCount > 0 && (
                              <div className="text-[10px] font-semibold text-surface-500 px-1">
                                +{hiddenCount} more
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {selectedDay && (
                <div className="p-4 rounded-2xl bg-surface-50 border border-surface-200 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <h3 className="text-sm font-bold text-surface-900">
                      {new Date(`${selectedDay.date}T00:00:00Z`).toLocaleDateString('en-US', {
                        weekday: 'long',
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                        timeZone: 'UTC',
                      })}
                    </h3>
                    {selectedDay.isHoliday && (
                      <Badge variant="primary">Holiday: {selectedDay.holidayName}</Badge>
                    )}
                    {!selectedDay.isHoliday && selectedDay.isWeekend && (
                      <Badge variant="default">Weekend</Badge>
                    )}
                  </div>

                  {selectedDay.entries.length === 0 ? (
                    <p className="text-xs text-surface-500">
                      No employees on approved leave on this date.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {selectedDay.entries.map((entry, idx) => (
                        <div
                          key={`${entry.leaveId || entry.name}-${idx}`}
                          className="px-3 py-1.5 rounded-xl bg-white border border-surface-200 text-xs flex items-center gap-2"
                        >
                          <span className="font-semibold text-surface-900">{entry.name}</span>
                          {isAdmin && entry.department && (
                            <span className="text-surface-500">• {entry.department}</span>
                          )}
                          {isAdmin && entry.leaveType && (
                            <Badge variant="default">{entry.leaveType}</Badge>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
