import { distributeEqualFriendShares, type FriendSplitRow } from './friend-split-helpers';

export interface FriendSplitDraft {
  rows: FriendSplitRow[];
  includeMe: boolean;
  equal: boolean;
}

export const emptyFriendSplitDraft: FriendSplitDraft = { rows: [], includeMe: true, equal: true };

export function getDraftRows(draft: FriendSplitDraft, total: number): FriendSplitRow[] {
  if (!draft.equal) return draft.rows;
  const shares = distributeEqualFriendShares(total, draft.rows.length, draft.includeMe);
  return draft.rows.map((row, index) => ({ ...row, amountStr: total > 0 ? String(shares[index]) : '' }));
}

type DraftAction =
  | { type: 'reset' | 'equal' | 'toggleMe' }
  | { type: 'add'; id: string; name: string }
  | { type: 'rename'; id: string; name: string }
  | { type: 'amount'; id: string; value: string; total: number }
  | { type: 'remove'; id: string };

export function reduceFriendSplitDraft(draft: FriendSplitDraft, action: DraftAction): FriendSplitDraft {
  switch (action.type) {
    case 'reset':
      return emptyFriendSplitDraft;
    case 'equal':
      return { ...draft, equal: true };
    case 'toggleMe':
      return { ...draft, includeMe: !draft.includeMe, equal: true };
    case 'add': {
      const name = action.name.trim();
      const blank = name && draft.rows.find((row) => !row.friendName.trim());
      const rows = blank
        ? draft.rows.map((row) => (row.id === blank.id ? { ...row, friendName: name } : row))
        : [...draft.rows, { id: action.id, friendName: name, amountStr: '' }];
      return { ...draft, rows };
    }
    case 'rename':
      return {
        ...draft,
        rows: draft.rows.map((row) => (row.id === action.id ? { ...row, friendName: action.name } : row)),
      };
    case 'amount':
      return {
        ...draft,
        equal: false,
        rows: getDraftRows(draft, action.total).map((row) =>
          row.id === action.id ? { ...row, amountStr: action.value } : row
        ),
      };
    case 'remove':
      return {
        ...draft,
        rows:
          draft.rows.length === 1
            ? [{ id: action.id, friendName: '', amountStr: '' }]
            : draft.rows.filter((row) => row.id !== action.id),
      };
  }
}
