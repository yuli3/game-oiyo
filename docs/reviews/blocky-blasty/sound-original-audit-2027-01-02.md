# 7효과음 후속 독립 오프라인 감사

원래 `scorecard.json`의64.95점을 변경하지 않는 보충 관측이다. 제품 코드·검사 원문·임계값·시스템 볼륨을 변경하지 않았다. 운영 요청도 보내지 않았다.

`game-audio.ts`의 실제 CORE_CUES/createCuePlayer와 `tone.ts`의 createTonePlayer를 import/bundle하여 Chromium OfflineAudioContext(48kHz/mono)에서 렌더했다. 가상 스케줄러는 원래 delay를 오프라인 시각으로 옮기고 oscillator 기본 sine·frequency·gain envelope·duration은 실제 코드가 만든다. 임시 wrapper는 oscillator.start()의 생략된 시각을 현재 가상 시각으로 해석하는 데만 사용했다. 제품의 게임 런타임 전체 오디오 녹음이 아니다.

정본 open-game-studio/scripts/check.mjs의 `BAR/fft/spectrum/analyse` 구간을 런타임에 그대로 읽어 사용했다. peak≤−1dBFS, cue loudness−40..−8dBFS, spread≤24dB, 200Hz이상에너지≥50%, similarity≤0.95를 변경하지 않았다. 실제 game.sfx.cues/render hook이 없으므로 **canonical soundRow 자체는 계속not_assessed**다. 이번 결과를 canonical pass로 대체하지 않는다.

|cue|peak dBFS|loud dBFS|active sec|≥200Hz energy|정본분석 탐지|
|---|---:|---:|---:|---:|---|
|tap|-34.21|-45.75|0.040|99.42%|loudness, hard clicks|
|place|-30.65|-39.94|0.080|99.61%|hard clicks|
|success|-30.44|-37.70|0.259|99.65%|hard clicks|
|fail|-28.35|-35.13|0.247|1.61%|hard clicks, phone band|
|combo|-30.07|-38.21|0.220|99.82%|hard clicks|
|win|-28.51|-34.41|0.630|99.83%|hard clicks|
|lose|-30.27|-35.65|0.619|99.02%|hard clicks|

base step1/jitter0.5(피치편차0) 기준, 7개 모두 onset0.000s의 급격한 attack을 hard-click detector가 탐지했다. tap은 loudness−45.75dBFS로하한미달, fail은200Hz이상에너지1.61%로폰대역미달이다. 이것을 **청취상 딸깍이 들렸다는 주장으로 바꾸지 않는다**. 빠른 sine attack에 대한 정본 검출 결과다. tone.ts는 gain을volume에서즉시시작하고duration까지0.001로감쇄하며 별도attack ramp를 두지 않는다.

클리핑은없고base peak최대−28.35dBFS다. loudness spread11.34dB로24dB이하, similarity0.95초과쌍없음. jitter0/0.5/1의21개측정을 JSON에 보존했다. combo step상승/실제동시중첩/시간 지연 변동은 이번 측정에 포함하지 않았다. duration별정본 meta.max가없어임의최대길이를정하지않았다. BGM은 구현에없다.

**직접 청취 판정은 미관측이다.** 이 실행환경은 WAV를재생가능한tool artifact로내보낼수있으나검수자가청각으로들은근거를확정할수없어음색·구분·주관적딸깍평가는주장하지않는다. 실제스피커/헤드폰/실물모바일녹음도없다. 시스템볼륨이나음소거상태는변경하지않았다.

파일: `sound-offline.json`(원문해시·전체21측정·threshold·similarities), `sound.cjs`/`sound-entry.ts`/`sound-bundle.js`(재현harness), `sfx-{tap,place,success,fail,combo,win,lose}.wav`, `sfx-seven-sequence.wav`(tap→place→success→fail→combo→win→lose,각1.5초구간;무음구간포함). 음량정규화하지않았다.
