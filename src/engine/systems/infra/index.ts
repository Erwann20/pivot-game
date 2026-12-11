// Infrastructure: hosting tiers above the shared hosting (rented dedicated servers, a rack at a host, a server room in
// the office, a datacenter, the cloud from 2006), machines of each era with their power, heat, age and failures, the
// rooms' grids, and the products on the machines. Rules in rules.ts, life in life.ts, commands in commands.ts.
import type { System } from '../../core/ctx';
import { infraDay, infraHour, infraMonth } from './life';

/** runs before the products system: it computes the load of each hosted product (Product.hostState) */
export const infraSystem: System = {
  id: 'infra',
  hour: infraHour,
  day: infraDay,
  month: infraMonth,
};

export { handleInfraCommand } from './commands';
export { breakMachine, finishMove, infraBacklog, infraWork, machineName, refreshInfra, servedBy } from './life';
export * from './rules';
export { offerFull, sysadminOutlook } from './advice';
