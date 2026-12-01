# 단 정의(`cold`)

단 정의(표 138, 139)를 한글 2024 단 설정 대화상자로 하나씩 바꿔 저장해 확인했다. 저장소 HWP 파일의 `cold` 474개는 모두 1단 기본값이라 다단 표본이 없었다. 결과는 정오표 정정 111, E60에 정리했다.

- 날짜: 2026-12-01
- 환경: Windows용 한글 2024(13.0.0.4226). `scripts/hangul-repl.py`로 한글 창을 띄우고 대화상자는 computer use로 조작했다. 새 문서와 저장은 COM으로 했다. HWP 파일 버전 5.1.2.0.
- 값 보기: `npx tsx docs/experiments/scripts/dump-column-defs.ts <파일…>`

## 파일

위 파일에 누적해서 바꿨다(`widths-3-word18-2000*`, `widths-2` 제외).

| 파일 | 만든 방법 |
| --- | --- |
| `base` | 새 문서에 글 |
| `two` | 단 설정 "둘" |
| `direction-right` | 단 방향 오른쪽부터 |
| `direction-facing` | 맞쪽 |
| `kind-distribute` | 방향 왼쪽부터, 단 종류 배분 |
| `kind-parallel` | 평행 |
| `widths-3` | 일반 단, "셋", 너비 동일 끔, 50/6, 40/10mm. 같은 이름의 `.hwpx`도 저장했다 |
| `separator-default` | 구분선 넣기(기본 실선 0.12mm 검정) |
| `separator-style` | 구분선 점선, 0.4mm, 빨강. 이어서 단 개수 999를 넣어 범위 메시지를 봤다 |
| `equal-separator` | 3단, 너비 동일, 간격 5mm. `.hwpx`도 저장 |
| `widths-3-word18-2000` | `widths-3.hwp`의 `cold` 페이로드 오프셋 18을 `0x2000`으로 바꾼 파일(스크립트). `.hwpx`는 한글에서 연 뒤 저장 |
| `widths-3-word18-2000-resaved` | 위 파일을 한글에서 열어 그대로 HWP로 저장 |
| `widths-2` | 위 문서를 2단, 1단 너비 90mm로 바꿔 저장 |

## 결과

- 속성 bit 0~12(종류, 개수, 방향, 너비 동일)는 명세와 같다.
- 너비가 다르면 간격 뒤에 너비, 간격, …, 너비가 UINT16으로 번갈아 온다(2×cnt − 1개). 값은 32768분율이고 HWPX `hp:colSz`와 같은 숫자다. 마지막 단의 간격 칸은 없다.
- 너비가 달라도 앞의 간격 칸에는 같은 간격(HWPX `sameGap`)이 남는다.
- 둘째 속성(bit 16~31)은 한글이 다시 저장해도 남긴다.
- 대화상자는 A4에서 단 개수 1~14만 받는다.
- 코덱은 처음에 1단만 읽고 방향, 너비 배열, 둘째 속성, 구분선을 버렸다. 고친 뒤 모든 파일의 구역 스트림이 원본과 같다(`packages/hwp/test/column-def.test.ts`).

## 확인하지 않은 것

- 단 개수 상한이 본문 폭에 따라 달라지는지
- 속성 bit 13~15, 둘째 속성을 켜는 UI
- 구역 중간 다단 설정 나누기의 `cold`

## 재현

```sh
python -I docs/experiments/scripts/hangul-repl.py   # 백그라운드로
# 대화상자 조작은 화면에서 한다
docs/experiments/scripts/hangul-send.sh 'out.append(hwp.SaveAs(os.path.abspath("<이름>.hwp"), "HWP", ""))'
npx tsx docs/experiments/scripts/patch-column-def.ts docs/experiments/column-def/widths-3.hwp <출력>.hwp 18 8192
```

2026-12-01에 위 `patch-column-def.ts` 명령으로 다시 만든 파일이 `widths-3-word18-2000.hwp`와 바이트가 같았다. 나머지는 대화상자를 손으로 조작해 만든 파일이라 다시 생성할 수 없다.
