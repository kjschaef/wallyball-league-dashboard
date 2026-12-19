import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Loader2, Users } from "lucide-react";

interface Player {
  id: number;
  name: string;
}

interface PlayerSelectorDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  allPlayers: Player[];
  selectedPlayers: number[];
  onTogglePlayer: (playerId: number) => void;
  onCancel: () => void;
  onGenerateTeams: () => void;
  isLoading: boolean;
}

export function PlayerSelectorDialog({
  isOpen,
  onOpenChange,
  allPlayers,
  selectedPlayers,
  onTogglePlayer,
  onCancel,
  onGenerateTeams,
  isLoading,
}: PlayerSelectorDialogProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader className="pb-2 border-b border-[#E5DEC9]">
          <DialogTitle className="flex items-center gap-2 font-display text-xl font-extrabold text-[#191D23]">
            <Users className="h-5 w-5 text-[#1D4ED8]" />
            Select Available Players
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5">
          <div className="text-xs sm:text-sm text-[#525866]">
            Select the players who are on the court today. Coach AI will balance the matchups using career Elo ratings.
          </div>

          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="font-display text-base font-extrabold text-[#191D23]">
                Available Players
              </h3>
              <span className="font-mono text-xs font-bold text-[#525866]">
                {selectedPlayers.length} selected
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {Array.isArray(allPlayers) && allPlayers.map((player) => {
                const isSelected = selectedPlayers.includes(player.id);

                return (
                  <button
                    key={player.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onTogglePlayer(player.id)}
                    className={`px-3 py-2 rounded-md text-sm font-bold border-[1.5px] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                      isSelected
                        ? 'bg-[#1D4ED8] text-white border-[#191D23] shadow-[2px_2px_0_#191D23]'
                        : 'bg-[#FAF7F2] text-[#191D23] border-[#191D23]/40 hover:bg-[#F1ECE1]'
                    }`}
                  >
                    {player.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 pt-4 border-t border-[#E5DEC9]">
            <div className="text-xs font-semibold text-[#525866]">
              Selected: <span className="font-mono text-[#191D23]">{selectedPlayers.length}</span> players
              {selectedPlayers.length >= 4 && (
                <span className="text-[#15803D] font-bold ml-2">Ready for team suggestions</span>
              )}
            </div>

            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={onCancel}>
                Cancel
              </Button>
              <Button
                onClick={onGenerateTeams}
                disabled={selectedPlayers.length < 4 || isLoading}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Generating...
                  </>
                ) : (
                  'Generate Teams'
                )}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
