import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getIstIsoDate } from '../config';
import { makeMcpSupabaseFake } from './test-supabase-fake';

const { mockAuthCtx, tableStore } = vi.hoisted(() => ({
  mockAuthCtx: {
    userId: 'user-split-mcp',
    authMode: 'secret' as const,
    scopes: ['habitflow:read', 'habitflow:write', 'habitflow:finance:read', 'habitflow:finance:write'],
    clientId: 'test-client',
  },
  tableStore: new Map<string, any[]>(),
}));

vi.mock('../auth', () => ({
  getMcpAuthContext: () => mockAuthCtx,
  hasScope: (auth: typeof mockAuthCtx, scope: string) => auth.scopes.includes(scope),
}));

vi.mock('../supabase-admin', () => ({
  getSupabaseAdmin: () => makeMcpSupabaseFake(tableStore),
}));

vi.mock('../audit', () => ({
  logMcpToolInvocation: vi.fn(async () => {}),
}));

import { setupHabitFlowMcpServer } from '../server';

function parseResult(res: any) {
  return JSON.parse(res.content[0].text);
}

describe('MCP manage_transaction split_with_friend (single & multi-friend)', () => {
  const registeredTools = new Map<string, { config: any; handler: (args: any) => Promise<any> }>();

  const fakeServer: any = {
    registerTool: (name: string, config: any, handler: (args: any) => Promise<any>) => {
      registeredTools.set(name, { config, handler });
    },
    registerResource: () => {},
    registerPrompt: () => {},
  };

  let bankId = '';

  beforeEach(async () => {
    registeredTools.clear();
    tableStore.clear();
    await setupHabitFlowMcpServer(fakeServer);

    const accRes = parseResult(
      await registeredTools.get('manage_finance_account')!.handler({
        action: 'create',
        name: 'Slice Card',
        type: 'credit_card',
        balance: 0,
      })
    );
    bankId = accRes.account.id;
  });

  it('splits an expense across multiple friends via splits[] while preserving backward compatibility', async () => {
    const today = getIstIsoDate();
    const txTool = registeredTools.get('manage_transaction')!;

    const created = parseResult(
      await txTool.handler({
        action: 'create',
        title: 'Dinner at Social',
        amount: 300,
        type: 'expense',
        accountId: bankId,
        date: today,
      })
    ).transaction;

    const splitRes = parseResult(
      await txTool.handler({
        action: 'split_with_friend',
        transactionId: created.id,
        splits: [
          { friendName: 'Aadi', friendShareAmount: 100 },
          { friendName: 'Rahul', friendShareAmount: 100 },
        ],
      })
    );

    expect(splitRes.action).toBe('split_completed');
    expect(splitRes.userShare).toBe(100);
    expect(splitRes.friendShare).toBe(200);
    expect(splitRes.updatedTransaction.amount).toBe(100);
    expect(splitRes.friendTransactions).toHaveLength(2);
    expect(splitRes.createdDebtRecords).toHaveLength(2);
    expect(splitRes.friendTransactions.every((t: any) => t.split_group_id === splitRes.splitGroupId)).toBe(true);

    const debts = tableStore.get('debt_records') || [];
    expect(debts).toHaveLength(2);
    expect(debts.map((d) => ({ name: d.person_name, rem: d.remaining_amount }))).toEqual(
      expect.arrayContaining([
        { name: 'Aadi', rem: 100 },
        { name: 'Rahul', rem: 100 },
      ])
    );
  });

  it('offsets a borrowed balance, lends the excess and rejects a repeated conversion', async () => {
    const today = getIstIsoDate();
    const tool = registeredTools.get('manage_transaction')!;
    const created = parseResult(await tool.handler({
      action: 'create', title: 'Dinner', amount: 100, type: 'expense', accountId: bankId, date: today,
    })).transaction;
    tableStore.set('debt_records', [{
      id: 'borrowed', user_id: mockAuthCtx.userId, person_name: ' Jane ', direction: 'borrowed',
      principal_amount: 40, remaining_amount: 40, total_repaid_amount: 0, start_date: today,
      status: 'active', bucket_type: 'everyday_split', generation_counter: 3,
    }]);
    const args = { action: 'split_with_friend', transactionId: created.id, friendName: 'Jane', friendShareAmount: 60 };
    const result = parseResult(await tool.handler(args));
    expect(result.friendTransactions.map((t: any) => t.amount)).toEqual([40, 20]);
    expect(tableStore.get('debt_records')).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'borrowed', remaining_amount: 0, status: 'settled', generation_counter: 4 }),
      expect.objectContaining({ direction: 'lent', remaining_amount: 20 }),
    ]));
    expect(tableStore.get('debt_installments')).toEqual([expect.objectContaining({
      debt_id: 'borrowed', amount: 40, transaction_id: result.friendTransactions[0].id,
    })]);
    expect((await tool.handler(args)).isError).toBe(true);
    expect(tableStore.get('finance_transactions')).toHaveLength(3);
  });

  it('supports ₹0 personal share (friends owe 100%) without leaving a ₹0 transaction', async () => {
    const today = getIstIsoDate();
    const txTool = registeredTools.get('manage_transaction')!;

    const created = parseResult(
      await txTool.handler({
        action: 'create',
        title: 'Cab for Friends',
        amount: 200,
        type: 'expense',
        accountId: bankId,
        date: today,
      })
    ).transaction;

    const splitRes = parseResult(
      await txTool.handler({
        action: 'split_with_friend',
        transactionId: created.id,
        splits: [
          { friendName: 'Aadi', friendShareAmount: 120 },
          { friendName: 'Rahul', friendShareAmount: 80 },
        ],
      })
    );

    expect(splitRes.userShare).toBe(0);
    expect(splitRes.friendShare).toBe(200);
    expect(splitRes.friendTransactions).toHaveLength(2);

    const allTxs = (tableStore.get('finance_transactions') || []).filter((t) => !t.deleted_at);
    expect(allTxs).toHaveLength(2);
    expect(allTxs.every((t) => t.subcategory === 'Friend Split')).toBe(true);
    expect(allTxs.reduce((sum, t) => sum + Number(t.amount), 0)).toBe(200);
  });

  it('supports single-friend legacy inputs and rejects duplicate friends or overallocation', async () => {
    const today = getIstIsoDate();
    const txTool = registeredTools.get('manage_transaction')!;

    const created = parseResult(
      await txTool.handler({
        action: 'create',
        title: 'Chai',
        amount: 100,
        type: 'expense',
        accountId: bankId,
        date: today,
      })
    ).transaction;

    const dupRes = await txTool.handler({
      action: 'split_with_friend',
      transactionId: created.id,
      splits: [
        { friendName: 'Aadi', friendShareAmount: 40 },
        { friendName: 'aadi', friendShareAmount: 40 },
      ],
    });
    expect(dupRes.isError).toBe(true);

    const overRes = await txTool.handler({
      action: 'split_with_friend',
      transactionId: created.id,
      splits: [
        { friendName: 'Aadi', friendShareAmount: 60 },
        { friendName: 'Rahul', friendShareAmount: 60 },
      ],
    });
    expect(overRes.isError).toBe(true);

    const legacyRes = parseResult(
      await txTool.handler({
        action: 'split_with_friend',
        transactionId: created.id,
        friendName: 'Aadi',
        friendShareAmount: 50,
      })
    );
    expect(legacyRes.userShare).toBe(50);
    expect(legacyRes.friendShare).toBe(50);
    expect(legacyRes.friendTransaction.amount).toBe(50);
  });
});
