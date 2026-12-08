/**
 * 차트 데이터(4.3.9.6). 차트는 OLE 개체({@link OleControl}, 개체 종류 0)이고 내용은 BinData 저장소 안
 * `OOXMLChartContents` 스트림(DrawingML `c:chartSpace`)에 있다. 이 모델은 그 스트림에서 읽어 낸 값이며 문서
 * 모델에 따로 보관하지 않는다. BinData 바이트가 유일한 원본이다(E67, `experiments/shape-chart`).
 *
 * 한글 데이터 편집 창의 표에 해당한다: 첫 열이 항목, 첫 행이 계열 이름, 나머지 칸이 값이다.
 */
export interface ChartData {
  /** 항목 이름(`c:cat`의 캐시). 모든 계열이 같은 항목을 쓴다. */
  categories: string[];
  series: ChartSeries[];
}

export interface ChartSeries {
  /** 계열 이름(`c:tx`의 캐시). */
  name: string;
  /** 항목마다 값 하나. 빈 칸은 `null`(파일에서는 `c:pt`가 없다). */
  values: (number | null)[];
}

/** {@link ChartData}에 더해 읽기만 하는 값. */
export interface ChartInfo extends ChartData {
  /**
   * `c:plotArea` 안 차트 종류 요소의 이름에서 `c:`를 뺀 것. 예: `barChart`, `lineChart`, `pieChart`. 혼합 차트는
   * 여럿이다.
   */
  kinds: string[];
  /**
   * 차트 제목 글자(`c:title/c:tx/c:rich`). 글자가 없으면 없다. 이때 한글은 제목 요소가 있으면 "차트 제목"을, 계열이
   * 하나면 그 계열 이름을 그린다(E67).
   */
  title?: string;
}
