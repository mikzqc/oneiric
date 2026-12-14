import React, { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  XCircle,
  MinusCircle,
  Clock,
  Plus,
  RefreshCw,
  RotateCcw,
  Edit2,
  Trash2,
  ListChecks,
  Calendar,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { prospectiveMemoryService } from '../services/prospectiveMemoryService';
import { syncService } from '../services/syncService';
import {
  ProspectiveMemoryStats,
  ProspectiveMemoryTarget,
  ProspectiveTargetStatus,
} from '../types/prospectiveMemory';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { EmptyState } from '../components/common/EmptyState';
import { formatDate, getTodayDateString, parseLocalDate } from '../utils/dateUtils';

function shiftDateString(dateStr: string, deltaDays: number): string {
  const date = parseLocalDate(dateStr);
  date.setDate(date.getDate() + deltaDays);
  return getTodayDateString(date);
}

export const ProspectiveMemoryPage: React.FC = () => {
  const todayStr = getTodayDateString();
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [targets, setTargets] = useState<ProspectiveMemoryTarget[]>([]);
  const [stats, setStats] = useState<ProspectiveMemoryStats | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  // Create / Edit modal state
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingTarget, setEditingTarget] = useState<ProspectiveMemoryTarget | null>(null);
  const [formTrigger, setFormTrigger] = useState<string>('');
  const [formAction, setFormAction] = useState<string>('');
  const [formDate, setFormDate] = useState<string>(todayStr);
  const [formNotes, setFormNotes] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Confirmation dialog state
  const [targetToDelete, setTargetToDelete] = useState<ProspectiveMemoryTarget | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [isGenerateConfirmOpen, setIsGenerateConfirmOpen] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);

  const showFeedback = useCallback((msg: string) => {
    setFeedbackMessage(msg);
  }, []);

  useEffect(() => {
    if (!feedbackMessage) return;
    const timer = setTimeout(() => setFeedbackMessage(null), 3000);
    return () => clearTimeout(timer);
  }, [feedbackMessage]);

  const loadData = useCallback(async () => {
    try {
      const [dayTargets, computedStats] = await Promise.all([
        prospectiveMemoryService.getTargetsByDate(selectedDate),
        prospectiveMemoryService.getStatistics(selectedDate),
      ]);
      setTargets(dayTargets);
      setStats(computedStats);
    } finally {
      setIsLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const handleExternalDataChange = () => {
      void loadData();
    };
    window.addEventListener('oneiric:dream-saved', handleExternalDataChange);
    return () => {
      window.removeEventListener('oneiric:dream-saved', handleExternalDataChange);
    };
  }, [loadData]);

  useEffect(() => {
    if (syncService.isConfigured()) {
      syncService.triggerAutoSync({ immediate: true });
    }
  }, []);

  const openCreateModal = () => {
    setEditingTarget(null);
    setFormTrigger('');
    setFormAction('');
    setFormDate(selectedDate);
    setFormNotes('');
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (target: ProspectiveMemoryTarget) => {
    setEditingTarget(target);
    setFormTrigger(target.trigger);
    setFormAction(target.action);
    setFormDate(target.date);
    setFormNotes(target.notes || '');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSaveTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTrigger = formTrigger.trim();
    const cleanAction = formAction.trim();

    if (!cleanTrigger) {
      setFormError('Please enter a trigger event or situation.');
      return;
    }
    if (!cleanAction) {
      setFormError('Please enter the intended action to perform.');
      return;
    }

    try {
      setIsSaving(true);
      if (editingTarget) {
        await prospectiveMemoryService.updateTarget(editingTarget.id, {
          trigger: cleanTrigger,
          action: cleanAction,
          date: formDate,
          notes: formNotes,
        });
        showFeedback('Target updated.');
      } else {
        await prospectiveMemoryService.createTarget({
          trigger: cleanTrigger,
          action: cleanAction,
          date: formDate,
          notes: formNotes,
        });
        if (formDate !== selectedDate) {
          setSelectedDate(formDate);
        }
        showFeedback('Target added.');
      }
      setIsModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save target.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleStatus = async (
    target: ProspectiveMemoryTarget,
    desiredStatus: 'completed' | 'missed' | 'not_occurred'
  ) => {
    const nextStatus: ProspectiveTargetStatus =
      target.status === desiredStatus ? 'pending' : desiredStatus;
    await prospectiveMemoryService.setTargetStatus(target.id, nextStatus);
    await loadData();
  };

  const handleDeleteTarget = async () => {
    if (!targetToDelete) return;
    try {
      setIsDeleting(true);
      await prospectiveMemoryService.deleteTarget(targetToDelete.id);
      setTargetToDelete(null);
      showFeedback('Target deleted.');
      await loadData();
    } finally {
      setIsDeleting(false);
    }
  };

  const handleResetDayStatuses = async () => {
    await prospectiveMemoryService.resetDayStatuses(selectedDate);
    showFeedback('Daily target statuses reset to pending.');
    await loadData();
  };

  const executeGenerateFreshSet = async () => {
    try {
      setIsGenerating(true);
      await prospectiveMemoryService.generateFreshSetForDate(selectedDate, 4);
      setIsGenerateConfirmOpen(false);
      showFeedback('Fresh set of 4 targets generated.');
      await loadData();
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRequestFreshSet = () => {
    if (targets.length === 0) {
      void executeGenerateFreshSet();
    } else {
      setIsGenerateConfirmOpen(true);
    }
  };

  const completedCount = targets.filter((t) => t.status === 'completed').length;
  const missedCount = targets.filter((t) => t.status === 'missed').length;
  const notOccurredCount = targets.filter((t) => t.status === 'not_occurred').length;
  const pendingCount = targets.filter((t) => t.status === 'pending').length;
  const totalCount = targets.length;
  const occurredTotal = totalCount - notOccurredCount;
  const progressPercent =
    occurredTotal > 0 ? Math.round((completedCount / occurredTotal) * 100) : 0;
  const hasResolvedToday = completedCount > 0 || missedCount > 0 || notOccurredCount > 0;
  const isViewingToday = selectedDate === todayStr;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-7 h-7 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fadeIn pb-12">
      {/* ── Header & Actions ── */}
      <div className="p-5 md:p-6 rounded-xl bg-slate-900/60 border border-slate-800/80 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2">
              <ListChecks className="w-4 h-4 text-blue-400 shrink-0" />
              <h2 className="text-base font-semibold text-slate-100">
                Prospective Memory Training
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              Set daily trigger-action targets to train your ability to notice specific cues and
              remember intended actions—supporting the prospective memory used in lucid dreaming.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              size="sm"
              variant="secondary"
              icon={<RefreshCw className="w-3.5 h-3.5" />}
              onClick={handleRequestFreshSet}
              isLoading={isGenerating}
            >
              Generate Fresh Set
            </Button>
            <Button
              size="sm"
              variant="primary"
              icon={<Plus className="w-3.5 h-3.5" />}
              onClick={openCreateModal}
            >
              New Target
            </Button>
          </div>
        </div>

        {feedbackMessage && (
          <div
            role="status"
            className="mt-4 px-3 py-2 rounded-lg bg-blue-950/50 border border-blue-800/60 text-xs text-blue-200"
          >
            {feedbackMessage}
          </div>
        )}
      </div>

      {/* ── Daily Progress & Date Navigation ── */}
      <div className="p-4 sm:p-5 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedDate((prev) => shiftDateString(prev, -1))}
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-200 hover:bg-slate-800/70 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
              aria-label="Previous day"
              title="Previous day"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>{isViewingToday ? `Today (${formatDate(selectedDate)})` : formatDate(selectedDate)}</span>
            </div>

            <button
              type="button"
              onClick={() => setSelectedDate((prev) => shiftDateString(prev, 1))}
              disabled={isViewingToday}
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-200 hover:bg-slate-800/70 transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
              aria-label="Next day"
              title="Next day"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {!isViewingToday && (
              <Button
                size="xs"
                variant="outline"
                onClick={() => setSelectedDate(todayStr)}
              >
                Jump to Today
              </Button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <div className="text-xs sm:text-sm font-medium text-slate-200" data-testid="daily-progress-text">
              {completedCount}/{totalCount} completed
            </div>
            {hasResolvedToday && (
              <Button
                size="xs"
                variant="ghost"
                icon={<RotateCcw className="w-3 h-3" />}
                onClick={handleResetDayStatuses}
                title="Reset today's completion statuses to pending"
              >
                Reset
              </Button>
            )}
          </div>
        </div>

        {/* Calm Progress Bar */}
        <div className="space-y-1.5">
          <div className="h-2 w-full rounded-md bg-slate-800/90 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                occurredTotal > 0 && completedCount === occurredTotal
                  ? 'bg-emerald-500/80'
                  : 'bg-blue-500'
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          {totalCount > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
              <span>{pendingCount} pending</span>
              <span>{completedCount} completed</span>
              {missedCount > 0 && <span>{missedCount} missed</span>}
              {notOccurredCount > 0 && <span>{notOccurredCount} didn&apos;t occur</span>}
            </div>
          )}
        </div>
      </div>

      {/* ── Targets List ── */}
      {targets.length === 0 ? (
        <EmptyState
          icon={<ListChecks className="w-5 h-5" />}
          title={
            isViewingToday
              ? 'No targets set for today'
              : `No targets recorded for ${formatDate(selectedDate)}`
          }
          description={
            (stats?.historicalTotal ?? 0) > 0
              ? 'Create your own trigger-action pairs or generate a fresh set of 4 prospective memory exercises for this day.'
              : 'Create your own trigger-action pairs or load a set of 4 classic prospective memory exercises to practice today.'
          }
          actionText={(stats?.historicalTotal ?? 0) > 0 ? 'Generate Fresh Set' : 'Load Example Set'}
          onAction={handleRequestFreshSet}
          secondaryActionText="Create Custom Target"
          onSecondaryAction={openCreateModal}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3" data-testid="targets-list">
          {targets.map((target) => {
            const isCompleted = target.status === 'completed';
            const isMissed = target.status === 'missed';
            const isNotOccurred = target.status === 'not_occurred';

            return (
              <div
                key={target.id}
                className={`p-4 sm:p-5 rounded-xl border transition-colors ${
                  isCompleted
                    ? 'bg-emerald-950/15 border-emerald-800/50'
                    : isMissed
                    ? 'bg-slate-900/40 border-slate-800/70'
                    : isNotOccurred
                    ? 'bg-slate-900/35 border-slate-800/60'
                    : 'bg-slate-900/60 border-slate-800/80'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-2.5 min-w-0 flex-1">
                    {/* Status Badge */}
                    <div className="flex items-center gap-2">
                      {isCompleted && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-950/60 text-emerald-300 border border-emerald-800/60">
                          <CheckCircle2 className="w-3 h-3" />
                          Completed
                        </span>
                      )}
                      {isMissed && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-950/50 text-amber-300 border border-amber-800/50">
                          <XCircle className="w-3 h-3" />
                          Missed
                        </span>
                      )}
                      {isNotOccurred && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-800/60 text-slate-400 border border-slate-700/60">
                          <MinusCircle className="w-3 h-3" />
                          Didn&apos;t Occur
                        </span>
                      )}
                      {!isCompleted && !isMissed && !isNotOccurred && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-800/80 text-slate-300 border border-slate-700/80">
                          <Clock className="w-3 h-3 text-slate-400" />
                          Pending
                        </span>
                      )}
                    </div>

                    {/* Trigger & Intended Action */}
                    <div className="space-y-1.5">
                      <div>
                        <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Trigger
                        </span>
                        <p className="text-sm font-medium text-slate-100 leading-snug">
                          {target.trigger}
                        </p>
                      </div>
                      <div>
                        <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Intended Action
                        </span>
                        <p
                          className={`text-sm leading-snug ${
                            isCompleted ? 'text-slate-300' : 'text-blue-300'
                          }`}
                        >
                          {target.action}
                        </p>
                      </div>
                    </div>

                    {target.notes && (
                      <p className="text-xs text-slate-400 bg-slate-950/40 border border-slate-800/60 rounded-lg px-3 py-2">
                        {target.notes}
                      </p>
                    )}
                  </div>

                  {/* Quick Status & Edit/Delete Controls */}
                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        size="xs"
                        variant={isCompleted ? 'primary' : 'secondary'}
                        icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                        onClick={() => handleToggleStatus(target, 'completed')}
                        aria-pressed={isCompleted}
                        title={isCompleted ? 'Reset to pending' : 'Mark as completed'}
                      >
                        Completed
                      </Button>
                      <Button
                        size="xs"
                        variant={isMissed ? 'danger' : 'outline'}
                        icon={<XCircle className="w-3.5 h-3.5" />}
                        onClick={() => handleToggleStatus(target, 'missed')}
                        aria-pressed={isMissed}
                        title={isMissed ? 'Reset to pending' : 'Mark as missed'}
                      >
                        Missed
                      </Button>
                      <Button
                        size="xs"
                        variant={isNotOccurred ? 'secondary' : 'outline'}
                        icon={<MinusCircle className="w-3.5 h-3.5" />}
                        onClick={() => handleToggleStatus(target, 'not_occurred')}
                        aria-pressed={isNotOccurred}
                        title={
                          isNotOccurred
                            ? 'Reset to pending'
                            : 'Trigger did not occur today'
                        }
                      >
                        Didn&apos;t Occur
                      </Button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(target)}
                        className="p-1.5 rounded-md text-slate-400 hover:text-slate-200 hover:bg-slate-800/70 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
                        aria-label={`Edit target: ${target.trigger}`}
                        title="Edit target"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setTargetToDelete(target)}
                        className="p-1.5 rounded-md text-slate-400 hover:text-red-300 hover:bg-red-950/40 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
                        aria-label={`Delete target: ${target.trigger}`}
                        title="Delete target"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Statistics & Historical Performance ── */}
      {stats && (
        <section
          aria-labelledby="pm-stats-heading"
          className="p-5 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 id="pm-stats-heading" className="text-sm font-semibold text-slate-200">
              Historical Performance
            </h3>
            <span className="text-[11px] text-slate-400">
              {stats.historicalResolved > 0
                ? `${stats.historicalResolved} resolved target${stats.historicalResolved === 1 ? '' : 's'}`
                : 'No resolved targets yet'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-lg bg-slate-950/50 border border-slate-800/70">
              <div className="text-[11px] text-slate-400">Completion Rate</div>
              <div className="text-lg font-semibold text-slate-100 mt-0.5">
                {stats.historicalResolved > 0 ? `${stats.historicalRate}%` : '—'}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-950/50 border border-slate-800/70">
              <div className="text-[11px] text-slate-400">Remembered</div>
              <div className="text-lg font-semibold text-emerald-300 mt-0.5">
                {stats.historicalCompleted}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-950/50 border border-slate-800/70">
              <div className="text-[11px] text-slate-400">Missed</div>
              <div className="text-lg font-semibold text-slate-300 mt-0.5">
                {stats.historicalMissed}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-950/50 border border-slate-800/70">
              <div className="text-[11px] text-slate-400">Days Logged</div>
              <div className="text-lg font-semibold text-slate-100 mt-0.5">
                {stats.daysPracticed}
              </div>
            </div>
          </div>

          {stats.recentDays.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Daily Log
              </div>
              <div className="divide-y divide-slate-800/70 rounded-lg border border-slate-800/70 bg-slate-950/30 overflow-hidden">
                {stats.recentDays.slice(0, 7).map((day) => {
                  const isSelected = day.date === selectedDate;
                  const resolved = day.completed + day.missed;
                  return (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() => setSelectedDate(day.date)}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 text-left text-xs transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                        isSelected
                          ? 'bg-blue-950/30 text-slate-100'
                          : 'hover:bg-slate-800/40 text-slate-300'
                      }`}
                    >
                      <span className="font-medium">
                        {day.date === todayStr ? `Today (${formatDate(day.date)})` : formatDate(day.date)}
                      </span>
                      <div className="flex items-center gap-4 text-slate-400">
                        <span>
                          {day.completed}/{day.total} completed
                        </span>
                        <span className="w-10 text-right font-medium text-slate-200">
                          {resolved > 0 ? `${day.rate}%` : '—'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ── Create / Edit Target Modal ── */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingTarget ? 'Edit Target' : 'New Prospective Memory Target'}
        subtitle="Define a waking cue and the exact action you intend to perform."
        maxWidth="md"
      >
        <form onSubmit={handleSaveTarget} className="space-y-4">
          {formError && (
            <div className="px-3 py-2 rounded-lg bg-red-950/50 border border-red-800/60 text-xs text-red-300">
              {formError}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="pm-trigger" className="block text-xs font-medium text-slate-300">
              Trigger
            </label>
            <input
              id="pm-trigger"
              type="text"
              value={formTrigger}
              onChange={(e) => setFormTrigger(e.target.value)}
              placeholder="e.g. When I take my first bite of lunch"
              className="w-full px-3 py-2 rounded-lg bg-slate-950/70 border border-slate-700/80 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pm-action" className="block text-xs font-medium text-slate-300">
              Intended Action
            </label>
            <input
              id="pm-action"
              type="text"
              value={formAction}
              onChange={(e) => setFormAction(e.target.value)}
              placeholder="e.g. Touch my left ear."
              className="w-full px-3 py-2 rounded-lg bg-slate-950/70 border border-slate-700/80 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pm-date" className="block text-xs font-medium text-slate-300">
              Training Date
            </label>
            <input
              id="pm-date"
              type="date"
              value={formDate}
              onChange={(e) => setFormDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-950/70 border border-slate-700/80 text-sm text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pm-notes" className="block text-xs font-medium text-slate-300">
              Notes <span className="text-slate-500 font-normal">(optional)</span>
            </label>
            <textarea
              id="pm-notes"
              rows={2}
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              placeholder="Optional observation on what helped or why a cue was missed"
              className="w-full px-3 py-2 rounded-lg bg-slate-950/70 border border-slate-700/80 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isSaving}>
              {editingTarget ? 'Save Changes' : 'Add Target'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ── Delete Confirmation Dialog ── */}
      <ConfirmDialog
        isOpen={Boolean(targetToDelete)}
        onClose={() => setTargetToDelete(null)}
        onConfirm={handleDeleteTarget}
        title="Delete Target"
        message={
          targetToDelete
            ? `Delete target "${targetToDelete.trigger}"? This cannot be undone.`
            : ''
        }
        confirmText="Delete"
        isDestructive
        isLoading={isDeleting}
      />

      {/* ── Replace Today's Set Confirmation Dialog ── */}
      <ConfirmDialog
        isOpen={isGenerateConfirmOpen}
        onClose={() => setIsGenerateConfirmOpen(false)}
        onConfirm={executeGenerateFreshSet}
        title="Generate Fresh Target Set"
        message={`Replace the current targets for ${formatDate(selectedDate)} with a fresh set of 4 targets? Historical records from other days will be preserved.`}
        confirmText="Generate Fresh Set"
        isLoading={isGenerating}
      />
    </div>
  );
};
