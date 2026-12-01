# 구역 정의의 남은 필드

구역 정의(표 129~137)에서 E23~E28 뒤에도 한글로 확인하지 않은 필드를 대화상자로 하나씩 바꿔 저장해 확인했다. 결과는 정오표 정정 108~110, E57~E59에 정리했다.

- 날짜: 2026-12-01
- 환경: Windows용 한글 2024(13.0.0.4226). `scripts/hangul-repl.py`로 한글 창을 띄우고, 대화상자는 computer use로 조작했다. 새 문서 만들기, 글자·각주·미주·구역 나누기 넣기, 다른 이름으로 저장은 COM으로 했다. HWP 파일 버전 5.1.2.0.
- 값 보기: `npx tsx docs/experiments/scripts/dump-secd-fields.ts <파일> [비교할 파일]`. 두 파일을 주면 바뀐 필드에 `*`를 붙인다.

## 파일

각 묶음 안에서는 앞 파일에 누적해서 바꿨다. 위 파일이 바로 앞 파일이다.

| 파일 | 만든 방법 |
| --- | --- |
| `base` | 새 문서에 "page one" |
| `start-numbers` | 구역 설정: 개체 시작 번호 그림·표·수식 사용자 3, 5, 7 |
| `start-numbers-max` | 그림 65535, 표 1. 99999와 0은 대화상자가 받지 않았다 |
| `outline-style` | 서식 → 개요 갤러리에서 둘째 모양 |
| `outline-two-sections` | 구역 나누기 뒤 둘째 구역에 I/A/1 모양 |
| `gutter-facing` | 둘째 구역 편집 용지: 제본 맞쪽, 안쪽 25mm, 바깥쪽 35mm, 제본 5mm |
| `gutter-top` | 제본 위로 |
| `landscape` | 용지 방향 가로 |
| `line-grid` | 줄 격자 탭: 줄 격자 설정 |
| `line-char-grid` | 줄 격자와 글자 격자 설정 |
| `manuscript-rule` | 원고지 정서법 적용 |
| `manuscript-rule-no-grid` | 첫 구역에 격자 없이 원고지 정서법 적용 |
| `notes-base` | 새 문서에 각주와 미주 하나씩 |
| `foot-small` | 각주 모양: 번호 속성 작게 |
| `foot-beneath-text` | 각주 세로 위치 본문 아래 |
| `foot-placement-span` | 단 각주 위치 전단 |
| `foot-placement-right` | 오른쪽 단 아래 |
| `foot-restart-section` | 현재 구역부터 새로 시작, 시작 번호 3 |
| `foot-restart-page` | 쪽마다 새로 시작 |
| `foot-decor-margins` | 장식 문자 `[` `]`, 여백 위 4.0, 사이 1.5, 아래 2.5mm |
| `foot-format-symbols4` | 번호 모양 *,†,‡,§ |
| `foot-format-stars` | *,**,*** |
| `foot-format-user-symbol` | 기호, 기호 모양 `@` |
| `foot-format-hash` | #,##,### |
| `foot-no-separator` | 구분선 넣기 끔 |
| `foot-sep-2cm` | 구분선 넣기, 길이 2 cm |
| `foot-sep-third` | 단 너비의 1/3 |
| `foot-sep-column` | 단 너비 |
| `foot-sep-user-30mm` | 사용자 30mm |
| `end-section-end` | 미주 모양: 미주 위치 구역의 끝 |
| `end-small-restart` | 미주 구분선 사용자 30mm, 작게, 현재 구역부터 새로 시작 4. 999mm는 받지 않았다 |
| `foot-sep-style` | 각주 구분선 점선, 0.4mm, 빨강 |
| `master-base` | 새 문서에 "body" |
| `master-both` | 바탕쪽 양쪽 |
| `master-print-front` | 바탕쪽 리본: 인쇄 시 맨 위로 |
| `master-exclude-first` | 첫 쪽 제외 |
| `master-odd` | 홀수 쪽 바탕쪽 추가 |
| `master-odd-even` | 짝수 쪽 바탕쪽 추가 |
| `master-last` | 바탕쪽 종류: 현재 구역의 마지막 쪽 |
| `master-last-overlap` | 마지막 쪽에서 겹치게 하기 |
| `master-optional-3` | 현재 구역 안 임의의 쪽 3 |
| `master-optional-3-5` | 임의의 쪽 5. 같은 이름의 `.hwpx`도 저장했다 |
| `master-optional-1-3-5` | 임의의 쪽 1 |
| `master-base-2` | 새 문서에 "body" |
| `master-odd-only` | 바탕쪽 대화상자에서 홀수 쪽만 |

## 결과

- **구역 설정·편집 용지(E57)**: 개체 시작 번호는 사용자 1~65535이고 0은 이어서다. 번호 문단 모양 ID는 1부터 센다. 제본은 한쪽 0, 맞쪽 1, 위로 2이고 맞쪽의 안쪽·바깥쪽은 왼쪽·오른쪽 필드다. 가로 방향은 폭·길이를 바꾸지 않는다. 줄 격자의 줄 간격·글자 간격이 세로·가로 줄맞춤이다. 원고지 정서법은 bit 22이고 격자와 따로 켤 수 있다.
- **각주/미주 모양(E58)**: 비트 배치는 명세 표 134와 같다. 반복 기호 번호 모양은 0x81과 사용자 기호다. 구분선 길이의 목록 값은 −1~−4다.
- **바탕쪽(E59)**: 구역 정의 bit 29~31이 양쪽·짝수 쪽·홀수 쪽 바탕쪽이다. 마지막 쪽·임의의 쪽 바탕쪽은 구역 첫 문단 아래에 저장된다. 바탕쪽 LIST_HEADER 오프셋 18이 종류·쪽 번호, 22가 겹치게·맨 위로 플래그다.
- 코덱은 처음에 구역 첫 문단 아래 바탕쪽을 버렸다(`master-last` 등 다섯 파일). 고친 뒤 모든 파일의 구역 스트림이 원본과 바이트 단위로 같다(`packages/hwp/test/section-def-fields.test.ts`).

## 확인하지 않은 것

- 대표 언어, 26B 뒤 영역의 나머지 바이트를 바꾸는 UI
- 번호 모양 "+,++,+++"의 저장 값
- 앞 구역 바탕쪽 연결, 바탕쪽 가져오기, 바탕쪽 LIST_HEADER 오프셋 16·17이 0이 아닌 경우
- 메모와 추가 바탕쪽이 같은 문단에 있을 때의 순서

## 재현

```sh
python -I docs/experiments/scripts/hangul-repl.py   # 백그라운드로
docs/experiments/scripts/hangul-send.sh 'hwp.HAction.Run("FileNew")'
# 대화상자 조작은 화면에서 한다
docs/experiments/scripts/hangul-send.sh 'out.append(hwp.SaveAs(os.path.abspath("<이름>.hwp"), "HWP", ""))'
npx tsx docs/experiments/scripts/dump-secd-fields.ts <앞 파일>.hwp <이름>.hwp
```

대화상자를 손으로 조작해 만든 파일이라 다시 생성할 수 없다.
