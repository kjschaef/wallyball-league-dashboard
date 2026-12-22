'use client';

import { Trophy, BarChart3, Target, ShieldCheck } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from './ui/dialog';
import { PROVISIONAL_THRESHOLD } from '../lib/elo';

interface PowerRankingsExplainerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function PowerRankingsExplainerModal({ isOpen, onClose }: PowerRankingsExplainerModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto p-6 bg-white rounded-[12px] border-2 border-[#191D23] shadow-[4px_4px_0_#191D23]">
        <DialogHeader className="space-y-1.5 pb-3 border-b-2 border-[#191D23]">
          <DialogTitle className="font-display text-xl font-extrabold text-[#191D23]">
            How League Power Rankings Work
          </DialogTitle>
          <DialogDescription className="text-xs text-[#525866]">
            A transparent guide to player ratings, match calculations, and skill tiers in CFA Wallyball.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2 text-[#191D23]">
          {/* Season Race vs Power Rankings */}
          <div className="bg-[#FAF7F2] p-4 rounded-[10px] border-[1.5px] border-[#191D23] space-y-2.5">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#D97706]" />
              <h3 className="font-display text-sm font-extrabold text-[#191D23]">
                Season Race vs. League Power Rankings
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="bg-white p-3 rounded-lg border border-[#191D23]/30">
                <span className="font-bold text-[#191D23] block mb-1">Season Race (Standings)</span>
                <p className="text-[#525866] leading-relaxed">
                  Tracks performance <strong className="text-[#191D23]">this quarter only</strong> based on win percentage and games won. Resets every 3 months. Qualifying for standings requires 50+ games and at least 1 game per month.
                </p>
              </div>
              <div className="bg-[#191D23] text-[#FAF7F2] p-3 rounded-lg border border-[#191D23]">
                <span className="font-bold text-[#F59E0B] block mb-1">League Power Rankings</span>
                <p className="text-slate-300 leading-relaxed">
                  Your <strong className="text-white">permanent career Elo rating</strong> (starts at 1500). Persists across seasons and accounts for opponent strength and point margins.
                </p>
              </div>
            </div>
          </div>

          {/* Scored vs Unscored Games */}
          <div className="bg-[#FEF3C7]/60 p-4 rounded-[10px] border-[1.5px] border-[#191D23] space-y-2.5">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#D97706]" />
              <h3 className="font-display text-sm font-extrabold text-[#191D23]">
                Scored Games vs. Unscored Games
              </h3>
            </div>
            <p className="text-xs text-[#191D23]/80 leading-relaxed">
              Dominant wins earn larger rating swings through a logarithmic <strong>Margin of Victory (MOV)</strong> multiplier:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="bg-white p-3 rounded-lg border border-[#191D23]/30 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#191D23]">Scored Games</span>
                  <span className="font-mono text-[11px] font-bold bg-[#F59E0B] text-[#191D23] px-1.5 py-0.5 rounded">
                    Up to 2.0x Multiplier
                  </span>
                </div>
                <p className="text-[#525866] leading-relaxed">
                  When exact point scores are logged (e.g. 11–5), wider spreads scale the delta up to <strong>2.0x</strong>.
                </p>
              </div>
              <div className="bg-white p-3 rounded-lg border border-[#191D23]/30 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#191D23]">Unscored Games</span>
                  <span className="font-mono text-[11px] font-bold bg-[#F1ECE1] text-[#191D23] px-1.5 py-0.5 rounded">
                    1.0x Baseline
                  </span>
                </div>
                <p className="text-[#525866] leading-relaxed">
                  When only game wins are entered without point totals, games use the flat <strong>1.0x baseline multiplier</strong>.
                </p>
              </div>
            </div>
          </div>

          {/* Opponent Strength & Upsets */}
          <div className="bg-[#FAF7F2] p-4 rounded-[10px] border-[1.5px] border-[#191D23] space-y-2">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-[#15803D]" />
              <h3 className="font-display text-sm font-extrabold text-[#191D23]">
                Opponent Strength &amp; Upset Bonuses
              </h3>
            </div>
            <div className="space-y-1.5 text-xs text-[#525866] leading-relaxed">
              <p>• <strong className="text-[#191D23]">Team Average Ratings:</strong> Each side&apos;s pre-match average Elo sets the expected win probability.</p>
              <p>• <strong className="text-[#191D23]">Expected vs. Unexpected:</strong> Beating a higher-ranked team moves your rating significantly more than defeating lower-ranked opponents.</p>
              <p>• <strong className="text-[#191D23]">UPSET Stamp:</strong> When an underdog team wins, the match earns an <span className="inline-block bg-[#FEF3C7] text-[#92400E] border border-[#191D23] font-bold px-1.5 py-0.5 rounded text-[10px] uppercase">Upset</span> badge in match history.</p>
            </div>
          </div>

          {/* Provisional & Tiers */}
          <div className="bg-white p-4 rounded-[10px] border-[1.5px] border-[#191D23] space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#1D4ED8]" />
              <h3 className="font-display text-sm font-extrabold text-[#191D23]">
                Provisional Calibration &amp; Skill Tiers
              </h3>
            </div>
            <p className="text-xs text-[#525866]">
              A player&apos;s first <strong className="text-[#191D23]">{PROVISIONAL_THRESHOLD} career games</strong> are marked{' '}
              <span className="inline-block font-mono bg-[#FEF3C7] text-[#92400E] border border-[#191D23]/40 font-bold px-1.5 py-0.5 rounded text-[10px]">
                PROV (X/{PROVISIONAL_THRESHOLD})
              </span>{' '}
              with a higher K-factor (48) so ratings quickly settle into their true tier.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="bg-[#FAF7F2] p-2.5 rounded-lg border border-[#191D23]/30 text-center">
                <span className="font-display font-extrabold text-[#1D4ED8] block">Diamond</span>
                <span className="font-mono text-[#525866]">1650+</span>
              </div>
              <div className="bg-[#FAF7F2] p-2.5 rounded-lg border border-[#191D23]/30 text-center">
                <span className="font-display font-extrabold text-[#D97706] block">Gold</span>
                <span className="font-mono text-[#525866]">1525–1649</span>
              </div>
              <div className="bg-[#FAF7F2] p-2.5 rounded-lg border border-[#191D23]/30 text-center">
                <span className="font-display font-extrabold text-[#191D23] block">Silver</span>
                <span className="font-mono text-[#525866]">1400–1524</span>
              </div>
              <div className="bg-[#FAF7F2] p-2.5 rounded-lg border border-[#191D23]/30 text-center">
                <span className="font-display font-extrabold text-[#9A3412] block">Bronze</span>
                <span className="font-mono text-[#525866]">&lt; 1400</span>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-[#E5DEC9] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="varsity-btn px-4 py-2 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-xs rounded-md cursor-pointer"
          >
            Got it, close
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
