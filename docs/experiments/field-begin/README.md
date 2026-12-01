# 필드 시작(4.3.10.15)

필드 컨트롤 ID(표 128)마다 한글이 쓰는 CTRL_HEADER(표 152)·속성(표 153)·CTRL_DATA·문단 텍스트 쪽 ctrlId를 확인하고, 명세에 없는 바이트와 범위 밖 값을 넣은 파일을 한글이 어떻게 다시 저장하는지 봤다. 저장소에는 메모·교정 부호·블록 책갈피 필드만 있었다. 결과는 정오표 정정 120, E64에 정리했다.

- 날짜: 2026-12-02
- 환경: Windows용 한글 2024(13.0.0.4226). `scripts/hangul-repl.py`로 한글 창을 띄워 자동화(COM) 액션으로 넣었고, 필드 입력(Ctrl+K,E)·상호 참조(Ctrl+K,R) 대화상자는 computer use로 키보드 조작했다(마우스 클릭은 대화상자에 닿지 않았다). HWP 파일 버전 5.1.2.0.
- 값 보기: `npx tsx docs/experiments/scripts/dump-fields.ts <파일…>`
- 필드 파일에는 만든 사람의 계정 이름(문서 요약 지은이, 메모 작성자)과 파일 경로 필드의 로컬 경로가 들어 있다.

## 파일

### 한글로 만든 것

| 파일 | 만든 방법 |
| --- | --- |
| `com-clickhere-summary-path-link-bookmark-memo` | 새 문서에 `CreateField("도움말", "메모", "이름")`(누름틀), `InsertDateCode`(문서 요약 `$createtime`), `InsertFileName`, `InsertFilePath`, `InsertHyperlink`(`https://example.com;1;0;0;`, `DirectInsert` 1), `MarkTitle`(제목 차례 표시), `Bookmark`(type 1, `블록` 선택), `InsertFieldMemo` |
| `base` | 새 문서에 `MarkTitle`, `MailMergeInsert`(`이름`), `Bookmark`(type 0, `북`), `InsertHyperlink`(`?북;0;0;0;`), 3×1 표 마지막 셀에 `TableFormula`(`=SUM(A1:A2)`). 패치 파일의 기반이다 |
| `com-link-jumped` | `base`를 연 채로 하이퍼링크 글자에서 `HyperlinkJump`(책갈피 `북`으로 이동) 뒤 저장 |
| `com-date-docinfo` | 새 문서에 `InsertFieldDateTime`(대화상자 없이 날짜 코드가 들어갔다), `InsertDocInfo`(문서 요약 `$author`, 자동 번호와 `$createtime`도 함께 들어갔다). 필드 입력 "사용자 정보"를 이 문서의 문서 요약 필드 안에 넣었지만 저장한 파일에는 남지 않았다 |
| `dialog-userinfo-docdate-crossref` | 새 문서에 필드 입력 "사용자 정보"(사용자 이름), "작성한 날짜"(첫 형식), 커서가 그 필드 안에 있는 채로 "문서 요약"(제목), `Bookmark`(`표적`), `InsertCrossReference`(`?표적;0;0;0;`, 명령 형식은 짐작). 상호 참조 대화상자는 목록이 다시 그려지지 않아 취소했다 |

`com-*`, `dialog-*`는 같은 이름의 `.hwpx`도 있다(한글이 다시 열어 HWPX로 저장).

### `base`의 바이트를 고친 것 (`scripts/patch-ctrl.ts`)

| 파일 | 고친 곳 |
| --- | --- |
| `hlk-no-tail` | `%hlk` 끝 4바이트(zorder)를 지움 |
| `hlk-tail-8` | `%hlk` 끝에 `0102030405060708` |
| `hlk-props-high` | `%hlk` 속성 `0xFFFFFFFE` |
| `hlk-extra-ff` | `%hlk` 기타 속성 `0xFF` |
| `mmg-short` | `%mmg` 끝 8바이트(고유 아이디, zorder)를 지움 |

### 빌더로 만든 것 (`scripts/make-builder-link.ts`)

| 파일 | 내용 |
| --- | --- |
| `builder-link` | 이번에 고치기 전 코덱의 빌더 하이퍼링크: 속성 0, zorder 없음, 고유 아이디 0, 필드 끝 뒤 0 |
| `builder-link-new` | 고친 코덱의 빌더 하이퍼링크: 속성 `0xA800`, zorder 0 |

`resaved/`는 위 패치·빌더 파일과 `base`를 한글이 열어 HWP와 HWPX로 다시 저장한 것이다.

## 결과

| 파일 | 한글이 다시 저장한 필드 |
| --- | --- |
| `base` | 바이트 그대로 |
| `hlk-no-tail` | zorder 0을 채운다(`base`와 같다) |
| `hlk-tail-8` | 덧붙인 8바이트를 버린다(`base`와 같다) |
| `hlk-props-high` | 속성 그대로 |
| `hlk-extra-ff` | 기타 속성 0(`base`와 같다) |
| `mmg-short` | 새 고유 아이디, zorder 0 |
| `builder-link` | 고유 아이디만 새로 매기고 zorder 0을 채운다. 속성 0, 필드 끝 뒤 0은 그대로 |
| `builder-link-new` | 고유 아이디만 새로 매긴다 |

종류별 CTRL_HEADER 값과 HWPX 대조는 정오표 E64의 표에 있다.

## 결론

- 고유 아이디 뒤에 UINT32 zorder가 늘 있다. 메모·교정 부호는 1부터의 번호, 나머지는 0(HWPX −1)이다.
- 종류는 문단 텍스트 쪽 ctrlId(HWPX `fieldid`)다. 메모·교정 부호의 CTRL_HEADER는 `%unk`다.
- 표 153 bit 11~14는 비트 플래그다. 새 하이퍼링크는 5, 이동한 링크는 2다.
- 기타 속성(HWPX `Prop`)은 종류마다 한글이 정하고, 다시 저장하면 그 값으로 되돌린다.
- 누름틀 이름과 블록 책갈피 이름은 CTRL_DATA의 이름 파라미터 셋이다.
- 개인 정보(`%cpr`), 차례(`%toc`), `%unk`, `%%*h`, `%%*e`는 만들지 못했다.

## 재현

```sh
P="npx tsx docs/experiments/scripts/patch-ctrl.ts docs/experiments/field-begin/base.hwp"
$P docs/experiments/field-begin/hlk-no-tail.hwp '%hlk' -4
$P docs/experiments/field-begin/hlk-tail-8.hwp '%hlk' +0102030405060708
$P docs/experiments/field-begin/hlk-props-high.hwp '%hlk' @4=feffffff
$P docs/experiments/field-begin/hlk-extra-ff.hwp '%hlk' @8=ff
$P docs/experiments/field-begin/mmg-short.hwp '%mmg' -8
npx tsx docs/experiments/scripts/make-builder-link.ts docs/experiments/field-begin/builder-link-new.hwp
python -I docs/experiments/scripts/resave-hwp.py docs/experiments/field-begin/resaved docs/experiments/field-begin/<파일>.hwp
```

2026-12-02: 위 명령으로 패치 파일 5개와 `builder-link-new`를 다시 만들어 기존 파일과 바이트가 같음을 확인했다. `builder-link`는 이번 변경 전 코덱으로 같은 스크립트를 돌린 결과라 지금 코덱으로는 다시 만들 수 없다. `resaved/`의 `builder-link-new` 말고는 `hangul-repl.py`의 한글에서 `Open(…, "lock:false;forceopen:true")` 뒤 `SaveAs`로 저장했다.
