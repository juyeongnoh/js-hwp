# 머리말/꼬리말(`head`, `foot`)

머리말/꼬리말(표 140, 141)을 한글 2024 대화상자로 만들어 저장해 확인했다. 저장소에는 꼬리말 표본 16개만 있었고 머리말은 없었다. 결과는 정오표 정정 112, E61에 정리했다.

- 날짜: 2026-12-01
- 환경: Windows용 한글 2024(13.0.0.4226). `scripts/hangul-repl.py`로 한글 창을 띄우고 대화상자는 computer use로 조작했다. 머리말 편집 닫기(`CloseEx`), 구역 나누기, 저장은 COM으로 했다. HWP 파일 버전 5.1.2.0.
- 값 보기: `npx tsx docs/experiments/scripts/dump-header-footer.ts <파일…>`

## 파일

위 파일에 누적해서 바꿨다.

| 파일 | 만든 방법 |
| --- | --- |
| `base` | 새 문서에 "body" |
| `head-both` | 머리말, 양쪽, 모양 없음, "HEAD BOTH". `.hwpx`도 저장 |
| `head-foot-both` | 꼬리말, 양쪽, "FOOT BOTH" |
| `head-odd` | 머리말, 홀수 쪽, "HEAD ODD" |
| `head-even` | 머리말, 짝수 쪽, "HEAD EVEN". `.hwpx`도 저장 |
| `margins-changed` | 편집 용지 왼쪽 여백 20mm, 머리말 여백 20mm |
| `two-sections` | 구역 나누기, 둘째 구역에 머리말 양쪽 "HEAD S2" |

## 결과

- CTRL_HEADER는 ctrlId 뒤에 속성 UINT32와 id UINT32(HWPX `id`)가 온다. 명세 표 140의 나머지 필드는 없다.
- 속성 bit 0~1은 양쪽 0, 짝수 쪽 1, 홀수 쪽 2다.
- id는 만든 순서대로 1부터, 구역을 넘어 이어진다.
- LIST_HEADER(34B) 오프셋 8, 12는 텍스트 영역 폭(용지 폭 − 왼쪽·오른쪽 여백)과 높이(머리말·꼬리말 여백), 16, 17은 참조 바이트(HWPX `textWidth`, `textHeight`, `hasTextRef`, `hasNumRef`)다.
- 코덱은 id를 `trailing`으로만 보존했다. 이제 `id`로 읽고 쓴다. 모든 파일의 구역 스트림이 원본과 같다(`packages/hwp/test/header-footer.test.ts`).

## 확인하지 않은 것

- 제본 여백이 폭에 들어가는지
- 지우거나 옮길 때 id를 다시 매기는지
- 참조 바이트가 0이 아닌 경우

## 재현

```sh
python -I docs/experiments/scripts/hangul-repl.py   # 백그라운드로
# 대화상자 조작은 화면에서 한다
docs/experiments/scripts/hangul-send.sh 'hwp.HAction.Run("CloseEx"); out.append(hwp.SaveAs(os.path.abspath("<이름>.hwp"), "HWP", ""))'
```

대화상자를 손으로 조작해 만든 파일이라 다시 생성할 수 없다.
