export interface Movie {
  flip: string;
  answer: string;
  lang: 'de' | 'en' | 'both';
  actor: string;
  year: number;
  quote: string;
  revealThreshold?: number;
}

export type CellStatus = 'empty' | 'correct' | 'incorrect' | 'revealed' | 'revealed-red';

export interface AnswerCell {
  char: string;
  guess: string;
  status: CellStatus;
  isFirstFive: boolean;
}
