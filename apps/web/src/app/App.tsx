import { FormEvent, useEffect, useRef, useState } from "react";

type Card = { suit: string; rank: string };
type User = { id: string; email: string; nickname: string; singleSeotdaPoints: number; multiSeotdaPoints: number };
type RecordItem = {
  id: string;
  gameType: string;
  playMode: string;
  outcome: string;
  playedAt: string;
};
type Room = {
  id: string;
  roomName: string;
  gameType: string;
  roomStatus: string;
  maxCapacity: number;
  participantCount?: number;
  participants: { isReady: boolean; user: { id: string; nickname: string } }[];
};
type BlackjackState = {
  playerHand: Card[];
  dealerHand: Card[];
  phase: "PLAYER_TURN" | "DEALER_TURN" | "FINISHED";
  result?: "PLAYER_WIN" | "DEALER_WIN" | "DRAW";
};
type OmokStone = "EMPTY" | "BLACK" | "WHITE";
type OmokState = {
  board: OmokStone[][];
  currentPlayer: "BLACK" | "WHITE";
  phase: "PLAYING" | "FINISHED";
  result?: "BLACK_WIN" | "WHITE_WIN" | "DRAW";
  lastMove?: { row: number; column: number };
  forbiddenMove?: "OVERLINE" | "DOUBLE_THREE" | "DOUBLE_FOUR";
  turnDeadlineAt?: string;
};
type TicTacToeMark = "EMPTY" | "X" | "O";
type TicTacToeState = {
  board: TicTacToeMark[];
  currentPlayer: "X" | "O";
  phase: "PLAYING" | "FINISHED";
  result?: "X_WIN" | "O_WIN" | "DRAW";
  lastMove?: number;
  turnDeadlineAt?: string;
};
type SeotdaCard = { month: number; suit: "SPADE" | "DIAMOND"; gwang: boolean };
type SeotdaHand = { name: string; rank: number; strength: string; selectedCardIndexes: [number, number]; special?: "AMHAENG_EOSA" | "DDAENGJABI" | "GUSA"; specialDescription?: string };
type SeotdaPlayerState = { userId: string | null; playerType: "USER" | "COMPUTER"; cards: SeotdaCard[]; openCardIndex: number; contribution: number; folded: boolean; lastAction?: "HALF" | "CALL" | "DIE"; hand?: SeotdaHand };
type SeotdaState = { phase: "OPEN_CARD_SELECTION" | "INITIAL_BETTING" | "FINAL_BETTING" | "FINISHED"; bettingRound: 1 | 2; activePlayerIndex: number; pot: number; currentBet: number; players: SeotdaPlayerState[]; result?: "PLAYER_WIN" | "AI_WIN" | "DRAW"; winnerIndex?: number; finishReason?: "FOLD" | "SHOWDOWN" };
type SessionPlayer = { userId: string | null; playerType: "USER" | "COMPUTER"; turnOrder: number; stoneColor?: "BLACK" | "WHITE" };
type Session = { id: string; gameType: string; state: BlackjackState | OmokState | TicTacToeState | SeotdaState; players: SessionPlayer[] };
type MultiplayerPlayerState = { userId: string; hand: Card[]; stood: boolean; result?: "PLAYER_WIN" | "DEALER_WIN" | "DRAW" };
type MultiplayerBlackjackState = {
  players: MultiplayerPlayerState[];
  dealerHand: Card[];
  phase: "PLAYER_TURN" | "DEALER_TURN" | "FINISHED";
  activePlayerIndex: number;
};
type MultiplayerBlackjackSession = { id: string; roomId: string; gameType: "BLACKJACK"; state: MultiplayerBlackjackState; players: SessionPlayer[] };
type MultiplayerOmokSession = { id: string; roomId: string; gameType: "OMOK"; state: OmokState; players: SessionPlayer[] };
type MultiplayerTicTacToeSession = { id: string; roomId: string; gameType: "TIC_TAC_TOE"; state: TicTacToeState; players: SessionPlayer[] };
type MultiplayerSeotdaSession = { id: string; roomId: string; gameType: "SEOTDA"; state: SeotdaState; players: SessionPlayer[] };
type MultiplayerSession = MultiplayerBlackjackSession | MultiplayerOmokSession | MultiplayerTicTacToeSession | MultiplayerSeotdaSession;
type View = "home" | "blackjack" | "omok" | "tictactoe" | "seotda" | "multiplayer" | "lobby" | "mypage" | "records";
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3000/api";
const WS_BASE_URL = import.meta.env.VITE_WS_BASE_URL ?? "ws://localhost:3000";
const TOKEN_KEY = "tableplay.accessToken";
const VIEW_KEY = "tableplay.view";
const SESSION_KEY = "tableplay.singleSession";
const MULTIPLAYER_SESSION_KEY = "tableplay.multiplayerSession";
const LOBBY_ROOM_KEY = "tableplay.lobbyRoomId";

function readStored<T>(key: string): T | null {
  try {
    const value = localStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : null;
  } catch {
    localStorage.removeItem(key);
    return null;
  }
}

function getInitialToken() {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const googleToken = hash.get("google_token");
  if (googleToken) {
    localStorage.setItem(TOKEN_KEY, googleToken);
    window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
    return googleToken;
  }
  return localStorage.getItem(TOKEN_KEY);
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  if (!response.ok) {
    const error = await response
      .json()
      .catch(() => ({ message: "요청에 실패했습니다." }));
    throw new Error(
      Array.isArray(error.message) ? error.message.join(", ") : error.message,
    );
  }
  return response.json() as Promise<T>;
}

export function App() {
  const [token, setToken] = useState<string | null>(() => getInitialToken());
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nickname, setNickname] = useState("");
  const [session, setSession] = useState<Session | null>(() => readStored<Session>(SESSION_KEY));
  const [multiplayerSession, setMultiplayerSession] = useState<MultiplayerSession | null>(() => readStored<MultiplayerSession>(MULTIPLAYER_SESSION_KEY));
  const [lobbyRoomId, setLobbyRoomId] = useState<string | null>(() => localStorage.getItem(LOBBY_ROOM_KEY));
  const [view, setView] = useState<View>(() => (localStorage.getItem(VIEW_KEY) as View | null) ?? "home");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    request<User>("/auth/me", {}, token)
      .then(setUser)
      .catch(() => logout());
  }, [token]);

  useEffect(() => {
    localStorage.setItem(VIEW_KEY, view);
  }, [view]);

  useEffect(() => {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  }, [session]);

  useEffect(() => {
    if (multiplayerSession) localStorage.setItem(MULTIPLAYER_SESSION_KEY, JSON.stringify(multiplayerSession));
    else localStorage.removeItem(MULTIPLAYER_SESSION_KEY);
  }, [multiplayerSession]);

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setSession(null);
    setMultiplayerSession(null);
    localStorage.removeItem(VIEW_KEY);
    localStorage.removeItem(LOBBY_ROOM_KEY);
    setView("home");
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const path = authMode === "login" ? "/auth/login" : "/auth/register";
      const body =
        authMode === "login"
          ? { email, password }
          : { email, nickname, password };
      const result = await request<{ accessToken: string; user: User }>(path, {
        method: "POST",
        body: JSON.stringify(body),
      });
      localStorage.setItem(TOKEN_KEY, result.accessToken);
      setToken(result.accessToken);
      setUser(result.user);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "인증에 실패했습니다.",
      );
    } finally {
      setLoading(false);
    }
  }

  function startGoogleAuth() {
    window.location.assign(`${API_BASE_URL}/auth/google`);
  }

  async function startBlackjack() {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      setSession(
        await request<Session>(
          "/game-sessions",
          {
            method: "POST",
            body: JSON.stringify({ gameType: "BLACKJACK", playMode: "SINGLE" }),
          },
          token,
        ),
      );
      setView("blackjack");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "게임을 시작할 수 없습니다.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function startOmok() {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      setSession(
        await request<Session>(
          "/game-sessions",
          {
            method: "POST",
            body: JSON.stringify({ gameType: "OMOK", playMode: "SINGLE" }),
          },
          token,
        ),
      );
      setView("omok");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "오목을 시작하지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }

  async function startTicTacToe() {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      setSession(await request<Session>("/game-sessions", {
        method: "POST",
        body: JSON.stringify({ gameType: "TIC_TAC_TOE", playMode: "SINGLE" }),
      }, token));
      setView("tictactoe");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "틱택토를 시작하지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }

  async function startSeotda() {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      setSession(await request<Session>("/game-sessions", { method: "POST", body: JSON.stringify({ gameType: "SEOTDA", playMode: "SINGLE" }) }, token));
      setView("seotda");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "섯다를 시작하지 못했습니다.");
    } finally { setLoading(false); }
  }

  async function sendAction(action: "HIT" | "STAND") {
    if (!token || !session) return;
    setLoading(true);
    setError("");
    try {
      setSession(
        await request<Session>(
          `/game-sessions/${session.id}/actions`,
          { method: "POST", body: JSON.stringify({ action }) },
          token,
        ),
      );
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "게임 행동을 처리할 수 없습니다.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function sendOmokMove(row: number, column: number) {
    if (!token || !session || session.gameType !== "OMOK") return;
    setLoading(true);
    setError("");
    try {
      setSession(
        await request<Session>(
          `/game-sessions/${session.id}/actions`,
          { method: "POST", body: JSON.stringify({ row, column }) },
          token,
        ),
      );
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "오목 착수를 처리하지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }

  async function sendTicTacToeMove(cell: number) {
    if (!token || !session || session.gameType !== "TIC_TAC_TOE") return;
    setLoading(true);
    setError("");
    try {
      setSession(await request<Session>(`/game-sessions/${session.id}/actions`, {
        method: "POST",
        body: JSON.stringify({ cell }),
      }, token));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "틱택토 수를 처리하지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }

  async function sendSeotdaAction(action: "HALF" | "CALL" | "DIE" | "SELECT_CARD", cardIndex?: number) {
    if (!token || !session || session.gameType !== "SEOTDA") return;
    setLoading(true);
    setError("");
    try {
      const nextSession = await request<Session>(`/game-sessions/${session.id}/actions`, { method: "POST", body: JSON.stringify({ action, cardIndex }) }, token);
      setSession(nextSession);
      if ((nextSession.state as SeotdaState).phase === "FINISHED") setUser(await request<User>("/auth/me", {}, token));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "섯다 배팅을 처리하지 못했습니다.");
    } finally { setLoading(false); }
  }

  async function refreshCurrentUser() {
    if (token) setUser(await request<User>("/auth/me", {}, token));
  }

  if (!token || !user)
    return (
      <main className="auth-layout">
        <section className="intro-panel">
          <p className="eyebrow">TABLEPLAY</p>
          <h1>오늘은 뭘 해볼까?</h1>
          <p>우리끼리 즐기는 작은 게임 세상</p>
        </section>
        <form className="auth-card" onSubmit={submitAuth}>
          <p className="eyebrow">ACCOUNT</p>
          <h2>{authMode === "login" ? "다시 오셨군요" : "계정 만들기"}</h2>
          {authMode === "register" && (
            <label>
              닉네임
              <input
                value={nickname}
                onChange={(event) => setNickname(event.target.value)}
                required
                minLength={2}
                maxLength={50}
              />
            </label>
          )}
          <label>
            이메일
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label>
            비밀번호
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              minLength={8}
            />
          </label>
          {error && <p className="error-message">{error}</p>}
          <button className="primary-button" disabled={loading} type="submit">
            {loading
              ? "처리 중..."
              : authMode === "login"
                ? "로그인"
                : "회원가입"}
          </button>
          <button className="secondary-button" type="button" onClick={startGoogleAuth}>
            {authMode === "login" ? "Google로 로그인" : "Google로 회원가입"}
          </button>
          <button
            className="text-button"
            type="button"
            onClick={() => {
              setAuthMode(authMode === "login" ? "register" : "login");
              setError("");
            }}
          >
            {authMode === "login"
              ? "처음이라면 회원가입"
              : "이미 계정이 있다면 로그인"}
          </button>
        </form>
      </main>
    );

  if (view === "mypage")
    return (
      <MyPage
        user={user}
        token={token}
        onUserUpdated={setUser}
        onLogout={logout}
        onHome={() => setView("home")}
        onRecords={() => setView("records")}
      />
    );
  if (view === "records")
    return (
      <Records
        token={token}
        onHome={() => setView("home")}
        onProfile={() => setView("mypage")}
      />
    );
  if (view === "lobby")
    return <Lobby token={token} user={user} initialRoomId={lobbyRoomId} onHome={() => { setLobbyRoomId(null); setView("home"); }} onRecords={() => setView("records")} onProfile={() => setView("mypage")} onSessionStarted={(nextSession) => { setLobbyRoomId(null); setMultiplayerSession(nextSession); setView("multiplayer"); }} />;
  if (view === "multiplayer" && multiplayerSession)
    return multiplayerSession.gameType === "OMOK"
      ? <MultiplayerOmok token={token} user={user} session={multiplayerSession} onBackToRoom={() => { setLobbyRoomId(multiplayerSession.roomId); setMultiplayerSession(null); setView("lobby"); }} />
      : multiplayerSession.gameType === "TIC_TAC_TOE"
        ? <MultiplayerTicTacToe token={token} user={user} session={multiplayerSession} onBackToRoom={() => { setLobbyRoomId(multiplayerSession.roomId); setMultiplayerSession(null); setView("lobby"); }} />
        : multiplayerSession.gameType === "SEOTDA"
          ? <MultiplayerSeotda token={token} user={user} session={multiplayerSession} onPointsChanged={refreshCurrentUser} onBackToRoom={() => { setLobbyRoomId(multiplayerSession.roomId); setMultiplayerSession(null); setView("lobby"); }} />
          : <MultiplayerBlackjack token={token} user={user} session={multiplayerSession} onBackToRoom={() => { setLobbyRoomId(multiplayerSession.roomId); setMultiplayerSession(null); setView("lobby"); }} />;
  if (view === "omok" && session && session.gameType === "OMOK") {
    const omokState = session.state as OmokState;
    const player = session.players.find((candidate) => candidate.userId === user.id);
    return <OmokBoardScreen state={omokState} playerColor={player?.stoneColor} loading={loading} error={error} onMove={sendOmokMove} onNewGame={startOmok} onHome={() => { setSession(null); setView("home"); }} onRecords={() => setView("records")} onProfile={() => setView("mypage")} onLogout={logout} nickname={user.nickname} points={user} />;
  }
  if (view === "tictactoe" && session && session.gameType === "TIC_TAC_TOE") {
    const ticTacToeState = session.state as TicTacToeState;
    return <TicTacToeScreen state={ticTacToeState} loading={loading} error={error} onMove={sendTicTacToeMove} onNewGame={startTicTacToe} onHome={() => { setSession(null); setView("home"); }} onRecords={() => setView("records")} onProfile={() => setView("mypage")} onLogout={logout} nickname={user.nickname} points={user} />;
  }
  if (view === "seotda" && session && session.gameType === "SEOTDA") {
    return <SeotdaScreen state={session.state as SeotdaState} user={user} loading={loading} error={error} onAction={sendSeotdaAction} onNewGame={startSeotda} onHome={() => { setSession(null); setView("home"); }} onRecords={() => setView("records")} onProfile={() => setView("mypage")} onLogout={logout} />;
  }
  if (view === "blackjack" && session && session.gameType === "BLACKJACK") {
    const blackjackState = session.state as BlackjackState;
    const finished = blackjackState.phase === "FINISHED";
    return (
      <main className="game-layout">
        <Header
          nickname={user.nickname}
          points={user}
          onHome={() => {
            setView("home");
            setSession(null);
          }}
          onRecords={() => setView("records")}
          onProfile={() => setView("mypage")}
          onLogout={logout}
        />
        <section className="table-card">
          <div className="table-header">
            <div>
              <p className="eyebrow">BLACKJACK TABLE</p>
              <h2>
                {finished
                  ? resultLabel(blackjackState.result)
                  : "당신의 차례입니다"}
              </h2>
            </div>
            <button
              className="secondary-button"
              onClick={startBlackjack}
              disabled={loading}
            >
              새 게임
            </button>
          </div>
          <div className="hands">
            <Hand title="DEALER" cards={blackjackState.dealerHand} />
            <Hand title="YOU" cards={blackjackState.playerHand} />
          </div>
          <div className="action-bar">
            <button
              className="secondary-button"
              onClick={() => sendAction("HIT")}
              disabled={loading || finished}
            >
              HIT
            </button>
            <button
              className="primary-button"
              onClick={() => sendAction("STAND")}
              disabled={loading || finished}
            >
              STAND
            </button>
          </div>
        </section>
        <Rules />
      </main>
    );
  }
  return (
    <Home
      nickname={user.nickname}
      points={user}
      loading={loading}
      error={error}
      onStart={startBlackjack}
      onOmok={startOmok}
      onTicTacToe={startTicTacToe}
      onSeotda={startSeotda}
      onLobby={() => setView("lobby")}
      onRecords={() => setView("records")}
      onProfile={() => setView("mypage")}
      onLogout={logout}
    />
  );
}

function Home({
  nickname,
  points,
  loading,
  error,
  onStart,
  onOmok,
  onTicTacToe,
  onSeotda,
  onLobby,
  onRecords,
  onProfile,
  onLogout,
}: {
  nickname: string;
  points: Pick<User, "singleSeotdaPoints" | "multiSeotdaPoints">;
  loading: boolean;
  error: string;
  onStart: () => void;
  onOmok: () => void;
  onTicTacToe: () => void;
  onSeotda: () => void;
  onLobby: () => void;
  onRecords: () => void;
  onProfile: () => void;
  onLogout: () => void;
}) {
  return (
    <main className="home-layout">
      <Header
        nickname={nickname}
        points={points}
        onHome={() => undefined}
        onRecords={onRecords}
        onProfile={onProfile}
        onLogout={onLogout}
      />
      <section className="home-hero">
        <p className="eyebrow">TABLEPLAY / GAME LOUNGE</p>
        <h1>오늘은 뭘 해볼까?</h1>
        <p>혼자서 즐겨도 좋고, 친구와 함께해도 좋아요.</p>
        <div className="mode-switch">
          <button type="button" className="mode-active">
            혼자 플레이
          </button>
          <button type="button" onClick={() => onLobby()}>
            친구와 플레이
          </button>
        </div>
      </section>
      <section className="game-section">
        <div className="section-title">
          <h2>게임 고르기</h2>
          <span>01 / 04</span>
        </div>
        <div className="game-grid">
          <GameCard
            title="오목"
            subtitle="5개를 이어요"
            color="pink"
            onClick={onOmok}
          />
          <GameCard
            title="틱택토"
            subtitle="빠르게 한 판"
            color="yellow"
            onClick={onTicTacToe}
          />
          <GameCard
            title="블랙잭"
            subtitle="21에 가까워지기"
            color="green"
            onClick={onStart}
          />
          <GameCard
            title="섯다"
            subtitle="패를 비교해요"
            color="purple"
            onClick={onSeotda}
          />
        </div>
      </section>
      {error && <p className="error-message page-error">{error}</p>}
      {loading && (
        <p className="loading-label">테이블을 준비하고 있습니다...</p>
      )}
      <footer>오늘의 게임을 골라 테이블에 앉아보세요.</footer>
    </main>
  );
}
function Header({
  nickname,
  points,
  onHome,
  onRecords,
  onProfile,
  onLogout,
}: {
  nickname: string;
  points?: Pick<User, "singleSeotdaPoints" | "multiSeotdaPoints">;
  onHome: () => void;
  onRecords: () => void;
  onProfile: () => void;
  onLogout: () => void;
}) {
  return (
    <header className="site-header">
      <button className="brand" onClick={onHome}>
        TABLEPLAY<small>우리끼리 즐기는 작은 게임 세상</small>
      </button>
      <nav>
        {points && <span className="seotda-points">섯다 싱글 {points.singleSeotdaPoints.toLocaleString()} / 멀티 {points.multiSeotdaPoints.toLocaleString()}</span>}
        <button onClick={onRecords}>전적</button>
        <button onClick={onProfile}>마이페이지</button>
        <button className="logout-button" onClick={onLogout}>
          로그아웃
        </button>
      </nav>
    </header>
  );
}
function MyPage({
  user,
  token,
  onUserUpdated,
  onLogout,
  onHome,
  onRecords,
}: {
  user: User;
  token: string;
  onUserUpdated: (user: User) => void;
  onLogout: () => void;
  onHome: () => void;
  onRecords: () => void;
}) {
  const [nickname, setNickname] = useState(user.nickname);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function update(event: FormEvent) {
    event.preventDefault();
    try {
      const updated = await request<User>(
        "/users/me",
        { method: "PATCH", body: JSON.stringify({ nickname }) },
        token,
      );
      onUserUpdated(updated);
      setMessage("회원정보를 저장했습니다.");
      setError("");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "저장에 실패했습니다.",
      );
    }
  }
  async function withdraw() {
    if (!window.confirm("정말 회원탈퇴하시겠습니까?")) return;
    await request("/users/me", { method: "DELETE" }, token);
    onLogout();
  }
  return (
    <main className="simple-page">
      <Header
        nickname={user.nickname}
        points={user}
        onHome={onHome}
        onRecords={onRecords}
        onProfile={() => undefined}
        onLogout={onLogout}
      />
      <section className="profile-card">
        <p className="eyebrow">MY PAGE</p>
        <h1>회원정보 관리</h1>
        <form onSubmit={update}>
          <label>
            이메일
            <input value={user.email} disabled />
          </label>
          <label>
            닉네임
            <input
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
              minLength={2}
              maxLength={50}
              required
            />
          </label>
          {message && <p className="success-message">{message}</p>}
          {error && <p className="error-message">{error}</p>}
          <button className="primary-button" type="submit">
            저장하기
          </button>
        </form>
        <button className="withdraw-button" onClick={withdraw}>
          회원탈퇴
        </button>
      </section>
    </main>
  );
}
function Records({
  token,
  onHome,
  onProfile,
}: {
  token: string;
  onHome: () => void;
  onProfile: () => void;
}) {
  const [records, setRecords] = useState<RecordItem[] | null>(null);
  useEffect(() => {
    request<RecordItem[]>("/users/me/records", {}, token)
      .then(setRecords)
      .catch(() => setRecords([]));
  }, [token]);
  return (
    <main className="simple-page">
      <Header
        nickname=""
        onHome={onHome}
        onRecords={() => undefined}
        onProfile={onProfile}
        onLogout={onHome}
      />
      <section className="profile-card records-card">
        <p className="eyebrow">MY RECORDS</p>
        <h1>나의 전적</h1>
        {records?.length ? (
          <div className="records-list">
            {records.map((record) => (
              <div className="record-row" key={record.id}>
                <strong>{record.gameType}</strong>
                <span>{record.outcome}</span>
                <small>{new Date(record.playedAt).toLocaleDateString()}</small>
              </div>
            ))}
          </div>
        ) : (
          <p className="empty-state">아직 기록된 게임이 없습니다.</p>
        )}
      </section>
    </main>
  );
}
function Lobby({
  token,
  user,
  initialRoomId,
  onHome,
  onRecords,
  onProfile,
  onSessionStarted,
}: {
  token: string;
  user: User;
  initialRoomId: string | null;
  onHome: () => void;
  onRecords: () => void;
  onProfile: () => void;
  onSessionStarted: (session: MultiplayerSession) => void;
}) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomName, setRoomName] = useState("");
  const [gameType, setGameType] = useState("BLACKJACK");
  const [currentRoom, setCurrentRoom] = useState<Room | null>(null);
  const [socket, setSocket] = useState<WebSocket | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const [error, setError] = useState("");

  async function loadRooms() {
    try {
      setRooms(await request<Room[]>("/rooms"));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "방 목록을 불러오지 못했습니다.",
      );
    }
  }
  useEffect(() => {
    void loadRooms();
    const refreshTimer = window.setInterval(() => void loadRooms(), 2000);
    return () => {
      window.clearInterval(refreshTimer);
      socketRef.current?.close();
    };
  }, []);

  useEffect(() => {
    if (!initialRoomId) return;
    request<Room>(`/rooms/${initialRoomId}`)
      .then(connectToRoom)
      .catch(() => setError("게임룸 정보를 불러오지 못했습니다."));
  }, [initialRoomId]);

  function connectToRoom(room: Room) {
    localStorage.setItem(LOBBY_ROOM_KEY, room.id);
    socketRef.current?.close();
    let connected = false;
    let intentionalClose = false;
    const connection = new WebSocket(
      `${WS_BASE_URL}/multiplayer?token=${encodeURIComponent(token)}`,
    );
    connection.onmessage = (event) => {
      const message = JSON.parse(event.data) as { event: string; data: Room | MultiplayerSession };
      if (message.event === "connected") {
        connected = true;
        connection.send(
          JSON.stringify({ event: "room.join", data: { roomId: room.id } }),
        );
      }
      if (message.event === "room.updated") setCurrentRoom(message.data as Room);
      if (message.event === "session.started") onSessionStarted(message.data as MultiplayerSession);
    };
    connection.onerror = () => {
      if (connected) return;
      if (connected) return;
      if (connected || intentionalClose) return;
      setError("멀티플레이 서버에 연결하지 못했습니다.");
    };
    connection.onclose = () => {
      if (socketRef.current !== connection) return;
      socketRef.current = null;
      setSocket(null);
      setCurrentRoom(null);
      localStorage.removeItem(LOBBY_ROOM_KEY);
    };
    socketRef.current = connection;
    setSocket(connection);
  }

  async function createRoom(event: FormEvent) {
    event.preventDefault();
    try {
      const room = await request<Room>(
        "/rooms",
        {
          method: "POST",
          body: JSON.stringify({
            roomName: roomName || `${user.nickname}의 방`,
            gameType,
            maxCapacity: 2,
          }),
        },
        token,
      );
      connectToRoom(room);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "방을 만들지 못했습니다.",
      );
    }
  }
  function setReady() {
    if (socket && currentRoom)
      socket.send(
        JSON.stringify({
          event: "room.ready",
          data: {
            roomId: currentRoom.id,
            isReady: !currentRoom.participants.find(
              (participant) => participant.user.id === user.id,
            )?.isReady,
          },
        }),
      );
  }

  function leaveRoom() {
    if (socketRef.current) {
      const connection = socketRef.current;
      if (currentRoom) {
        connection.send(
          JSON.stringify({
            event: "room.leave",
            data: { roomId: currentRoom.id },
          }),
        );
      }
      socketRef.current = null;
      connection.close();
    }
    socketRef.current = null;
    localStorage.removeItem(LOBBY_ROOM_KEY);
    setSocket(null);
    setCurrentRoom(null);
    setError("");
    void loadRooms();
  }

  return (
    <main className="simple-page">
      <Header
        nickname={user.nickname}
        onHome={onHome}
        onRecords={onRecords}
        onProfile={onProfile}
        onLogout={onHome}
      />
      <section className="profile-card lobby-card">
        <p className="eyebrow">MULTIPLAYER LOBBY</p>
        <h1>친구와 플레이</h1>
        {currentRoom ? (
          <>
            <p className="lobby-room-name">{currentRoom.roomName}</p>
            <p className="room-game-type">게임 종류: {gameTypeLabel(currentRoom.gameType)}</p>
            <div className="room-members">
              {currentRoom.participants.map((participant) => (
                <div className="member-row" key={participant.user.id}>
                  <span>{participant.user.nickname}</span>
                  <small>{participant.isReady ? "준비 완료" : "대기 중"}</small>
                </div>
              ))}
            </div>
            <button className="primary-button" onClick={setReady}>
              준비 상태 변경
            </button>
            <button className="secondary-button" onClick={leaveRoom}>
              로비로 나가기
            </button>
          </>
        ) : (
          <>
            <form onSubmit={createRoom} className="create-room-form">
              <label>
                방 이름
                <input
                  value={roomName}
                  onChange={(event) => setRoomName(event.target.value)}
                  placeholder="방 이름을 입력하세요"
                />
              </label>
              <label>
                게임 종류
                <select value={gameType} onChange={(event) => setGameType(event.target.value)}>
                  <option value="BLACKJACK">블랙잭</option>
                  <option value="OMOK">오목</option>
                  <option value="TIC_TAC_TOE">틱택토</option>
                  <option value="SEOTDA">섯다</option>
                </select>
              </label>
              <button className="primary-button" type="submit">
                방 만들기
              </button>
            </form>
            <div className="room-list">
              {rooms.length ? (
                rooms.map((room) => (
                  <button
                    className="room-row"
                    key={room.id}
                    onClick={() => connectToRoom(room)}
                  >
                    <strong>{room.roomName}</strong>
                    <small className="room-game-type">{gameTypeLabel(room.gameType)}</small>
                    <span>
                      {room.participantCount ?? 0}/{room.maxCapacity}명
                    </span>
                  </button>
                ))
              ) : (
                <p className="empty-state">참여 가능한 방이 없습니다.</p>
              )}
            </div>
          </>
        )}
        {error && <p className="error-message">{error}</p>}
      </section>
    </main>
  );
}

function gameTypeLabel(gameType: string) {
  return ({ BLACKJACK: "블랙잭", OMOK: "오목", TIC_TAC_TOE: "틱택토", SEOTDA: "섯다" } as Record<string, string>)[gameType] ?? gameType;
}

function SeotdaScreen({
  state,
  user,
  loading,
  error,
  onAction,
  onNewGame,
  onHome,
  onRecords,
  onProfile,
  onLogout,
}: {
  state: SeotdaState;
  user: User;
  loading: boolean;
  error: string;
  onAction: (action: "HALF" | "CALL" | "DIE" | "SELECT_CARD", cardIndex?: number) => void;
  onNewGame: () => void;
  onHome: () => void;
  onRecords: () => void;
  onProfile: () => void;
  onLogout: () => void;
}) {
  const player = state.players[0];
  const isMyTurn = state.phase !== "FINISHED" && state.activePlayerIndex === 0;
  const isSelectingOpenCard = state.phase === "OPEN_CARD_SELECTION" && isMyTurn;
  return (
    <main className="game-layout seotda-layout">
      <Header nickname={user.nickname} points={user} onHome={onHome} onRecords={onRecords} onProfile={onProfile} onLogout={onLogout} />
      <section className="table-card seotda-table-card">
        <div className="table-header"><div><p className="eyebrow">SEOTDA / SINGLE PLAYER</p><h2>{seotdaResultLabel(state)}</h2></div><strong>판돈 {state.pot.toLocaleString()}P</strong></div>
        <div className="seotda-hand-row"><SeotdaHandView title="내 패" player={player} revealAll onSelect={isSelectingOpenCard && !loading ? (index) => onAction("SELECT_CARD", index) : undefined} /><SeotdaHandView title="AI 공개 패" player={state.players[1]} revealAll={state.phase === "FINISHED"} /></div>
        {state.phase === "OPEN_CARD_SELECTION" && <p className="seotda-selection-help">공개할 카드 한 장을 선택하세요.</p>}
        {state.phase !== "FINISHED" && state.phase !== "OPEN_CARD_SELECTION" && <div className="seotda-betting"><p>{isMyTurn ? "당신의 배팅 차례입니다." : "AI가 판단 중입니다."} 현재 콜 금액: {state.currentBet.toLocaleString()}P</p><div className="action-bar"><button className="primary-button" disabled={!isMyTurn || loading} onClick={() => onAction("HALF")}>하프</button><button className="secondary-button" disabled={!isMyTurn || loading || state.bettingRound === 1} onClick={() => onAction("CALL")}>콜</button><button className="secondary-button" disabled={!isMyTurn || loading} onClick={() => onAction("DIE")}>다이</button></div></div>}
        {state.phase === "FINISHED" && <button className="primary-button" onClick={onNewGame}>새 게임</button>}
        {error && <p className="error-message">{error}</p>}
      </section>
      <SeotdaRulesPanel currentHand={player.hand} />
    </main>
  );
}

function MultiplayerSeotda({ token, user, session, onPointsChanged, onBackToRoom }: { token: string; user: User; session: MultiplayerSeotdaSession; onPointsChanged: () => Promise<void>; onBackToRoom: () => void }) {
  const [state, setState] = useState(session.state);
  const [socket, setSocket] = useState<WebSocket | null>(null);
  const [error, setError] = useState("");
  const playerIndex = session.players.findIndex((player) => player.userId === user.id);
  const player = state.players[playerIndex];
  const isMyTurn = state.phase !== "FINISHED" && state.activePlayerIndex === playerIndex;
  useEffect(() => {
    let disposed = false;
    let connected = false;
    const connection = new WebSocket(`${WS_BASE_URL}/multiplayer?token=${encodeURIComponent(token)}`);
    connection.onmessage = (event) => {
      const message = JSON.parse(event.data) as { event: string; data: MultiplayerSeotdaSession };
      if (message.event === "connected") { connected = true; connection.send(JSON.stringify({ event: "room.join", data: { roomId: session.roomId } })); }
      if (message.event === "session.updated") { setState(message.data.state); if (message.data.state.phase === "FINISHED") void onPointsChanged(); }
    };
    connection.onerror = () => { if (!disposed && !connected) setError("멀티플레이 서버에 연결하지 못했습니다."); };
    setSocket(connection);
    return () => { disposed = true; connection.close(); };
  }, [session.roomId, token]);
  function sendAction(action: "HALF" | "CALL" | "DIE" | "SELECT_CARD", cardIndex?: number) { if (socket && isMyTurn) socket.send(JSON.stringify({ event: "session.action", data: { sessionId: session.id, action, cardIndex } })); }
  return (
    <main className="game-layout seotda-layout">
      <Header nickname={user.nickname} points={user} onHome={state.phase === "FINISHED" ? onBackToRoom : () => undefined} onRecords={() => undefined} onProfile={() => undefined} onLogout={state.phase === "FINISHED" ? onBackToRoom : () => undefined} />
      <section className="table-card seotda-table-card">
        <div className="table-header"><div><p className="eyebrow">SEOTDA / MULTIPLAYER</p><h2>{seotdaResultLabel(state, playerIndex)}</h2></div><strong>판돈 {state.pot.toLocaleString()}P</strong></div>
        <div className="seotda-hand-row">{state.players.map((candidate, index) => <SeotdaHandView key={candidate.userId ?? index} title={candidate.userId === user.id ? "내 패" : `상대 패 ${index + 1}`} player={candidate} revealAll={candidate.userId === user.id || state.phase === "FINISHED"} onSelect={candidate.userId === user.id && state.phase === "OPEN_CARD_SELECTION" && isMyTurn ? (cardIndex) => sendAction("SELECT_CARD", cardIndex) : undefined} />)}</div>
        {state.phase === "OPEN_CARD_SELECTION" && <p className="seotda-selection-help">공개할 카드 한 장을 선택하세요.</p>}
        {state.phase !== "FINISHED" && state.phase !== "OPEN_CARD_SELECTION" && <div className="seotda-betting"><p>{isMyTurn ? "당신의 배팅 차례입니다." : "상대방의 배팅 차례입니다."} 현재 콜 금액: {state.currentBet.toLocaleString()}P</p><div className="action-bar"><button className="primary-button" disabled={!isMyTurn} onClick={() => sendAction("HALF")}>하프</button><button className="secondary-button" disabled={!isMyTurn || state.bettingRound === 1} onClick={() => sendAction("CALL")}>콜</button><button className="secondary-button" disabled={!isMyTurn} onClick={() => sendAction("DIE")}>다이</button></div></div>}
        {state.phase === "FINISHED" && <button className="secondary-button" onClick={onBackToRoom}>게임룸으로 돌아가기</button>}
        {error && <p className="error-message">{error}</p>}
      </section>
      <SeotdaRulesPanel currentHand={player?.hand} />
    </main>
  );
}

function SeotdaHandView({ title, player, revealAll, onSelect }: { title: string; player: SeotdaPlayerState; revealAll: boolean; onSelect?: (index: number) => void }) {
  return <div className="seotda-hand"><div className="hand-title"><span>{title}</span><span>{player.folded ? "다이" : `${player.contribution.toLocaleString()}P`}</span></div><div className="seotda-cards">{player.cards.map((card, index) => { const content = revealAll || index === player.openCardIndex ? `${card.month}${card.gwang ? "광" : ""}` : "?"; return <button type="button" className={`seotda-card ${revealAll || index === player.openCardIndex ? "revealed" : "hidden"} ${player.openCardIndex === index ? "selected" : ""}`} key={`${card.month}-${card.suit}-${index}`} disabled={!onSelect} onClick={() => onSelect?.(index)}>{content}</button>; })}</div>{revealAll && player.hand && <strong>{player.hand.name}</strong>}</div>;
}

function SeotdaRulesPanel({ currentHand }: { currentHand?: SeotdaHand }) {
  const rankings = ["38광땡", "18광땡", "13광땡", "10땡~1땡", "알리", "독사", "구삥", "장삥", "장사", "세륙", "갑오~망통"];
  return <aside className="seotda-rules-panel"><h3>섯다 족보</h3><ol>{rankings.map((ranking) => <li className={currentHand?.name === ranking ? "current" : ""} key={ranking}>{ranking}</li>)}</ol>{currentHand ? <div className="current-seotda-hand"><strong>현재 패: {currentHand.name}</strong><span>위력: {currentHand.strength}</span>{currentHand.special ? <p>특수족보: {currentHand.special}<br />{currentHand.specialDescription}</p> : <span>특수족보 아님</span>}</div> : <p>패를 확인 중입니다.</p>}</aside>;
}

function seotdaResultLabel(state: SeotdaState, playerIndex = 0) {
  if (state.phase === "OPEN_CARD_SELECTION") return state.activePlayerIndex === playerIndex ? "공개 카드 선택" : "상대 공개 카드 선택 중";
  if (state.phase !== "FINISHED") return state.bettingRound === 1 ? "1차 배팅" : "최종 배팅";
  if (state.result === "DRAW") return "무승부";
  if (state.finishReason === "FOLD") return state.winnerIndex === playerIndex ? "상대 다이로 승리" : "다이한 플레이어 패배";
  return state.winnerIndex === playerIndex ? "승리" : "패배";
}

function MultiplayerBlackjack({
  token,
  user,
  session,
  onBackToRoom,
}: {
  token: string;
  user: User;
  session: MultiplayerBlackjackSession;
  onBackToRoom: () => void;
}) {
  const [state, setState] = useState(session.state);
  const [socket, setSocket] = useState<WebSocket | null>(null);
  const [error, setError] = useState("");
  const currentPlayer = state.players.find((player) => player.userId === user.id);
  const activePlayer = state.players[state.activePlayerIndex];
  const isMyTurn = state.phase === "PLAYER_TURN" && activePlayer?.userId === user.id;

  useEffect(() => {
    let disposed = false;
    let connected = false;
    const connection = new WebSocket(`${WS_BASE_URL}/multiplayer?token=${encodeURIComponent(token)}`);
    connection.onmessage = (event) => {
      const message = JSON.parse(event.data) as { event: string; data: MultiplayerSession | Room };
      if (message.event === "connected") {
        connected = true;
        connection.send(JSON.stringify({ event: "room.join", data: { roomId: session.roomId } }));
      }
      if (message.event === "session.updated") setState((message.data as MultiplayerBlackjackSession).state);
    };
    connection.onerror = () => {
      if (!disposed) setError("멀티플레이 서버에 연결하지 못했습니다.");
    };
    setSocket(connection);
    return () => {
      disposed = true;
      connection.close();
    };
  }, [session.roomId, token]);

  function sendAction(action: "HIT" | "STAND") {
    if (!socket || !isMyTurn) return;
    socket.send(JSON.stringify({ event: "session.action", data: { sessionId: session.id, action } }));
  }

  const isFinished = state.phase === "FINISHED";

  function returnToRoom() {
    if (socket) {
      socket.close();
    }
    onBackToRoom();
  }

  return (
    <main className="game-layout">
      <Header nickname={user.nickname} points={user} onHome={isFinished ? returnToRoom : () => undefined} onRecords={() => undefined} onProfile={() => undefined} onLogout={isFinished ? returnToRoom : () => undefined} />
      <section className="table-card">
        <div className="table-header">
          <div><p className="eyebrow">MULTIPLAYER BLACKJACK</p><h2>{state.phase === "FINISHED" ? multiplayerResultLabel(state) : isMyTurn ? "당신의 차례입니다" : "다른 플레이어의 차례입니다"}</h2></div>
          {isFinished && <button className="secondary-button" onClick={returnToRoom}>게임룸으로 복귀</button>}
        </div>
        <Hand title="DEALER" cards={state.dealerHand} />
        {state.players.map((player, index) => <div className="multiplayer-hand" key={player.userId}><Hand title={`PLAYER ${index + 1}${player.userId === user.id ? " (YOU)" : ""}`} cards={player.hand} /><small>{player.result ? playerOutcomeLabel(player.result) : index === state.activePlayerIndex ? "진행 중" : player.stood ? "완료" : "대기 중"}</small></div>)}
        <div className="action-bar"><button className="secondary-button" onClick={() => sendAction("HIT")} disabled={!isMyTurn}>HIT</button><button className="primary-button" onClick={() => sendAction("STAND")} disabled={!isMyTurn}>STAND</button></div>
        {error && <p className="error-message">{error}</p>}
      </section>
      <Rules />
    </main>
  );
}

function TicTacToeScreen({
  state,
  loading,
  error,
  onMove,
  onNewGame,
  onHome,
  onRecords,
  onProfile,
  onLogout,
  nickname,
  points,
}: {
  state: TicTacToeState;
  loading: boolean;
  error: string;
  onMove: (cell: number) => void;
  onNewGame: () => void;
  onHome: () => void;
  onRecords: () => void;
  onProfile: () => void;
  onLogout: () => void;
  nickname: string;
  points: Pick<User, "singleSeotdaPoints" | "multiSeotdaPoints">;
}) {
  return (
    <main className="game-layout">
      <Header nickname={nickname} points={points} onHome={onHome} onRecords={onRecords} onProfile={onProfile} onLogout={onLogout} />
      <section className="table-card ttt-table-card">
        <div className="table-header">
          <div><p className="eyebrow">TIC-TAC-TOE / NEWELL-SIMON AI</p><h2>{ticTacToeResultLabel(state)}</h2></div>
          <div className="omok-color-badge">YOU: X</div>
        </div>
        <div className="ttt-board" role="grid" aria-label="Tic-tac-toe board">
          {state.board.map((mark, cell) => <button className={`ttt-cell ${mark.toLowerCase()}`} key={cell} disabled={loading || state.phase === "FINISHED" || mark !== "EMPTY" || state.currentPlayer !== "X"} onClick={() => onMove(cell)}>{mark === "EMPTY" ? "" : mark}</button>)}
        </div>
        {error && <p className="error-message">{error}</p>}
        {state.phase === "FINISHED" && <button className="primary-button" onClick={onNewGame}>NEW GAME</button>}
      </section>
      <TicTacToeRules />
    </main>
  );
}

function TicTacToeRules() {
  return <section className="rules-panel"><div className="section-title"><h2>게임 방법</h2></div><p className="rules-kicker">틱택토</p><div className="rules-grid"><div><strong>목표</strong><p>3x3 보드에서 자신의 표시 3개를 가로, 세로 또는 대각선으로 먼저 연결합니다.</p></div><div><strong>PLAYER</strong><p>당신은 X이며 빈 칸을 선택해 수를 둡니다.</p></div><div><strong>COMPUTER</strong><p>컴퓨터는 Newell-Simon 우선순위 전략으로 수를 선택합니다.</p></div><div><strong>무승부</strong><p>승자가 없이 모든 칸이 채워지면 무승부입니다.</p></div></div></section>;
}

function ticTacToeResultLabel(state: TicTacToeState) {
  if (state.phase !== "FINISHED") return state.currentPlayer === "X" ? "YOUR TURN" : "COMPUTER TURN";
  if (state.result === "DRAW") return "DRAW";
  return state.result === "X_WIN" ? "YOU WIN" : "COMPUTER WINS";
}

function OmokBoardScreen({
  state,
  playerColor,
  loading,
  error,
  onMove,
  onNewGame,
  onHome,
  onRecords,
  onProfile,
  onLogout,
  nickname,
  points,
}: {
  state: OmokState;
  playerColor?: "BLACK" | "WHITE";
  loading: boolean;
  error: string;
  onMove: (row: number, column: number) => void;
  onNewGame: () => void;
  onHome: () => void;
  onRecords: () => void;
  onProfile: () => void;
  onLogout: () => void;
  nickname: string;
  points: Pick<User, "singleSeotdaPoints" | "multiSeotdaPoints">;
}) {
  const isMyTurn = state.phase === "PLAYING" && state.currentPlayer === playerColor;
  return (
    <main className="game-layout">
      <Header nickname={nickname} points={points} onHome={onHome} onRecords={onRecords} onProfile={onProfile} onLogout={onLogout} />
      <section className="table-card omok-table-card">
        <div className="table-header">
          <div>
            <p className="eyebrow">OMOK / RENJU</p>
            <h2>{state.phase === "FINISHED" ? omokResultLabel(state) : isMyTurn ? "당신의 차례입니다" : `${state.currentPlayer === "BLACK" ? "흑" : "백"} 차례입니다`}</h2>
          </div>
          <div className="omok-color-badge">당신: {playerColor === "BLACK" ? "흑" : "백"}</div>
        </div>
        <OmokBoard state={state} disabled={!isMyTurn || loading} onMove={onMove} />
        {state.forbiddenMove && <p className="error-message">금수: {state.forbiddenMove}</p>}
        {error && <p className="error-message">{error}</p>}
        {state.phase === "FINISHED" && <button className="primary-button" onClick={onNewGame}>새 게임</button>}
      </section>
      <OmokRules />
    </main>
  );
}

function MultiplayerTicTacToe({
  token,
  user,
  session,
  onBackToRoom,
}: {
  token: string;
  user: User;
  session: MultiplayerTicTacToeSession;
  onBackToRoom: () => void;
}) {
  const [state, setState] = useState(session.state);
  const [socket, setSocket] = useState<WebSocket | null>(null);
  const [error, setError] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(10);
  const player = session.players.find((candidate) => candidate.userId === user.id);
  const playerMark = player?.turnOrder === 1 ? "X" : "O";
  const isMyTurn = state.phase === "PLAYING" && state.currentPlayer === playerMark;

  useEffect(() => {
    const updateCountdown = () => setSecondsLeft(state.turnDeadlineAt ? Math.max(0, Math.ceil((Date.parse(state.turnDeadlineAt) - Date.now()) / 1000)) : 10);
    updateCountdown();
    const timer = window.setInterval(updateCountdown, 250);
    return () => window.clearInterval(timer);
  }, [state.turnDeadlineAt]);

  useEffect(() => {
    let disposed = false;
    let connected = false;
    const connection = new WebSocket(`${WS_BASE_URL}/multiplayer?token=${encodeURIComponent(token)}`);
    connection.onmessage = (event) => {
      const message = JSON.parse(event.data) as { event: string; data: MultiplayerTicTacToeSession };
      if (message.event === "connected") {
        connected = true;
        connection.send(JSON.stringify({ event: "room.join", data: { roomId: session.roomId } }));
      }
      if (message.event === "session.updated") setState(message.data.state);
    };
    connection.onerror = () => { if (!disposed && !connected) setError("멀티플레이 서버에 연결하지 못했습니다."); };
    setSocket(connection);
    return () => { disposed = true; connection.close(); };
  }, [session.roomId, token]);

  function sendMove(cell: number) {
    if (!socket || !isMyTurn) return;
    socket.send(JSON.stringify({ event: "session.action", data: { sessionId: session.id, cell } }));
  }

  return (
    <main className="game-layout">
      <Header nickname={user.nickname} points={user} onHome={state.phase === "FINISHED" ? onBackToRoom : () => undefined} onRecords={() => undefined} onProfile={() => undefined} onLogout={state.phase === "FINISHED" ? onBackToRoom : () => undefined} />
      <section className="table-card ttt-table-card">
        <div className="table-header"><div><p className="eyebrow">MULTIPLAYER TIC-TAC-TOE</p><h2>{state.phase === "FINISHED" ? ticTacToeResultLabel(state) : isMyTurn ? "YOUR TURN" : "OPPONENT TURN"}</h2></div><div className="omok-color-badge">YOU: {playerMark}</div></div>
        {state.phase === "PLAYING" && <p className={`omok-timer ${secondsLeft <= 3 ? "warning" : ""}`}>남은 시간 {secondsLeft}초</p>}
        <div className="ttt-board" role="grid" aria-label="Multiplayer tic-tac-toe board">
          {state.board.map((mark, cell) => <button className={`ttt-cell ${mark.toLowerCase()}`} key={cell} disabled={!isMyTurn || mark !== "EMPTY"} onClick={() => sendMove(cell)}>{mark === "EMPTY" ? "" : mark}</button>)}
        </div>
        {error && <p className="error-message">{error}</p>}
        {state.phase === "FINISHED" && <button className="secondary-button" onClick={onBackToRoom}>게임룸으로 돌아가기</button>}
      </section>
      <TicTacToeRules />
    </main>
  );
}

function MultiplayerOmok({
  token,
  user,
  session,
  onBackToRoom,
}: {
  token: string;
  user: User;
  session: MultiplayerOmokSession;
  onBackToRoom: () => void;
}) {
  const [state, setState] = useState(session.state);
  const [socket, setSocket] = useState<WebSocket | null>(null);
  const [error, setError] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(60);
  const player = session.players.find((candidate) => candidate.userId === user.id);
  const isMyTurn = state.phase === "PLAYING" && state.currentPlayer === player?.stoneColor;

  useEffect(() => {
    const updateCountdown = () => {
      setSecondsLeft(state.turnDeadlineAt ? Math.max(0, Math.ceil((Date.parse(state.turnDeadlineAt) - Date.now()) / 1000)) : 60);
    };
    updateCountdown();
    const timer = window.setInterval(updateCountdown, 250);
    return () => window.clearInterval(timer);
  }, [state.turnDeadlineAt]);

  useEffect(() => {
    let disposed = false;
    let connected = false;
    const connection = new WebSocket(`${WS_BASE_URL}/multiplayer?token=${encodeURIComponent(token)}`);
    connection.onmessage = (event) => {
      const message = JSON.parse(event.data) as { event: string; data: MultiplayerOmokSession };
      if (message.event === "connected") {
        connected = true;
        connection.send(JSON.stringify({ event: "room.join", data: { roomId: session.roomId } }));
      }
      if (message.event === "session.updated") setState(message.data.state);
    };
    connection.onerror = () => { if (!disposed && !connected) setError("멀티플레이 서버에 연결하지 못했습니다."); };
    setSocket(connection);
    return () => { disposed = true; connection.close(); };
  }, [session.roomId, token]);

  function sendMove(row: number, column: number) {
    if (!socket || !isMyTurn) return;
    socket.send(JSON.stringify({ event: "session.action", data: { sessionId: session.id, row, column } }));
  }

  return (
    <main className="game-layout">
      <Header nickname={user.nickname} points={user} onHome={state.phase === "FINISHED" ? onBackToRoom : () => undefined} onRecords={() => undefined} onProfile={() => undefined} onLogout={state.phase === "FINISHED" ? onBackToRoom : () => undefined} />
      <section className="table-card omok-table-card">
        <div className="table-header">
          <div><p className="eyebrow">MULTIPLAYER OMOK / RENJU</p><h2>{state.phase === "FINISHED" ? omokResultLabel(state) : isMyTurn ? "당신의 차례입니다" : "상대방의 차례입니다"}</h2></div>
          <div className="omok-color-badge">당신: {player?.stoneColor === "BLACK" ? "흑" : "백"}</div>
        </div>
        {state.phase === "PLAYING" && <p className={`omok-timer ${secondsLeft <= 10 ? "warning" : ""}`}>남은 시간 {secondsLeft}초</p>}
        <OmokBoard state={state} disabled={!isMyTurn} onMove={sendMove} />
        {error && <p className="error-message">{error}</p>}
        {state.phase === "FINISHED" && <button className="secondary-button" onClick={onBackToRoom}>게임룸으로 돌아가기</button>}
      </section>
      <OmokRules />
    </main>
  );
}

function OmokBoard({ state, disabled, onMove }: { state: OmokState; disabled: boolean; onMove: (row: number, column: number) => void }) {
  return (
    <div className="omok-board" role="grid" aria-label="오목판">
      {state.board.map((row, rowIndex) => row.map((stone, columnIndex) => (
        <button
          className={`omok-cell ${stone.toLowerCase()} ${state.lastMove?.row === rowIndex && state.lastMove.column === columnIndex ? "last-move" : ""}`}
          key={`${rowIndex}-${columnIndex}`}
          disabled={disabled || stone !== "EMPTY"}
          onClick={() => onMove(rowIndex, columnIndex)}
          aria-label={`${rowIndex + 1}행 ${columnIndex + 1}열`}
        >
          {stone !== "EMPTY" && <span />}
        </button>
      )))}
    </div>
  );
}

function OmokRules() {
  return <section className="rules-panel"><div className="section-title"><h2>게임 방법</h2></div><p className="rules-kicker">오목</p><div className="rules-grid"><div><strong>목표</strong><p>흑과 백이 번갈아 돌을 놓아 같은 색 다섯 개를 먼저 연결합니다.</p></div><div><strong>렌주룰</strong><p>흑은 6목 이상, 33, 44가 금수입니다. 금수는 백 승리로 처리됩니다.</p></div><div><strong>선공</strong><p>싱글플레이는 색상이 랜덤이며, 멀티플레이는 방장이 첫 경기에서 흑입니다.</p></div><div><strong>오프닝</strong><p>지정된 오프닝 제한은 적용하지 않습니다.</p></div></div></section>;
}

function omokResultLabel(state: OmokState) {
  if (state.result === "DRAW") return "무승부입니다";
  if (state.result === "BLACK_WIN") return "흑이 이겼습니다";
  return "백이 이겼습니다";
}

function GameCard({
  title,
  subtitle,
  color,
  onClick,
  disabled,
}: {
  title: string;
  subtitle: string;
  color: string;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      className={`game-card ${color}`}
      onClick={onClick}
      disabled={disabled}
    >
      <span className="game-mark">
        {title === "블랙잭"
          ? "A♠ K♣"
          : title === "오목"
            ? "● ○"
            : title === "틱택토"
              ? "× ○"
              : "1 8"}
      </span>
      <strong>{title}</strong>
      <small>{subtitle}</small>
      <em>{disabled ? "준비 중" : "지금 플레이"}</em>
    </button>
  );
}
function Hand({ title, cards }: { title: string; cards: Card[] }) {
  const hasHiddenCard = cards.some((card) => card.rank === "?");
  return (
    <div className="hand">
      <div className="hand-title">
        <span>{title}</span>
        <span>{cards.length} CARDS</span>
      </div>
      <div className="hand-score">
        합계 <strong>{hasHiddenCard ? "?" : handScore(cards)}</strong>
      </div>
      <div className="cards">
        {cards.map((card, index) => (
          <div
            className={`playing-card ${card.suit === "HEARTS" || card.suit === "DIAMONDS" ? "red" : ""}`}
            key={`${card.suit}-${card.rank}-${index}`}
          >
            <span>{card.rank}</span>
            <small>{suitSymbol(card.suit)}</small>
          </div>
        ))}
      </div>
    </div>
  );
}
function handScore(cards: Card[]) {
  let score = cards.reduce(
    (total, card) =>
      total +
      (card.rank === "A"
        ? 11
        : ["J", "Q", "K"].includes(card.rank)
          ? 10
          : Number(card.rank)),
    0,
  );
  let aces = cards.filter((card) => card.rank === "A").length;
  while (score > 21 && aces > 0) {
    score -= 10;
    aces -= 1;
  }
  return score;
}
function Rules() {
  return (
    <section className="rules-panel">
      <div className="section-title">
        <h2>게임 방법</h2>
      </div>
      <p className="rules-kicker">블랙잭</p>
      <div className="rules-grid">
        <div>
          <strong>목표</strong>
          <p>내 카드 합계를 21에 가깝게 만들고 딜러보다 높게 맞히세요.</p>
        </div>
        <div>
          <strong>HIT</strong>
          <p>카드를 한 장 더 받습니다. 21을 넘으면 즉시 패배합니다.</p>
        </div>
        <div>
          <strong>STAND</strong>
          <p>카드를 더 받지 않고 딜러의 차례로 넘어갑니다.</p>
        </div>
        <div>
          <strong>승리 조건</strong>
          <p>딜러가 21을 넘거나 내 합계가 더 높으면 승리합니다.</p>
        </div>
      </div>
    </section>
  );
}
function suitSymbol(suit: string) {
  return (
    (
      { CLUBS: "♣", DIAMONDS: "♦", HEARTS: "♥", SPADES: "♠" } as Record<
        string,
        string
      >
    )[suit] ?? "?"
  );
}
function resultLabel(result?: BlackjackState["result"]) {
  return result === "PLAYER_WIN"
    ? "당신의 승리입니다"
    : result === "DEALER_WIN"
      ? "딜러가 이겼습니다"
      : "무승부입니다";
}

function multiplayerResultLabel(state: MultiplayerBlackjackState) {
  const winners = state.players
    .map((player, index) => (player.result === "PLAYER_WIN" ? index + 1 : null))
    .filter((index): index is number => index !== null);
  if (winners.length > 0) return `플레이어 ${winners.join(", ")} 승리`;
  if (state.players.every((player) => player.result === "DRAW")) return "무승부";
  return "딜러 승리";
}

function playerOutcomeLabel(result: MultiplayerPlayerState["result"]) {
  return result === "PLAYER_WIN" ? "승리" : result === "DEALER_WIN" ? "패배" : "무승부";
}
