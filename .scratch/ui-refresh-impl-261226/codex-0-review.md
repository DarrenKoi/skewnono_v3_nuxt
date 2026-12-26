# 0단계 공통 기반 코드 리뷰

`main...work/ui-refresh`의 공통 조상 `d0306fba`부터 `51cd7e99`까지 검토했습니다. 경로는 별도 표기가 없으면 `frontend/app/` 기준입니다.

**blocker 없음 · should 3건 · nit 2건**입니다. 공통 칩의 숫자 수정이 스큐보아 자체 선택 UI에는 닿지 않았습니다. 우선 아래 두 화면의 선택 상태와 이상 건수 버튼을 보완하는 것을 권합니다.

## should

### 1. 스큐보아의 활성 파라미터와 선택 측정에서 작은 데이터가 흐려집니다

- `components/ebeam/skewvoir/dashboard/ParamNav.vue:60–75`에서 파라미터 목록을 펼치고 한 항목을 활성화합니다. 이름은 불투명하지만 바로 옆 12px 측정 수 또는 실패 건수는 brand-fg/80입니다. 라이트 **3.66:1**, 다크 **3.59:1**입니다.
- `components/ebeam/skewvoir/workspace/LeftRail.vue:205–216,435,460`에서 FAB와 보조 정보가 있는 여러 측정 중 하나를 선택합니다. 선택 행의 보조 정보는 opacity-80으로 같은 문제가 생깁니다. FAB 태그는 전경색 20%를 배경에 더해 **3.40:1 / 3.47:1**입니다. Known Gaps의 크림슨 버튼과는 다른 행입니다.
- 두 곳 모두 기존 투명도가 남은 경우입니다. 새 채움으로 대비는 개선됐지만 목표에는 못 미칩니다. 활성 숫자와 보조 정보는 불투명한 brand-fg를 상속하고 FAB 태그는 밝은 덧칠을 제거하거나 `components/sk/Chip.vue:117–120`처럼 검정 16%를 씁니다. 불투명 전경만 쓰면 **4.80:1 / 4.76:1**입니다.

### 2. 이상 건수 버튼 두 곳이 hover에서 4.5:1을 밑돕니다

- `components/cdsem/comparison/LotTable.vue:203–210`에서 outlier_count가 1 이상인 LOT의 숫자에 마우스를 올립니다. `components/ebeam/skewvoir/dashboard/ParamNav.vue:19–27`에서는 flaggedParamCount가 1 이상인 상태에서 이상·실패 파라미터 보기 버튼에 올립니다.
- `assets/css/main.css:170–177,248–251`의 bad-ink와 bad-soft는 **5.12:1 / 4.88:1**입니다. bad-soft-hover로 바뀌면 **4.32:1 / 3.90:1**입니다. 특히 다크에서는 일반 상태와 차이가 큽니다. 둘 다 일반 button이라 Nuxt UI solid 보정은 적용되지 않습니다.
- bad-soft-hover의 사용처는 두 곳입니다. 두 테마에서 이 토큰을 기본 soft에 가깝게 조정하거나 배경을 유지하고 hover를 테두리로 표시합니다. 기본 soft에 대한 DESIGN.md의 설명은 맞습니다.

### 3. 스큐보아 실패·이상 범례가 차트와 다른 색을 씁니다

- `components/ebeam/skewvoir/dashboard/WaferMap.vue:61–62`의 ✕·◎와 `components/ebeam/skewvoir/position/SpatialLayerMap.vue:79`의 ✕가 이번에 bad-ink로 변경됐습니다. 실패 지점과 이상 지점이 있는 웨이퍼를 열고 테마를 바꾸면 범례 기호만 테마를 따라갑니다.
- 차트는 `components/ebeam/skewvoir/WaferMap.vue:281,284`와 `position/SpatialLayerMap.vue:283`에서 `SK_STATE.bad`를 사용합니다. `utils/chartPalette.ts:30–34`의 고정색은 `#C4453B`입니다. 기존에도 완전히 일치하지 않았고 이번 치환에서 기호까지 글자색으로 분류했습니다.
- 같은 파일의 측정 순서 선처럼 기호에 차트의 색을 직접 연결하고 설명 글자는 현행 muted를 유지합니다. 차트 팔레트는 바꿀 필요가 없습니다.

## nit

1. **탭의 방향키 이동은 여전히 없습니다.** `components/sk/NavPillGroup.vue:5–23`에서 첫 탭에 포커스를 두고 →를 눌러도 다음 탭으로 이동하지 않습니다. 모든 버튼이 Tab 순서에 들어갑니다. 이전에도 없던 동작이며 일반 버튼 전환으로 Tab·Enter·Space가 사라진 회귀는 없습니다. role=tablist를 유지한다면 선택 탭만 tabindex=0으로 두고 좌우 이동을 그룹에서 처리하는 편이 좋습니다.
2. **starter의 요약·상세 예제가 새 분류와 어긋납니다.** `DESIGN.md:18,260–261,496`에서 같은 패널을 전환하는 경우 밑줄을 권하지만 복사용 예제는 채운 sk-nav-pill입니다. `docs/contributing/starter/apps/my_tool/src/style.css:131–142`에도 밑줄 탭 규칙이 없습니다. 예제를 장비처럼 대상을 바꾸는 선택으로 바꾸면 CSS를 추가하지 않고도 혼동을 줄일 수 있습니다. `assets/css/main.css:452`의 글자색 예시도 bad-ink로 갱신합니다.

## 추가 문제를 발견하지 못한 범위

- **이미지와 색상 상속** — `components/ebeam/recipeOpen/ImageLightbox.vue:38–47,78–79`의 전환 대상은 옆 패널 제목입니다. 사진 위의 반투명 검정 바와 채움 위 글자는 유지됩니다. `components/home/BackendHealthCard.vue:147–158,258–269,288–295,323`은 currentColor 점과 배지 글자를 분리했습니다. `components/ebeam/HardwareView.vue:548,716–720`의 bg-current는 이번 글자 치환에 물리지 않습니다. 앱에서 기존 다섯 토큰을 직접 일반 글자에 쓰는 누락은 찾지 못했습니다.
- **차트** — `components/afm/trend/PointsChart.vue:52,84,132`와 `TrendChart.vue:56,94,196`의 범례와 시리즈는 OUT을 공유합니다. `components/ebeam/skewvoir/position/SpatialLayerMap.vue:83,277`의 측정 순서도 sk.brand로 맞습니다. `components/afm/tips/Spark.vue:29`의 원은 brand를 직접 쓰므로 채움 변경을 따라가지만 대응 범례와 충돌하는 근거는 없었습니다.
- **Nuxt UI** — `app.config.ts:32–39,53–74`와 로컬 생성 테마를 설치된 tailwind-variants로 병합해 비교했습니다. 상태 세 색의 solid 버튼에서만 hover·active의 /75가 사라졌고, 배지·알림의 배경과 링은 해당 세 색의 subtle에서만 바뀌었습니다. alert 설명 opacity-100은 모든 색과 variant에 적용되는 공통 변경입니다. `components/announcement/Banner.vue:30–35`의 개별 ui는 제목과 설명을 ink로 지정하며 배경·링을 덮지 않습니다. 기존 호출부에서 충돌은 찾지 못했습니다.
- **탭 폭과 정렬** — 호출부는 5개 파일 8곳입니다. `components/afm/DataGroupingCard.vue:14`, `components/afm/detail/AnalysisImages.vue:8,105,120`, `pages/afm/[tool]/usage.vue:52`, `components/ebeam/hardware/FdcPanel.vue:8,25`, `FdcFleetView.vue:21`입니다. `assets/css/main.css:564–589`의 줄바꿈과 부모 배치를 대조했습니다. hw-picked.png의 FDC 보기와 항목 탭은 숫자까지 한 줄에 표시됩니다. 다른 호출부에서 명확한 폭·정렬 회귀는 찾지 못했습니다. AFM 캡처는 장비 선택 화면이어서 상세·가동 화면의 실측은 미검증입니다.
- **결과 표** — `components/ebeam/skewvoir/search/ResultTable.vue:196–214,234,251–259`에서 행과 열기 버튼의 MSR 조건이 같습니다. 버튼의 click.stop이 행 클릭을 차단하며 체크박스 셀과 복사 버튼도 각각 전파를 막습니다. `frontend/node_modules/@nuxt/ui/dist/runtime/components/Button.vue:76–82`는 원래 이벤트를 콜백에 즉시 전달합니다. skv.png에서도 첫 행은 열기가 없고 이후 유효 행에는 표시됩니다. 중복 open 경로는 찾지 못했습니다.
- **문서와 범위** — DESIGN.md, main.css, starter의 양 테마 `--sk-*` 선언 89개를 대조해 값이 일치했습니다. 헤더의 경로 분기와 제목 줄·전역 여백 보류도 반영됐습니다. `git diff --check main...work/ui-refresh`에서 오류가 없었습니다.

## 검증 한계

제공된 17개 화면의 변경 전후 라이트·다크 캡처는 상단 중심으로 축소 비교했고 추가 캡처 3장도 확인했습니다. 대비는 토큰을 sRGB로 변환하고 투명도를 합성한 계산값입니다. 서버·브라우저는 실행하지 않았습니다. 실제 키 입력과 이벤트 횟수, 사진 위 픽셀 대비, 모든 화면의 렌더링과 작성자가 보고한 테스트·lint·typecheck 결과는 독립적으로 재검증하지 않았습니다.
