# game-oiyo · DESIGN

- **월드 vs 크롬 2레이어**: 캔버스/WebGL 월드 색상은 아트 바이블 우선(의미색 예외). HUD·메뉴·결과 모달 크롬만 Layer 1 남보라 × Apple(`#5243d2` / `#4134b0` / `#eeecfb` / `#9ba0ff`) 적용.
- **조작·접근성**: 고정 타임스텝, `44px` 이상 모바일 터치 조작, 오디오 음소거 토글, 최소 `12px`, `prefers-reduced-motion` 존중.
- **실수 방지**: `transition-all` 금지, 중첩 카드 금지, UI 변경 시 `npm run lint` 통과.
