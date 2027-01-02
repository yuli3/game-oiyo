# 12pose actor 좁은 정적 감사

범위: robot-reactions-v3.webp, BlockyBlastyActor.tsx, main/Journey 연결, CSS. 브라우저/빌드/전체검사/새agent/제품수정 없이 소스와 실제 에셋을 읽었다. round3 전체채점이 아니며 round1 64.95·round2 79.25/출시보류를 변경하지 않는다. 기존 a07d57df CI가 이 dirty 변경까지 검증한다고 주장하지 않는다.

## 결함 — 반복되는 같은 반응의 재시작 누락

검토한 초기 구현은 각 moves/lines/failures 변화에서 mood를 계산하고 setMood(next)를 호출한다. clear→clear 또는 fail→fail이1.2초 안에 발생하면 mood 문자열이 같아 DOM data-mood와CSS animation-name이 변하지 않는다. 따라서 CSS bb-actor-react가 새 이벤트에서 재시작되지 않는다. effect는 이전 timer를 취소하고 새 timer를 시작하므로, 첫 animation이 끝난 뒤에도 마지막pose가 새 timer 만료까지 남을 수 있다. failures 증가와 카운터 보관 자체는 제대로 되어 있다.

이것은 **소스상 확정 가능한 상태/애니메이션 재시작 누락**이며 실제 브라우저 입력 재현은 이 검수자가 하지 않았다. 부모 세션에 전달했고 부모는 반응 sequence+span key 재마운트와 native UI 연속반응 검증을 계획했다. 수정 및 실제 검증 결과는 별도 후속으로 받아야 한다.

## 12pose와 CSS 소비

- 이미지512×384,128×128셀4열×3행,WebP125,360bytes,alpha포함. raw decode786,432bytes 약0.75MiB. 단일40px게임플레이actor에는DPR2에필요한80px보다큰원본셀이다.
- 실제 이미지를 육안 확인했다. idle의눈깜빡임/고개,clear의양팔축하,fail의걱정/양손회복이 서로 다른pose로 그려져 있다. 동일한아이보리도자기몸체·안테나·헤드폰형귀·초록옷과상단좌측광원은유지된다. 단일사진이동/회전만으로pose를위장한구조가아니다.
- alpha>128 픽셀의각셀bbox를가볍게검사했다. idle x26..105/y12..114,clear 전체범위x14..113/y9..113,fail x12..113/y10..113이다.12개셀모두셀경계안으로들어와뻗은팔/안테나의경계절단근거는없다. 앵커하단은약111..114px로작게흔들리지만같은캐릭터스케일로읽힌다.
- CSS background-size400%300%,x0/33.333/66.667/100%,y0/50/100%는각4열/3행에맞는좌표다. idle3.2초루프는첫pose를오래유지하고끝부분에blink/nod를순차소비한다. 반응1.2초steps가4pose를소비한다. 실제디바이스의frame캡처는미관측이다.
- 독립뷰어에서보이는빨강/노랑외곽은이전atlas와유사한투명도표현일수있으므로현재화면의H-art-defect라고단정하지않는다. 실제runtime배경합성육안확인은부모ego검수범위다.

## 이벤트·접근성·감소모션

- main/Journey의실제invalid 결과에서failureCount가증가하여fail행으로연결된다. lines와moves가함께증가한합법clear는clear행이다. 같은수의rerender/원본복원직후가짜clear를일으키지않는조건이다.
- pause는idle상태로바꾸고animation-play-state:paused를설정한다. 이는이전반응pose를그대로얼리는방식은아니지만새이벤트를진행시키는것도아니다. 결과/celebrate에서도일정시간반응후idle로복귀한다.
- prefers-reduced-motion에서는animation:none!important,x0으로정지하되mood별y행은유지한다. 따라서움직임없이각상태의첫pose를표시한다. 점수/규칙과무관한장식으로aria-hidden=true여서기존게임상태알림과중복되지않는다.
- timer cleanup이있고언마운트시취소된다. 이벤트리스너/오디오같은별도자원을새로잡지않는다.

## 첫로드·전송과 남은 한계

main에서는phase=title에actor DOM을만들지않고첫play/countdown부터사용한다. Journey는header40px와intro96px두actor를사용하지만동일URL이므로정상브라우저캐시에서는같은WebP를공유할수있다. CSS background는매프레임파일을다시받는구조가아니다. 다만실제초기요청/전송타이밍·decode지연·네트워크캐시·첫조작지연은정적으로입증할수없다. 네트워크기록과Lighthouse결과를대신지어내지않았다.

96pxportrait는원본셀128px로DPR2목표192px에는부족하다(1.33배원본).40pxgameplay에는충분하지만portrait까지'2배해상도'라고일괄주장하면안된다. 이는당장육안흐림을확정한P1은아니며공식A5규격과화질평가에남길소규모한계다.

40pxheaderactor추가로행높이가기존보다늘어난다.320px/작은높이/fr/es제목과전체play/resultCTA배치는부모실제ego검수에서다시확인해야한다. 소스만으로넘침0이나최종CTA가보인다고선언하지않는다. actor는2D sprite-sheet이며실제3D애니메이션/스켈레탈리깅/PBR구현이아니다.

결론: static actor 지적은 실제12pose 소비로 개선되는 방향이다. 현재 좁은 감사의 우선결함은 같은반응 재시작이며,96pxportrait DPR2와실제첫로드/좁은화면의실측은한계로남긴다. 전체게임 점수와출시 판정은그대로보존한다.

## 수정 후속 확인 — 소스와 부모 실행 근거 구분

현재BlockyBlastyActor.tsx를다시읽었다. non-idle 반응마다reaction을증가시키고실제span에key={reaction}를지정한다. 따라서같은mood라도새DOM노드를만들어CSS애니메이션을재시작하는소스수정을확인했다. 앞선반복반응결함을현재미수정으로보지않는다.

부모세션의actor-check.json도읽었다. Ego실제입력근거는fail reaction1→1.2초내fail2→clear3이며clear frame0/33.3333/66.6667/100%,630점유지,titleactors0/atlasFetchedfalse를기록한다. 이는**부모실행자료를검수자가대조한것**이고새독립브라우저실행은아니다.

actor-locales-fixed.json은6locale×375×812/320×568/740×375의18조건을기록한다. 전부가로넘침false,CTAvisibletrue,CTA높이44px,감소모션animationnone이다. CSS에서작은높이의썸네일clamp와520px이하중복stats/hint축소를확인했다. 이근거로앞선header높이증가/작은높이CTA미관측한계는부모실행증거가추가됐다고정정한다.

첫로드는source의800wsrcSet/sizes및부모first-input-mode-fixed.json을읽었다. 저속망로컬gzip·cacheoff·150msRTT·1.6Mbpsdown·CPU4x의3회mode-change반응이2985.5/2869.9/2844.4ms,선택된phone이미지27226bytes,atlasFetchedfalse다. 이전1회3145.4ms와구분한다. **실제React모드변경반응**을관측한근거이며첫블록배치/실물폰/전체페이지성능확정으로일반화하지않는다. 기존81LH를새변경에자동이관하지않는다.

96pxportrait의DPR2원본해상도한계는그대로다. 이번반응수정은그해상도를바꾸지않았다. BGM미탑재와원본첨부대기는유지하며round3전체채점/출시재판정을하지않는다. 기존79.25/출시보류유지. 소스수정·새agent·브라우저·무거운검사·운영POST없음. 구조화후속기록은fix-followup.json에보존했다.
