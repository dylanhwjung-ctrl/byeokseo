import type { TableauId } from '../notebook/notebook';
import type { TableauContext, TableauModule } from './tableau';
import { createT1 } from './t1Road';
import { createT2 } from './t2Study';
import { createT3 } from './t3Folds';

/** A fresh moment (built anew each time it is opened: what it shows follows the notebook). */
export function createTableau(id: TableauId, ctx: TableauContext): TableauModule {
  switch (id) {
    case 'T1':
      return createT1(ctx);
    case 'T2':
      return createT2(ctx);
    case 'T3':
      return createT3(ctx);
  }
}
