import { OmokColor } from '@prisma/client';

export function assignSinglePlayerColors(randomValue = Math.random(), previousColor?: OmokColor) {
  const playerColor = previousColor
    ? previousColor === OmokColor.BLACK
      ? OmokColor.WHITE
      : OmokColor.BLACK
    : randomValue < 0.5
      ? OmokColor.BLACK
      : OmokColor.WHITE;
  return {
    player: playerColor,
    opponent: playerColor === OmokColor.BLACK ? OmokColor.WHITE : OmokColor.BLACK,
  };
}

export function assignMultiplayerColors(userIds: string[], completedMatchCount: number) {
  if (userIds.length !== 2) throw new Error('Omok multiplayer requires exactly two players.');
  const firstPlayerColor = completedMatchCount % 2 === 0 ? OmokColor.BLACK : OmokColor.WHITE;
  const secondPlayerColor = firstPlayerColor === OmokColor.BLACK ? OmokColor.WHITE : OmokColor.BLACK;
  return [
    { userId: userIds[0], color: firstPlayerColor },
    { userId: userIds[1], color: secondPlayerColor },
  ];
}
