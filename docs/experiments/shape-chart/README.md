# 차트 개체(4.3.9.6)

차트 OLE 저장소의 세 스트림(`Contents`, `OOXMLChartContents`, `OlePres000`) 중 한글이 무엇으로 그리고 무엇을 다시 만드는지, 그리고 코덱이 `OOXMLChartContents`의 계열만 고친 파일을 한글이 받아들이는지 봤다. 결과는 정오표 정정 125, E67에 정리했다.

- 날짜: 2026-12-02
- 환경: Windows용 한글 2024(13.0.0.4226). 그리기는 `scripts/render-hwp-page.py`, 다시 저장은 `scripts/resave-hwp.py`(자동화, COM)로 했다. HWP 파일 버전 5.1.2.0.
- 기반: `base-chart.hwp`는 `shape-ole/chart.hwp`(입력 › 차트 › 세로 막대형)의 복사본이다. 만든 사람의 계정 이름(문서 요약 지은이)이 들어 있다.

## 파일

### 저장소 스트림을 고친 것 (`scripts/patch-chart.ts`)

| 파일 | 고친 곳 | 한글 |
| --- | --- | --- |
| `rewrap` | 저장소를 SheetJS로 다시 씀(내용 같음) | 같게 그림 |
| `ooxml-value` | `OOXMLChartContents`의 첫 값 4.3 → 9.9 | 9.9로 그림 |
| `contents-value` | `Contents`의 같은 값(VtDouble) → 9.9 | 4.3으로 그림 |
| `no-pres` | `OlePres000` 지움 | 같게 그림 |
| `no-pres-ooxml-value` | `OlePres000` 지움 + OOXML 9.9 | 9.9로 그림 |
| `no-pres-contents-value` | `OlePres000` 지움 + Contents 9.9 | 4.3으로 그림 |
| `no-ooxml` | `OOXMLChartContents` 지움 | 열지 못함 |
| `no-contents` | `Contents` 지움 | 열지 못함 |

### 코덱으로 데이터를 고친 것 (`scripts/make-chart-edit.ts`, `setChartData`)

| 파일 | 고친 데이터 |
| --- | --- |
| `edit-values` | 계열 i, 항목 j의 값을 (i+1)×(j+1) |
| `edit-names` | 항목 `1분기`, `2분기 & <상반기>`, …, 계열 `매출`, `비용`, `이익` |
| `edit-add-series` | 계열 4, 5 추가 |
| `edit-remove-series` | 계열 1만 |
| `edit-add-category` | 항목 5, 6 추가(값 8, 1.25) |
| `edit-remove-category` | 항목 1, 2만 |
| `edit-empty-cell` | 계열 i의 항목 i를 빈 칸 |
| `edit-negative` | 값을 2 − 값으로(음수 포함) |

한글은 모두 고친 값대로 그렸다. `resaved/`는 한글이 다시 저장한 HWP·HWPX다. 그 `OOXMLChartContents`는 코덱이 쓴 것과 바이트까지 같고, `Contents`와 `OlePres000`은 고친 값으로 다시 만들어졌다.

## 다시 만들기

```
npx tsx docs/experiments/scripts/patch-chart.ts docs/experiments/shape-chart/base-chart.hwp docs/experiments/shape-chart/ooxml-value.hwp "ooxml:<c:v>4.3</c:v>=<c:v>9.9</c:v>"
npx tsx docs/experiments/scripts/patch-chart.ts docs/experiments/shape-chart/base-chart.hwp docs/experiments/shape-chart/contents-value.hwp contents:3333333333331140=cdcccccccccc2340
npx tsx docs/experiments/scripts/patch-chart.ts docs/experiments/shape-chart/base-chart.hwp docs/experiments/shape-chart/no-pres.hwp drop:OlePres000
npx tsx docs/experiments/scripts/make-chart-edit.ts docs/experiments/shape-chart/base-chart.hwp docs/experiments/shape-chart
python -I docs/experiments/scripts/resave-hwp.py docs/experiments/shape-chart/resaved docs/experiments/shape-chart/edit-values.hwp
```
