import { parentPort } from 'node:worker_threads';
import { OmokAi } from './omok-ai';
import { OmokPlayer, OmokState } from './omok.types';

parentPort?.on('message', ({ state, color }: { state: OmokState; color: OmokPlayer }) => {
  try {
    parentPort?.postMessage({ move: OmokAi.chooseMove(state, color) });
  } catch (error) {
    parentPort?.postMessage({ error: error instanceof Error ? error.message : 'Failed to calculate an Omok move.' });
  }
});
