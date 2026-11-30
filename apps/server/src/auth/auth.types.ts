export type AuthenticatedUser = {
  id: string;
  email: string;
  nickname: string;
};

export type AuthenticatedRequest = {
  headers: { authorization?: string };
  user?: AuthenticatedUser;
};
