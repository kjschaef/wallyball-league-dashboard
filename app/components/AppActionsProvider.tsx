'use client';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  ReactNode,
} from 'react';
import { X } from 'lucide-react';
import {
  RecordMatchModal,
  type MatchPayload,
  type RecordMatchMode,
} from './RecordMatchModal';
import { PlayerSelectorDialog } from './PlayerSelectorDialog';
import { ChatBot } from './ChatBot';
import { PlayerDossierDrawer } from './PlayerDossierDrawer';
import { useAdmin } from './AdminProvider';

export interface MatchSubmissionStatus {
  tone: 'success' | 'error' | 'info';
  message: string;
}

export interface ToastMessage {
  message: string;
  tone: 'default' | 'success' | 'error';
}

interface PlayerData {
  name: string;
  startYear: number | null;
}

interface Player {
  id: number;
  name: string;
}

interface SuggestedTeamPlayer {
  id: number;
}

interface SuggestedMatchup {
  teamOne: SuggestedTeamPlayer[];
  teamTwo: SuggestedTeamPlayer[];
}

interface OpenRecordMatchOpts {
  suggestedTeams?: { teamOne: number[]; teamTwo: number[] };
  prefilledWins?: { teamOneWins: number; teamTwoWins: number };
  initialMode?: RecordMatchMode;
}

interface AppActionsContextType {
  openRecordMatch: (opts?: OpenRecordMatchOpts) => void;
  openAddPlayer: () => void;
  openTeamSuggestions: () => void;
  openCoachAI: (initialMessage?: string) => void;
  openPlayerDossier: (playerId: number) => void;
  refreshKey: number;
  triggerRefresh: () => void;
  matchSubmissionStatus: MatchSubmissionStatus | null;
  clearMatchSubmissionStatus: () => void;
  showToast: (message: string, tone?: 'default' | 'success' | 'error') => void;
  focusedPlayerId: number | null;
  setFocusedPlayerId: (id: number | null) => void;
}

const noop = () => {};

const AppActionsContext = createContext<AppActionsContextType>({
  openRecordMatch: noop,
  openAddPlayer: noop,
  openTeamSuggestions: noop,
  openCoachAI: noop,
  openPlayerDossier: noop,
  refreshKey: 0,
  triggerRefresh: noop,
  matchSubmissionStatus: null,
  clearMatchSubmissionStatus: noop,
  showToast: noop,
  focusedPlayerId: null,
  setFocusedPlayerId: noop,
});

export const useAppActions = () => useContext(AppActionsContext);

function AddPlayerModal({
  isOpen,
  onClose,
  onSubmit,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: PlayerData) => Promise<void>;
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);

    const formData = new FormData(e.currentTarget);
    const name = formData.get('name') as string;
    const startYear = formData.get('startYear') as string;

    const playerData: PlayerData = {
      name,
      startYear: startYear ? parseInt(startYear, 10) : null,
    };

    try {
      await onSubmit(playerData);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-[#191D23]/65 backdrop-blur-[1px] flex justify-center items-center z-50 p-4">
      <div className="bg-white border-2 border-[#191D23] shadow-[4px_4px_0_#191D23] rounded-[12px] p-6 w-full max-w-md relative">
        <button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          aria-label="Close modal"
          className="absolute top-4 right-4 p-1 rounded-md text-[#525866] hover:bg-[#F1ECE1] hover:text-[#191D23] transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
        <h2 className="font-display text-xl font-extrabold text-[#191D23] mb-1">
          Add New Player
        </h2>
        <p className="text-xs text-[#525866] mb-4">
          Add a player to the CFA Wallyball league roster.
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="add-player-name" className="block text-sm font-semibold text-[#191D23]">
              Name
            </label>
            <input
              id="add-player-name"
              name="name"
              type="text"
              required
              className="w-full px-3 py-2 border-[1.5px] border-[#191D23]/40 rounded-md bg-white text-[#191D23] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]"
              placeholder="Enter player name"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="add-player-start-year" className="block text-sm font-semibold text-[#191D23]">
              Start Year (Optional)
            </label>
            <input
              id="add-player-start-year"
              name="startYear"
              type="number"
              min="1900"
              max="2100"
              className="w-full px-3 py-2 border-[1.5px] border-[#191D23]/40 rounded-md bg-white text-[#191D23] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]"
              placeholder="e.g., 2024"
            />
          </div>
          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 px-4 py-2 border-[1.5px] border-[#191D23] bg-white text-[#191D23] font-semibold rounded-md hover:bg-[#F1ECE1] transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 px-4 py-2 bg-[#1D4ED8] text-white font-bold rounded-md varsity-btn hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {isSubmitting ? 'Adding...' : 'Add Player'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AppActionsProvider({ children }: { children: ReactNode }) {
  const { requireAdmin } = useAdmin();

  const [showRecordMatchModal, setShowRecordMatchModal] = useState(false);
  const [showAddPlayerModal, setShowAddPlayerModal] = useState(false);
  const [showPlayerSelectorDialog, setShowPlayerSelectorDialog] = useState(false);
  const [allPlayers, setAllPlayers] = useState<Player[]>([]);
  const [selectedPlayers, setSelectedPlayers] = useState<number[]>([]);
  const [isGeneratingTeams, setIsGeneratingTeams] = useState(false);
  const [suggestedTeams, setSuggestedTeams] = useState<{ teamOne: number[]; teamTwo: number[] } | undefined>(undefined);
  const [prefilledWins, setPrefilledWins] = useState<{ teamOneWins: number; teamTwoWins: number } | undefined>(undefined);
  const [recordMatchMode, setRecordMatchMode] = useState<RecordMatchMode | undefined>(undefined);
  const [refreshKey, setRefreshKey] = useState(0);
  const [matchSubmissionStatus, setMatchSubmissionStatus] = useState<MatchSubmissionStatus | null>(null);

  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatInitialMessage, setChatInitialMessage] = useState('');
  const [dossierPlayerId, setDossierPlayerId] = useState<number | null>(null);
  const [focusedPlayerId, setFocusedPlayerId] = useState<number | null>(null);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string, tone: 'default' | 'success' | 'error' = 'default') => {
    setToast({ message, tone });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const fetchPlayers = useCallback(async () => {
    try {
      const response = await fetch('/api/players');
      if (response.ok) {
        const data = await response.json();
        setAllPlayers(Array.isArray(data) ? data : []);
      }
    } catch (error) {
      console.error('Failed to fetch players:', error);
    }
  }, []);

  useEffect(() => {
    if (showPlayerSelectorDialog) {
      void fetchPlayers();
    }
  }, [showPlayerSelectorDialog, fetchPlayers]);

  const resetMatchFlow = useCallback(() => {
    setSuggestedTeams(undefined);
    setPrefilledWins(undefined);
    setRecordMatchMode(undefined);
  }, []);

  const openRecordMatch = useCallback((opts?: OpenRecordMatchOpts) => {
    setMatchSubmissionStatus(null);
    setSuggestedTeams(opts?.suggestedTeams);
    setPrefilledWins(opts?.prefilledWins);
    setRecordMatchMode(opts?.initialMode);
    setShowRecordMatchModal(true);
  }, []);

  const closeRecordMatchModal = useCallback(() => {
    setShowRecordMatchModal(false);
    resetMatchFlow();
  }, [resetMatchFlow]);

  const handleWhiteboardLogged = useCallback(
    (count: number, date: string) => {
      setRefreshKey((prev) => prev + 1);
      showToast(`Logged ${count} match${count !== 1 ? 'es' : ''} for ${date}.`, 'success');
    },
    [showToast]
  );

  const openAddPlayer = useCallback(() => {
    setShowAddPlayerModal(true);
  }, []);

  const openTeamSuggestions = useCallback(() => {
    setShowPlayerSelectorDialog(true);
  }, []);

  const openCoachAI = useCallback((initialMessage?: string) => {
    setChatInitialMessage(initialMessage ?? '');
    setIsChatOpen(true);
  }, []);

  const openPlayerDossier = useCallback((playerId: number) => {
    setDossierPlayerId(playerId);
  }, []);

  const triggerRefresh = useCallback(() => {
    setRefreshKey((prev) => prev + 1);
  }, []);

  const clearMatchSubmissionStatus = useCallback(() => {
    setMatchSubmissionStatus(null);
  }, []);

  const createMatch = async (matchData: MatchPayload) => {
    const apiPayload = {
      teamOnePlayerOneId: matchData.teamOnePlayers[0] || null,
      teamOnePlayerTwoId: matchData.teamOnePlayers[1] || null,
      teamOnePlayerThreeId: matchData.teamOnePlayers[2] || null,
      teamTwoPlayerOneId: matchData.teamTwoPlayers[0] || null,
      teamTwoPlayerTwoId: matchData.teamTwoPlayers[1] || null,
      teamTwoPlayerThreeId: matchData.teamTwoPlayers[2] || null,
      teamOneGamesWon: matchData.teamOneGamesWon,
      teamTwoGamesWon: matchData.teamTwoGamesWon,
      date: matchData.date,
      gameScores: matchData.gameScores,
    };

    return fetch('/api/matches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(apiPayload),
    });
  };

  const completeMatchRecording = (newMatch: unknown) => {
    setShowRecordMatchModal(false);
    resetMatchFlow();
    setRefreshKey((prev) => prev + 1);
    const warnings = (newMatch as { warnings?: unknown } | null)?.warnings;
    const warningText = Array.isArray(warnings)
      ? warnings.filter((w): w is string => typeof w === 'string').join(' ')
      : '';
    const msg = warningText
      ? `Match recorded successfully. ${warningText}`
      : 'Match recorded successfully.';
    setMatchSubmissionStatus({ tone: 'success', message: msg });
    showToast(msg, 'success');
  };

  const handleRecordMatchSubmit = async (matchData: MatchPayload) => {
    setMatchSubmissionStatus(null);

    const submit = async () => {
      const response = await createMatch(matchData);

      if (!response.ok) {
        if (response.status === 401) {
          setMatchSubmissionStatus({
            tone: 'info',
            message: 'Admin authentication required to record this match.',
          });
          throw new Error('UNAUTHORIZED');
        }
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to record match');
      }

      const newMatch = await response.json();
      completeMatchRecording(newMatch);
    };

    try {
      await submit();
      return true;
    } catch (error: unknown) {
      if (error instanceof Error && error.message === 'UNAUTHORIZED') {
        try {
          const success = await requireAdmin(submit);
          if (!success) {
            setMatchSubmissionStatus(null);
          }
          return success;
        } catch (retryError: unknown) {
          const msg = `Failed to record match: ${retryError instanceof Error ? retryError.message : 'Unknown error'}`;
          setMatchSubmissionStatus({ tone: 'error', message: msg });
          showToast(msg, 'error');
          return false;
        }
      }
      console.error('Error recording match:', error);
      const msg = `Failed to record match: ${error instanceof Error ? error.message : 'Unknown error'}`;
      setMatchSubmissionStatus({ tone: 'error', message: msg });
      showToast(msg, 'error');
      return false;
    }
  };

  const handleAddPlayerSubmit = async (playerData: PlayerData) => {
    const submit = async () => {
      const response = await fetch('/api/players', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(playerData),
      });

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('UNAUTHORIZED');
        }
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to add player');
      }

      await response.json();
      setShowAddPlayerModal(false);
      await fetchPlayers();
      setRefreshKey((prev) => prev + 1);
      showToast(`Player "${playerData.name}" has been added successfully!`, 'success');
    };

    try {
      await submit();
    } catch (error: unknown) {
      if (error instanceof Error && error.message === 'UNAUTHORIZED') {
        try {
          await requireAdmin(submit);
        } catch (retryError: unknown) {
          showToast(`Failed to add player: ${retryError instanceof Error ? retryError.message : 'Unknown error'}`, 'error');
        }
        return;
      }
      console.error('Error adding player:', error);
      showToast(`Failed to add player: ${error instanceof Error ? error.message : 'Unknown error'}`, 'error');
    }
  };

  const handleTogglePlayer = (playerId: number) => {
    setSelectedPlayers((prev) =>
      prev.includes(playerId) ? prev.filter((id) => id !== playerId) : [...prev, playerId]
    );
  };

  const handleGenerateTeams = async () => {
    setIsGeneratingTeams(true);
    try {
      const response = await fetch('/api/chatbot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Create balanced team matchups for wallyball using players with IDs: ${selectedPlayers.join(', ')}. I need exactly ONE team suggestion with no duplicate players between teams. Each player should only appear on one team.`,
          context: {
            type: 'team_suggestion',
            players: selectedPlayers,
          },
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to generate teams');
      }

      const data = await response.json();
      if (data.additionalData && data.additionalData.length > 0) {
        const firstMatchup = data.additionalData[0] as SuggestedMatchup;
        setSuggestedTeams({
          teamOne: firstMatchup.teamOne.map((player) => player.id),
          teamTwo: firstMatchup.teamTwo.map((player) => player.id),
        });
        setShowPlayerSelectorDialog(false);
        openRecordMatch({
          suggestedTeams: {
            teamOne: firstMatchup.teamOne.map((player) => player.id),
            teamTwo: firstMatchup.teamTwo.map((player) => player.id),
          },
        });
      } else {
        throw new Error('No team suggestions received');
      }
    } catch (error) {
      console.error('Error generating teams:', error);
      showToast('Failed to generate teams. Please try again.', 'error');
    } finally {
      setIsGeneratingTeams(false);
    }
  };

  const handleUseTeams = (teamOne: number[], teamTwo: number[]) => {
    openRecordMatch({ suggestedTeams: { teamOne, teamTwo } });
  };

  const handleRecordFromChat = (
    teamOne: number[],
    teamTwo: number[],
    teamOneWins: number,
    teamTwoWins: number
  ) => {
    openRecordMatch({
      suggestedTeams: { teamOne, teamTwo },
      prefilledWins: { teamOneWins, teamTwoWins },
    });
  };

  const toastDotColor =
    toast?.tone === 'success'
      ? 'bg-[#4ADE80]'
      : toast?.tone === 'error'
        ? 'bg-[#F87171]'
        : 'bg-[#F59E0B]';

  return (
    <AppActionsContext.Provider
      value={{
        openRecordMatch,
        openAddPlayer,
        openTeamSuggestions,
        openCoachAI,
        openPlayerDossier,
        refreshKey,
        triggerRefresh,
        matchSubmissionStatus,
        clearMatchSubmissionStatus,
        showToast,
        focusedPlayerId,
        setFocusedPlayerId,
      }}
    >
      {children}

      {/* Non-blocking Global Toast */}
      {toast && (
        <div
          className="fixed top-16 left-1/2 -translate-x-1/2 z-[70] pointer-events-none px-4 w-full max-w-md flex justify-center"
          role="status"
          aria-live="polite"
        >
          <div className="pointer-events-auto bg-[#191D23] text-[#FAF7F2] border-[1.5px] border-[#191D23] shadow-[3px_3px_0_#1D4ED8] rounded-md px-4 py-2.5 text-xs font-semibold flex items-center gap-2.5">
            <span className={`w-2 h-2 rounded-full shrink-0 ${toastDotColor}`} />
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      <RecordMatchModal
        isOpen={showRecordMatchModal}
        onClose={closeRecordMatchModal}
        onSubmit={handleRecordMatchSubmit}
        suggestedTeams={suggestedTeams}
        prefilledWins={prefilledWins}
        initialMode={recordMatchMode}
        onWhiteboardLogged={handleWhiteboardLogged}
      />

      <AddPlayerModal
        isOpen={showAddPlayerModal}
        onClose={() => setShowAddPlayerModal(false)}
        onSubmit={handleAddPlayerSubmit}
      />

      <PlayerSelectorDialog
        isOpen={showPlayerSelectorDialog}
        onOpenChange={setShowPlayerSelectorDialog}
        allPlayers={allPlayers}
        selectedPlayers={selectedPlayers}
        onTogglePlayer={handleTogglePlayer}
        onCancel={() => setShowPlayerSelectorDialog(false)}
        onGenerateTeams={handleGenerateTeams}
        isLoading={isGeneratingTeams}
      />

      <ChatBot
        hideFloatingTrigger={true}
        onUseMatchup={handleUseTeams}
        onRecordMatch={handleRecordFromChat}
        isOpen={isChatOpen}
        onOpenChange={(open) => {
          setIsChatOpen(open);
          if (!open) setChatInitialMessage('');
        }}
        initialMessage={chatInitialMessage}
      />

      <PlayerDossierDrawer
        playerId={dossierPlayerId}
        onClose={() => setDossierPlayerId(null)}
        onHighlightPlayer={(id) => setFocusedPlayerId(id)}
      />
    </AppActionsContext.Provider>
  );
}
