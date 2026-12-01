# Inspector API

세션은 이 Node 프로세스의 메모리에만 있다. `pnpm dev`처럼 프로세스가 살아있는 동안 STDIO 자식 프로세스와 Streamable HTTP 연결이 유지되고, 새로고침은 그 목록으로 화면을 되돌린다. 프로세스가 다시 시작되거나 Vercel 서버리스처럼 요청마다 프로세스가 바뀌면 세션은 없다. DB는 두지 않는다.

`cacheComponents`가 Node.js 런타임을 기본으로 강제하고 `runtime` 세그먼트 설정을 거부한다. 이 라우트에는 `runtime`을 적지 않는다.
