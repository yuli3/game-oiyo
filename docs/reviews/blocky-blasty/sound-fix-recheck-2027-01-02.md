# Blocky 전용 효과음 수정본 재감사

원본 HEAD의64.95점 및원본7cue측정을보존하고 로컬수정본을별도측정했다. 제품코드/기준/시스템볼륨은검수자가변경하지않았다. 실제UI의createCuePlayer가BB_CUES와createBBTonePlayer()에연결됨을소스로확인했다.

기존harness와동일21조건(7cue×random0/0.5/1,step1,48kHzmono,2sbuffer) 및동일check.mjs analyse/BAR를사용했다. 실제BB_CUES·createBBTonePlayer·BB_ENVELOPE·tone.ts를import/bundle했다. 임시브라우저페이지의window.AudioContext만Offlinewrapper로치환해defaultCtor경로를그대로실행했다. 경로별소스SHA256을JSON에남겼다.

**결과:21/21 cue조건에서정본분석failure0,click탐지0.** base7cue음량편차11.55dB≤24,similarity0.95초과쌍0. 아래는random0.5(편차0)다.

|cue|peak dBFS|loud dBFS|active sec|≥200Hz energy|clicks|failures|
|---|---:|---:|---:|---:|---:|---:|
|tap|-24.45|-36.95|0.032|99.997%|0|0|
|place|-21.16|-30.69|0.072|100.000%|0|0|
|success|-20.98|-28.91|0.252|99.999%|0|0|
|fail|-18.45|-26.14|0.241|99.805%|0|0|
|combo|-20.93|-29.47|0.212|100.000%|0|0|
|win|-19.39|-25.40|0.621|100.000%|0|0|
|lose|-20.98|-26.68|0.611|99.939%|0|0|

원래문제였던tap음량은−45.75→−36.95dBFS로하한−40통과,fail폰대역은1.613→99.805%로50%기준통과,7cue의급격한attack탐지도없어졌다. 수정은원cuevolume3배,fail340/260Hz,attack/release8ms다. source상tone의기존envelope없는else분기는기존동작을유지한다. 이번재감사는기존모든다른게임을직접재생한회귀검증을뜻하지않는다.

**제한:**canonical soundRow는game.sfx hook이없어계속not_assessed다. 독립오프라인측정통과를canonical전체검사통과로대체하지않는다. 직접청취·실물기기·실제중첩된연타·combostep2..7·시간지연변동미관측. BGM없음. 음량정규화/볼륨설정변경없음. 새종합점수나출시합격을부여하지않는다.

파일: `sound-offline.json`, `sound.cjs`, `sound-entry.ts`, `sound-bundle.js`, `sfx-{tap,place,success,fail,combo,win,lose}.wav`, `sfx-seven-sequence.wav`. 원본비교는상위폴더`sound-offline.json` 및`sound-addendum.md`.
