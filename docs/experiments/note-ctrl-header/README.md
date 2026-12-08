# 각주/미주 CTRL_HEADER(`fn  `, `en  `)

각주/미주(4.3.10.4)의 CTRL_HEADER와 LIST_HEADER를 확인했다. 명세는 8바이트를 쓴다고 적었지만 한글은 ctrlId 뒤에 16바이트를 쓴다. 결과는 정오표 정정 113, E62에 정리했다.

- 날짜: 2026-12-01
- 환경: Windows용 한글 2024(13.0.0.4226). 기반 파일은 `section-def-fields`에서 복사했다(대화상자로 만든 파일). 바이트를 고친 파일은 `scripts/resave-hwp.py`로 한글 자동화(COM)가 열어 HWP와 HWPX로 다시 저장했다. HWP 파일 버전 5.1.2.0.
- 값 보기: `npx tsx docs/experiments/scripts/dump-notes.ts <파일…>`

## 파일

| 파일 | 만든 방법 |
| --- | --- |
| `base` | `section-def-fields/notes-base`. 새 문서에 각주와 미주 하나씩 |
| `hash` | `section-def-fields/foot-format-hash`. 각주 번호 모양 `#,##,###`, 장식 문자 `[` `]`, 쪽마다 새로 시작 등 누적 |
| `restart-page` | `section-def-fields/foot-restart-page`. 각주 쪽마다 새로 시작 |
| `patch-number` | `base`의 각주 번호(오프셋 4, UINT16)를 7로 |
| `patch-en-number` | `base`의 미주 번호를 9로 |
| `patch-decor` | `base`의 각주 앞·뒤 장식 문자(오프셋 8, 10)를 `[`, `]`로 |
| `patch-shape` | `base`의 각주 사용자 기호(오프셋 6)를 `#`, flag 바이트 0(오프셋 12)을 `0x81`로 |
| `patch-byte13` | `base`의 각주 flag 바이트 1(오프셋 13)을 1로 |
| `patch-byte14` | `base`의 각주 flag 위 16비트(오프셋 14)를 `0xABCD`로 |
| `patch-instid` | `base`의 각주 instId(오프셋 16)를 `0x12345678`로 |
| `resaved/resaved-<이름>.hwp`, `.hwpx` | 위 파일을 한글이 다시 저장한 결과 |

오프셋은 ctrlId를 포함한 페이로드 기준이다.

## 결과

- ctrlId 뒤 16바이트는 번호 UINT16, 사용자 기호·앞 장식 문자·뒤 장식 문자 WCHAR, flag UINT32, instId UINT32다. HWPX `hp:footNote`·`hp:endNote`의 `number`, `userChar`, `prefixChar`, `suffixChar`, `flag`, `instId`와 같다.
- flag bit 0~7은 번호 모양, bit 8은 쪽마다 새로 시작이다.
- 한글은 번호·기호·장식 문자·flag bit 0~8을 다시 계산하고, flag bit 16~31과 instId는 그대로 둔다.
- LIST_HEADER는 16B(문단 수 1, 속성 0, 0 8바이트)이고 문단은 LIST_HEADER 뒤 형제로 온다.
- 코덱은 전에 ctrlId 뒤를 `trailing`으로 통째 보존했다. 이제 앞 12바이트를 `numberCache`로 그대로, instId를 `instanceId`로 읽고 쓴다. 모든 파일의 구역 스트림이 원본과 같다(`packages/hwp/test/note-ctrl-header.test.ts`).

## 확인하지 않은 것

- 각주를 여럿 넣거나 지울 때 instId를 매기는 규칙
- flag bit 9~15
- 고친 파일을 열었을 때 화면의 번호

## 재현

```sh
npx tsx docs/experiments/scripts/patch-note-ctrl.ts base.hwp patch-number.hwp fn 4:2:7   # 이 폴더에서
python -I docs/experiments/scripts/resave-hwp.py docs/experiments/note-ctrl-header/resaved docs/experiments/note-ctrl-header/patch-number.hwp
```
