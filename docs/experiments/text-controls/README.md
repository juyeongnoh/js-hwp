# 문단 리스트 밖의 글자 컨트롤(4.3.10.5~4.3.10.14)

자동 번호(`atno`), 새 번호 지정(`nwno`), 감추기(`pghd`), 홀/짝수 조정(`pgct`), 쪽 번호 위치(`pgnp`), 찾아보기 표식(`idxm`), 책갈피(`bokm`), 글자 겹침(`tcps`), 덧말(`tdut`), 숨은 설명(`tcmt`)을 한글로 만들고, 명세에 없는 비트와 남는 바이트를 넣은 파일을 한글이 어떻게 다시 저장하는지 확인했다. 저장소에는 자동 번호·쪽 번호 위치 말고는 표본이 거의 없었다. 결과는 정오표 정정 114~119, E63에 정리했다.

- 날짜: 2026-12-01
- 환경: Windows용 한글 2024(13.0.0.4226). `scripts/hangul-repl.py`로 한글 창을 띄우고, 대화상자는 computer use로 조작했다. 대화상자를 연 것과 새 문서·글자 넣기·저장, 대화상자가 없는 컨트롤(쪽 번호 넣기, 감추기, 책갈피, 숨은 설명)은 자동화(COM) 액션으로 했다. HWP 파일 버전 5.1.2.0.
- 이 한글은 문서 보안 설정이 [높음]이라 숨은 설명이 든 파일을 열 때마다 확인 창이 떴다. 보안 설정은 바꾸지 않고 "열기"(숨은 설명 제외)를 눌렀다. 그래서 `resaved/`의 숨은 설명은 문단이 비었다.
- 값 보기: `npx tsx docs/experiments/scripts/dump-ctrls.ts atno,nwno,pghd,pgct,pgnp,idxm,bokm,tcps,tdut,tcmt <파일…>`
- 오프셋은 ctrlId를 포함한 CTRL_HEADER 페이로드 기준이다.

## 파일

### 한글로 만든 것

| 파일 | 만든 방법 |
| --- | --- |
| `base` | 새 문서에 글자 사이사이 `InsertPageNum`(쪽 번호 넣기), `NewNumber`(쪽, 3을 넣었지만 1로 저장됐다), `PageHiding`(머리말), `PageNumPos`(가운데 아래, 줄표), `IndexMark`(`사과`, `배`), `Bookmark`(`책갈피`), `ComposeChars`(`1`, 동그라미), `DutmalChars`(`본말`, `덧말`, 위, 크기 0, 정렬 3), `Comment`(숨은 설명 "숨은 설명")를 COM으로 넣었다. 패치 파일의 기반이다 |
| `dialog-compose-overlap` | 글자 겹치기 대화상자: `12`, 반전 사각형, 150%, 모양 안에 글자 겹치기 |
| `com-compose-types` | `ComposeChars`로 `12`에 종류 0~14, `1`에 크기 −8·−5·0·5·7, 종류 0에 `a`, `가나`, `ABC`, `!`, `①` |
| `com-dutmal-values` | `DutmalChars`로 위·아래, 크기 30·50·100, 정렬 0~5 |
| `dialog-dutmal-style-body` | 위 문서에 덧말 넣기 대화상자: `본말글`/`덧말`, 아래, 스타일 "본문" |
| `dialog-dutmal-no-style` | 이어서 `가`/`나`, 위, 스타일 "(없음)" |
| `dialog-dutmal-style-batang` | 이어서 `다`/`라`, 위, 스타일 "바탕글" |
| `dialog-index-mark` | 이어서 색인 표시 대화상자: `사과`, `배` |
| `dialog-page-number-latin` | 이어서 쪽 번호 매기기 대화상자: A,B,C, 바깥쪽 아래, 줄표 끔, 시작 번호 5 |
| `com-various` | `NewNumber`(미주, 0), `PageHiding`(전부), `PageNumPos`, `IndexMark`(`kw1`, `kw2`), `Bookmark`(이름을 `name`으로 넘겨 적용되지 않았다. 한글은 `ABCD`로 지었다), `ComposeChars`. HWPX에는 `kw2`가 없었다(이유 미확인) |
| `com-bookmark-index` | `HBookMark`로 `책갈피1`, 블록 책갈피 `블록`(필드 `%bmk`가 된다), 두 번째 낱말이 빈 `IndexMark` |
| `com-insert-page-num` | `InsertPageNum` 하나. 뒤의 `InsertAutoNum`(종류 0~6)은 모두 실패했다 |
| `com-hidden-comment` | `Comment` 액션으로 숨은 설명 |
| `dialog-page-number-ideograph` | 새 문서에 쪽 번호 매기기 대화상자: 一,二,三 |
| `first-try-insert-auto-num` | 위 문서에 `InsertAutoNum` 대화상자를 열려 했지만 열리지 않았다(실패, 컨트롤 추가 없음) |
| `first-try-wrong-window` | 화면의 다른 한글 창(이전 세션의 한글)에서 새 번호로 시작 대화상자를 조작해, 저장한 문서에는 컨트롤이 없다(실패) |

대화상자로 넣은 파일(`dialog-*`)은 같은 이름의 `.hwpx`도 있다. `com-*`도 그렇다.

### `base`의 바이트를 고친 것 (`scripts/patch-ctrl.ts`)

| 파일 | 고친 곳 |
| --- | --- |
| `atno-high-bits` | `atno` 속성 bit 13~31을 켬(`@4=00e0ffff`) |
| `atno-number-7` | 번호 7(`@8=0700`) |
| `atno-decor` | 사용자 기호 `@`, 장식 `[` `]`(`@10`, `@12`, `@14`) |
| `atno-format-sup` | 속성 `0x1040`(번호 모양 4, bit 12) |
| `atno-trailing` | 끝에 `abcd1234` |
| `nwno-high-bits` | 속성 `0xFFFFFFF0` |
| `nwno-kind-6` | 번호 종류 6 |
| `nwno-trailing` | 끝에 `abcd` |
| `pgct-both`, `-even`, `-odd`, `-high-bits` | `pghd`의 ctrlId(CTRL_HEADER와 문단 텍스트)를 `pgct`로 바꾸고 속성 0, 1, 2, `0xFFFFFFFC` |
| `pgnp-high-bits` | 속성 `0xFFFFF000`(bit 12~31) |
| `pgnp-decor` | 사용자 기호 `@`, 장식 `[` `]`(`@8`, `@10`, `@12`) |
| `pgnp-side-char` | 줄표 `*`(`@14`) |
| `pgnp-format-user` | 번호 모양 `0x81`, 사용자 기호 `@` |
| `pgnp-pos-11` | 위치 11 |
| `idxm-tail-zero`, `-1234`, `-short` | 두 번째 낱말 뒤 4바이트를 0, `0x1234`로, 또는 2바이트(`FF FF`)로 줄임 |
| `bokm-data-extra` | CTRL_DATA 끝에 `abcd` |
| `bokm-header-extra` | CTRL_HEADER 끝에 `abcd1234` |
| `tcps-shape-ids` | 글자 모양 ID 첫 두 칸 1, 2 |
| `tcps-spread-2` | 펼침 2 |
| `tcps-circle-14` | 테두리 타입 14 |
| `tcps-cnt-2` | 개수 2, 배열 2칸 |
| `tcps-size-20` | 크기 20 |
| `tdut-ratio-80`, `-option-ff`, `-align-5`, `-pos-2`, `-style-1` | 크기 비율 80, option `0xFFFFFFFF`, 정렬 5, 위치 2, option 4 + 스타일 1 |
| `tdut-trailing`, `tcmt-trailing` | 끝에 `abcd1234` |
| `tcmt-char-0f` | 숨은 설명의 제어 문자를 0x0F로, 문단 헤더 마스크 bit 15를 켬 |

`resaved/resaved-<이름>.hwp`, `.hwpx`는 위 파일과 `base`를 한글이 열어 다시 저장한 결과다.

## 결과

- 바이트 배치는 정정 114~119와 `../../hwp-format.md`의 "문단 리스트 밖의 글자 컨트롤"에 있다. 명세와 다른 곳은 찾아보기 표식 끝 4바이트, 파라미터 셋 헤더의 2바이트, 숨은 설명 제어 문자 0x17, 쪽 번호 위치의 넷째 WCHAR, 덧말 문자열 길이다.
- 한글은 모르는 비트와 대화상자가 만들지 않는 값(쪽 번호 장식 문자, 덧말 위치 2, 펼침 2 등)을 그대로 둔다. 필드 뒤에 덧붙인 바이트는 버린다.
- 한글이 바꾼 값: 찾아보기 표식 끝 4바이트(모두 0), 글자 겹침 테두리 타입 14(1), 크기 20(2), 개수 2(10).
- 코덱은 전에 자동 번호·감추기·숨은 설명만 모델로 읽었고, 책갈피 CTRL_DATA와 숨은 설명·새 번호 지정의 제어 문자를 한글과 다르게 썼다. 이제 10개 컨트롤을 모두 모델로 읽고 쓰며, 모든 파일의 구역 스트림이 원본과 같다(`packages/hwp/test/text-controls.test.ts`).

## 확인하지 않은 것

- 자동 번호 종류 5·6, 번호 넣기 대화상자.
- 쪽 번호 매기기의 번호 모양 ①,②,③ 등 6개의 저장 값.
- 글자 겹치기에서 글자를 바꾸는 규칙 전체, 크기 칸의 목록 밖 값, 글자 모양 ID 둘째 칸 이후.
- 덧말 고치기 대화상자, 크기 비율 0의 뜻.
- 홀/짝수 조정을 만드는 조작과 화면 효과.
- 보안 설정 [낮음]에서 숨은 설명 내용을 다시 저장하는지.

## 재현

```sh
python -I docs/experiments/scripts/hangul-repl.py   # 백그라운드로
docs/experiments/scripts/hangul-send.sh 'out.append(hwp.HAction.Run("DutmalChars"))'   # 대화상자는 화면에서 조작한다
docs/experiments/scripts/hangul-send.sh 'out.append(hwp.SaveAs(os.path.abspath("docs/experiments/text-controls/<이름>.hwp"), "HWP", ""))'
cd docs/experiments/text-controls && npx tsx ../scripts/patch-ctrl.ts base.hwp tdut-pos-2.hwp tdut @16=02000000
```

대화상자를 손으로 조작한 파일은 다시 생성할 수 없다. 패치 파일은 위 표의 편집으로 `base`에서 다시 만들 수 있다(2026-12-01, `pgnp-decor`·`pgnp-side-char`·`pgnp-format-user`·`tcmt-char-0f`는 처음에 오프셋과 마스크를 잘못 잡아 다시 만들고 다시 저장했다).
