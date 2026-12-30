# Ryucho7 · 카페의 하루

[개인 홈페이지](https://ryucho7.github.io/)에서 손님으로 주문을 보내고 사장님으로 마감하는 과정을 따라갈 수 있습니다.

- [OrderFlow](https://github.com/Ryucho7/orderflow)는 응답이 끊긴 주문의 중복 접수를 다룹니다.
- [SettlementFlow](https://github.com/Ryucho7/settlementflow)는 주문과 결제 기록이 맞지 않는 거래를 찾습니다.

## 실행과 배포

브라우저에서 `index.html`을 열어 낮과 밤 전환, 마감 퀴즈, 개발 이야기를 확인합니다. 체험 링크는 GitHub Pages의 공개 데모로 연결됩니다. 체험판은 전용 HTTPS API를 사용합니다. 실제 결제는 없습니다.

`main`에 푸시하면 GitHub Actions가 배포 목록에 있는 정적 파일만 게시합니다. 새 리소스를 추가할 때는 [파일 목록](.github/workflows/pages.yml)도 갱신하세요.

카페 그림은 이 사이트의 인라인 SVG입니다. 글꼴은 [Pretendard](Pretendard-OFL.txt)와 [Instrument Sans](OFL.txt)를 각 라이선스에 따라 포함했습니다.
