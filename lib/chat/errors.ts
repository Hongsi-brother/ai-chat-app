export const API_ERROR_CODES = [
  "unauthorized",
  "forbidden",
  "rate_limited",
  "upstream_error",
  "bad_request",
  "misconfigured",
  "network",
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export type ApiErrorBody = {
  code: ApiErrorCode;
  message: string;
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;

  constructor(status: number, code: ApiErrorCode, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }

  toBody(): ApiErrorBody {
    return { code: this.code, message: this.message };
  }
}

export const NETWORK_ERROR: ApiErrorBody = {
  code: "network",
  message: "연결이 끊겼습니다. 다시 시도해 주세요.",
};

export const EMPTY_RESPONSE_ERROR: ApiErrorBody = {
  code: "upstream_error",
  message: "모델이 빈 응답을 반환했습니다. 다시 시도해 주세요.",
};

export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return (
    typeof value === "string" &&
    (API_ERROR_CODES as readonly string[]).includes(value)
  );
}

export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== "object" || value === null) return false;
  if (!("code" in value) || !("message" in value)) return false;
  const message = value.message;
  return (
    isApiErrorCode(value.code) &&
    typeof message === "string" &&
    message.length > 0 &&
    message.length <= 300
  );
}

export function fromUpstreamStatus(status: number): ApiError {
  if (status === 401) {
    return new ApiError(
      401,
      "unauthorized",
      "인증에 실패했습니다. API 키를 확인해 주세요.",
    );
  }
  if (status === 403) {
    return new ApiError(403, "forbidden", "이 요청을 사용할 권한이 없습니다.");
  }
  if (status === 429) {
    return new ApiError(
      429,
      "rate_limited",
      "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.",
    );
  }
  if (status === 503) {
    return new ApiError(
      503,
      "upstream_error",
      "모델이 일시적으로 바쁩니다. 잠시 후 다시 시도해 주세요.",
    );
  }
  if (status >= 500) {
    return new ApiError(
      502,
      "upstream_error",
      "모델 서버에서 오류가 발생했습니다. 다시 시도해 주세요.",
    );
  }
  return new ApiError(
    400,
    "bad_request",
    "요청을 처리하지 못했습니다. 모델 이름과 입력 내용을 확인해 주세요.",
  );
}
