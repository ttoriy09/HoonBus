# HOONVERSE YouTube API 무료 연동 준비

이 폴더는 Firebase Spark 요금제를 유지하면서 YouTube Data API v3 검색을 중계하기 위한 Google Apps Script 소스입니다.

## 현재 상태
- 이 코드는 저장소에 보관하는 배포 준비물입니다.
- 아직 Google Apps Script에 배포되지 않았고, 훈버스 검색 화면에도 연결되지 않았습니다.
- Firebase 요금제 변경, 결제 계정 연결, Cloud Functions 배포는 필요하지 않습니다.
- API 키는 GitHub에 올리지 마세요.

## 1. Apps Script 프로젝트 만들기
1. Google Apps Script에서 새 프로젝트를 만듭니다.
2. 기본 코드 파일 내용을 `Code.gs` 파일 내용으로 교체합니다.
3. 프로젝트 설정의 스크립트 속성에 `YOUTUBE_API_KEY` 이름으로 API 키를 등록합니다.
4. API 키는 YouTube Data API v3만 허용하도록 API 제한을 설정합니다. 키 문자열은 코드, GitHub, 채팅에 붙여 넣지 않습니다.

## 2. 웹 앱 배포 전 확인
- 이 웹 앱은 브라우저에서 검색 결과를 요청할 수 있도록 공개 URL이 필요합니다.
- 공개 웹 앱은 제3자도 호출할 수 있습니다. 코드에는 하루 최대 40회의 실제 YouTube 검색 요청과 15분 캐시를 넣었지만, 공개 엔드포인트 남용 및 Apps Script 자체 사용량 한도를 완전히 막지는 못합니다.
- 어린이 보호를 위해 이 중계기는 영상 검색만 허용하고 safeSearch=moderate를 요청합니다. 이것은 완벽한 아동용 콘텐츠 판정이 아닙니다. 키즈 모드에서는 이 결과를 표시하지 않아야 합니다.
- 공개 배포 전에 보호자와 함께 공개 범위 및 사용량 위험을 확인하세요.

## 3. 배포 후
배포 URL은 `/exec`로 끝나는 웹 앱 URL입니다. URL을 훈버스 프런트엔드 설정에 연결하는 후속 작업이 필요합니다. URL 자체는 비밀 키가 아니지만, 공개 엔드포인트이므로 무단 호출 가능성을 고려해야 합니다.

## 응답 형태
성공 시 `{ ok: true, items: [...], nextPageToken: ... }`, 오류 시 `{ ok: false, error: "...", message: "..." }` 형태의 JSON을 반환합니다.
