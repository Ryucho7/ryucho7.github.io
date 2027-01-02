#!/usr/bin/env bash
# Pages와 로컬 직접 배포가 동일한 공개 파일 목록과 검사 조건을 쓴다.
set -euo pipefail
mkdir "$RUNNER_TEMP/site"
for file in classic.html app.js style.css font.css OFL.txt PretendardVariable.woff2 Pretendard-OFL.txt; do
  test -s "$file" && test ! -L "$file" || exit 1
  cp "$file" "$RUNNER_TEMP/site/"
done
test -s 통합_실습과_기술면접.html && test ! -L 통합_실습과_기술면접.html
cp 통합_실습과_기술면접.html "$RUNNER_TEMP/site/studio.html"
test -s 19단계_AWS_비용과_자동운영.html && test ! -L 19단계_AWS_비용과_자동운영.html
cp 19단계_AWS_비용과_자동운영.html "$RUNNER_TEMP/site/power.html"
# 개인 스냅숏이 섞이면 게시를 중단한다. 고정된 학습용 파일만 허용한다.
report=20단계_통합_모니터링.html
test -s "$report" && test ! -L "$report"
grep -Fqx 'const snapshot=/*PRIVATE_SNAPSHOT*/null' "$report"
cp "$report" "$RUNNER_TEMP/site/monitor.html"
# 시드니 실측 표가 들어간 개인용 복사본은 게시하지 않는다.
drill=21단계_장애_복구와_메모리_개선.html
test -s "$drill" && test ! -L "$drill"
grep -Fqx '<!-- LOCAL_METRICS -->' "$drill"
cp "$drill" "$RUNNER_TEMP/site/recovery.html"
# 로컬 합성 실험의 정적 결과만 공개한다. 브라우저는 부하를 발생시키지 않는다.
performance=22단계_k6_부하테스트와_성능개선.html
test -s "$performance" && test ! -L "$performance" || exit 1
cp "$performance" "$RUNNER_TEMP/site/performance.html"
# 로컬 실험 수치와 시간 모의 실습만 포함한 고정 문서를 배포한다.
cache_lab=23단계_Redis_캐싱과_장애대응.html
test -s "$cache_lab" && test ! -L "$cache_lab" || exit 1
cp "$cache_lab" "$RUNNER_TEMP/site/cache.html"
# 실험 실행 파일은 제외하고 공개용 HTML과 공통 화면 파일만 복사한다.
publish_lesson() {
  test -s "$1" && test ! -L "$1" || exit 1
  cp "$1" "$RUNNER_TEMP/site/$2"
}
# 공개 글과 스타일, 읽기용 스크립트만 고정 목록에서 가져오고 생성 도구와 원본은 제외한다.
mkdir "$RUNNER_TEMP/site/blog"
publish_lesson blog/index.html blog/index.html
publish_lesson blog/read.css blog/read.css
publish_lesson blog/browse.js blog/browse.js
publish_lesson blog/replay.js blog/replay.js
for slug in approval settings pages receipts deployment redis migration actions ack seats duplicates outbox lease prices api-versions midnight index-plan compensation balance health traces cdc load waves exports latency bundles images hold libraries evidence docker-secrets; do
  test ! -L blog && test ! -L "blog/$slug" || exit 1
  mkdir "$RUNNER_TEMP/site/blog/$slug"
  publish_lesson "blog/$slug/index.html" "blog/$slug/index.html"
done
publish_lesson lab28.css lab28.css
publish_lesson lab28.js lab28.js
publish_lesson 24단계_PostgreSQL_실행계획과_인덱스.html query.html
publish_lesson 25단계_Kafka_대량소비와_재처리.html events.html
publish_lesson 26단계_Saga_결제대조와_보상.html saga.html
publish_lesson 27단계_무중단_조회전환과_자동롤백.html rollout.html
publish_lesson 28단계_통합_성능개선_보고서와_포트폴리오.html reliability.html
# 학습 목차와 29편의 본문을 고정 경로로 게시한다.
node tools/order-study.cjs "$RUNNER_TEMP/site/order-study"
publish_lesson 백엔드_전체_학습목차.html study.html
# 단계별 목차와 코드 해설을 결합해 각 단계가 독립적으로 열리는 정적 문서만 게시한다.
node tools/build-lessons.cjs "$RUNNER_TEMP/site/lessons"
publish_lesson 29단계_통합_기술면접_질문과_답변.html interview.html
publish_lesson 30단계_배포_대기와_긴급_복구.html direct.html
# 앞 단계의 학습 본문에 같은 질문 은행의 문항을 연결한다.
node tools/early-interviews.cjs "$RUNNER_TEMP/site"
# 기본 주소에는 포트폴리오를, /cafe-3d/에는 기존 3D 체험을 게시한다.
node cafe-3d/publish.cjs "$RUNNER_TEMP/site/cafe-3d" --home
# 개인 체험과 별도 경로로 배포하고 공통 3D 자산은 기존 파일을 참조한다.
# 도시 운영 화면과 고정 버전의 기기 내 LLM 엔진만 공개한다. 모델은 방문자 선택 시 내려받는다.
test ! -L june-city || exit 1
mkdir "$RUNNER_TEMP/site/june-city"
for file in index.html city.css city.js map.js desk.js sw.js evolve.js opsviews.js ops.css measure.json policy.json; do
  publish_lesson "june-city/$file" "june-city/$file"
done
npm install --prefix "$RUNNER_TEMP/june-llm" --no-audit --no-fund --ignore-scripts --silent @mlc-ai/web-llm@0.2.79
llm="$RUNNER_TEMP/june-llm/node_modules/@mlc-ai/web-llm"
echo "adf78adb083a12022ca09ad1612594b4c3b44f37ab9689b82671a2344f0cd606  $llm/lib/index.js" | sha256sum -c -
cp "$llm/lib/index.js" "$RUNNER_TEMP/site/june-city/engine.js"
cp "$llm/LICENSE" "$RUNNER_TEMP/site/june-city/engine-license.txt"
# June Pay 공개 브라우저만 포함한다. 지갑 키는 사용자의 브라우저에서 생성한다.
test ! -L payflow || exit 1
# /payflow/는 기존 프로젝트 Pages 경로이므로 별도 주소를 쓴다.
mkdir "$RUNNER_TEMP/site/june-pay"
for file in index.html pay.css pay.js reports.js; do
  publish_lesson "payflow/$file" "june-pay/$file"
done
test ! -L together || exit 1
mkdir "$RUNNER_TEMP/site/together"
for file in index.html square.js square.css crowd.js cat.svg pipeline.js pipeline.css fleet.js fleet.css entry.js ops.js ops.css; do
  publish_lesson "together/$file" "together/$file"
done

# 별도 가맹점 운영실은 공개용 번들과 검토한 소스 원문만 내보낸다.
# 마트는 공개 실습과 단계별 자료만 복사한다.
test ! -L retail || exit 1
mkdir -p "$RUNNER_TEMP/site/retail"
for file in index.html app.js supply.js style.css guide.html guide.js lessons.json; do
  publish_lesson "retail/$file" "retail/$file"
done

# 금융센터는 예제와 실습 화면, 검증한 교재만 공개한다.
test ! -L finance || exit 1
mkdir -p "$RUNNER_TEMP/site/finance"
for file in index.html app.js style.css guide.html guide.js lessons.json; do
  publish_lesson "finance/$file" "finance/$file"
done

# 스마트시티는 검증한 화면과 강의 파일만 공개한다.
test ! -L smart-city || exit 1
mkdir -p "$RUNNER_TEMP/site/smart-city"
for file in index.html app.js style.css guide.html guide.js lessons.json; do
  publish_lesson "smart-city/$file" "smart-city/$file"
done

# 공장 화면과 원문이 검증된 학습 자료만 발행한다.
test ! -L smart-factory || exit 1
mkdir -p "$RUNNER_TEMP/site/smart-factory"
for file in index.html app.js style.css guide.html guide.js lessons.json; do
  publish_lesson "smart-factory/$file" "smart-factory/$file"
done

# 산업단지의 정적 화면과 검증된 강의 파일만 게시한다.
test ! -L industry || exit 1
mkdir -p "$RUNNER_TEMP/site/industry"
for file in index.html app.js style.css guide.html guide.js lessons.json; do
  publish_lesson "industry/$file" "industry/$file"
done

# 배달 실습과 학습 웹 파일만 발행한다.
test ! -L delivery-lab || exit 1
mkdir -p "$RUNNER_TEMP/site/delivery-lab"
for file in index.html app.js style.css guide.html guide.js lessons.json; do
  publish_lesson "delivery-lab/$file" "delivery-lab/$file"
done

# 데이터센터는 정적 실습 화면과 공개 학습 자료만 내보낸다.
test ! -L data-center || exit 1
mkdir -p "$RUNNER_TEMP/site/data-center"
for file in index.html app.js style.css guide.html guide.js lessons.json; do
  publish_lesson "data-center/$file" "data-center/$file"
done
test ! -L flow-city && test ! -L flow-city/source || exit 1
mkdir -p "$RUNNER_TEMP/site/flow-city/source"
# 학습 원고와 생성 도구를 제외하고 빌드된 학습 화면만 공개한다.
for file in guide.html interview.html guide.css guide.js; do
  publish_lesson "flow-city/$file" "flow-city/$file"
done
for project in sync stock traffic search deploy; do
  test ! -L "flow-city/$project" || exit 1
  mkdir -p "$RUNNER_TEMP/site/flow-city/$project"
  publish_lesson "flow-city/$project/guide.html" "flow-city/$project/guide.html"
done
for file in index.html city.css city.js app.js font.css OFL.txt; do
  publish_lesson "flow-city/$file" "flow-city/$file"
done
for file in CityHandler.java CityDb.java SyncFlow.java StockFlow.java TrafficFlow.java SearchFlow.java DeployFlow.java Operations.java city.sql schema.sql; do
  publish_lesson "flow-city/source/$file.txt" "flow-city/source/$file.txt"
done
grep -Fq '.execute-api.ap-southeast-2.amazonaws.com/city/v1' "$RUNNER_TEMP/site/flow-city/app.js"

# 별도 운영실과 같은 스크립트를 사용하는 상점가 내장 화면을 만든다.
node cafe-3d/office.cjs "$RUNNER_TEMP/site/flow-city"

# Pages에서만 오프라인 학습 묶음을 추가한다. 비상 사이트는 공개 Pages 다운로드를 연결한다.
if [[ "${GITHUB_ACTIONS:-}" == "true" && "${GITHUB_WORKFLOW:-}" == "Publish Portfolio" ]]; then
  python3 tools/study-archive.py "$RUNNER_TEMP/site"
fi
