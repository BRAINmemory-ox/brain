import type { AppConfig } from '../config.ts';
import type { Catalog } from './catalog.ts';
import type { Router } from './router.ts';
import type { Maintenance } from './maintenance.ts';
import type { UsageStore } from './usage.ts';
import type { Limits, Metrics } from './limits.ts';
import type { QuotaStore } from './quota.ts';

export interface Deps {
  config: AppConfig;
  catalog: Catalog;
  router: Router;
  maintenance: Maintenance;
  usage: UsageStore;
  limits: Limits;
  metrics: Metrics;
  quota: QuotaStore;
  startedAt: number;
  version: string;
}
