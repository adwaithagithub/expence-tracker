import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityFeedScreen } from './components/ActivityFeedScreen.tsx';
import { AddExpenseModal } from './components/AddExpenseModal.tsx';
import { AddMemberModal } from './components/AddMemberModal.tsx';
import { AddPersonalExpenseModal } from './components/AddPersonalExpenseModal.tsx';
import { CreateGroupModal } from './components/CreateGroupModal.tsx';
import { ExpenseDetailScreen } from './components/ExpenseDetailScreen.tsx';
import { GroupBalancesScreen } from './components/GroupBalancesScreen.tsx';
import { LoginScreen } from './components/LoginScreen.tsx';
import { PersonalExpensesScreen } from './components/PersonalExpensesScreen.tsx';
import { SettleDrawer } from './components/SettleDrawer.tsx';
import { Toast } from './components/Toast.tsx';
import { TopBar } from './components/TopBar.tsx';
import {
  addGroupMember,
  createExpense,
  createGroup,
  createPersonalExpense,
  createSettlement,
  deletePersonalExpense,
  fetchGroupBalances,
  fetchPersonalExpenses,
  logoutSession,
  tryRestoreSession,
  updateExpenseSplits,
} from './lib/apiClient.ts';
import {
  computeGroupLedger,
  formatINRFromPaise,
  generateIdempotencyKey,
  splitEquallyPaise,
} from './lib/ledgerMath.ts';
import type {
  ActivityFeedItem,
  AuthSessionResponse,
  AuthUser,
  ExpenseRecord,
  GroupBalancesResponse,
  MemberName,
  MemberSplit,
  PersonalExpenseCategory,
  PersonalExpensesResponse,
  ScreenId,
  SimplifiedTransfer,
  SplitMode,
} from './types/ledger.ts';

const DEFAULT_GROUP_ID = 'group-101';

const EMPTY_PERSONAL_DATA: PersonalExpensesResponse = {
  expenses: [],
  totalSpendPaise: 0,
  categoryTotals: {
    Food: 0,
    Transport: 0,
    Shopping: 0,
    Bills: 0,
    Other: 0,
  },
};

function readInitialDarkMode(): boolean {
  try {
    return window.localStorage.getItem('settleflow-theme') === 'dark';
  } catch {
    return false;
  }
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(readInitialDarkMode);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [screen, setScreen] = useState<ScreenId>('login');
  const [activeGroupId, setActiveGroupId] = useState<string>(DEFAULT_GROUP_ID);
  const [balances, setBalances] = useState<GroupBalancesResponse | null>(null);
  const [personalData, setPersonalData] = useState<PersonalExpensesResponse>(EMPTY_PERSONAL_DATA);
  const [loadingLedger, setLoadingLedger] = useState<boolean>(false);
  const [selectedExpenseId, setSelectedExpenseId] = useState<string | null>(null);

  // Add Expense modal
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);
  const [addModalKey, setAddModalKey] = useState<string>(() => generateIdempotencyKey());
  const [optimisticExpenseId, setOptimisticExpenseId] = useState<string | null>(null);

  // Group & Member modals
  const [createGroupOpen, setCreateGroupOpen] = useState<boolean>(false);
  const [creatingGroup, setCreatingGroup] = useState<boolean>(false);
  const [addMemberOpen, setAddMemberOpen] = useState<boolean>(false);
  const [addingMember, setAddingMember] = useState<boolean>(false);

  // Personal Expense modal
  const [addPersonalOpen, setAddPersonalOpen] = useState<boolean>(false);
  const [savingPersonal, setSavingPersonal] = useState<boolean>(false);

  // Settle Up drawer
  const [activeSettlement, setActiveSettlement] = useState<SimplifiedTransfer | null>(null);
  const [settling, setSettling] = useState<boolean>(false);

  // Expense Detail save state
  const [savingSplit, setSavingSplit] = useState<boolean>(false);

  // Cache pulse
  const [cacheRefreshing, setCacheRefreshing] = useState<boolean>(false);

  // Activity Feed simulations
  const [transientActivity, setTransientActivity] = useState<ActivityFeedItem[]>([]);
  const [rollbackItemId, setRollbackItemId] = useState<string | null>(null);
  const [simulatingRollback, setSimulatingRollback] = useState<boolean>(false);
  const [simulatingIdempotency, setSimulatingIdempotency] = useState<boolean>(false);

  // Toast
  const [toast, setToast] = useState<{ message: string; variant: 'success' | 'error' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, variant: 'success' | 'error' = 'success') => {
    setToast({ message, variant });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem('settleflow-theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  const loadBalances = useCallback(
    async (groupIdOverride?: string, pulse = false) => {
      const targetId = groupIdOverride ?? activeGroupId;
      if (pulse) setCacheRefreshing(true);
      try {
        const next = await fetchGroupBalances(targetId);
        setBalances(next);
        setActiveGroupId(next.group.id);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to load balances.';
        showToast(msg, 'error');
      } finally {
        if (pulse) {
          window.setTimeout(() => setCacheRefreshing(false), 380);
        }
      }
    },
    [activeGroupId, showToast]
  );

  // Attempt silent session restore via HttpOnly refresh cookie on initial boot
  useEffect(() => {
    let active = true;
    (async () => {
      const session = await tryRestoreSession();
      if (!active) return;
      if (session?.user) {
        setUser(session.user);
        setScreen('balances');
        setLoadingLedger(true);
        try {
          const [data, personal] = await Promise.all([
            fetchGroupBalances(DEFAULT_GROUP_ID),
            fetchPersonalExpenses(),
          ]);
          if (active) {
            setBalances(data);
            setActiveGroupId(data.group.id);
            setPersonalData(personal);
          }
        } catch {
          // keep empty state if load fails
        } finally {
          if (active) setLoadingLedger(false);
        }
      }
      setAuthChecking(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleAuthenticated = useCallback(
    async (session: AuthSessionResponse) => {
      setUser(session.user);
      setScreen('balances');
      setLoadingLedger(true);
      try {
        const [data, personal] = await Promise.all([
          fetchGroupBalances(DEFAULT_GROUP_ID),
          fetchPersonalExpenses(),
        ]);
        setBalances(data);
        setActiveGroupId(data.group.id);
        setPersonalData(personal);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not load group balances.', 'error');
      } finally {
        setLoadingLedger(false);
      }
    },
    [showToast]
  );

  const handleSignOut = useCallback(async () => {
    await logoutSession();
    setUser(null);
    setActiveGroupId(DEFAULT_GROUP_ID);
    setBalances(null);
    setPersonalData(EMPTY_PERSONAL_DATA);
    setSelectedExpenseId(null);
    setTransientActivity([]);
    setCreateGroupOpen(false);
    setAddMemberOpen(false);
    setAddPersonalOpen(false);
    setAddModalOpen(false);
    setActiveSettlement(null);
    setScreen('login');
    showToast('Signed out and cleared session cookie.');
  }, [showToast]);

  const handleOpenAddExpense = useCallback(() => {
    setAddModalKey(generateIdempotencyKey());
    setAddModalOpen(true);
  }, []);

  const handleSelectGroup = useCallback(
    async (groupId: string) => {
      if (groupId === activeGroupId) return;
      setSelectedExpenseId(null);
      setTransientActivity([]);
      setActiveGroupId(groupId);
      await loadBalances(groupId, true);
    },
    [activeGroupId, loadBalances]
  );

  const handleCreateGroup = useCallback(
    async (payload: { name: string; members: string[] }) => {
      setCreatingGroup(true);
      try {
        const result = await createGroup(payload);
        setBalances(result.balances);
        setActiveGroupId(result.group.id);
        setSelectedExpenseId(null);
        setTransientActivity([]);
        setCreateGroupOpen(false);
        setScreen('balances');
        showToast(`Created group '${result.group.name}'`);
      } finally {
        setCreatingGroup(false);
      }
    },
    [showToast]
  );

  const handleAddMember = useCallback(
    async (name: string) => {
      if (!balances) return;
      setAddingMember(true);
      try {
        const result = await addGroupMember(balances.group.id, name);
        setBalances(result.balances);
        setAddMemberOpen(false);
        showToast(`Added ${name} to ${result.group.name}`);
      } finally {
        setAddingMember(false);
      }
    },
    [balances, showToast]
  );

  const handleAddPersonalExpense = useCallback(
    async (payload: {
      title: string;
      category: PersonalExpenseCategory;
      amountPaise: number;
      note?: string;
    }) => {
      setSavingPersonal(true);
      try {
        const updated = await createPersonalExpense(payload);
        setPersonalData(updated);
        setAddPersonalOpen(false);
        showToast(`Saved '${payload.title}' (${formatINRFromPaise(payload.amountPaise)})`);
      } finally {
        setSavingPersonal(false);
      }
    },
    [showToast]
  );

  const handleDeletePersonalExpense = useCallback(
    async (id: string) => {
      try {
        const updated = await deletePersonalExpense(id);
        setPersonalData(updated);
        showToast('Removed personal expense');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to delete expense.', 'error');
      }
    },
    [showToast]
  );

  const applyOptimisticExpense = useCallback(
    (snapshot: GroupBalancesResponse, optimisticExp: ExpenseRecord): GroupBalancesResponse => {
      const nextExpenses = [optimisticExp, ...snapshot.expenses];
      const ledger = computeGroupLedger(
        snapshot.group.members,
        nextExpenses,
        snapshot.settlements,
        'You'
      );
      return {
        ...snapshot,
        totalSpendPaise: ledger.totalSpendPaise,
        rawDebtEdgeCount: ledger.rawDebtEdgeCount,
        youSummary: ledger.youSummary,
        members: ledger.memberSummaries,
        simplifiedPayments: ledger.simplifiedPayments,
        expenses: nextExpenses,
      };
    },
    []
  );

  const handleAddExpenseSubmit = useCallback(
    async (payload: {
      title: string;
      amountPaise: number;
      paidBy: MemberName;
      idempotencyKey: string;
    }) => {
      if (!balances) return;
      setAddModalOpen(false);

      const previousSnapshot = balances;
      const tempId = `opt-${Date.now()}`;
      const now = new Date();
      const optimisticExp: ExpenseRecord = {
        id: tempId,
        groupId: balances.group.id,
        title: payload.title,
        paidBy: payload.paidBy,
        amountPaise: payload.amountPaise,
        splitMode: 'equal',
        splits: splitEquallyPaise(payload.amountPaise, balances.group.members),
        time: 'Just now',
        createdAt: now.toISOString(),
        idempotencyKey: payload.idempotencyKey,
        status: 'syncing',
      };

      // Optimistic UI update before server finishes committing
      setOptimisticExpenseId(tempId);
      setBalances(applyOptimisticExpense(previousSnapshot, optimisticExp));
      setCacheRefreshing(true);

      try {
        const result = await createExpense({
          ...payload,
          groupId: previousSnapshot.group.id,
        });
        setBalances(result.balances);
        setOptimisticExpenseId(null);
        showToast(
          result.idempotentReplay
            ? 'Duplicate request blocked'
            : `Saved '${payload.title}' (${formatINRFromPaise(payload.amountPaise)})`
        );
      } catch (err) {
        setBalances(previousSnapshot);
        setOptimisticExpenseId(null);
        showToast(
          err instanceof Error ? err.message : `Failed to save '${payload.title}' — rolled back`,
          'error'
        );
      } finally {
        window.setTimeout(() => setCacheRefreshing(false), 450);
      }
    },
    [balances, applyOptimisticExpense, showToast]
  );

  const handleConfirmSettlement = useCallback(
    async (settlement: SimplifiedTransfer) => {
      if (!balances) return;
      setSettling(true);
      setCacheRefreshing(true);
      try {
        const result = await createSettlement({
          groupId: balances.group.id,
          from: settlement.from,
          to: settlement.to,
          amountPaise: settlement.amountPaise,
          idempotencyKey: generateIdempotencyKey(),
        });
        setBalances(result.balances);
        setActiveSettlement(null);
        showToast(
          `${settlement.from} settled ${formatINRFromPaise(settlement.amountPaise)} with ${settlement.to}`
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Settlement failed.', 'error');
      } finally {
        setSettling(false);
        window.setTimeout(() => setCacheRefreshing(false), 450);
      }
    },
    [balances, showToast]
  );

  const handleSaveSplit = useCallback(
    async (payload: {
      expenseId: string;
      paidBy: MemberName;
      splitMode: SplitMode;
      splits: Record<MemberName, MemberSplit>;
    }) => {
      setSavingSplit(true);
      setCacheRefreshing(true);
      try {
        const result = await updateExpenseSplits(payload.expenseId, {
          paidBy: payload.paidBy,
          splitMode: payload.splitMode,
          splits: payload.splits,
        });
        setBalances(result.balances);
        showToast('Saved updated split & updated history');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to save split.', 'error');
      } finally {
        setSavingSplit(false);
        window.setTimeout(() => setCacheRefreshing(false), 450);
      }
    },
    [showToast]
  );

  const handleSimulateRollback = useCallback(async () => {
    if (!balances || simulatingRollback) return;
    setSimulatingRollback(true);
    const key = generateIdempotencyKey();
    const tempId = `tx-fail-${Date.now()}`;
    const now = new Date();
    const equalSplits = splitEquallyPaise(45000, balances.group.members);
    const firstSharePaise = equalSplits[balances.group.members[0] ?? 'You']?.paise ?? 0;
    const failItem: ActivityFeedItem = {
      id: tempId,
      type: 'expense',
      title: 'Cab ride',
      actor: 'You',
      amountPaise: 45000,
      splitDetail: `Split equally · ${formatINRFromPaise(firstSharePaise)} each`,
      splitRows: balances.group.members.map((m) => ({
        member: m,
        paise: equalSplits[m]?.paise ?? 0,
      })),
      time: 'Just now',
      createdAt: now.toISOString(),
      idempotencyKey: key,
      status: 'syncing',
    };

    setOptimisticExpenseId(tempId);
    setTransientActivity((prev) => [failItem, ...prev]);

    try {
      await createExpense({
        groupId: balances.group.id,
        title: 'Cab ride',
        paidBy: 'You',
        amountPaise: 45000,
        idempotencyKey: key,
        simulateFailure: true,
      });
    } catch (err) {
      setTransientActivity((prev) =>
        prev.map((item) => (item.id === tempId ? { ...item, status: 'failed' } : item))
      );
      setRollbackItemId(tempId);
      window.setTimeout(() => {
        setTransientActivity((prev) => prev.filter((item) => item.id !== tempId));
        setRollbackItemId(null);
        setOptimisticExpenseId(null);
        setSimulatingRollback(false);
        showToast(
          err instanceof Error
            ? `Server unreachable — rolled back 'Cab ride'`
            : "Server unreachable — rolled back 'Cab ride'",
          'error'
        );
      }, 360);
      return;
    }
    setSimulatingRollback(false);
  }, [balances, simulatingRollback, showToast]);

  const handleSimulateRapidClick = useCallback(async () => {
    if (!balances || simulatingIdempotency) return;
    setSimulatingIdempotency(true);
    setCacheRefreshing(true);
    const sharedKey = generateIdempotencyKey();

    try {
      // Fire 3 real concurrent requests with the exact same Idempotency-Key
      const results = await Promise.all([
        createExpense({
          groupId: balances.group.id,
          title: 'Metro tickets',
          paidBy: 'You',
          amountPaise: 30000,
          idempotencyKey: sharedKey,
        }),
        createExpense({
          groupId: balances.group.id,
          title: 'Metro tickets',
          paidBy: 'You',
          amountPaise: 30000,
          idempotencyKey: sharedKey,
        }),
        createExpense({
          groupId: balances.group.id,
          title: 'Metro tickets',
          paidBy: 'You',
          amountPaise: 30000,
          idempotencyKey: sharedKey,
        }),
      ]);

      const replayCount = results.filter((r) => r.idempotentReplay).length;
      const latestBalances = results[results.length - 1]?.balances;
      if (latestBalances) {
        setBalances(latestBalances);
      }
      // Refresh once more so the final blocked count is synchronized from disk
      await loadBalances(balances.group.id, false);
      showToast(
        `3x tap sent — ${replayCount} duplicate ${
          replayCount === 1 ? 'request' : 'requests'
        } blocked`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Idempotency test failed.', 'error');
    } finally {
      setSimulatingIdempotency(false);
      window.setTimeout(() => setCacheRefreshing(false), 450);
    }
  }, [balances, simulatingIdempotency, loadBalances, showToast]);

  const handleSelectExpense = useCallback((expense: ExpenseRecord) => {
    setSelectedExpenseId(expense.id);
    setScreen('detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant font-body text-body-md">
        Checking session…
      </div>
    );
  }

  if (!user || screen === 'login') {
    return (
      <>
        <LoginScreen
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
          onAuthenticated={handleAuthenticated}
        />
        <Toast
          message={toast?.message ?? null}
          variant={toast?.variant}
          onDismiss={() => setToast(null)}
        />
      </>
    );
  }

  const selectedExpense =
    balances?.expenses.find((e) => e.id === selectedExpenseId) ?? balances?.expenses[0] ?? null;

  if (screen === 'detail' && balances && selectedExpense) {
    return (
      <>
        <ExpenseDetailScreen
          expense={selectedExpense}
          groupName={balances.group.name}
          members={balances.group.members}
          auditLogs={balances.auditLogs}
          isDark={isDark}
          saving={savingSplit}
          onToggleTheme={() => setIsDark((d) => !d)}
          onBack={() => setScreen('balances')}
          onSaveSplit={handleSaveSplit}
        />
        <Toast
          message={toast?.message ?? null}
          variant={toast?.variant}
          onDismiss={() => setToast(null)}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <TopBar
        activeScreen={screen}
        groupName={balances?.group.name ?? 'Flatmates'}
        memberCount={balances?.group.members.length ?? 3}
        cacheMeta={balances?.cache ?? null}
        cacheRefreshing={cacheRefreshing}
        isDark={isDark}
        onNavigate={(target) => {
          setScreen(target);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onToggleTheme={() => setIsDark((d) => !d)}
        onOpenAddExpense={() =>
          screen === 'personal' ? setAddPersonalOpen(true) : handleOpenAddExpense()
        }
        onRefreshCache={() => loadBalances(activeGroupId, true)}
        onSignOut={handleSignOut}
      />

      {screen === 'personal' ? (
        <PersonalExpensesScreen
          data={personalData}
          onOpenAddPersonal={() => setAddPersonalOpen(true)}
          onDeletePersonal={handleDeletePersonalExpense}
        />
      ) : loadingLedger || !balances ? (
        <main className="flex-1 max-w-7xl w-full mx-auto px-gutter-md md:px-gutter-lg py-gutter-lg md:py-gutter-xl">
          <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest p-gutter-lg font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Loading group balances…
          </div>
        </main>
      ) : screen === 'activity' ? (
        <ActivityFeedScreen
          data={balances}
          transientItems={transientActivity}
          optimisticItemId={optimisticExpenseId}
          rollbackItemId={rollbackItemId}
          simulatingRollback={simulatingRollback}
          simulatingIdempotency={simulatingIdempotency}
          onSimulateRollback={handleSimulateRollback}
          onSimulateRapidClick={handleSimulateRapidClick}
          onOpenExpense={handleSelectExpense}
        />
      ) : (
        <GroupBalancesScreen
          data={balances}
          optimisticExpenseId={optimisticExpenseId}
          onSelectGroup={handleSelectGroup}
          onOpenCreateGroup={() => setCreateGroupOpen(true)}
          onOpenAddMember={() => setAddMemberOpen(true)}
          onOpenAddExpense={handleOpenAddExpense}
          onSelectExpense={handleSelectExpense}
          onOpenSettleDrawer={setActiveSettlement}
        />
      )}

      <AddExpenseModal
        open={addModalOpen}
        groupName={balances?.group.name ?? 'Flatmates'}
        members={balances?.group.members ?? ['You', 'Rahul', 'Priya']}
        idempotencyKey={addModalKey}
        onClose={() => setAddModalOpen(false)}
        onSubmit={handleAddExpenseSubmit}
      />

      <CreateGroupModal
        open={createGroupOpen}
        submitting={creatingGroup}
        onClose={() => setCreateGroupOpen(false)}
        onSubmit={handleCreateGroup}
      />

      <AddMemberModal
        open={addMemberOpen}
        groupName={balances?.group.name ?? 'Flatmates'}
        submitting={addingMember}
        onClose={() => setAddMemberOpen(false)}
        onSubmit={handleAddMember}
      />

      <AddPersonalExpenseModal
        open={addPersonalOpen}
        submitting={savingPersonal}
        onClose={() => setAddPersonalOpen(false)}
        onSubmit={handleAddPersonalExpense}
      />

      <SettleDrawer
        settlement={activeSettlement}
        submitting={settling}
        onClose={() => setActiveSettlement(null)}
        onConfirm={handleConfirmSettlement}
      />

      <Toast
        message={toast?.message ?? null}
        variant={toast?.variant}
        onDismiss={() => setToast(null)}
      />
    </div>
  );
}
