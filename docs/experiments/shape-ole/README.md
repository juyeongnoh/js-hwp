# OLE 개체(4.3.9.5)

OLE 개체 레코드(표 117~119)의 필드 배치와 뜻을 한글 대화상자 값, HWPX `hp:ole`과 대조하고, 명세 밖 값과 짧은·긴 레코드를 한글이 어떻게 다시 저장하는지 봤다. 저장소에는 OLE 개체가 없었다. 결과는 정오표 정정 121, 122, E65에 정리했다.

- 날짜: 2026-12-02
- 환경: Windows용 한글 2024(13.0.0.4226), 한셀 2024(OLE 서버). 개체는 computer use로 한글 화면에서 넣었고(입력 › 차트, 입력 › OLE 개체), 글자처럼 취급만 `scripts/hangul-repl.py`의 자동화(COM)로 바꿨다. HWP 파일 버전 5.1.2.0.
- 값 보기: `npx tsx docs/experiments/scripts/scan-ole.ts 20 docs/experiments/shape-ole`
- 파일에는 만든 사람의 계정 이름(문서 요약 지은이)과 OLE 저장소 안의 로컬 경로(`link-source.xlsx` 위치 등)가 들어 있다.

## 파일

### 한글로 만든 것

| 파일 | 만든 방법 |
| --- | --- |
| `chart` | 새 문서에 입력 › 차트 › 세로 막대형 첫 번째. 데이터 편집 창은 닫았다 |
| `chart-inline` | `chart`를 열어 COM으로 개체 속성 `TreatAsChar` 1 |
| `hancell` | 새 문서에 입력 › OLE 개체 › 새로 만들기 › 한컴오피스 한셀 문서. 한셀 창에서 A1·A2에 숫자를 넣고 닫았다 |
| `hancell-icon` | `hancell`에서 OLE 개체 속성 › 보기 › 아이콘으로 표시 |
| `link` | 새 문서에 입력 › OLE 개체 › 파일로부터 만들기 `link-source.xlsx`, 연결 켬 |
| `link-line` | `link`에서 도형 속성 › 선: 색 빨강, 종류 두 번째(파선), 굵기 1mm, 끝 모양 두 번째, 투명도 7% |
| `group` | `link-line`에 사각형을 그리고 Shift+클릭으로 둘을 골라 개체 묶기 |

`link-source.xlsx`는 연결 원본으로 openpyxl로 만든 파일이다(A1 12, A2 34, B1 `ole`).

### `hancell`의 SHAPE_COMPONENT_OLE를 고친 것 (`scripts/patch-record.ts`)

| 파일 | 고친 곳 |
| --- | --- |
| `props-baseline-moniker` | 속성 `0x00016501`: bit 8 moniker, bit 9~15 베이스라인 50 |
| `props-high` | 속성 `0xFFC10001`: 명세에 없는 bit 22~31 |
| `kind-static` | 개체 종류 3 |
| `kind-equation` | 개체 종류 4 |
| `aspect-thumbnail` | 표시 방식 2 |
| `tail-8` | 끝에 `0102030405060708` |
| `no-instance-id` | 끝 4바이트(인스턴스 ID)를 지운 26바이트 |
| `spec-24` | 명세 배치 24바이트: 속성 UINT16(위 2바이트를 지움), 인스턴스 ID 없음 |

### 코덱 모델에서 고친 것 (`scripts/make-ole-edit.ts`)

| 파일 | 고친 값 |
| --- | --- |
| `edit-border` | 테두리를 파랑, 굵기 283, 선 종류 1 |
| `edit-border-icon` | 위 테두리와 표시 방식 4(아이콘). extent는 고치지 않았다 |

`resaved/`는 차트·한셀·`link-line`과 위 패치·모델 파일을 한글이 열어 HWP와 HWPX로 다시 저장한 것이다.

## 결과

| 파일 | 속성 | extent | BinData ID | 테두리 | 인스턴스 ID |
| --- | --- | --- | --- | --- | --- |
| `chart` | `0x00000001`(CONTENT, 종류 0) | 7200×7200 | 1 | 0, 0, 0 | 0 |
| `hancell` | `0x00010001`(CONTENT, Embedded) | 41550×13150 | 1 | 0, 0, 0 | 188292633 |
| `hancell-icon` | `0x00010004`(ICON) | 7200×6350 | 1 | 0, 0, 0 | 같음 |
| `link` | `0x00020001`(CONTENT, Link) | 41550×13201 | 1 | 0, 0, 0 | 188292637 |
| `link-line` | 같음 | 같음 | 1 | `0000ff00`, 283, `0xC0000002` | 같음 |

레코드는 모두 30바이트다. HWPX는 `objectType`, `drawAspect`, `hasMoniker`, `eqBaseLine`, `hc:extent`, `hp:lineShape`, `instid`로 같은 값을 보였다. `link-line`의 HWPX는 `style="DOT"`, `endCap="ROUND"`, `alpha="0"`이었다(투명도 7%와 끝 모양은 남지 않았다).

| 파일 | 한글이 다시 저장한 SHAPE_COMPONENT_OLE |
| --- | --- |
| `chart`, `hancell`, `link-line` | 바이트 그대로 |
| `props-baseline-moniker` | 그대로. HWPX `hasMoniker="1"`, `eqBaseLine="50"` |
| `props-high` | 그대로 |
| `kind-static`, `kind-equation` | 그대로. HWPX `STATIC`, `EQUATION` |
| `aspect-thumbnail` | 그대로. HWPX `THUMB_NAIL` |
| `tail-8` | 덧붙인 8바이트를 버린다(`hancell`과 같다) |
| `no-instance-id` | 새 인스턴스 ID를 붙여 30바이트 |
| `spec-24` | 30바이트 배치로 읽는다: 속성 `0xA24E0001`, extent가 2바이트 밀리고 BinData ID 0. 0을 채워 30바이트 |
| `edit-border` | 그대로. `render-hwp-page.py`로 그리면 파랑 1mm 테두리가 보인다 |
| `edit-border-icon` | 그대로. 한글이 만든 `hancell-icon`처럼 자리 표시 상자(X)로 그렸다 |

BIN_DATA는 모든 파일이 `0200 0100 0300 'OLE'`였고 스트림 `BIN0001.OLE`를 풀면 뒤 길이 UINT32 다음에 Compound File이었다. 아이콘으로 바꿔도 스트림은 같았다.

## 결론

- SHAPE_COMPONENT_OLE는 속성 UINT32, extent INT32 ×2, BinData ID UINT16, 테두리 12바이트(그림 테두리와 같은 배치), 인스턴스 ID UINT32의 30바이트다. 명세는 속성 UINT16, 24바이트다.
- 차트는 개체 종류 0, OLE 개체 넣기는 1, 연결은 2다. 표시 방식은 대화상자가 1과 4만 만든다.
- 선 탭의 투명도는 저장되지 않는다.
- 한글은 속성의 모든 비트를 보존하고, 30바이트 뒤는 버리며, 인스턴스 ID가 없으면 붙인다.
- BIN_DATA STORAGE에도 확장자 `OLE`가 있다. 코덱은 이것을 읽지 않아 OLE 스트림 이름을 잃었다(이번에 고침).

## 확인하지 않은 것

- 베이스라인이 표시에 주는 영향, moniker 비트를 켜는 조작, 개체 종류 3·4와 표시 방식 2·8을 만드는 조작.
- 끝 모양을 바꾼 것이 저장되지 않은 이유(조작 실수일 수 있다).
- BinData ID가 BIN_DATA 순번인지 스트림 이름의 ID인지(한글이 만든 파일은 둘이 같다).
- 회전·대칭·크기를 바꾼 OLE, 캡션을 단 OLE.

## 재현

```sh
P="npx tsx docs/experiments/scripts/patch-record.ts docs/experiments/shape-ole/hancell.hwp"
$P docs/experiments/shape-ole/props-baseline-moniker.hwp ShapeComponentOle @0=016501
$P docs/experiments/shape-ole/props-high.hwp ShapeComponentOle @0=0100c1ff
$P docs/experiments/shape-ole/kind-static.hwp ShapeComponentOle @2=0300
$P docs/experiments/shape-ole/kind-equation.hwp ShapeComponentOle @2=0400
$P docs/experiments/shape-ole/aspect-thumbnail.hwp ShapeComponentOle @0=02
$P docs/experiments/shape-ole/tail-8.hwp ShapeComponentOle +0102030405060708
$P docs/experiments/shape-ole/no-instance-id.hwp ShapeComponentOle -4
$P docs/experiments/shape-ole/spec-24.hwp ShapeComponentOle cut2:2 -4
M="npx tsx docs/experiments/scripts/make-ole-edit.ts docs/experiments/shape-ole/hancell.hwp"
$M docs/experiments/shape-ole/edit-border.hwp border
$M docs/experiments/shape-ole/edit-border-icon.hwp border icon
python -I docs/experiments/scripts/resave-hwp.py docs/experiments/shape-ole/resaved docs/experiments/shape-ole/<파일>.hwp
```

2026-12-02: 위 명령으로 패치 파일 8개와 모델 파일 2개를 다시 만들어 기존 파일과 바이트가 같음을 확인했다.
