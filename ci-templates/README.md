# ci-templates — GitHub 웹에서 직접 추가할 Actions 워크플로

Pickle GitHub App 토큰에는 `workflows` 권한이 없어 `.github/workflows/*.yml`이 포함된 커밋을 푸시할 수 없습니다.
아래 두 파일을 GitHub 웹에서 저장소에 추가하세요.

1. GitHub에서 `hanseok1028-creator/real-life` 저장소를 엽니다.
2. **Add file → Create new file**를 누릅니다.
3. 파일 이름 칸에 `.github/workflows/build-apk.yml`을 입력합니다.
4. `ci-templates/build-apk.yml` 파일 내용을 전부 붙여넣고 **Commit changes**를 누릅니다.
5. 같은 방법으로 `.github/workflows/deploy-pages.yml`도 `ci-templates/deploy-pages.yml` 내용으로 추가합니다.

- `build-apk.yml`: `main`에 푸시되거나 Actions 탭에서 수동 실행할 때마다 안드로이드 디버그 APK(`REAL-LIFE-debug-apk`)를 빌드해 artifact로 올립니다.
- `deploy-pages.yml`: `main`에 푸시될 때 `npm run build` 후 `dist/`를 GitHub Pages로 배포합니다. (현재 Pages는 `gh-pages` 브랜치로 이미 배포되어 있으니, 이 워크플로를 추가한 뒤 Settings → Pages → Source를 **GitHub Actions**로 바꾸면 앞으로 `main` 푸시만으로 자동 배포됩니다.)
