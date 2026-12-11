# 자격증 데이터 확인 기록(AF-3, 2026-12-04)

트랙 관련 자격증 데이터(`src/data/certifications/certifications.json`) 가운데 아직 원자료와 맞춰 보지 못한 것을 한 곳에 모았어요. 모은 곳은 이슈 [#7](https://github.com/m0n5n/hdh/issues/7) "자격증 데이터 확인 필요 목록", [#59](https://github.com/m0n5n/hdh/issues/59) "자격증 데이터 확인 필요"(남은 회차가 없는 자격증 100개, 2026-11-30 자동 이슈), 그리고 데이터에서 `status: "needs-check"`(`_unverified`)인 21개예요.

## 확인 방법과 이번에 막힌 것

- 확인은 시행기관 공식 페이지(큐넷 q-net.or.kr, 한국산업인력공단, 고용노동부 공고, 대한상공회의소 license.korcham.net, 금융투자협회 license.kofia.or.kr, 한국FPSB fpsbkorea.org, 한국금융연수원 kbi.or.kr, 삼일회계법인 samilexam.com, 민간자격정보서비스 pqi.or.kr)만 근거로 쳐요.
- **2026-12-04 이 세션에서는 위 기관 페이지를 하나도 열지 못했어요.** 셸(curl·Playwright)은 프록시 403, 웹 읽기 도구는 `q-net.or.kr`, `moel.go.kr`, `license.korcham.net`, `license.kofia.or.kr`, `fpsbkorea.org`, `pqi.or.kr`, `kbi.or.kr`, `samilexam.com` 모두 주소를 찾지 못했어요(세션 네트워크 허용 목록 밖).
- 웹 검색은 됐어요. 검색 결과에는 공식 페이지 주소와 그 페이지의 요약이 나오지만, 요약은 검색 도구가 만든 글이라 **원문을 읽은 것으로 치지 않았어요**. 아래 표의 "검색 단서"는 사람이 원문을 열어 볼 곳을 좁혀 주는 메모일 뿐이고, 이 단서로 데이터 값을 바꾸지 않았어요.
- 그래서 이번에 데이터 값(날짜·종류·이름·상태)은 하나도 바꾸지 않았어요. 바꾼 것은 형식(자격증마다 `checkedAt`, `aliases`, `discontinued`)과 반도체커스텀레이아웃산업기사의 다른 이름 한 줄(학교 표기, 이미 `note`에 적혀 있던 옛 이름)뿐이에요.

## 확인 표

결과: **확인함** = 공식 원문을 열어 데이터와 맞춰 봄, **확인 필요(이유)** = 못 함. checkedAt은 데이터의 그 자격 `checkedAt`(마지막으로 원문과 맞춰 본 날)이에요. 이번에 확인한 것이 없어 모두 2026-11-26 그대로예요.

### A. 데이터에 있지만 화면에서 숨긴 것(`needs-check`, 21개)

| 자격증 | 무엇을 확인 | 공식 출처 URL | 결과 | checkedAt |
|---|---|---|---|---|
| 샵마스터(`shop-master`) | 학교 페이지가 뜻한 시행기관이 (사)한국직업연구진흥원인지 | https://www.pqi.or.kr/inf/qul/infQulList.do | 확인 필요(pqi.or.kr 접속 안 됨. 같은 이름 등록 민간자격이 여러 곳이라 학과 문의도 필요) | 2026-11-26 |
| 비주얼머천다이징 VMD(`vmd`) | 위와 같음 | https://www.pqi.or.kr/inf/qul/infQulList.do | 확인 필요(같은 이유) | 2026-11-26 |
| 패션스타일리스트(`fashion-stylist`) | 위와 같음 | https://www.pqi.or.kr/inf/qul/infQulList.do | 확인 필요(같은 이유) | 2026-11-26 |
| 컴퓨터패션디자인운용마스터(`computer-fashion-design`) | 위와 같음 | https://www.pqi.or.kr/inf/qul/infQulList.do | 확인 필요(같은 이유) | 2026-11-26 |
| 정보처리기능사(`info-processing-craftsman`) | 검정 중단인지, 이름이 바뀐 것인지 | https://www.q-net.or.kr/man004.do?id=man00402&gSite=Q&gId=&ARTL_SEQ=5239328&BOARD_ID=Q001&notiType=10 | 확인 필요(q-net.or.kr 접속 안 됨). 검색 단서: 큐넷 공지 "2026년 정보처리기능사 실기시험 변경사항 안내"의 요약에 "2026년 기능사 제1회부터 종목명 정보처리기능사 → 프로그래밍기능사, 실기 필답형 → 작업형". 맞다면 검정 중단이 아니라 **이름 변경**이에요(`discontinued`가 아니라 새 이름 + `aliases: ["정보처리기능사"]`) | 2026-11-26 |
| 반도체커스텀레이아웃산업기사(`semiconductor-design-industrial`) | 반도체설계산업기사에서 이름이 바뀐 법령 근거 | https://www.q-net.or.kr/crf005.do?id=crf00503&jmCd=2175 , https://law.go.kr/LSW/lsRvsDocListP.do?chrClsCd=010202&lsId=011273&lsRvsGubun=all | 확인 필요(두 곳 모두 이 세션에서 열지 못함). 검색 단서: 국가기술자격법 시행규칙 개정문에 "반도체커스텀레이아웃산업기사(종전의 반도체설계산업기사)". 학교 표기를 `aliases`에 넣어 둠 | 2026-11-26 |
| 서비스·경험디자인기사(`service-experience-design-engineer`) | 신청 사이트 designq.kidp.or.kr와 2026·2027 일정 | https://designq.kidp.or.kr/ann/view/198 , https://www.moel.go.kr/news/notice/noticeView.do?bbs_seq=20261100752 | 확인 필요(원문을 열지 못함). 검색 단서: designq.kidp.or.kr 공지 "2026년도(제7회) 필기시험 원서접수" 요약이 데이터의 2026 제7회(04-13~04-17, 시험 05-09)와 같음. 신청 사이트가 실제로 있다는 단서 | 2026-11-26 |
| 호텔서비스사(`hotel-service`) | 종목 정보와 일정 | https://www.q-net.or.kr/crf005.do?id=crf00503&jmCd=9665 | 확인 필요(q-net.or.kr 접속 안 됨). 검색 단서: 큐넷 "Q-Net 호텔서비스사" 요약에 제26회 2026 원서접수 09-14~09-18, 필기 11-07, 관련부처 문화체육관광부·시행 한국산업인력공단. 2026 회차는 이미 지났고 2027은 공고 전 | 2026-11-26 |
| 물류관리사(`logistics-manager`) | 2026 일정(외부 사본에서 옮김)과 2027 일정 | https://www.q-net.or.kr/crf021.do?gSite=Q&id=crf02102 | 확인 필요(q-net.or.kr 접속 안 됨. 2027년도 국가전문자격 시행일정 사전공고를 검색으로도 찾지 못함, 2026년도 사전공고는 2025-12-05에 나왔음) | 2026-11-26 |
| 경영지도사(`management-consultant`) | 위와 같음 | https://www.q-net.or.kr/crf021.do?gSite=Q&id=crf02102 | 확인 필요(같은 이유) | 2026-11-26 |
| 기술지도사(`technical-consultant`) | 위와 같음 | https://www.q-net.or.kr/crf021.do?gSite=Q&id=crf02102 | 확인 필요(같은 이유) | 2026-11-26 |
| 공인노무사(`labor-attorney`) | 위와 같음 | https://www.q-net.or.kr/crf021.do?gSite=Q&id=crf02102 | 확인 필요(같은 이유) | 2026-11-26 |
| 감정평가사(`appraiser`) | 위와 같음 | https://www.q-net.or.kr/crf021.do?gSite=Q&id=crf02102 | 확인 필요(같은 이유) | 2026-11-26 |
| 관세사(`customs-broker`) | 위와 같음 | https://www.q-net.or.kr/crf021.do?gSite=Q&id=crf02102 | 확인 필요(같은 이유) | 2026-11-26 |
| 세무사(`tax-accountant`) | 위와 같음 + 소관 부처(기획재정부로 적음) | https://www.q-net.or.kr/crf021.do?gSite=Q&id=crf02102 | 확인 필요(같은 이유) | 2026-11-26 |
| 변리사(`patent-attorney`) | 위와 같음 | https://www.q-net.or.kr/crf021.do?gSite=Q&id=crf02102 | 확인 필요(같은 이유) | 2026-11-26 |
| 행정사(`administrative-agent`) | 위와 같음 | https://www.q-net.or.kr/crf021.do?gSite=Q&id=crf02102 | 확인 필요(같은 이유) | 2026-11-26 |
| 공인중개사(`realtor`) | 위와 같음 + 2027년부터 "8월 첫째 주 접수, 10월 마지막 토요일 시험" 고정 보도 | https://www.q-net.or.kr/crf021.do?gSite=Q&id=crf02102 | 확인 필요(같은 이유. 보도는 원문이 아님) | 2026-11-26 |
| 국내여행안내사(`domestic-tour-guide`) | 위와 같음 | https://www.q-net.or.kr/crf021.do?gSite=Q&id=crf02102 | 확인 필요(같은 이유) | 2026-11-26 |
| 관광통역안내사(`tour-interpreter`) | 위와 같음 | https://www.q-net.or.kr/crf021.do?gSite=Q&id=crf02102 | 확인 필요(같은 이유) | 2026-11-26 |
| 박물관 및 미술관 준학예사(`curator-associate`) | 위와 같음 | https://www.q-net.or.kr/crf021.do?gSite=Q&id=crf02102 | 확인 필요(같은 이유) | 2026-11-26 |

### B. 화면에 보이는 자격 가운데 확인할 것

| 자격증 | 무엇을 확인 | 공식 출처 URL | 결과 | checkedAt |
|---|---|---|---|---|
| 은행텔러(`bank-teller`) | 2026 이후 회차, 2027 일정 | https://www.kbi.or.kr/platformWeb/Qual.do?cmd=openPage&pageName=qualTestScheduleList | 확인 필요(kbi.or.kr 접속 안 됨. 일정 표를 브라우저에서 불러오는 페이지라 받아 온 본문에도 날짜가 없었음, `docs/certifications-import.md`) | 2026-11-26 |
| 회계관리 1급·2급(`accounting-manager`), 재경관리사 | 2027 일정 | https://www.samilexam.com/exam-register/schedule | 확인 필요(samilexam.com 접속 안 됨. 같은 이유로 표가 스크립트로 그려짐) | 2026-11-26 |
| 금융투자협회 자격 5개(증권·펀드투자권유대행인, 증권투자권유자문인력, 재무위험관리사, 투자자산운용사) | 국가공인 여부(지금 `private`), 2027 일정 | https://license.kofia.or.kr/examInfo/examYearly.do | 확인 필요(license.kofia.or.kr 접속 안 됨). 종류는 화면에 나오지 않아요 | 2026-11-26 |
| AFPK(`afpk`) | 국가공인 여부(지금 `private`) | https://www.fpsbkorea.org/?mnu_usn=29 | 확인 필요(fpsbkorea.org 접속 안 됨). 검색 단서: 한국FPSB AFPK 페이지 요약에 "자격의 종류: 등록민간자격, 등록번호 2008-0646". 맞다면 지금 값 `private`이 맞아요. 같은 요약에 "국제FPSB와 CFP 라이선스 계약이 2025-11-30 종료, 2026년에는 AFPK 시험만 시행"이 있어 CFP도 살펴야 해요 | 2026-11-26 |
| 큐넷 정기 기사·산업기사·기능사 2027 일정(`qnet-engineer`, `qnet-craftsman`, `qnet-pe`) | 고용노동부 2027 검정시행계획 공고와 데이터 날짜 | https://www.moel.go.kr/news/notice/noticeView.do?bbs_seq=20261100752 | 확인 필요(moel.go.kr 접속 안 됨). 데이터에는 2026-11-26에 옮긴 2027 회차가 이미 있어요 | 2026-11-26 |

### C. 이슈 #7의 나머지(데이터에 넣지 않은 표기, 정할 것)

| 항목 | 무엇을 확인 | 공식 출처 URL | 결과 | checkedAt |
|---|---|---|---|---|
| 정보보안관리사 ISM(`ism`) | 학교 페이지가 뜻한 기관인지(등록 제2023-003326호) | https://www.pqi.or.kr/inf/qul/infQulList.do | 확인 필요(pqi.or.kr 접속 안 됨, 학과 문의 필요) | - |
| 마케팅기획사, CRS, GL 데이터마이닝, RBT, U-로봇, 지능시스템 기술 자격, 로봇지도자, OCWCD·OCBCD·SCNA, Novell CNE, ROS 자격, 콘텐츠기획개발사, 공장자동화기사·산업기사, 정밀측정기술사, CAD/CAM 기술사 | 학교 표기가 어느 자격인지 | https://www.pqi.or.kr/inf/qul/infQulList.do | 확인 필요(학과에 표기의 뜻을 물어야 함. 원문만으로는 정할 수 없음) | - |
| 판매관리사(`sales-manager`) | 유통관리사로 바뀌었는지 | https://license.korcham.net/ | 확인 필요(license.korcham.net 접속 안 됨) | - |
| 주니어 TESAT 남길지, 금융·데이터분석트랙 페이지 중복, 뺀 회차(리눅스마스터 2601회 2급 1차, PCT 제108회) | 팀 결정·학과 확인 | - | 확인 필요(사람이 정할 일) | - |

### D. 이슈 #59(남은 회차가 없는 자격증 100개)

2026-11-30 기준 "앞으로 접수할 회차가 없는" 자격증 목록이에요. 대부분 2027 일정이 아직 공고 전이거나, 시행기관 페이지가 이 세션에서 열리지 않았어요. 한 건도 새 회차를 넣지 못했어요. 화면은 이 자격들에 "2027년 일정 발표 전"을 보여 주므로 틀린 날짜가 나가지는 않아요.

## 이번에 바꾼 형식

- 자격증마다 `checkedAt`(원문과 마지막으로 맞춰 본 날): `meta.json`에 자격별 값이 없으면 `meta.json`의 `checkedAt`이 들어가요.
- `aliases`(옛 이름·학교 표기): 다른 자격증의 이름·다른 이름과 겹치면 데이터를 읽을 때 멈춰요.
- `discontinued: { _source, checkedAt }`(검정 중단을 원문으로 확인함): 데이터에는 남지만 학생에게 추천하지 않아요. 지금 이 표시가 붙은 자격은 없어요.
- 같은 자격(일정 묶음 포함) 안에 같은 연도·회차가 두 번 있으면 데이터를 읽을 때 멈춰요.
- 카드 "자세히"에 "2026.11.26 시행기관 원문 기준 · 공식 안내" 링크, 확인 못 한 내용이 남은 자격에는 "확인 필요" 표시, 이름이 바뀐 자격에는 "옛 이름 …"이 보여요.

## 사람이 직접 볼 것

브라우저로 아래 공식 페이지를 열어, 맞으면 `scripts/certifications/meta.json`을 고치고 `npm run certifications:build -- --write`, `npm test`를 돌려요. 확인한 자격에는 `"checkedAt": "확인한 날"`을, 확인이 끝났으면 `"review": "verified"`를 적어요.

1. **정보처리기능사**: 큐넷 공지 https://www.q-net.or.kr/man004.do?id=man00402&gSite=Q&gId=&ARTL_SEQ=5239328&BOARD_ID=Q001&notiType=10 를 열어 "프로그래밍기능사"로 이름이 바뀌었는지 봐요. 맞으면 `info-processing-craftsman`의 `name`을 "프로그래밍기능사", `aliases`에 "정보처리기능사", `scheduleGroup: "qnet-craftsman"`(시행 회차는 2027 검정시행계획 표에서), `_source`를 그 공지로. 이름 변경이면 `discontinued`를 붙이지 않아요.
2. **반도체커스텀레이아웃산업기사**: 국가법령정보센터 국가기술자격법 시행규칙 개정문(https://law.go.kr/LSW/lsRvsDocListP.do?chrClsCd=010202&lsId=011273&lsRvsGubun=all)에서 "종전의 반도체설계산업기사" 문구와 시행일을 찾아 `_source`로 적고 `review: "verified"`.
3. **호텔서비스사**: 큐넷 종목 정보(https://www.q-net.or.kr/crf005.do?id=crf00503&jmCd=9665)와 국가전문자격 연간 일정(https://www.q-net.or.kr/crf021.do?gSite=Q&id=crf02102)에서 종목·회차를 대조해요.
4. **서비스·경험디자인기사**: https://designq.kidp.or.kr/ann/view/198 에서 2026 제7회 날짜, 고용노동부 2027 검정시행계획에서 제8회 날짜를 대조해요.
5. **국가전문자격 13개**: 큐넷 "국가전문자격 - 연간시험일정"(https://www.q-net.or.kr/crf021.do?gSite=Q&id=crf02102)과 큐넷 공지사항에서 「2027년도 국가전문자격 시행일정 사전공고」(2026년도 것은 2025-12-05에 나옴)를 찾아 2027 회차를 넣고, 2026 회차의 `_source`를 외부 사본(land-it.co.kr PDF)에서 큐넷 원문으로 바꿔요. 세무사 소관 부처도 함께 봐요.
6. **샵마스터·VMD·패션스타일리스트·컴퓨터패션디자인운용마스터·ISM**: 민간자격정보서비스(https://www.pqi.or.kr/inf/qul/infQulList.do)에서 같은 이름 등록 자격 목록을 보고, 해당 학과에 어느 기관 자격인지 물어요.
7. **AFPK·금융투자협회 자격의 종류**: 한국FPSB AFPK 페이지(https://www.fpsbkorea.org/?mnu_usn=29)의 "자격의 종류", 금융투자협회(https://license.kofia.or.kr/examInfo/examYearly.do)의 자격 안내에서 국가공인 여부를 봐요. 같은 김에 CFP 시험이 2026년부터 시행되지 않는지(라이선스 계약 종료 단서)도 확인해요.
8. **은행텔러·회계관리·재경관리사 2027 일정**: 한국금융연수원(https://www.kbi.or.kr/platformWeb/Qual.do?cmd=openPage&pageName=qualTestScheduleList), 삼일회계법인(https://www.samilexam.com/exam-register/schedule)을 브라우저로 열어 표를 봐요(스크립트로 그려져 도구로는 날짜를 읽지 못해요).
9. **큐넷 정기 시험 2027 일정**: 고용노동부 공고(https://www.moel.go.kr/news/notice/noticeView.do?bbs_seq=20261100752)와 데이터 `groups`의 2027 회차를 한 번 더 대조해요.
10. **판매관리사**: 대한상공회의소 자격평가사업단(https://license.korcham.net/) 원문으로 유통관리사로 바뀌었는지 봐요.
11. **이 세션 네트워크**: 다음에 클라우드 세션으로 확인하려면 위 기관 주소(q-net.or.kr, moel.go.kr, law.go.kr, license.korcham.net, license.kofia.or.kr, fpsbkorea.org, kbi.or.kr, samilexam.com, pqi.or.kr, designq.kidp.or.kr)를 환경의 허용 목록에 넣어야 해요.
