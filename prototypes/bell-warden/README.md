# 마지막 종지기 (The Last Bell-Warden)

던전 한 방과 보스전 하나짜리 웹 시험작. 사이트에는 연결되어 있지 않다.

규칙: 불빛 안의 적은 피해 1.5배, 어둠 속의 적은 0.75배.

```bash
npm install
bash tools/sfx.sh   # Mixkit 효과음 22개를 받아 다듬는다 (ffmpeg 필요, 저장소에는 올리지 않는다)
(cd tools && python3 music.py)   # 우리 음악 amb.mp3, war.mp3 를 만든다
bash build.sh       # out/index.html 하나로 묶는다
node tools/bot.mjs  # 자동 플레이 승률 (종 1·4·7·10번째)
```

- `src/sim.js` 규칙과 자동 플레이. 같은 번호와 같은 조작이면 같은 싸움이 나온다.
- `src/view.js`, `model.js`, `fx.js`, `anim.js` 그리기. `audio.js`, `sfx.js` 소리.
- `tools/sculpt.py`, `sdf.py`, `floor.py`, `music.py` 3D 모델, 바닥, 음악을 만드는 원본. 바깥 3D 소재는 쓰지 않았다.
- 소리 파일은 저장소에 없다. 위 두 줄이 만든다.
