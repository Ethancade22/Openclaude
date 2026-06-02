/**
 * User preference and agentic control types.
 */

import type { AlgorithmPreferences } from './pipeline.js';

export interface UserPreferenceProfile {
  exists: boolean;
  path: string;
  focusKeywords: string[];
  excludeKeywords: string[];
  recommendationNotes: string[];
  rawMarkdown: string;
  loadedAt: string;
}

export interface PipelineRunPlan {
  id: string;
  createdAt: string;
  options: {
    source: 'aihot' | 'mock';
    mode: 'selected' | 'all' | 'search' | 'daily';
    category?: string;
    query?: string;
    take?: number;
    date?: string;
    fullSync?: boolean;
    pageSize?: number;
    maxPages?: number;
    syncChannels?: boolean;
  };
  algorithmPreferences: AlgorithmPreferences;
  preferenceProfile: UserPreferenceProfile;
  summary: string;
  steps: string[];
  filters: string[];
  risks: string[];
}

export interface CommandExecutionResult {
  status: 'success' | 'error' | 'info';
  message: string;
  details?: string[];
}
