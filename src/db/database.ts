import Dexie, { type Table } from 'dexie';
import { DreamEntry } from '../types/dream';
import { TechniqueLog } from '../types/technique';
import { CustomTag } from '../types/backup';
import { DreamSign } from '../types/dreamSign';
import { DreamDumpNote } from '../types/dreamDump';
import { GoalItem } from '../types/goal';
import { ProspectiveMemoryTarget } from '../types/prospectiveMemory';

export class OneiricDatabase extends Dexie {
  dreams!: Table<DreamEntry, string>;
  techniqueLogs!: Table<TechniqueLog, string>;
  customTags!: Table<CustomTag, string>;
  dreamSigns!: Table<DreamSign, string>;
  dreamDumps!: Table<DreamDumpNote, string>;
  goals!: Table<GoalItem, string>;
  prospectiveTargets!: Table<ProspectiveMemoryTarget, string>;

  constructor() {
    super('OneiricDB');

    // Version 1: Phase 1 baseline schema
    this.version(1).stores({
      dreams: 'id, date, lucidity, createdAt, updatedAt, *tags, *emotions, isSample',
      techniqueLogs: 'id, date, technique, outcome, createdAt, isSample',
      customTags: 'id, name, createdAt',
    });

    // Version 2: Phase 2 Dream Intelligence schema
    this.version(2)
      .stores({
        dreams: 'id, date, lucidity, falseAwakening, createdAt, updatedAt, *tags, *emotions, isSample',
        techniqueLogs: 'id, date, technique, outcome, createdAt, isSample',
        customTags: 'id, name, createdAt',
        dreamSigns: 'id, name, category, status, distinctDreamCount, lastOccurred, isRealityCheckReminder, createdAt, updatedAt, *keywords, isSample',
      })
      .upgrade((tx) => {
        // Safe migration: preserve all Phase 1 records and initialize falseAwakening
        return tx
          .table('dreams')
          .toCollection()
          .modify((dream: Partial<DreamEntry>) => {
            if (dream.falseAwakening === undefined) {
              dream.falseAwakening = false;
            }
          });
      });

    // Version 3: Private Dreams and Encrypted Vault
    this.version(3).stores({
      dreams: 'id, date, lucidity, falseAwakening, isPrivate, createdAt, updatedAt, *tags, *emotions, isSample',
      techniqueLogs: 'id, date, technique, outcome, createdAt, isSample',
      customTags: 'id, name, createdAt',
      dreamSigns: 'id, name, category, status, distinctDreamCount, lastOccurred, isRealityCheckReminder, createdAt, updatedAt, *keywords, isSample',
    });

    // Version 4: Dream Dump & Personal Intentions / Goals
    this.version(4).stores({
      dreams: 'id, date, lucidity, falseAwakening, isPrivate, createdAt, updatedAt, *tags, *emotions, isSample',
      techniqueLogs: 'id, date, technique, outcome, createdAt, isSample',
      customTags: 'id, name, createdAt',
      dreamSigns: 'id, name, category, status, distinctDreamCount, lastOccurred, isRealityCheckReminder, createdAt, updatedAt, *keywords, isSample',
      dreamDumps: 'id, createdAt, updatedAt',
      goals: 'id, status, category, targetDate, createdAt, updatedAt',
    });

    // Version 5: Prospective Memory Training
    this.version(5).stores({
      dreams: 'id, date, lucidity, falseAwakening, isPrivate, createdAt, updatedAt, *tags, *emotions, isSample',
      techniqueLogs: 'id, date, technique, outcome, createdAt, isSample',
      customTags: 'id, name, createdAt',
      dreamSigns: 'id, name, category, status, distinctDreamCount, lastOccurred, isRealityCheckReminder, createdAt, updatedAt, *keywords, isSample',
      dreamDumps: 'id, createdAt, updatedAt',
      goals: 'id, status, category, targetDate, createdAt, updatedAt',
      prospectiveTargets: 'id, date, status, createdAt, updatedAt',
    });
  }
}

export const db = new OneiricDatabase();
