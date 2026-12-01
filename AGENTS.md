# AI Chat (MCP Host & Client)

## Operational Commands

패키지 매니저는 `pnpm`만 사용한다. npm, yarn, bun으로 설치하거나 스크립트를 실행하지 않는다.

- 의존성 설치: `pnpm install`
- 개발 서버: `pnpm dev` (http://localhost:3000)
- 프로덕션 빌드: `pnpm build`
- 프로덕션 실행: `pnpm start`
- 린트: `pnpm lint`
- 타입 체크: `pnpm exec tsc --noEmit`
- shadcn 컴포넌트 추가: `pnpm dlx shadcn@latest add <component>`

`package.json`에 `test`, `format`, `typecheck` 스크립트는 없다. 요청 없이 추가하지 않는다.

환경 변수는 `.env.local`에 둔다. 예: `GEMINI_API_KEY`, `LLM_MODEL`. `.env*`는 커밋하지 않는다.

## Golden Rules

### Immutable

- Gemini와 MCP는 Route Handler에서만 호출한다. 클라이언트에서 직접 호출하지 않는다.
- API 키와 시크릿은 `.env.local`에만 둔다. 코드, localStorage, 로그에 넣지 않는다.
- MVP에는 서버 DB와 ORM을 두지 않는다. Drizzle 등을 추가하거나 마이그레이션을 실행하지 않는다.
- 에이전트는 데이터 저장소를 변경하지 않는다. 이관이 필요하면 제안만 한다.
- 요청된 MVP 범위만 구현한다.
- 모든 소스 파일은 500줄 이하로 유지한다. 넘기면 단일 책임으로 분리한다.

### Do

- UI는 App Router(`app/`)와 서버 로직은 Route Handler로 둔다.
- 채팅 스트림은 `GET`이 아닌 SSE Route Handler `/api/chat/stream`으로 보내고, 클라이언트는 `AbortController`로 취소할 수 있게 한다.
- 401, 403, 429, 5xx는 통일된 에러 코드와 메시지로 변환한다.
- 기본 LLM은 Gemini다. 다른 공급자는 어댑터로만 추가한다.
- 저장은 localStorage만 사용한다. MCP 서버 메타(민감값 제외)와 대화 목록. 공용 PC 경고 배너를 보여 준다.
- UI 킷은 shadcn/ui(`base-nova`, `@base-ui/react`)다. 스타일은 Tailwind CSS v4, 아이콘은 `lucide-react`다. 컴포넌트는 CLI로 추가한다.
- 화면은 상단(모델/서버 진입), 본문(유저/AI 버블과 MCP 결과 카드), 하단 입력(텍스트, 전송, `/`는 프롬프트 힌트 전용)으로 구성한다.
- 상태는 React state와 작은 훅으로 둔다. 전역 스토어는 그 없이는 상태가 깨질 때만 도입한다.
- 시맨틱 마크업, 키보드 조작, 로딩 상태, 에러 상태와 재시도 버튼을 갖춘다.
- 스트림은 첫 청크를 빨리 보여주고, 로딩을 명확히 표시한다.
- 로그에서는 민감 필드를 마스킹한다.

### Don't

- 브라우저에서 Gemini, MCP, 그 외 외부 API를 호출하지 않는다.
- localStorage에 토큰, API 키, 자격 증명을 저장하지 않는다.
- shadcn과 병렬인 자체 UI 킷을 만들지 않는다. `components.json`의 style, base, iconLibrary를 요청 없이 바꾸지 않는다.
- `src/` 디렉터리를 도입하지 않는다. import alias는 `@/*`이며 프로젝트 루트를 가리킨다.
- README의 npm, yarn, bun 예시를 따르지 않는다.

## Project Context

브라우저에서 MCP 서버와 Gemini 채팅을 다루는 단일 Next.js 앱이다. MVP는 서버 프록시, SSE 스트리밍, localStorage 세션까지다.

Tech stack: Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, shadcn/ui `base-nova`, Lucide, Gemini API, Vercel.

## Standards & References

- TypeScript `strict`를 유지한다. `any`로 에러를 넘기지 않는다.
- 클래스 결합은 `cn` 패키지를 사용한다. `lib/utils.ts`는 이 함수를 재수출한다.
- 커밋은 사용자가 명시적으로 요청할 때만 한다. 저장소는 아직 git init 전이므로, 요청 없이 `git init`하지 않는다.
- 커밋 메시지는 명령형 한 줄로, 무엇보다 왜 바꿨는지를 적는다. `.env*`와 키 파일은 스테이지하지 않는다.
- 배포 대상은 Vercel이다. SSE가 서버리스 제한에 걸리는지 확인할 것.

Maintenance: 규칙과 코드가 어긋나면 `AGENTS.md` 수정을 제안하고, 요청 없이 규칙을 코드에 맞춰 재작성하지 않는다. Route Handler나 채팅 도메인이 독자 제약을 가지면 그 디렉터리에 `AGENTS.md`와 `@AGENTS.md`를 가리키는 `CLAUDE.md`를 추가한다. 루트 규칙을 하위 파일에 반복하지 않는다.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
