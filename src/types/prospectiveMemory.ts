export type ProspectiveTargetStatus = 'pending' | 'completed' | 'missed' | 'not_occurred';

export interface ProspectiveMemoryTarget {
  id: string;
  date: string; // YYYY-MM-DD (local training date)
  trigger: string;
  action: string;
  status: ProspectiveTargetStatus;
  notes?: string;
  completedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface ProspectiveMemoryTemplate {
  trigger: string;
  action: string;
}

export interface DailyProspectiveSummary {
  date: string;
  total: number;
  completed: number;
  missed: number;
  notOccurred: number;
  pending: number;
  rate: number; // Percentage 0-100 of occurred resolved targets (or 0 if none resolved)
}

export interface ProspectiveMemoryStats {
  todayTotal: number;
  todayCompleted: number;
  todayMissed: number;
  todayNotOccurred: number;
  todayPending: number;
  todayRate: number;
  historicalTotal: number;
  historicalCompleted: number;
  historicalMissed: number;
  historicalNotOccurred: number;
  historicalResolved: number;
  historicalRate: number;
  daysPracticed: number;
  recentDays: DailyProspectiveSummary[];
}
