export type AuthenticatedUser = {
  id: string;
  email: string;
  nickname: string;
  singleSeotdaPoints: number;
  multiSeotdaPoints: number;
};

export type AuthenticatedRequest = {
  headers: { authorization?: string };
  user?: AuthenticatedUser;
};
