import { useCallback, useReducer } from 'react';
import { emptyFriendSplitDraft, generateUuid, getDraftRows, reduceFriendSplitDraft } from '@habitflow/core';

export function useFriendSplitDraft(total: number) {
  const [draft, dispatch] = useReducer(reduceFriendSplitDraft, emptyFriendSplitDraft);
  const isSplitEnabled = draft.rows.length > 0;
  const setIsSplitEnabled = useCallback((enabled: boolean) => {
    if (!enabled) dispatch({ type: 'reset' });
    else dispatch({ type: 'add', id: generateUuid(), name: '' });
  }, []);
  return {
    isSplitEnabled,
    setIsSplitEnabled,
    friendSplitRows: getDraftRows(draft, total),
    friendSplitIncludeMe: draft.includeMe,
    addFriendSplitRow: (name = '') => dispatch({ type: 'add', id: generateUuid(), name }),
    updateFriendSplitName: (id: string, name: string) => dispatch({ type: 'rename', id, name }),
    updateFriendSplitAmount: (id: string, value: string) => dispatch({ type: 'amount', id, value, total }),
    removeFriendSplitRow: (id: string) => dispatch({ type: 'remove', id }),
    distributeFriendSplitsEqually: () => dispatch({ type: 'equal' }),
    toggleFriendSplitIncludeMe: () => dispatch({ type: 'toggleMe' }),
  };
}
