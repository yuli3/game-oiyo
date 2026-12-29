# CI 시간을 줄이는 변경

대상은 큐 #3이며 기준 커밋은 `baaf7ddf1b480d202ede9fc80b762564b97b9915`이다.
게임 코드, 시험 코드, Vitest 설정, 의존성, 검사 기준은 바꾸지 않았다.

## 바뀐 흐름

- 기존 검사 중 빌드·shadcn lint·엔진 계약·i18n·이미지 검사를 `build` job에 둔다.
- 타입 검사는 `type-check` job에서 동시에 실행한다.
- 유닛 시험은 같은 설정으로 `--shard=1/4`부터 `4/4`까지 나눠 실행한다. 실패해도 나머지 샤드를 취소하지 않는다.
- `Bot clear` job과 그 명령은 그대로 둔다. 봇 시험은 유닛 시험에서도 계속 실행하므로 중복 제거로 빠지는 시험은 없다.
- 이름과 ID가 `Validate` / `validate`인 마지막 job이 위 네 job의 성공을 확인한다. 실패·취소·건너뜀은 모두 실패로 처리한다.
- `sitemap-submit`은 계속 `needs: validate`를 쓴다. `build`가 같은 실행에 올린 `sitemap-xml`을 내려받는다. main push 조건과 제출 명령도 그대로다.
- 각 샤드의 JSON 시험 결과를 `unit-report-1`~`unit-report-4` artifact로 7일간 보관한다. 파일·시험 수와 실제 실행 시간을 PR에서 확인할 수 있다.

## 시험이 빠지지 않는지 확인

`vitest list`로 시험 본문을 실행하지 않고 수집했다. 실행 환경은 잠금 파일과 같은 Vitest 4.1.11이다.
바꾸기 전과 같은 설정의 전체 목록을 네 샤드 목록의 합과 비교했다.
비교 키는 `(파일 경로, 전체 시험 이름)`이며 같은 이름의 시험이 여러 번 있으면 그 횟수도 비교한다.

| 목록 | 파일 수 | 시험 수 |
| --- | ---: | ---: |
| 기존 전체 목록 | 828 | 6,079 |
| 샤드 1/4 | 207 | 1,491 |
| 샤드 2/4 | 207 | 1,418 |
| 샤드 3/4 | 207 | 1,505 |
| 샤드 4/4 | 207 | 1,665 |
| 샤드 합계 | 828 | 6,079 |

파일 누락·샤드 사이 파일 중복·시험 추가·시험 누락은 모두 **0개**다.
전체 파일 목록(`list --filesOnly`)과 실제 수집된 파일 목록도 같았다.
기존 봇 목록 26개 파일은 모두 유닛 시험에 포함되어 있고 별도 `Bot clear`에서도 그대로 실행한다.
정렬한 `(저장소 상대 경로, 전체 시험 이름)` 목록의 SHA-256은 전후 모두 `02d1147d6fa710e1acee052a6958db6b7e3ee378ce9b6689d3333f7d32be01fd`다.

시험 목록 수집은 전체 시험 실행을 대신하지 않는다. 실제 통과 여부는 PR CI에서 확인해야 한다.

다시 확인하려면 저장소 루트에서 아래 명령을 실행한다. 맥에서는 이 블록 전체를 `heavy-slot.sh bash <스크립트 경로>`로 감싼다.

```bash
set -euo pipefail
inventory_dir=$(mktemp -d)
node_modules/.bin/vitest list --maxWorkers=2 --json="$inventory_dir/before.json"
for shard in 1 2 3 4; do
  node_modules/.bin/vitest list --maxWorkers=2 --shard="$shard/4" --json="$inventory_dir/shard-$shard.json"
done
python3 - "$inventory_dir" <<'PY'
import json, sys
from collections import Counter
from pathlib import Path
root = Path(sys.argv[1])
def read(name):
    return json.loads((root / name).read_text())
def identities(tests):
    return Counter((t['file'], t['name']) for t in tests)
before = read('before.json')
after = []
for shard in range(1, 5):
    tests = read(f'shard-{shard}.json')
    print(shard, len({t['file'] for t in tests}), len(tests))
    after.extend(tests)
assert identities(before) == identities(after)
print('전후 같음:', len({t['file'] for t in before}), '파일,', len(before), '시험')
PY
```

주의: Vitest 4.1.11의 `list --filesOnly`는 `--shard`를 줘도 전체 파일을 출력한다. 샤드별 증명에는 위처럼 시험 목록 수집을 사용한다.

## 예상 시간과 실제 시간

이전 시간은 인계서의 2026-12-28 23:18 main 실행 기록이다. 변경 후 시간은 아직 실측하지 않았다.

| 구간 | 이전 | 변경 후 예상 | 근거와 한계 |
| --- | --- | --- | --- |
| 유닛 시험 | 14분 33초 | 가장 느린 샤드 4~8분 | 균등하게 나뉘면 3분 38초. 파일별 실행 시간 차이와 설치·보고서 업로드 여유를 더함 |
| 타입 검사 | 5분 52초 | 6~8분 | 검사 자체는 같고 별도 설치 시간이 붙음 |
| 빌드·나머지 검사 | 빌드 2분 29초 | 3~6분 | 기존 Validate에서 타입·유닛만 분리. 다른 검사와 설치 시간은 실측 필요 |
| Bot clear | 미관측 | 미관측 | 기존 job·10분 제한 그대로 유지 |
| Validate까지 전체 대기 시간 | 24분 29초 | 약 7~11분 | 위 job을 동시에 시작하고 마지막에 모음. 러너 대기와 샤드 편차가 작다는 가정 |
| 변경 후 PR CI 실측 | 해당 없음 | 미관측 | runner가 PR 생성 후 채워야 함 |

목표는 12분 이하다. 새 `Validate` job 자체는 결과를 모으기만 하므로, 성능 비교는 그 job의 짧은 실행 시간이 아니라 **첫 선행 job 시작부터 Validate 종료까지**로 한다.
러너 동시 실행 수가 부족하거나 무거운 파일이 한 샤드에 몰리면 목표를 넘을 수 있다. 총 러너 사용 시간은 설치가 여러 번 생겨 늘어날 수 있다. npm 다운로드 캐시는 기존 설정을 그대로 사용한다.

## 확인 결과와 다음 단계

- YAML 파싱, 기존 검사 명령 보존, `Bot clear` job 전체 보존, sitemap artifact 경로와 제출 조건 보존 확인: 통과.
- 마지막 게이트: 네 선행 job 각각에 성공·실패·취소·건너뜀을 넣은 16가지 경우 통과. 모두 성공할 때만 통과했다.
- `git diff --check`: 통과.
- 전체 시험·타입 검사·빌드·lint: 못 돌림. 지시에 따라 전체 실행은 PR CI에 맡긴다. UI 변경은 없다.
- GitHub Actions 실제 실행, branch protection 설정, sitemap 업로드·다운로드 실제 실행: 못 돌림.
- `actionlint`: 못 돌림. 설치된 실행 파일이 없다.
- 작업 경로 선언(`agent-inflight claim`): 샌드박스가 worktree의 실제 `.git` 경로 쓰기를 막아 실패. 우회하지 않았다.
- 커밋·push·draft PR·queue.md·큐 보고서 파일 변경은 바깥 runner가 한다. 현재 세션에서는 실행하지 않았다.

runner는 draft PR에 이 시간 표와 시험 수 비교를 넣고 CI의 초록 여부를 확인한다. 각 `unit-report-*`의 `numTotalTests`와 `testResults.length`를 합산하고, 전체 대기 시간 및 가장 느린 샤드 시간을 위 표에 덧붙인다. 전체 시험 수는 아래 수집 결과와 같아야 한다. 목표를 넘으면 가장 느린 샤드의 파일별 시간을 먼저 확인한다. 병합·운영 배포는 이번 일감 범위가 아니다.
