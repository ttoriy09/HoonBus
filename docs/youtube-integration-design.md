# HOONVERSE YouTube 하이브리드 통합 검색 설계

- 상태: 기술 설계안 (구현 전)
- 기준 브랜치: `feature/firebase-foundation`
- 기준 커밋: `673d54192693f8832d444a050575adbb906ab7eb`
- 범위: 검색형 50% + 통합형 50%
- 기본 검색 범위: 전체(All)

## 1. 목표

기존 훈버스 자체 콘텐츠 검색을 유지하면서 YouTube 공개 영상 검색을 추가한다. 검색 결과는 한 화면에서 함께 탐색할 수 있지만, 출처와 재생 방식은 명확하게 구분한다.

### 사용자 기능

1. 전체 검색: 훈버스 작품과 YouTube 공개 영상 검색 결과를 통합 표시한다.
2. 출처 필터: 전체 / 훈버스 / YouTube.
3. 유형 필터: 동영상 / 창작 애니 / 창작 영화 / PDF 도서 / 음악 / 숏카 / 채널.
4. 검색 기록: 기존 로컬 검색 기록 기능을 유지한다.
5. 외부 영상: YouTube 공식 임베드 플레이어로 재생하고 원본 채널 및 영상 링크를 표시한다.
6. 훈버스 작품: 현재 내부 작품 상세 및 플레이어 흐름을 그대로 사용한다.

## 2. 현재 코드 기준선

- 검색 UI와 상태는 `src/components/hoonverse-app.tsx` 안에 있다.
- 검색 상태: `search`, `searchOpen`, `searchHistory`.
- 검색 기록은 `hoonverse-search-history` 키로 브라우저 localStorage에 저장된다.
- 현재 검색 결과는 메모리에 로드된 `works` 배열에서 제목, 설명, 제작자, 채널명을 비교한다.
- `Work` 타입에는 기존 YouTube 링크를 위한 `youtubeId?` 필드가 이미 있다.
- 기존 키즈 모드 검색 결과는 `kidsSafe === true`, `published === true`, `moderationStatus === "approved"` 조건을 적용한다.
- 현재 프로젝트는 Next.js 정적 내보내기 및 Firebase Hosting 구조다. 최근 일상 UI 배포 workflow는 Hosting만 배포하며 Cloud Functions는 배포하지 않는다.

## 3. 화면 및 검색 동작

### 검색창

- 기본 검색 범위는 전체(All).
- 검색창에 검색어를 입력하고 제출하면 내부 검색과 YouTube 검색을 병렬로 요청한다.
- 결과 영역은 출처 섹션을 분리한다: "훈버스 작품"과 "YouTube에서 찾은 영상".
- 각 결과 카드에는 출처 배지(HOONVERSE / YouTube), 제목, 썸네일, 채널명, 콘텐츠 유형을 표시한다.
- YouTube API 실패 또는 할당량 초과 시 내부 검색 결과는 계속 표시하고 YouTube 영역에 재시도 안내를 표시한다.

### 필터

- 출처: 전체 / 훈버스 / YouTube.
- 유형: 전체 / 동영상 / 애니메이션 / 영화 / PDF 도서 / 음악 / 숏카 / 채널.
- 유형 필터는 내부 콘텐츠의 category와 YouTube 영상의 공개 메타데이터를 바탕으로 적용한다. YouTube 영상의 장르를 확실히 알 수 없으면 임의 분류하지 않고 "동영상"으로 둔다.

## 4. 권장 아키텍처

### 내부 검색

- 현재 Firestore에서 로드하는 공개 작품 배열과 검색 조건을 재사용한다.
- 비공개 및 일부 공개 작품은 공개 검색에 노출하지 않는다.
- 키즈 모드에는 기존 승인된 키즈 콘텐츠 조건을 유지한다.
- 추후 데이터가 커지면 서버 측 인덱싱 검색으로 분리하되, 이번 범위에서 검색 엔진 유료 도입은 하지 않는다.

### YouTube 검색

- YouTube Data API v3의 공개 검색을 사용한다.
- 검색 결과는 공식 YouTube 영상 ID, 제목, 설명, 썸네일, 채널 ID/이름, 게시 시각 및 원본 URL만 표시한다.
- 영상 파일을 다운로드하거나 훈버스 저장소로 복제하지 않는다.
- 재생은 YouTube 공식 IFrame Player 또는 공식 임베드 URL만 사용한다.
- API 키는 저장소에 커밋하지 않는다. 키를 쓰는 경우 HTTP referrer 및 API 제한을 설정하고, 사용량/쿼터를 모니터링한다.
- 검색어 입력마다 요청하지 말고 제출 시에만 요청한다. 짧은 debounce, 페이지당 적은 결과 수, 캐시 및 중복 요청 방지를 적용한다.
- API 응답 원문을 장기 저장하지 않는다. 캐시가 필요하면 YouTube API 정책에 맞는 보관 기간과 갱신/삭제 절차를 설계한 뒤 적용한다.

### 정적 Hosting과 서버 경계

- 현재 사이트는 정적 내보내기이므로 Next.js 서버 API route가 Hosting에서 자동 실행된다고 가정하지 않는다.
- 브라우저에서 API를 호출하는 구현은 제한된 공개 API 키를 사용하는 방식이지만, 키 노출과 남용 위험을 고려해 우선 설계 검토가 필요하다.
- 서버 프록시/Cloud Functions 방식은 키를 서버에 보관할 수 있지만, Firebase Functions 배포 및 호출은 요금제·과금·쿼터 영향을 받을 수 있다. 별도 비용 및 보호자 검토와 명시적 승인 전에는 생성·배포하지 않는다.
- 첫 구현 전 API 키 제한, 무료 할당량, 과금 가능성, 배포 구조를 다시 확인한다. 승인 전에는 실제 API 호출을 활성화하지 않는다.

## 5. 키즈 모드 및 안전성

- 키즈 모드에서는 외부 YouTube 검색 결과를 기본적으로 숨긴다.
- 추후 키즈 모드에 외부 영상을 제공하려면 운영진이 사전 검토해 승인한 영상 ID allowlist만 노출한다.
- YouTube 검색 API 결과의 제목/설명만으로 아동 적합성을 자동 확정하지 않는다.
- 훈버스 자체 작품은 현재 승인 조건을 계속 적용한다.
- 외부 영상의 광고, 추천, 댓글, 계정 기능 등은 YouTube 플랫폼의 통제 영역임을 이용자에게 알린다. 훈버스가 외부 플레이어의 광고를 끄거나 완전히 통제한다고 안내하지 않는다.
- 검색 결과 신고 기능과 외부 콘텐츠 안내를 추가할 수 있도록 데이터 구조를 열어 둔다.

## 6. 정규화된 검색 결과 모델

공통 UI 모델 예시:

```ts
type UnifiedSearchResult =
  | {
      source: "hoonverse";
      id: string;
      kind: "work";
      title: string;
      description: string;
      thumbnailURL?: string;
      category: "anime" | "movie" | "book" | "music" | "short";
      href: string;
    }
  | {
      source: "youtube";
      id: string; // YouTube video ID
      kind: "video";
      title: string;
      description: string;
      thumbnailURL?: string;
      channelId: string;
      channelTitle: string;
      publishedAt?: string;
      href: string;
    };
```

외부 콘텐츠는 Firestore의 훈버스 작품으로 위장해 저장하지 않는다. 두 출처를 공통 카드로 렌더링하되 원본 데이터 및 권한 체계는 분리한다.

## 7. 구현 단계

1. 기존 검색 UI를 검색 컴포넌트와 결과 모델로 분리하되 기존 동작을 유지한다.
2. 내부 검색 결과에 출처/유형 필터를 적용한다.
3. YouTube 검색 어댑터를 별도 모듈로 추가하되 기본 비활성 상태로 둔다.
4. API 키 및 호출 방식의 비용/보안 검토가 완료된 뒤에만 실제 API 연결을 활성화한다.
5. 검색 결과의 공식 YouTube 임베드 재생을 추가한다.
6. 키즈 모드 차단, API 실패, 빈 결과, 중복 결과, 모바일 화면 및 접근성을 테스트한다.

## 8. 완료 기준

- 전체(All) 검색에서 내부 결과와 YouTube 결과를 출처별로 구분해 볼 수 있다.
- 훈버스 작품 검색, 상세 보기, 기존 플레이어 및 검색 기록이 회귀 없이 유지된다.
- YouTube 영상은 공식 플레이어로만 재생되며 다운로드/재호스팅하지 않는다.
- API 장애나 쿼터 초과가 내부 검색을 중단시키지 않는다.
- 키즈 모드에서 미승인 외부 영상이 노출되지 않는다.
- API 키, OAuth 비밀정보 및 서버 비밀값이 클라이언트 번들이나 저장소에 포함되지 않는다.
- 실제 API 연동 및 Functions 배포는 비용·보안 검토와 별도 승인 후 수행한다.

## 9. 이번 설계 단계에서 하지 않는 작업

- 실제 YouTube API 키 발급 또는 저장
- OAuth 권한 요청 및 YouTube 채널 소유권 연결
- Firebase Functions 또는 유료/과금 가능 서버 배포
- 외부 영상 다운로드, 재호스팅 또는 원본 지표의 훈버스 자체 지표화
- 키즈 모드에 대한 무검토 YouTube 검색 결과 노출
- 프로덕션 배포
