// WHY 2026-12-19: game.oiyo.net의 고유 게임명("숫자 타일", "네 묶음", "다섯 글자 맞히기", "리버시" 등)뿐 아니라
// 사용자가 실제로 검색하는 대중적·유명 게임명("루미큐브", "오델로", "워들", "테트리스", "커넥션스" 등)을
// 입력했을 때도 연관 게임이 바로 노출되도록 다중 검색 별칭을 단일 모듈로 관리해요.

export const GAME_SEARCH_ALIASES: Record<string, readonly string[]> = {
  "blocky-blasty": ["blocky blasty", "블로키 블래스티", "블록 블라스트", "블록블래스트", "block blast", "블록퍼즐", "그리드 클리어", "grid clear", "8x8"],
  reversi: ["오델로", "othello", "리버시", "オセロ", "黑白棋", "오셀로", "뒤집기"],
  "tile-rummy": ["루미큐브", "rummikub", "러미큐브", "라미큐브", "숫자타일", "타일조합", "rummy", "라미"],
  "four-in-a-row": ["커넥트포", "connect four", "connect4", "4목", "사목", "커넥트4"],
  "kingdom-tiles": ["킹도미노", "kingdomino", "도미노왕국", "영토퍼즐"],
  "word-groups": ["커넥션스", "connections", "nyt connections", "단어묶기", "카테고리퀴즈"],
  "five-letter-guess": ["워들", "wordle", "5글자", "영단어맞추기", "단어추리"],
  "block-burst": ["테트리스", "tetris", "낙하퍼즐", "블록퍼즐", "블록깨기"],
  "brick-breaker": ["벽돌깨기", "알카노이드", "arkanoid", "breakout", "브레이크아웃"],
  "snake-game": ["스네이크", "지렁이", "지렁이게임", "뱀게임", "slither", "스네이크게임"],
  minesweeper: ["지뢰찾기", "마인스위퍼", "윈도우지뢰찾기", "지뢰"],
  chess: ["체스", "서양장기", "chess", "체스게임"],
  "shotgun-chess": ["샷건체스", "shotgun king", "체스", "로그라이크체스"],
  janggi: ["장기", "한국장기", "민속장기", "카카오장기"],
  gomoku: ["오목", "렌주", "renju", "오목게임", "바둑알"],
  checkers: ["체커", "드래프츠", "draughts", "체커스"],
  mahjong: ["마작", "상하이", "사천성", "마작솔리테어", "패맞추기"],
  dominoes: ["도미노", "도미노게임", "타일게임"],
  sudoku: ["스도쿠", "수도쿠", "숫자퍼즐", "논리퍼즐"],
  solitaire: ["솔리테어", "클론다이크", "klondike", "카드놀이", "윈도우카드"],
  freecell: ["프리셀", "카드놀이", "윈도우프리셀", "솔리테어"],
  "spider-cards": ["스파이더", "스파이더솔리테어", "스파이더카드", "카드놀이"],
  blackjack: ["블랙잭", "21", "카드게임", "카지노"],
  "hearts-game": ["하트", "윈도우하트", "트릭테이킹", "카드게임"],
  "game-2048": ["2048", "숫자합치기", "쓰리즈", "threes"],
  "water-sort": ["물정렬", "색깔물", "물붓기", "볼소트", "ball sort", "워터소트"],
  "water-sort-3d": ["물정렬", "색깔물", "물붓기", "워터소트", "3d퍼즐"],
  "beat-slice-3d": ["비트세이버", "beat saber", "리듬게임", "리듬베기", "음악게임"],
  "rhythm-tap": ["리듬게임", "오스", "osu", "피아노타일", "음악게임", "탭리듬"],
  "neon-katana": ["후르츠닌자", "fruit ninja", "베기게임", "카타나", "닌자", "슬래시"],
  "parking-out": ["주차탈출", "러시아워", "rush hour", "차빼기", "주차퍼즐"],
  "puzzle-15": ["15퍼즐", "슬라이딩퍼즐", "숫자퍼즐", "sliding puzzle"],
  "whack-a-mole": ["두더지잡기", "두더지", "오락실", "반응속도"],
  "mini-golf-3d": ["미니골프", "골프", "퍼팅", "golf", "3d골프"],
  "snowman-stack": ["스택", "stack", "탑쌓기", "눈사람", "원터치"],
  "stack-tower": ["스택", "stack", "탑쌓기", "블록쌓기", "원터치"],
  "spin-sumo": ["팽이", "베이블레이드", "알까기", "스모", "밀어내기"],
  "snowy-slide": ["빙판퍼즐", "슬라이드퍼즐", "북극곰", "얼음퍼즐", "ice slide", "polar bear", "snowy slide"],
  "bell-warden": ["종지기", "던전", "로그라이크", "보스", "액션", "핵앤슬래시", "dungeon", "roguelike", "boss rush", "action rpg", "hack and slash", "ダンジョン", "地牢"],
  "quake-wave-sim": ["지진", "지진파", "p파", "s파", "진도", "경주지진", "포항지진", "earthquake", "seismic", "quake"],
};

export function searchAliasesForSlug(slug: string): readonly string[] {
  return GAME_SEARCH_ALIASES[slug] ?? [];
}
