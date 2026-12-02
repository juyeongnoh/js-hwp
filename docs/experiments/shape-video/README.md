# 동영상 개체(4.3.9.8)

동영상 개체 레코드(표 122~126)의 배치를 한글이 만든 파일과 대조했다. 저장소에는 동영상 개체가 없었다. 확인하려던 것은 세 가지다.

- 로컬·웹 동영상의 필드
- 명세에 길이 필드가 없는 웹 태그의 실제 배치
- 영상과 썸네일이 BinData에 들어가는 방식

결과는 정오표 정정 123, 124, E66에 정리했다.

- 날짜: 2026-12-02
- 환경: Windows용 한글 2024(13.0.0.4226). computer use로 입력 › 멀티미디어 › 동영상 대화상자를 조작했다(한컴 도움말 「동영상」의 절차). HWP 파일 버전 5.1.2.0.
- 값 보기: `npx tsx docs/experiments/scripts/dump-record-tree.ts docs/experiments/shape-video/web-youtube.hwp 'gso ' 5`, `npx tsx docs/experiments/scripts/dump-bindata.ts docs/experiments/shape-video/local-link.hwp`
- 파일에는 만든 사람의 계정 이름(문서 요약 지은이)이 들어 있다. `local-link`에는 영상의 로컬 절대 경로도 있다.

## 영상은 레포에 넣지 않는다

다음 파일은 `.gitignore`로 뺐다. 필요하면 아래대로 받아 만든다.

- 영상 파일
- 영상을 통째로 품은 `local-embed.hwp`
- YouTube에서 받은 썸네일이 든 `web-youtube-original.hwp`, `web-youtube-patched.hwp`

레포에 넣은 두 HWP에는 영상도, 남의 썸네일도 없다.

- `local-link`: CC0 영상에서 한글이 뽑은 썸네일만 있다.
- `web-youtube`: 직접 그린 회색 그림(`thumb-placeholder.jpg`)이 썸네일이다.

### 영상 받기

로컬 동영상에 쓴 영상은 MDN 예제용 CC0(퍼블릭 도메인 헌정) 영상이다. 누구나 제한 없이 내려받고 고치고 배포할 수 있다. 다만 이 레포에는 넣지 않는다.

- 파일: `flower.mp4`(꽃이 피는 짧은 영상, 1,128,375바이트, `ftyp mp42`)
- 출처: `https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4`
- 라이선스: CC0. MDN이 예제용으로 모아 둔 `media/cc0-videos/` 아래 영상이다. 받기 전에 MDN 쪽 표기가 바뀌지 않았는지 확인한다.

저장소 루트에서 아래를 실행한다. 크기가 다르면 영상이 바뀐 것이니 한글이 넣은 영상 BinData 크기도 달라진다.

```sh
curl -sSfL -o docs/experiments/shape-video/flower.mp4 https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4
```

CC0 영상이면 다른 것을 써도 된다. 한글이 받는 형식은 도움말 기준 `mpg`, `avi`, `asf`, `wmv`, `mp4`다. 저작권이 있는 영상이나 출처가 불분명한 영상은 쓰지 않는다. `local-embed.hwp`는 영상을 그대로 품기 때문이다.

### 웹 동영상 태그

웹 동영상은 영상을 내려받지 않는다. 파일에는 퍼가기 태그와, 한글이 넣을 때 서비스에서 받아 온 썸네일만 남는다.

- 쓴 태그: `<iframe width="560" height="315" src="https://www.youtube.com/embed/aqz-KE-bpKQ" frameborder="0" allowfullscreen></iframe>`
- 영상: Blender Foundation 공식 채널의 「Big Buck Bunny 60fps 4K」. Big Buck Bunny는 (c) copyright 2008, Blender Foundation / www.bigbuckbunny.org이고 CC BY 3.0이다. 태그는 영상을 가리키는 주소일 뿐이고 파일에 영상은 없다.
- 한글이 넣을 때 받아 온 썸네일(`BIN0001.jpg`, 480×360)은 YouTube가 이 영상에 준 그림이다. 그림 자체의 라이선스를 확인하지 못해 레포에 넣지 않았다. 미리보기(`PrvImage`)에도 쪽 모습으로 찍히므로 둘 다 바꿨다(아래).

### 썸네일 바꾸기

1. 한글이 만든 파일을 `web-youtube-original.hwp`로 둔다.
2. `scripts/replace-bindata.ts`로 `BIN0001.jpg` 스트림만 `thumb-placeholder.jpg`로 바꿔 `web-youtube-patched.hwp`를 만든다.
   - `thumb-placeholder.jpg`는 Windows `System.Drawing`으로 직접 그린 480×360 회색 JPG다("js-hwp placeholder" 글자).
   - 이 항목은 압축하지 않는 항목이라 스트림이 JPG 원본 그대로다.
   - 스크립트는 다른 스트림이 기반과 같은지 확인한다.
3. 한글로 `web-youtube-patched.hwp`를 열고 다른 이름으로 `web-youtube.hwp`에 저장한다.
   - 열었을 때 회색 그림을 썸네일로 그렸다.
   - 저장할 때 YouTube에서 썸네일을 다시 받지 않았다. BinData는 바꾼 그림 그대로다.
   - 미리보기는 회색 그림으로 새로 그렸다(112,648B → 19,590B).

다시 저장한 `web-youtube.hwp`와 원본을 비교한 결과는 다음과 같다.

- 같은 것: 구역 스트림(VIDEO_DATA 포함), BIN_DATA 레코드, FileHeader
- 다른 것: 썸네일, 미리보기, 그리고 DocInfo의 글꼴 레코드(FACE_NAME) 다섯 개의 글꼴 유형 정보 1바이트. 동영상과 관계없는 값이다.

다른 태그로 다시 만들 때는 아래를 확인한다.

- 퍼가기(embed)를 허용한 영상이어야 한다. `https://www.youtube.com/oembed?url=<영상 주소>&format=json`이 200과 `html`을 주면 허용한 것이다(꺼 둔 영상은 401).
- 라이선스가 CC BY 이하로 분명한 영상을 고른다. 썸네일이 파일에 들어가기 때문이다.

### 재생이 안 될 수 있다

한글에서 웹 동영상을 재생해 보면 재생되지 않는 경우가 있었다(사용자가 직접 확인). 어떤 영상과 태그에서였는지, 원인이 무엇인지는 확인하지 않았다. 도움말은 서비스 정책이나 영상 소유자 설정(지역 제한, 퍼가기 금지)에 따라 넣거나 재생하지 못할 수 있다고 적는다.

이 실험과 코덱은 재생에 기대지 않는다.

- 파일에는 태그 문자열과 넣을 때 받은 썸네일만 있다. 영상 스트림도, 재생 가능 여부를 나타내는 값도 없다(VIDEO_DATA 전체가 타입, 태그, 썸네일 ID다). 그래서 재생되지 않는 웹 동영상도 레코드 배치는 같다.
- 나중에 영상이 지워지거나 퍼가기가 꺼져도 `web-youtube.hwp`는 그대로 읽히고, 코덱은 태그를 바이트 그대로 다시 쓴다. 한글 화면의 썸네일도 파일 안 그림이라 남는다. 썸네일을 바꾼 파일을 열고 저장할 때도 한글은 서비스에서 썸네일을 다시 받지 않았다.
- 재생이 되는지는 한글 화면에서만 판단할 수 있다. 재현할 때 재생이 안 되면 다른 영상으로 바꾸되, 파일을 만드는 데는 지장이 없다.
- 한글은 넣을 때 태그를 검사한다. YouTube가 아닌 일반 mp4 주소를 가리키는 `<iframe src="https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4"></iframe>`은 "동영상 태그가 올바르지 않습니다"라며 넣지 않았다. 어떤 서비스와 태그를 받는지는 확인하지 않았다.

## 파일

| 파일 | 만든 방법 | 레포 |
| --- | --- | --- |
| `local-link` | 새 문서에 입력 › 멀티미디어 › 동영상, 로컬 동영상 › 경로 선택으로 `flower.mp4`, "문서에 포함" 끔, 넣기 | 넣음 |
| `web-youtube-original` | 새 문서에 같은 대화상자, 웹 동영상 › 동영상 태그에 위 태그, 넣기 | 뺌 |
| `web-youtube-patched` | `web-youtube-original`의 썸네일 스트림을 `thumb-placeholder.jpg`로(`scripts/replace-bindata.ts`) | 뺌 |
| `web-youtube` | `web-youtube-patched`를 한글로 열어 다른 이름으로 저장 | 넣음 |
| `local-embed` | `local-link`와 같고 "문서에 포함" 켬 | 뺌 |
| `thumb-placeholder.jpg` | 직접 그린 대체 썸네일 | 넣음 |

파일 이름 칸에 경로를 직접 쓸 수는 없었다. 경로 선택 단추로 골라야 "문서에 포함"이 켜진다. 저장 대화상자의 기본 형식이 `.hwpx`라 파일 형식을 "한글 문서 (*.hwp)"로 바꿔 저장했다.

## 결과

레코드 배치는 세 파일이 같다. CTRL_HEADER `gso `, 그 자식 SHAPE_COMPONENT `$vid`(196바이트, 선·채우기·그림자 없음), 다시 그 자식 VIDEO_DATA(0x062) 순이다. 개체 공통 속성은 `0x040A2210`(번호 종류 1, 그림)이고 설명은 "동영상입니다."다. 세 파일 모두 FileHeader 속성이 `0x00010001`(압축, bit 16 비디오 컨트롤)이었다.

| 파일 | VIDEO_DATA | BIN_DATA | BinData 스트림 |
| --- | --- | --- | --- |
| `local-link` | 8B `00000000 0100 0200`: 로컬, 영상 1, 썸네일 2 | 1: LINK(절대·상대 경로), 2: EMBEDDING `bmp`, 압축 기본, **ID 1** | `BIN0001.bmp`(풀면 2,073,654B) |
| `local-embed` | 같음 | 1: EMBEDDING `mp4`, **압축 안 함**(`0x21`), ID 1. 2: EMBEDDING `bmp`, ID 2 | `BIN0001.mp4`(원본 그대로), `BIN0002.bmp` |
| `web-youtube-original` | 252B `01000000 7a00` + 태그 122글자 + `0100`: 웹, 썸네일 1 | 1: EMBEDDING `jpg`, 압축 안 함, ID 1 | `BIN0001.jpg`(YouTube 썸네일 32,195B) |
| `web-youtube` | 같음 | 같음 | `BIN0001.jpg`(대체 그림 10,297B) |

- **웹 태그 길이(정정 124):** 명세 표 126은 `WCHAR array[len]`만 적었지만, 앞에 글자 수 UINT16이 있다. 4 + 2 + 2×122 + 2 = 252다.
- **BinData ID(정정 123):** 개체는 BinData를 BIN_DATA 레코드 순번(1부터)으로 가리킨다. `local-link`의 썸네일은 2다. 그런데 레코드 안의 ID와 스트림 이름은 링크가 아닌 항목만 센 1이다. 그동안 코덱은 순번으로 ID를 매겨 이 썸네일을 `BIN0002.bmp`로 다시 썼다(한글이 썸네일을 못 찾게 된다). E65에서 미확인으로 남긴 "BinData ID가 순번인지 스트림 ID인지"의 답이다.
- **압축:** 영상과 YouTube 썸네일은 압축하지 않는 항목(속성 bit 4~5 = 2)으로, 로컬 썸네일 BMP는 저장소 기본값(압축)으로 넣었다.

## 결론

- VIDEO_DATA는 SHAPE_COMPONENT `$vid`의 마지막 자식이고, 타입 INT32 뒤에 로컬은 영상·썸네일 ID, 웹은 글자 수·태그·썸네일 ID다. 표 122의 "개체 공통 속성"은 이 레코드에 없고 CTRL_HEADER에 있다.
- 코덱은 `$vid`를 `VideoControl`(`videoKind`, `videoBinDataId`/`webTag`, `thumbnailBinDataId`, `videoTrailing`)로 읽고 쓴다. 타입이 0·1이 아니거나, 짧거나, BinData ID가 0이면 원본을 보존한다. BIN_DATA의 ID는 파일에서 읽은 값을 보존한다. FileHeader bit 16은 문서에 동영상이 있으면 켠다.
- 세 파일 모두 구역 스트림, BIN_DATA 레코드, BinData 스트림(압축을 푼 내용)이 원본과 같다(`packages/hwp/test/video.test.ts`, `local-embed`는 파일이 있을 때만).
- 웹 동영상의 썸네일은 넣을 때 한 번 받아 파일에 넣는다. 그 뒤로는 파일 안 그림을 그리고 저장한다. 썸네일 그림을 바꿔도 한글은 열고 저장했다.

확인하지 않은 것:

- 명세 밖 타입, 짧은·긴 VIDEO_DATA, 뒤 바이트를 한글이 어떻게 다시 저장하는지.
- 한글이 받는 웹 태그의 범위와 재생되지 않는 조건.
- 동영상을 지운 문서에서 한글이 bit 16을 끄는지. 코덱은 끈다.
- 개체 속성 대화상자에서 동영상에 줄 수 있는 값.

## 재현

저장소 루트에서 실행한다.

```sh
curl -sSfL -o docs/experiments/shape-video/flower.mp4 https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4
# 한글 2024에서 위 "파일" 표대로 local-link.hwp, local-embed.hwp, web-youtube-original.hwp를 만든다.
npx tsx docs/experiments/scripts/replace-bindata.ts docs/experiments/shape-video/web-youtube-original.hwp docs/experiments/shape-video/web-youtube-patched.hwp BIN0001.jpg docs/experiments/shape-video/thumb-placeholder.jpg
# 한글 2024에서 web-youtube-patched.hwp를 열고 다른 이름으로 web-youtube.hwp에 저장한다.
npx tsx docs/experiments/scripts/dump-record-tree.ts docs/experiments/shape-video/local-link.hwp 'gso ' 5
npx tsx docs/experiments/scripts/dump-bindata.ts docs/experiments/shape-video/local-link.hwp
npx vitest run packages/hwp/test/video.test.ts
```
