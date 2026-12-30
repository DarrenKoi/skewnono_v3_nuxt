/* 장비 수는 홈 mock 의 /api/sem-list 값입니다(304대). 서비스 이름은 사용자가 말한 셋을 빼면 모두 가상 예시입니다. */
const FABS = ["R3", "R4", "M10A", "M10B", "M10C", "M11A", "M11B", "M11C", "M14A", "M14B", "M14C", "M15A", "M15B", "M15C", "M16A", "M16B", "M16C"]
const MX = {"cd-sem":[[19,19],[9,10],[9,9],[11,12],[13,14],[11,12],[11,11],[12,12],[9,10],[14,15],[14,14],[7,9],[9,9],[12,13],[15,15],[3,5],[7,7]],"hv-sem":[[8,9],[6,6],[8,8],[0,1],[5,5],[5,5],[6,6],[2,2],[3,3],[4,5],[0,0],[3,3],[3,3],[2,2],[7,8],[2,2],[4,4]],"veritysem":[[3,3],[2,2],[0,0],[0,0],[1,1],[0,1],[0,1],[0,0],[1,1],[2,2],[0,0],[1,1],[1,1],[1,1],[2,2],[1,1],[0,0]],"provision":[[3,3],[0,0],[0,0],[2,3],[1,1],[1,1],[0,0],[0,0],[2,2],[0,0],[2,2],[1,1],[1,1],[3,3],[0,1],[0,0],[1,1]]}
const OFF = [["PCD871","PROVISION_10","M16A","provision"],["HCDX902","GT2000","M14B","cd-sem"],["ACD329","PROVISION_10","M10B","provision"],["HCDX323","CG6300","M11A","cd-sem"],["HCDX703","GT2000S","R4","cd-sem"],["ECXDX193","CG6340","M15C","cd-sem"],["HCDX356","CG6320","M16B","cd-sem"],["VCD687","TP4000","M10B","hv-sem"],["VCD620","TP3000","R3","hv-sem"],["VCD922","VERITYSEM_4","M11B","veritysem"],["VCD984","VERITYSEM_4","M11A","veritysem"],["ECDX821","CG6340","M16B","cd-sem"],["HCDX642","CG6360","M15A","cd-sem"],["VCD272","TP4500","M14B","hv-sem"],["ECXDX858","GT2000","M10B","cd-sem"],["MCD496","TP4000","M16A","hv-sem"],["ECDX925","CG6380","M14A","cd-sem"],["ECDX120","CG6340","M10C","cd-sem"],["HCDX500","CG6320","M15A","cd-sem"]]
const PEND = [["ECDX139","CG6380","M16A","cd-sem","2026-04-11"],["ECDX911","CG6380","M16A","cd-sem","2026-04-11"],["ECDX542","GT2000","M16B","cd-sem","2026-04-04"],["ECDX544","GT2000","M16B","cd-sem","2026-04-04"],["ECDX257","GT2000","M16B","cd-sem","2026-04-04"],["ECDX711","GT2000","M16B","cd-sem","2026-04-04"],["PCD150","TP4000","M14B","hv-sem","2026-03-28"],["PCD381","TP4000","M14B","hv-sem","2026-03-28"],["PCD933","TP4000","M14B","hv-sem","2026-03-28"],["PCD737","TP4000","M14B","hv-sem","2026-03-28"],["PCD780","TP4000","M14B","hv-sem","2026-03-28"],["ACD897","PROVISION_10","","provision","2026-03-20"],["PCD524","PROVISION_20","M14A","provision","2026-03-05"],["MCD994","PROVISION_10","M15B","provision","2026-02-18"],["MCD806","PROVISION_10","M15B","provision","2026-02-18"],["MCD208","PROVISION_10","M15B","provision","2026-02-18"],["MCD891","PROVISION_10","M15B","provision","2026-02-18"],["MCD365","PROVISION_10","M15B","provision","2026-02-18"],["VCD427","VERITYSEM_4","M16A","veritysem","2025-03-15"],["VCD788","VERITYSEM_4","M16A","veritysem","2025-03-15"]]
const FAM = [['cd-sem', 'CD-SEM'], ['hv-sem', 'HV-SEM'], ['veritysem', 'VeritySEM'], ['provision', 'Provision']]
const AFM = [['map608', 'MAP608', 'PKG'], ['mapc01', 'MAPC01', 'R3'], ['5eap1501', '5EAP1501', 'M15']]
// frontend/app/utils/features.ts 의 FEATURE_TOOL_TYPES 와 같은 범위
const FEAT = [['', '장비 상태'], ['recipe-status', 'Recipe 현황'], ['recipe-search', 'Recipe 검색'], ['hardware', 'H/W 관리'], ['device-statistics', '디바이스 통계', 1], ['skewvoir', '스큐보아', 1], ['live-alarm', '라이브 알람', 0, ['cd-sem', 'hv-sem']], ['tttm', 'TTTM', 0, ['cd-sem']]]
const AFMF = [['', '측정 검색'], ['tips', '팁 모니터링'], ['usage', '가동 현황'], ['recipes', 'Recipe 현황']]
const ME = '계측', OP = '운영 도구'
// [id, 이름, 아이콘, 묶음, 설명, 담당, 방식]
const SVC = [
  ['ebeam', 'E-Beam Metrology', 'microscope', ME, 'CD 측정 검색, Recipe, 장비 상태', 'SKEWNONO', '내장'],
  ['afm', 'AFM Metrology', 'activity', ME, '높이 측정과 팁, 가동 현황', 'SKEWNONO', '내장'],
  ['thickness', 'Thickness Metrology', 'layers', ME, '막 두께 측정 결과와 웨이퍼 분포', '담당 A', '통합형'],
  ['foup_manager', 'Foup Manager', 'package', OP, 'FOUP 위치와 사용 이력', '담당 B', '통합형'],
  ['file_manager', 'File Manager', 'folder-open', OP, '측정 파일 찾기와 내려받기', '담당 C', '링크형'],
  ['overlay', 'Overlay Metrology', 'scan-line', ME, '오버레이 측정 결과 비교', '담당 D', '링크형'],
  ['recipe_copy', 'Recipe 복사', 'copy', OP, '여러 장비로 Recipe 옮기기', '담당 E', '링크형'],
  ['standard_wafer', '표준 웨이퍼 관리', 'ruler', OP, '기준 웨이퍼 위치와 교체 시기', '담당 B', '통합형'],
  ['pm_calendar', 'PM 일정', 'calendar', OP, '장비별 정기 점검 일정', '담당 F', '링크형'],
  ['parts', '소모품 재고', 'archive', OP, '팁과 부품 재고, 요청', '담당 F', '링크형'],
  ['shift_log', '교대 일지', 'book-open', OP, '교대 인수인계 기록', '담당 G', '링크형'],
  ['report', '보고서 만들기', 'file-text', OP, '주간 측정 보고서 초안', '담당 A', '통합형']
].map(([id, name, icon, grp, desc, own, how]) => ({ id, name, icon, grp, desc, own, how }))
const RECENT = [['microscope', '스큐보아', 'CD-SEM', '/ebeam/cd-sem/skewvoir', '어제 17:42'], ['microscope', 'Recipe 검색', 'CD-SEM · R3', '/ebeam/cd-sem/r3/recipe-search', '어제 16:10'], ['activity', '팁 모니터링', 'AFM · MAP608', '/afm/map608/tips', '어제 11:25'], ['microscope', 'Recipe 현황', 'HV-SEM · R3, M16A', '/ebeam/hv-sem/r3,m16a/recipe-status', '12/29'], ['microscope', '장비 상태', 'Provision · R3', '/ebeam/provision/r3', '12/28']]
const PINS = [['CD-SEM · Recipe 검색', '/ebeam/cd-sem/{fab}/recipe-search'], ['CD-SEM · 스큐보아', '/ebeam/cd-sem/skewvoir'], ['HV-SEM · Recipe 현황', '/ebeam/hv-sem/{fab}/recipe-status'], ['MAP608 · 팁 모니터링', '/afm/map608/tips']]
const STORE = [['opensearch', '측정 이력', 'OpenSearch', 14, '측정 이력, 스큐보아 검색, CD-SEM·HV-SEM 의 Recipe 현황'], ['minio', '파일', 'MinIO', 6, '측정 원본과 이미지, 디바이스 통계의 주간 추세, AFM 상세'], ['redis', '목록', 'Redis', 2, '장비 목록, Recipe 검색, VeritySEM·Provision 의 Recipe 현황, 스토리지, 라이브 알람, AFM 목록, 공지']]
