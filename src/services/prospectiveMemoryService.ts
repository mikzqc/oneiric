import { db } from '../db/database';
import {
  DailyProspectiveSummary,
  ProspectiveMemoryStats,
  ProspectiveMemoryTarget,
  ProspectiveMemoryTemplate,
  ProspectiveTargetStatus,
} from '../types/prospectiveMemory';
import { getTodayDateString } from '../utils/dateUtils';
import { tombstoneService } from '../utils/tombstones';
import { syncService } from './syncService';

function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `pmt-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const EXAMPLE_PROSPECTIVE_TARGETS: ProspectiveMemoryTemplate[] = [
  {
    trigger: 'When I take my first bite of lunch',
    action: 'Touch my left ear.',
  },
  {
    trigger: 'When someone says my name',
    action: 'Count backwards from 10.',
  },
  {
    trigger: 'When I enter my house',
    action: 'Snap my fingers.',
  },
  {
    trigger: 'When I brush my teeth',
    action: 'Remember the word "lucidity".',
  },
];

export const PROSPECTIVE_TARGET_POOL: ProspectiveMemoryTemplate[] = [
  ...EXAMPLE_PROSPECTIVE_TARGETS,
  {
    trigger: 'The next time I see a red car',
    action: 'Check the time twice and notice my surroundings.',
  },
  {
    trigger: 'When I open a refrigerator door',
    action: 'Pause and ask myself how I arrived here.',
  },
  {
    trigger: 'The next time I hear a dog bark',
    action: 'Press my thumb and index finger together.',
  },
  {
    trigger: 'When I wash my hands',
    action: 'Observe the water temperature and count my fingers.',
  },
  {
    trigger: 'The next time I walk up a staircase',
    action: 'Notice the weight of each step and check a sign or label.',
  },
  {
    trigger: 'When I unlock my phone for the first time after noon',
    action: 'Take one slow breath and recall my last dream.',
  },
  {
    trigger: 'The next time I see a clock or watch',
    action: 'Look away and look back to verify the digits stay stable.',
  },
  {
    trigger: 'When I sit down at my desk or workspace',
    action: 'Tap the surface twice and silently state "I am awake."',
  },
  {
    trigger: 'The next time I walk through a doorway',
    action: 'Pause for one second and check my surroundings.',
  },
  {
    trigger: 'When I turn on a light switch',
    action: 'Verify that the light behaves normally.',
  },
  {
    trigger: 'The next time I see my reflection in a mirror',
    action: 'Notice my hands and verify my reflection looks normal.',
  },
  {
    trigger: 'When I hear a phone notification chime',
    action: 'Touch my right shoulder before checking the screen.',
  },
  {
    trigger: 'The next time I tie or put on my shoes',
    action: 'Count from 1 to 5 slowly.',
  },
  {
    trigger: 'When I take my first sip of water or tea',
    action: 'Ask myself: "Am I dreaming right now?"',
  },
  {
    trigger: 'The next time I see a bird',
    action: 'Notice its color and take one deep breath.',
  },
  {
    trigger: 'When I lock or unlock a door',
    action: 'Gently press my palms together.',
  },
  {
    trigger: 'The next time I hear laughter',
    action: 'Touch my chin and notice where I am.',
  },
  {
    trigger: 'When I pick up my keys',
    action: 'Look closely at the metal texture and say "aware."',
  },
  {
    trigger: 'The next time I read a street sign or billboard',
    action: 'Look away and read it a second time to check for changes.',
  },
  {
    trigger: 'When I sit down to eat dinner',
    action: 'Recall one detail from my morning.',
  },
  {
    trigger: 'The next time I hear music playing',
    action: 'Tap my foot three times.',
  },
  {
    trigger: 'When I open a window or curtains',
    action: 'Notice the light and ask how I got here.',
  },
  {
    trigger: 'The next time I see a bicycle',
    action: 'Touch my nose lightly.',
  },
  {
    trigger: 'When I plug in a charger',
    action: 'Check the time on a clock or screen twice.',
  },
  {
    trigger: 'The next time I sneeze or yawn',
    action: 'Perform a quick finger-count check.',
  },
  {
    trigger: 'When I step onto an elevator or escalator',
    action: 'Notice the sensation of gravity and balance.',
  },
  {
    trigger: 'The next time I see a cat',
    action: 'Silently repeat the phrase "next time I dream, I will know."',
  },
  {
    trigger: 'When I put on headphones or earbuds',
    action: 'Touch my left wrist.',
  },
  {
    trigger: 'The next time I wait at a traffic light or crosswalk',
    action: 'Scan the horizon and notice three details.',
  },
  {
    trigger: 'When I open a book or notebook',
    action: 'Read the first line twice to confirm the text is stable.',
  },
  {
    trigger: 'The next time I feel a breeze or wind',
    action: 'Clench and release my fists once.',
  },
  {
    trigger: 'When I turn off a faucet or tap',
    action: 'Pause and recall my current intention.',
  },
  {
    trigger: 'The next time I see a yellow object',
    action: 'Look at my left hand and count my fingers.',
  },
  {
    trigger: 'When I get into bed at night',
    action: 'Set the intention to notice the next dream sign.',
  },
  {
    trigger: 'The next time I hear a siren or horn',
    action: 'Take a slow breath and check my surroundings.',
  },
  {
    trigger: 'When I zip up a jacket or bag',
    action: 'Touch my earlobe and notice my posture.',
  },
  {
    trigger: 'The next time I see the moon or clouds',
    action: 'Ask myself whether anything around me feels unusual.',
  },
  {
    trigger: 'When I finish a conversation',
    action: 'Remember the word "clarity" and check the time.',
  },
];

export interface CreateProspectiveTargetInput {
  date?: string;
  trigger: string;
  action: string;
  notes?: string;
}

export interface UpdateProspectiveTargetInput {
  date?: string;
  trigger?: string;
  action?: string;
  status?: ProspectiveTargetStatus;
  notes?: string;
}

export const prospectiveMemoryService = {
  /**
   * Retrieves all targets across all dates, sorted newest date first, then creation order.
   */
  async getAllTargets(): Promise<ProspectiveMemoryTarget[]> {
    const targets = await db.prospectiveTargets.toArray();
    return targets.sort((a, b) => {
      if (a.date !== b.date) {
        return b.date.localeCompare(a.date);
      }
      return a.createdAt - b.createdAt;
    });
  },

  /**
   * Retrieves targets for a specific YYYY-MM-DD date in creation order.
   */
  async getTargetsByDate(date: string): Promise<ProspectiveMemoryTarget[]> {
    const targetDate = date || getTodayDateString();
    const targets = await db.prospectiveTargets.where('date').equals(targetDate).toArray();
    return targets.sort((a, b) => a.createdAt - b.createdAt);
  },

  /**
   * Creates a new prospective memory target.
   */
  async createTarget(input: CreateProspectiveTargetInput): Promise<ProspectiveMemoryTarget> {
    const cleanTrigger = input.trigger.trim();
    const cleanAction = input.action.trim();

    if (!cleanTrigger) {
      throw new Error('Trigger cannot be empty.');
    }
    if (!cleanAction) {
      throw new Error('Intended action cannot be empty.');
    }

    const now = Date.now();
    const target: ProspectiveMemoryTarget = {
      id: generateId(),
      date: input.date?.trim() || getTodayDateString(),
      trigger: cleanTrigger,
      action: cleanAction,
      status: 'pending',
      notes: input.notes?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };

    await db.prospectiveTargets.add(target);
    syncService.triggerAutoSync();
    return target;
  },

  /**
   * Updates an existing prospective memory target.
   */
  async updateTarget(
    id: string,
    updates: UpdateProspectiveTargetInput
  ): Promise<ProspectiveMemoryTarget> {
    const existing = await db.prospectiveTargets.get(id);
    if (!existing) {
      throw new Error(`Prospective memory target with id "${id}" not found.`);
    }

    const nextTrigger =
      updates.trigger !== undefined ? updates.trigger.trim() : existing.trigger;
    const nextAction =
      updates.action !== undefined ? updates.action.trim() : existing.action;

    if (!nextTrigger) {
      throw new Error('Trigger cannot be empty.');
    }
    if (!nextAction) {
      throw new Error('Intended action cannot be empty.');
    }

    const now = Date.now();
    let nextCompletedAt = existing.completedAt;
    if (updates.status !== undefined) {
      nextCompletedAt =
        updates.status === 'pending' ? undefined : existing.completedAt || now;
    }

    const updated: ProspectiveMemoryTarget = {
      ...existing,
      date: updates.date !== undefined ? updates.date.trim() || existing.date : existing.date,
      trigger: nextTrigger,
      action: nextAction,
      status: updates.status !== undefined ? updates.status : existing.status,
      notes:
        updates.notes !== undefined
          ? updates.notes.trim() || undefined
          : existing.notes,
      completedAt: nextCompletedAt,
      updatedAt: now,
    };

    await db.prospectiveTargets.put(updated);
    syncService.triggerAutoSync();
    return updated;
  },

  /**
   * Updates completion status ('pending' | 'completed' | 'missed') for a target.
   */
  async setTargetStatus(
    id: string,
    status: ProspectiveTargetStatus
  ): Promise<ProspectiveMemoryTarget> {
    const existing = await db.prospectiveTargets.get(id);
    if (!existing) {
      throw new Error(`Prospective memory target with id "${id}" not found.`);
    }

    const now = Date.now();
    const updated: ProspectiveMemoryTarget = {
      ...existing,
      status,
      completedAt: status === 'pending' ? undefined : now,
      updatedAt: now,
    };

    await db.prospectiveTargets.put(updated);
    syncService.triggerAutoSync();
    return updated;
  },

  /**
   * Deletes a prospective memory target and records a tombstone for sync.
   */
  async deleteTarget(id: string): Promise<void> {
    if (!id) return;
    await db.prospectiveTargets.delete(id);
    tombstoneService.recordDeletion(id);
    syncService.triggerAutoSync();
  },

  /**
   * Resets all targets for the given date back to 'pending', preserving the target definitions.
   */
  async resetDayStatuses(date: string = getTodayDateString()): Promise<ProspectiveMemoryTarget[]> {
    const targets = await this.getTargetsByDate(date);
    if (targets.length === 0) return [];

    const now = Date.now();
    const resetTargets: ProspectiveMemoryTarget[] = targets.map((t) => ({
      ...t,
      status: 'pending',
      completedAt: undefined,
      updatedAt: now,
    }));

    await db.prospectiveTargets.bulkPut(resetTargets);
    syncService.triggerAutoSync();
    return resetTargets;
  },

  /**
   * Generates a fresh set of targets for the specified date.
   * Replaces existing targets for that date only, preserving all historical records from other dates.
   */
  async generateFreshSetForDate(
    date: string = getTodayDateString(),
    count: number = 4
  ): Promise<ProspectiveMemoryTarget[]> {
    const allTargets = await this.getAllTargets();
    const existingForDate = allTargets.filter((t) => t.date === date);
    const existingTriggers = new Set(
      existingForDate.map((t) => t.trigger.trim().toLowerCase())
    );

    // Only return the 4 starter example targets when the user has zero targets anywhere in history.
    // Once they have prior training history, every new day draws a fresh set from the full pool
    // while avoiding triggers used in recent days.
    let selected: ProspectiveMemoryTemplate[];
    if (allTargets.length === 0) {
      selected = EXAMPLE_PROSPECTIVE_TARGETS.slice(0, count);
    } else {
      const recentDates = new Set<string>();
      for (const t of allTargets) {
        if (t.date !== date) {
          recentDates.add(t.date);
          if (recentDates.size >= 7) break;
        }
      }

      const recentTriggers = new Set<string>(existingTriggers);
      for (const t of allTargets) {
        if (recentDates.has(t.date)) {
          recentTriggers.add(t.trigger.trim().toLowerCase());
        }
      }

      const freshPool = PROSPECTIVE_TARGET_POOL.filter(
        (tpl) => !recentTriggers.has(tpl.trigger.trim().toLowerCase())
      );

      if (freshPool.length >= count) {
        selected = shuffleArray(freshPool).slice(0, count);
      } else {
        const nonTodayPool = PROSPECTIVE_TARGET_POOL.filter(
          (tpl) => !existingTriggers.has(tpl.trigger.trim().toLowerCase())
        );
        const fallbackPool = nonTodayPool.length >= count ? nonTodayPool : PROSPECTIVE_TARGET_POOL;
        selected = shuffleArray(fallbackPool).slice(0, count);
      }
    }

    const baseNow = Date.now();
    const created: ProspectiveMemoryTarget[] = selected.map((tpl, index) => ({
      id: generateId(),
      date,
      trigger: tpl.trigger,
      action: tpl.action,
      status: 'pending',
      createdAt: baseNow + index,
      updatedAt: baseNow + index,
    }));

    await db.transaction('rw', db.prospectiveTargets, async () => {
      for (const old of existingForDate) {
        await db.prospectiveTargets.delete(old.id);
      }
      if (created.length > 0) {
        await db.prospectiveTargets.bulkAdd(created);
      }
    });

    for (const old of existingForDate) {
      tombstoneService.recordDeletion(old.id);
    }

    syncService.triggerAutoSync();
    return created;
  },

  /**
   * Computes daily progress and historical completion statistics across all recorded targets.
   */
  async getStatistics(referenceDate: string = getTodayDateString()): Promise<ProspectiveMemoryStats> {
    const all = await this.getAllTargets();

    const byDate = new Map<string, ProspectiveMemoryTarget[]>();
    for (const target of all) {
      const list = byDate.get(target.date) || [];
      list.push(target);
      byDate.set(target.date, list);
    }

    const todayTargets = byDate.get(referenceDate) || [];
    const todayTotal = todayTargets.length;
    const todayCompleted = todayTargets.filter((t) => t.status === 'completed').length;
    const todayMissed = todayTargets.filter((t) => t.status === 'missed').length;
    const todayNotOccurred = todayTargets.filter((t) => t.status === 'not_occurred').length;
    const todayPending = todayTargets.filter((t) => t.status === 'pending').length;
    const todayOccurredTotal = todayTotal - todayNotOccurred;
    const todayRate =
      todayOccurredTotal > 0 ? Math.round((todayCompleted / todayOccurredTotal) * 100) : 0;

    const historicalTotal = all.length;
    const historicalCompleted = all.filter((t) => t.status === 'completed').length;
    const historicalMissed = all.filter((t) => t.status === 'missed').length;
    const historicalNotOccurred = all.filter((t) => t.status === 'not_occurred').length;
    const historicalResolved = historicalCompleted + historicalMissed;
    const historicalRate =
      historicalResolved > 0
        ? Math.round((historicalCompleted / historicalResolved) * 100)
        : 0;

    const recentDays: DailyProspectiveSummary[] = Array.from(byDate.entries())
      .sort(([dateA], [dateB]) => dateB.localeCompare(dateA))
      .map(([date, items]) => {
        const total = items.length;
        const completed = items.filter((t) => t.status === 'completed').length;
        const missed = items.filter((t) => t.status === 'missed').length;
        const notOccurred = items.filter((t) => t.status === 'not_occurred').length;
        const pending = items.filter((t) => t.status === 'pending').length;
        const resolved = completed + missed;
        const rate = resolved > 0 ? Math.round((completed / resolved) * 100) : 0;
        return { date, total, completed, missed, notOccurred, pending, rate };
      });

    return {
      todayTotal,
      todayCompleted,
      todayMissed,
      todayNotOccurred,
      todayPending,
      todayRate,
      historicalTotal,
      historicalCompleted,
      historicalMissed,
      historicalNotOccurred,
      historicalResolved,
      historicalRate,
      daysPracticed: byDate.size,
      recentDays,
    };
  },
};
