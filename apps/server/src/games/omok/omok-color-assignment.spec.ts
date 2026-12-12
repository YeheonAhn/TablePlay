import { OmokColor } from '@prisma/client';
import { assignMultiplayerColors, assignSinglePlayerColors } from './omok-color-assignment';

describe('Omok color assignment', () => {
  it('randomly assigns the single-player color', () => {
    expect(assignSinglePlayerColors(0)).toEqual({ player: OmokColor.BLACK, opponent: OmokColor.WHITE });
    expect(assignSinglePlayerColors(0.99)).toEqual({ player: OmokColor.WHITE, opponent: OmokColor.BLACK });
  });

  it('alternates the single-player color after the previous game', () => {
    expect(assignSinglePlayerColors(0, OmokColor.BLACK).player).toBe(OmokColor.WHITE);
    expect(assignSinglePlayerColors(0, OmokColor.WHITE).player).toBe(OmokColor.BLACK);
  });

  it('gives the host black in the first multiplayer match', () => {
    expect(assignMultiplayerColors(['host', 'guest'], 0)).toEqual([
      { userId: 'host', color: OmokColor.BLACK },
      { userId: 'guest', color: OmokColor.WHITE },
    ]);
  });

  it('swaps colors for the next match', () => {
    expect(assignMultiplayerColors(['host', 'guest'], 1)).toEqual([
      { userId: 'host', color: OmokColor.WHITE },
      { userId: 'guest', color: OmokColor.BLACK },
    ]);
  });
});
